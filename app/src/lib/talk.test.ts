import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, Offline, type LibrarianEvent } from '../api';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { forgetPerson, keep } from './keep';
import { persona, personaOf } from './persona';
import { answeredLater, arrived, Conversation, conversation, STOPPED, type Exchange, type Said } from './talk';
import { phone, settings, useEars, useVoice, type Ear } from './voice';

let home: Library | undefined;
vi.mock('../data/store', async (original) => ({ ...(await original<object>()), library: () => home }));

type Asked = Parameters<typeof api.ask>[0];

/** A librarian who answers when the test says so. */
function librarian() {
  const asked: Asked[] = [];
  let send: (event?: LibrarianEvent) => void = () => undefined;
  vi.spyOn(api, 'ask').mockImplementation(async function* (question, signal) {
    asked.push(question);
    const events: (LibrarianEvent | undefined)[] = [];
    let wake = () => undefined as void;
    send = (event) => (events.push(event), wake());
    signal?.addEventListener('abort', () => send());
    for (;;) {
      while (!events.length) await new Promise<void>((next) => (wake = next));
      const event = events.shift();
      if (!event) return;
      yield event;
      if ('done' in event) return;
    }
  });
  const rest = () => new Promise((next) => setTimeout(next));
  return {
    asked,
    says: async (text: string) => (send({ text }), await rest()),
    ends: async () => (send({ books: [], done: true }), await rest()),
    fails: async (error: string) => (send({ error }), await rest()),
    rest,
  };
}

const text = (talk: Conversation) => talk.state.said.map((s) => s.text).join('\n');
const earlier = () => (JSON.parse(keep.get('talks') ?? '[]') as { asked: string }[]).map((t) => t.asked);
const last = (asked: Asked[]) => asked.at(-1)!.screen;

