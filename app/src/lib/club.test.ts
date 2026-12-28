import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, type LibrarianEvent } from '../api';
import type { Book } from '../data/library';
import { between, forgetBonds, madeUp, mindsOf } from './bonds';
import { evening, hash, noted, opener, repeats } from './club';
import { personaOf } from './persona';
import type { Exchange } from './talk';
import { turnsOf } from './turns';

type Asked = Parameters<typeof api.club>[0];
const people = (keys: string) => keys.split(',').map(personaOf);
const club = people('vimes,granny,poirot,nemo');
const dune = { work: { id: 'dune', title: 'Dune', about: 'Sand.' }, authors: [{ id: 'fh', name: 'Frank Herbert' }], copies: [] } as unknown as Book;
const went = (heard: string, ...who: string[]) => ({ heard, said: who.map((key) => ({ who: key, text: 'Yes.', books: [] })) }) as Exchange;

let asked: Asked[] = [];
/** Everybody in the club, played by these. */
const played = (by: (asked: Asked) => Record<string, unknown> | Error) =>
  vi.spyOn(api, 'club').mockImplementation(async (what) => {
    asked.push(what);
    const answer = by(what);
    if (answer instanceof Error) throw answer;
    return answer;
  });
const mind = { feels: 'dislikes', likes: 'the worms', minds: 'the prophecy.', life: '', cares: 3 };

async function talk(question: string, more: Partial<Parameters<typeof evening>[0]> = {}) {
  const events: LibrarianEvent[] = [];
  let first = '';
  const signal = new AbortController().signal;
  const answer = async function* (who: { key: string }) {
    first = who.key;
    yield { text: 'It is ' };
    yield { text: 'sand.' };
    yield { books: [], done: true as const };
  };
  for await (const event of evening({ question, room: club, past: [], screen: '', signal, answer, ...more })) events.push(event);
  const text = events.map((e) => ('text' in e ? e.text : '')).join('');
  return { events, first, turns: turnsOf(text, more.room ?? club) };
}

beforeEach(() => ((asked = []), void forgetBonds()));
afterEach(() => vi.restoreAllMocks());