describe('a talk', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {});
    for (const name of ['talk', 'room', 'talks', 'visit']) keep.set(name, undefined);
    persona.choose('nell'); // one librarian, unless a test asks for the club
  });

  it('goes on when somebody leaves the screen, and tells that the answer came', async () => {
    const { says, ends, rest } = librarian();
    const came = vi.fn<(said: Said[]) => void>();
    const talk = new Conversation('talk', came);
    talk.enter();
    void talk.ask('Is it scary?');
    await rest();
    talk.leave();
    await says('Not at all.');
    await ends();
    expect(came).toHaveBeenCalledOnce();
    talk.enter();
    expect([talk.state.phase, talk.state.heard, text(talk)]).toEqual(['idle', 'Is it scary?', 'Not at all.']);
  });

  it('is still there after a reload, also a question that was on its way', async () => {
    const { says, ends, rest } = librarian();
    const talk = new Conversation('talk');
    talk.enter();
    void talk.ask('One');
    await rest();
    await says('First.');
    await ends();
    void talk.ask('Two');
    await rest();
    const { past, phase } = new Conversation('talk').state;
    expect(phase).toBe('idle');
    expect(past.map((e) => [e.heard, e.said.map((s) => s.text).join(), e.trouble])).toEqual([['One', 'First.', undefined], ['Two', '', STOPPED]]);
  });

  it('says that an answer broke off when the page went in the middle of it, and keeps what had come', async () => {
    const { says, ends, rest } = librarian();
    const clock = vi.spyOn(Date, 'now');
    const talk = new Conversation('talk');
    talk.enter();
    void talk.ask('What is it about?');
    await rest();
    await says('A desert');
    clock.mockReturnValue(Date.now() + 5000);
    await says(' planet and');
    clock.mockRestore();
    const [found] = new Conversation('talk').state.past;
    expect(found).toMatchObject({ said: [{ text: 'A desert planet and …' }], trouble: 'The answer stopped halfway.' });
    await says(' its spice.');
    await ends();
    expect(new Conversation('talk').state.past).toMatchObject([{ said: [{ text: 'A desert planet and its spice.' }] }]);
    expect(new Conversation('talk').state.past[0].trouble).toBeUndefined();
  });

  it('can be stopped, asked again, and the librarian knows what was asked', async () => {
    const { asked, says, ends, fails, rest } = librarian();
    const talk = new Conversation('talk');
    talk.enter();
    void talk.ask('Wuthering Heights');
    await rest();
    talk.stop();
    expect(talk.state).toMatchObject({ phase: 'idle', heard: 'Wuthering Heights', trouble: STOPPED });
    talk.again();
    await rest();
    expect(talk.state).toMatchObject({ phase: 'thinking', trouble: undefined, past: [] });
    expect(last(asked)).toBe('');
    await fails('No connection.');
    expect(talk.state.trouble).toBe('No connection.');
    void talk.ask('So do we have it?');
    await rest();
    expect(last(asked)).toBe('Just before this they asked "Wuthering Heights", and got no answer to it.');
    await says('No.');
    await ends();
    void talk.ask('Why?');
    await rest();
    expect(last(asked)).toBe('');
  });

  it('tells them once more what is on the slip somebody writes back to, and then no more', async () => {
    const { asked, says, ends, fails, rest } = librarian();
    const talk = new Conversation();
    talk.enter();
    talk.begin([{ heard: '', slip: true, said: [{ who: 'jo', text: 'Why the fence?', books: [] }, { who: 'hester', to: 'jo', text: 'What fence?', books: [] }] }]);
    void talk.ask('Hm?');
    await rest();
    await fails('No connection.');
    void talk.ask('Why?');
    await rest();
    expect(last(asked)).toContain('Jo wrote "Why the fence?", and under it Hester wrote "What fence?"');
    await says('Because.');
    await ends();
    void talk.ask('Really?');
    await rest();
    expect(last(asked)).toBe('');
    persona.visit();
  });

  it('keeps what was said of an answer that was stopped halfway', async () => {
    const { says, rest } = librarian();
    const talk = new Conversation('talk');
    talk.enter();
    void talk.ask('What is it about?');
    await rest();
    await says('A desert planet and');
    talk.stop();
    expect([text(talk), talk.state.trouble]).toEqual(['A desert planet and …', undefined]);
  });

  it('says so when no words came at all', async () => {
    const { ends, rest } = librarian();
    const talk = new Conversation('talk');
    talk.enter();
    void talk.ask('Hello?');
    await rest();
    await ends();
    expect(talk.state).toMatchObject({ phase: 'idle', trouble: 'No answer came.' });
  });

  it('asks again by itself when the connection is back', async () => {
    const page = new EventTarget();
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page));
    const { asked, says, ends, rest } = librarian();
    const answers = vi.mocked(api.ask).getMockImplementation()!;
    vi.mocked(api.ask).mockImplementationOnce(() => {
      throw new Offline();
    });
    const talk = new Conversation();
    talk.enter();
    await talk.ask('Is it scary?');
    expect(talk.state).toMatchObject({ phase: 'idle', heard: 'Is it scary?' });
    expect(talk.state.trouble).toBeTruthy();
    vi.mocked(api.ask).mockImplementation(answers);
    page.dispatchEvent(new Event('online'));
    page.dispatchEvent(new Event('online'));
    await rest();
    await says('No.');
    await ends();
    expect([asked.length, talk.state.heard, text(talk), talk.state.trouble]).toEqual([1, 'Is it scary?', 'No.', undefined]);
  });

  it('can be brought back after a new one was started', async () => {
    const { asked, says, ends, rest } = librarian();
    const talk = new Conversation('talk');
    talk.enter();
    void talk.ask('One');
    await rest();
    await says('First.');
    await ends();
    talk.forget();
    talk.forget(); // twice is no more than once
    expect(talk.state).toMatchObject({ heard: '', past: [] });
    expect(new Conversation('talk').state.past).toEqual([]);
    expect(earlier()).toEqual(['One']);
    talk.bringBack(JSON.parse(keep.get('talks')!)[0].id);
    expect(talk.state.past.map((e) => e.heard)).toEqual(['One']);
    void talk.ask('Two');
    await rest();
    expect(asked[1].conversation).toBe(asked[0].conversation);
    await says('Second.');
    await ends();
    talk.forget();
    void talk.ask('Three');
    await rest();
    expect(asked[2].conversation).not.toBe(asked[0].conversation);
    expect(earlier()).toEqual(['One']); // one and the same
  });

  it('leaves nothing behind for the next person, also when an answer was still coming', async () => {
    const { says, ends, rest } = librarian();
    const talk = conversation('talk');
    talk.enter();
    void talk.ask('One');
    await rest();
    await says('First.');
    await ends();
    void talk.ask('Two');
    await rest();
    await says('Sec');
    forgetPerson();
    await says('ond.');
    await ends();
    talk.leave();
    expect([talk.state.past, keep.get('talk'), keep.get('talks')]).toEqual([[], undefined, undefined]);
    expect(conversation('talk')).not.toBe(talk);
  });

  it('is among the earlier ones only when something was asked, and once when it came out of a book again', async () => {
    const { says, ends, rest } = librarian();
    const talk = new Conversation('talk');
    talk.enter();
    const slip: Exchange = { heard: '', slip: true, said: [{ who: 'jo', text: 'Why the fence?', books: [] }] };
    talk.begin([slip]);
    talk.forget();
    expect(earlier()).toEqual([]);
    talk.begin([slip]);
    void talk.ask('What fence?');
    await rest();
    await says('That one.');
    await ends();
    talk.begin(talk.state.past.concat({ heard: 'What fence?', said: talk.state.said })); // the slip with this talk
    talk.forget();
    expect(earlier()).toEqual(['What fence?']);
  });

  it('goes on in one place, with those who were there', async () => {
    const { says, ends, rest } = librarian();
    const room = conversation('room');
    persona.visit('jo');
    room.enter();
    void room.ask('Is it scary?');
    await rest();
    await says('No.');
    await ends();
    persona.visit();
    const talk = new Conversation('talk');
    talk.bringBack(JSON.parse(keep.get('talks')!)[0].id);
    expect([talk.state.past.length, room.state.past.length, room.state.heard]).toEqual([1, 0, '']);
    expect(persona.room.map((p) => p.key)).toEqual(['jo']);
    talk.forget();
  });

  it('tells what they said was lent, and takes the title before a wrong number', async () => {
    home = new Library({ rooms: [], units: [], authors: [], series: [], items: [], states: [], wishlist: [], people: [], works: [{ id: 'dune', title: 'Dune' }, { id: 'emma', title: 'Emma' }], copies: [{ id: 'c1', work: 'dune', status: 'on_shelf' }, { id: 'c2', work: 'emma', status: 'on_shelf' }] } as unknown as Snapshot);
    vi.spyOn(api, 'ask').mockImplementation(async function* () {
      yield { text: 'So Maria has Dune' };
      yield { loan: { book: 'emma', to: 'Maria' } };
      yield { text: '.' };
      yield { books: [], done: true };
    });
    const talk = new Conversation();
    await talk.ask('I lent it to Maria');
    home = undefined;
    expect(talk.state.said).toMatchObject([{ books: ['dune'], loans: [{ book: 'dune', to: 'Maria' }] }]);
  });

  it('stays what it was when nothing was heard, and says that apart', async () => {
    let ear: Ear | undefined;
    useEars((e) => ((ear = e), { stop: () => undefined, cancel: () => undefined }));
    const { asked, says, ends, rest } = librarian();
    const talk = new Conversation();
    talk.enter();
    void talk.ask('One');
    await rest();
    await says('First.');
    await ends();
    talk.listen();
    ear!.done('', 'nothing');
    expect(talk.state).toMatchObject({ phase: 'idle', heard: 'One', trouble: undefined, ear: 'I didn’t hear anything.' });
    const gone = vi.fn();
    talk.listen('Gandalf,', gone);
    expect(talk.state.ear).toBeUndefined();
    ear!.words('do you', false);
    expect(talk.state.heard).toBe('Gandalf, do you');
    ear!.done('do you agree');
    await rest();
    expect([asked.at(-1)!.text, gone.mock.calls.length]).toEqual(['Gandalf, do you agree', 1]);
    talk.stop();
    useEars(null);
  });

  it('says who has come since', () => {
    const said = [{ who: 'nell', text: 'Yes.', books: [] }];
    const now = (people: string[] | undefined, ...room: string[]) => arrived({ heard: '', said, people }, room.map(personaOf));
    expect(now(['nell'], 'nell')).toBeUndefined();
    expect(now(['nell'], 'gandalf')).toBe('Gandalf is here now.');
    expect(now(['nell'], 'nell', 'vimes', 'jo')).toBe('Vimes and Jo are here now.');
    expect(now(['nell'], 'vimes', 'jo')).toBe('The book club is here now.');
    expect(now(['nell', 'jo'], 'nell')).toBe('Only Nell is here now.');
    expect(now(undefined, 'nell', 'jo')).toBeUndefined(); // nobody wrote down who else was there
    expect(now(undefined, 'jo')).toBe('Jo is here now.');
  });

  it('can ask a question again that was overtaken by another', async () => {
    const { asked, says, ends, rest } = librarian();
    const talk = new Conversation('talk');
    talk.enter();
    void talk.ask('Is it scary?');
    await rest();
    void talk.ask('Who wrote it?');
    await rest();
    await says('Mary Shelley.');
    await ends();
    expect(talk.state.past).toEqual([{ heard: 'Is it scary?', said: [], people: ['nell'], joined: true }]); // the answer is for both
    expect(asked[1].screen).toContain('still thinking about "Is it scary?"');
    expect(new Conversation('talk').state.past[0]).toMatchObject({ joined: true });
    talk.again(talk.state.past[0]);
    await rest();
    expect(asked.map((a) => a.text)).toEqual(['Is it scary?', 'Who wrote it?', 'Is it scary?']);
    expect(talk.state).toMatchObject({ heard: 'Is it scary?', trouble: undefined, phase: 'thinking' });
    expect(talk.state.past.map((e) => e.heard)).toEqual(['Who wrote it?']);
  });

  it('takes the photo of a question along that was overtaken by another', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (photo: Blob) => `blob:${photo.size}` }));
    const { asked, says, ends, rest } = librarian();
    const [first, second] = ['.', '..'].map((bytes) => new Blob([bytes]));
    const talk = new Conversation('talk');
    talk.enter();
    void talk.ask('What do you think of this one?', { photo: first });
    await rest();
    void talk.ask('And is it long?');
    await rest();
    expect(asked[1].photo).toEqual([first]);
    expect(asked[1].screen).toContain('"What do you think of this one?" (with a photo, which is here too)');
    void talk.ask('Or this one?', { photo: second });
    await rest();
    expect(asked[2].photo).toEqual([first, second]);
    await says('Both are short.');
    await ends();
    void talk.ask('Thanks');
    await rest();
    expect(asked[3].photo).toEqual([]);
  });

  it('knows which questions got their answer with a later one', () => {
    const [no, yes] = [(heard: string) => ({ heard, said: [], trouble: STOPPED }), (heard: string) => ({ heard, said: [{ who: 'nell', text: 'Yes.', books: [] }] })];
    const all = [no('1'), no('2'), yes('3'), yes('4'), no('5')];
    expect([...answeredLater(all)].map((e) => e.heard)).toEqual(['1', '2']);
  });

  it('shows a book that isn’t here once', async () => {
    const wish = { title: 'Stoner', author: 'John Williams' };
    vi.spyOn(api, 'ask').mockImplementation(async function* () {
      yield { text: 'Stoner' };
      yield { wish };
      yield { text: '. Yes, Stoner' };
      yield { wish };
      yield { books: [], done: true };
    });
    const talk = new Conversation();
    talk.enter();
    await talk.ask('What should I buy?');
    expect(talk.state.said).toMatchObject([{ text: 'Stoner. Yes, Stoner', wishes: [wish] }]);
  });

  it('ends with a full stop, not with the colon that stood before a mark', async () => {
    const { says, ends, rest } = librarian();
    const talk = new Conversation();
    talk.enter();
    void talk.ask('Is it long?');
    await rest();
    await says('Yes, but it reads fast:');
    await ends();
    expect(talk.state.said[0].text).toBe('Yes, but it reads fast.');
  });

  it('without a name ends with its screen', async () => {
    const { rest } = librarian();
    const talk = new Conversation();
    talk.enter();
    void talk.ask('Hello?');
    await rest();
    talk.leave();
    expect(talk.state.phase).toBe('idle');
  });

  it('stops listening for whoever takes the keyboard, and keeps what was heard so far', async () => {
    const { says, ends, rest } = librarian();
    let ear: Ear | undefined;
    let ears = 0;
    useEars((e) => ((ear = e), ears++, { stop: () => undefined, cancel: () => undefined }) as unknown as ReturnType<NonNullable<Parameters<typeof useEars>[0]>>);
    const talk = new Conversation();
    talk.enter();
    talk.listen();
    ear!.words('Where is', false);
    expect(talk.type()).toBe('Where is');
    expect(talk.state.phase).toBe('idle');
    talk.listen();
    ear!.done('Where is Dune?');
    expect(talk.type()).toBe('');
    await rest();
    await says('In the loft.');
    await ends();
    expect(text(talk)).toBe('In the loft.');
    expect(ears).toBe(2);
    useEars(null);
  });
});