describe('an evening with the book club', () => {
  it('gives the word to whoever wants it most, and ends when nobody has anything to say', async () => {
    played(({ what, who, remark }) => (what !== 'reply' ? { left: [] } : who === 'granny' && remark === 'It is sand.' ? { say: 'It gets in everything.', wants: 5 } : { say: 'I agree.', wants: 1 }));
    const { turns, events, first } = await talk('Vimes, is it any good?');
    expect(first).toBe('vimes');
    expect(turns).toEqual([{ who: 'vimes', text: 'It is sand.' }, { who: 'granny', to: 'vimes', text: 'It gets in everything.' }]);
    expect(events.at(-1)).toEqual({ books: [], done: true });
    // In the second round only Vimes, who was answered, still listens: the others had let it go.
    expect(asked.filter((a) => a.what === 'reply').map((a) => a.who)).toEqual(['granny', 'poirot', 'nemo', 'vimes']);
  });

  it('lets everybody hear what the first one looked up on the web', async () => {
    played(({ what }) => (what === 'reply' ? { say: '', wants: 0 } : { left: [] }));
    const found = { notes: 'He denies it.', pages: [{ url: 'https://example.com/a' }] };
    const { events } = await talk('Vimes, what is he accused of?', {
      answer: async function* () {
        yield { doing: 'Looking on the web' };
        yield { found };
        yield { text: 'Bad things.' };
        yield { books: [], done: true as const };
      },
    });
    expect(events).toContainEqual({ found }); // the pages are shown under the answer
    const replies = asked.filter((a) => a.what === 'reply');
    expect(replies).toHaveLength(3);
    for (const { talk: heard } of replies) expect(heard).toMatch(/^They: Vimes, what is he accused of\?\n\(Vimes has looked this up.*He denies it\.\)\nVimes: Bad things\.$/);
  });

  it('gives whoever has said little lately the word before somebody who always has a lot to say', async () => {
    played(({ what, who }) => (what !== 'reply' ? { left: [] } : { say: `${who} says number ${asked.length}`, wants: who === 'granny' ? 5 : who === 'poirot' ? 2 : 0 }));
    const second = async () => (await talk('Vimes, any good?')).turns.slice(1).map((t) => t.who);
    expect(await second()).toEqual(['granny']); // the first time only how much they want it counts
    const all = [await second(), await second(), await second(), await second()].flat();
    expect(all.filter((who) => who === 'poirot').length).toBeGreaterThan(1);
    expect(all).toContain('granny');
    expect(all).not.toContain('nemo'); // nobody has to speak
    expect(asked.findLast((a) => a.who === 'nemo')!.floor).toBe('quiet'); // but is told that they would like to hear him
  });

  it('leaves out whoever is told to be quiet', async () => {
    played(() => ({ say: 'And I say no.', wants: 5 }));
    const { turns } = await talk('shush vimes, granny did you like it');
    expect(turns[0].who).toBe('granny');
    expect(turns.length).toBeGreaterThan(1);
    expect(asked.map((a) => a.who)).not.toContain('vimes');
  });

  it('lets each of them hear what was said, and nothing of what another keeps to himself', async () => {
    played(({ what, who }) => (what === 'mind' ? { ...mind, likes: `the worms of ${who}` } : { say: '', wants: 0 }));
    await talk('Any good?', { book: dune, past: [went('Hello', 'granny', 'nemo')], screen: 'On their screen: the book Dune [book:dune] by Frank Herbert.' });
    const replies = asked.filter((a) => a.what === 'reply');
    expect(replies).toHaveLength(3);
    for (const { who, others, thought, talk: heard, last, remark, screen } of replies) {
      expect(others!.split(',')).not.toContain(who);
      expect(thought).toBe(`You don't like it. What you take to: the worms of ${who}. What you mind: the prophecy.`);
      expect(heard).toMatch(/^They: Hello\nGranny: Yes\.\nNemo: Yes\.\nThey: Any good\?\n\w+: It is sand\.$/);
      expect([last, remark]).toEqual([personaOf(['vimes', 'granny', 'poirot', 'nemo'].find((k) => !replies.some((r) => r.who === k))!).called, 'It is sand.']);
      expect(screen).toBe('On their screen: the book Dune by Frank Herbert.');
    }
  });

  it('lets them make up their mind about a book once, and goes on without when that fails', async () => {
    played(({ what, who }) => (what !== 'mind' ? { say: '' } : who === 'nemo' ? new Error('busy') : mind));
    await talk('Any good?', { book: dune });
    expect(asked.filter((a) => a.what === 'mind').map((a) => [a.who, a.book, a.about])).toEqual(club.map((p) => [p.key, '"Dune" by Frank Herbert', 'Sand.']));
    expect(Object.keys(mindsOf('dune'))).toEqual(['vimes', 'granny', 'poirot']);
    asked = [];
    await talk('And the film?', { book: dune });
    expect(asked.filter((a) => a.what === 'mind').map((a) => a.who)).toEqual(['nemo']);
  });

  it('never goes on for ever, and nobody says what was said already', async () => {
    let n = 0;
    played(({ what, who }) => (what !== 'reply' ? { left: [] } : who === 'poirot' ? { say: 'It is sand.', wants: 5 } : { say: `${++n} other things about it`, wants: 5 }));
    const { turns } = await talk('Vimes, any good?');
    expect(turns).toHaveLength(5);
    expect(turns.some((t) => t.who === 'poirot')).toBe(false);
    turns.slice(1).forEach((turn, k) => expect(turn.to).toBe(turns[k].who));
  });

  it('passes on what the first one noted, and never lets anybody hear a mark', async () => {
    played(({ what, who }) => (what === 'reply' ? { say: who === 'granny' ? 'Granny: So do I [b12]. [remember Likes sand]' : '', wants: 5 } : { left: [] }));
    const answer = async function* () {
      yield { text: 'It is sand.' };
      yield { remember: 'Likes sand' };
      yield { books: [], done: true as const };
    };
    const { events, turns } = await talk('Vimes, any good?', { answer });
    expect(turns.map((t) => t.text)).toEqual(['It is sand.', 'So do I.']);
    expect(events.filter((e) => 'remember' in e)).toHaveLength(1);
    expect(asked.some((a) => /\[/.test(`${a.talk}${a.remark}`))).toBe(false);
  });

  it('lets everybody speak whose name was called', async () => {
    played(({ what, who }) => (what === 'reply' ? { say: who === 'nemo' ? 'Nemo: I would not.' : 'Well.', wants: who === 'nemo' ? 1 : 4 } : { left: [] }));
    expect((await talk('Vimes and Nemo, any good?')).turns[1]).toEqual({ who: 'nemo', to: 'vimes', text: 'I would not.' });
  });

  it('hears everybody when all of them are asked', async () => {
    played(({ what, who }) => (what === 'reply' ? { say: `${who} has a view.`, wants: 1 } : { left: [] }));
    const { turns } = await talk('Vimes, and what do you all think?');
    expect(new Set(turns.map((t) => t.who)).size).toBe(4);
    expect(asked.filter((a) => a.what === 'reply').every((a) => a.everybody)).toBe(true);
  });

  it('is over when the others can’t be reached, and the answer still counts', async () => {
    played(() => new Error('busy'));
    const { turns, events } = await talk('Any good?');
    expect(turns).toHaveLength(1);
    expect(events.at(-1)).toHaveProperty('done');
  });

  it('takes a vote of everybody, each without the others', async () => {
    played(({ who }) => ({ say: `Yes, says ${who}.` }));
    const { turns } = await talk("Let's vote", { past: [went('Any good?', 'vimes')] });
    expect(turns.map((t) => [t.who, t.to])).toEqual(club.map((p) => [p.key, undefined]));
    expect(asked.every((a) => a.what === 'vote' && !a.talk!.includes('says'))).toBe(true);
    played(() => new Error('busy'));
    await expect(talk("Let's vote")).rejects.toThrow('busy');
  });

  it('is remembered by the two it was about, and comes along the next time', async () => {
    played(({ what, who }) => (what === 'after' ? { left: [{ who: ['Granny', 'Vimes'], what: 'Granny gave in about the worms.' }, { who: ['Poirot', 'Granny'], what: 'One too many.' }] } : { say: `${who} on ${asked.length}`, wants: who === 'granny' || who === 'vimes' ? 5 : 0 }));
    await talk('Vimes, any good?', { book: dune });
    await vi.waitFor(() => expect(between(['vimes', 'granny'])).toBe('- Vimes and Granny, today, over "Dune": Granny gave in about the worms.'));
    asked = [];
    await talk('Vimes, and now?');
    expect(asked.find((a) => a.who === 'granny')!.since).toContain('gave in');
    expect(asked.find((a) => a.who === 'poirot')!.since).toBe('');
  });
});

describe('who answers first', () => {
  const first = (question: string, more = {}) => opener({ question, room: club, past: [], book: undefined, ...more }).key;
  it('is whoever is spoken to, or comes from that book', () => {
    expect(first('and you hurcule?')).toBe('poirot');
    expect(first('Is Twenty Thousand Leagues Under the Sea any good?')).toBe('nemo');
    expect(first('What do you think of Vimes?')).not.toBe('vimes');
  });
  it('is who has lived what they ask about', () => {
    for (const room of [club, [...club].reverse()]) expect(first('who of you has been in a submarine and whats it like', { room })).toBe('nemo');
    expect(first('hush nemo, who of you has been in a submarine')).not.toBe('nemo');
  });
  it('is who wants to talk about it most, and not the same one every time', () => {
    madeUp('dune', 'granny', { note: 'loves.', cares: 5 });
    expect(first('Any good?', { book: dune })).toBe('granny');
    expect(first('Any good?', { book: dune, past: [went('So?', 'granny'), went('Really?', 'granny')] })).not.toBe('granny');
  });
});

describe('a lot that is drawn', () => {
  it('favours no name', () => {
    const wins = new Map<string, number>();
    const names = ['granny', 'poirot', 'vimes', 'ramotswe', 'atticus', 'nemo'];
    for (let n = 0; n < 1200; n++) {
      const [won] = [...names].sort((a, b) => hash(`remark ${n}${a}`) - hash(`remark ${n}${b}`));
      wins.set(won, (wins.get(won) ?? 0) + 1);
    }
    for (const name of names) expect(wins.get(name)).toBeGreaterThan(150);
  });
});

describe('what a model writes', () => {
  it('becomes notes', () => {
    expect(noted(mind)).toEqual({ note: 'dislikes. Likes: the worms. Minds: the prophecy.', cares: 3 });
    expect(noted({ feels: "doesn't know it", likes: 'x', cares: 4 })!.cares).toBe(0);
    expect(noted({ likes: 'x' })).toBeUndefined();
  });
  it('is left out when it was said already', () => {
    const said = ['Nobody sits down to think in it, and I mind that very much.'];
    expect(repeats('In that book nobody sits down to think in it at all.', said)).toBe(true);
    expect(repeats('Nobody sits down to read it either.', said)).toBe(false);
    expect(repeats('No.', ['No.'])).toBe(true);
  });
});