describe('a typed question', () => {
  const said: string[] = [];
  let over: () => void = () => undefined;
  beforeEach(() => {
    vi.stubGlobal('window', {});
    said.length = 0;
    for (const name of ['talk', 'room', 'talks', 'visit', 'sound', 'reads']) keep.set(name, undefined);
    persona.choose('nell');
    useVoice({ say: (words) => (said.push(words), new Promise((done) => (over = done))), stop: () => over() });
    return () => useVoice(phone);
  });

  it('gets a silent answer, unless they want replies read aloud', async () => {
    const { says, ends, rest, asked } = librarian();
    const talk = new Conversation();
    void talk.ask('Is it scary?');
    await rest();
    await says('Not at all.');
    await ends();
    expect(said).toEqual([]);
    expect(talk.state.phase).toBe('idle');

    settings.reads = true;
    void talk.ask('And sad?');
    await rest();
    await says('A little, at the end.');
    await ends();
    expect(said).toEqual(['A little, at the end.']);
    expect(talk.state).toMatchObject({ phase: 'answering', aloud: true, typed: true, whole: true });
    expect(asked.at(-1)!.voice).toBe(false); // it is on the screen as well
    over();
    await rest();
    expect(talk.state.phase).toBe('idle'); // and nobody starts to listen
  });

  it('has its last answer read when they switch it on, and is quiet when they switch it off', async () => {
    const { says, ends, rest } = librarian();
    const talk = new Conversation();
    void talk.ask('Is it scary?');
    await rest();
    await says('Not at all.');
    await ends();
    settings.reads = true;
    talk.read();
    await rest();
    expect(said).toEqual(['Not at all.']);
    expect(talk.state.phase).toBe('answering');
    settings.reads = false;
    await rest();
    await rest();
    expect(talk.state).toMatchObject({ phase: 'idle', said: [{ text: 'Not at all.' }] });
    expect(settings.sound).toBe(true); // a spoken question still gets a spoken answer
  });

  it('is read from the beginning when they switch it on halfway', async () => {
    const { says, ends, rest } = librarian();
    const talk = new Conversation();
    void talk.ask('Is it scary?');
    await rest();
    await says('Not at all, I promise. ');
    settings.reads = true;
    talk.read();
    await says('Read it tonight.');
    await ends();
    over();
    await rest();
    expect(said).toEqual(['Not at all, I promise.', 'Read it tonight.']);
  });
});
