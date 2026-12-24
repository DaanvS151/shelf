import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, type LibrarianEvent } from '../api';
import { apply } from '../data/changes';
import { Library } from '../data/library';
import type { Change, Id, Memory, Reading, Snapshot } from '../data/types';
import { keep } from './keep';
import { persona } from './persona';

let library: Library;
let sent: Change[];
vi.mock('../data/store', async (original) => ({
  ...(await original<object>()),
  library: () => library,
  change: async (what: Change) => {
    sent.push(what);
    library = new Library(apply(library.data, { ...what, id: `op${sent.length}`, at: '2026-12-22T10:00:00Z' }));
  },
}));
const { asFact, inLine, lineOf, noteDown, takenBack } = await import('./noting');
const { Conversation } = await import('./talk');

const works = ['Dune', 'Emma', 'Kim'];
const home = (states: Partial<Reading>[] = [], memories: Memory[] = []) =>
  new Library({ me: 'me', rooms: [], units: [], authors: [], series: [], items: [], wishlist: [], people: [], memories, states: states.map((s) => ({ user: 'me', ...s })), works: [...works, 'Given away'].map((title) => ({ id: title, title })), copies: works.map((work) => ({ id: `c-${work}`, work, status: 'on_shelf' })) } as unknown as Snapshot);
const fact = (id: Id, text: string): Memory => ({ id, text, by: 'nell', at: '2026-12-01T10:00:00Z' });
const texts = () => library.memories.map((m) => m.text);
const lines = (notes: ReturnType<typeof noteDown>) => notes.flat().flatMap((note) => lineOf(library, note) ?? []).map(({ state, text }) => `${state}: ${text}`);
const nell = () => 'nell';

beforeEach(() => {
  [library, sent] = [home(), []];
  keep.set('noted', '1');
});

it.each([
  ['likes short books', 'Likes short books'],
  ['The user likes short books', 'Likes short books'],
  ['they like short books', 'Likes short books'],
  ["They're tired of vampires", 'Is tired of vampires'],
  ["you don't like prologues", 'Doesn’t like prologues'],
  ['I have a cat', 'Has a cat'],
  ['They try one new writer a month', 'Tries one new writer a month'],
  ["The user's favourite writer is Agatha Christie", 'Favourite writer is Agatha Christie'],
  ['They never read the end first', 'Never reads the end first'],
  ['They mostly read at night', 'Mostly reads at night'],
  ['They also like poetry', 'Also likes poetry'],
  ['I still read on paper', 'Still reads on paper'],
  ['They no longer like horror', 'No longer likes horror'],
  ["They'd rather have short books", 'Would rather have short books'],
  ['They might like poetry', 'Might like poetry'],
  ['They cannot stand gore', 'Cannot stand gore'],
  ['They likes short books', 'Likes short books'],
  ['They grew up with comics', 'They grew up with comics'],
  ['They always were fond of maps', 'Always were fond of maps'],
  ['Hou van spookstories', 'Hou van spookstories'],
  ['Terry Pratchett is a favourite', 'Terry Pratchett is a favourite'],
])('writes it down the same way however it is said: %s', (said, text) => expect(asFact(said)).toBe(text));

it('reads on in a line', () => {
  expect(inLine('Likes short books')).toBe('likes short books');
  expect(inLine('Isak Dinesen is a favourite')).toBe('Isak Dinesen is a favourite');
});

describe('what was told in an answer', () => {
  it('is saved with who noted it, and says where to find it the first time only', () => {
    keep.set('noted', undefined);
    const notes = noteDown([[0, { remember: 'they like dystopian science fiction' }], [0, { mark: { book: 'Emma', as: 'loved' } }]], nell);
    expect(library.memories).toMatchObject([{ text: 'Likes dystopian science fiction', by: 'nell' }]);
    expect(library.reading('Emma')).toMatchObject({ status: 'read', rating: 5 });
    expect(lines(notes)).toEqual(['Noted: you loved Emma', 'Noted: likes dystopian science fiction']);
    expect(notes.flat().filter((n) => n.first)).toHaveLength(1);
    expect(noteDown([[0, { remember: 'Reads in bed' }]], nell).flat()[0].first).toBeUndefined();
  });

  it('is noted once, also when two say it, and not when it was known', () => {
    library = home([{ work: 'Dune', status: 'read', rating: 5 }], [fact('a', 'Reads in bed')]);
    const notes = noteDown(
      [[0, { remember: 'reads in bed.' }], [0, { mark: { book: 'Dune', as: 'read' } }], [0, { mark: { book: 'Dune', as: 'want' } }], [0, { remember: 'Likes short books' }], [1, { remember: 'likes short books' }], [1, { mark: { book: 'Given away', as: 'read' } }]],
      (turn) => ['nell', 'sam'][turn],
    );
    expect(lines(notes)).toEqual(['Noted: likes short books']);
    expect(sent).toHaveLength(1);
  });

  it('takes the last word about a book, and who loved it has read it', () => {
    noteDown([[0, { mark: { book: 'Emma', as: 'loved' } }], [0, { mark: { book: 'Emma', as: 'read' } }], [0, { mark: { book: 'Kim', as: 'reading' } }], [0, { mark: { book: 'Kim', as: 'abandoned' } }]], nell);
    expect(library.data.states).toMatchObject([{ work: 'Emma', status: 'read', rating: 5 }, { work: 'Kim', status: 'abandoned' }]);
  });

  it('forgets before it remembers, by number or by words', () => {
    library = home([], [fact('a', 'Likes short books'), fact('b', 'Reads in bed')]);
    const notes = noteDown([[0, { remember: 'Likes long books' }], [0, { forget: 'a' }], [0, { forget: 'they read in bed' }], [0, { forget: 'has a dog' }]], nell);
    expect(texts()).toEqual(['Likes long books']);
    expect(lines(notes)).toEqual(['Forgotten: likes short books', 'Forgotten: reads in bed', 'Noted: likes long books']);
  });

  it('says so when it can’t be noted', () => {
    library = home([], Array.from({ length: 100 }, (_, n) => fact(`m${n}`, `Fact ${n}`)));
    expect(lines(noteDown([[0, { remember: 'Likes short books' }]], nell))[0]).toMatch(/^Not noted: .*Remove one/);
    expect(sent).toEqual([]);
  });

  it('can be taken back, and that once more', () => {
    library = home([{ work: 'Emma', status: 'reading', rating: 3, reached: 'the picnic' }], [fact('a', 'Likes short books')]);
    const notes = noteDown([[0, { mark: { book: 'Emma', as: 'loved' } }], [0, { forget: 'a' }], [0, { remember: 'Reads in bed' }]], nell);
    const undo = () => notes.flat().forEach((note) => lineOf(library, note)!.undo!());
    expect(library.reading('Emma')?.finished).toMatch(/^\d{4}-\d\d-\d\d$/); // they were reading it, and now they have read it
    expect(library.reading('Emma')?.reached).toBeUndefined();
    undo();
    expect(library.reading('Emma')).toMatchObject({ status: 'reading', rating: 3, reached: 'the picnic' });
    expect(library.reading('Emma')?.finished).toBeUndefined();
    expect(texts()).toEqual(['Likes short books']);
    expect(lines(notes)).toEqual(['Forgotten: you loved Emma', 'Noted: likes short books', 'Forgotten: reads in bed']);
    expect(takenBack(library, [{ notes: notes.flat() }])).toMatch(/unless they ask: "you loved Emma", "reads in bed"\.$/);
    undo();
    expect(library.reading('Emma')).toMatchObject({ status: 'read', rating: 5 });
    expect(texts()).toEqual(['Reads in bed']);
    expect(takenBack(library, [{ notes: notes.flat() }])).toBe('');
  });

  it('follows what was changed elsewhere', () => {
    const [notes] = noteDown([[0, { remember: 'Reads in bed' }], [0, { mark: { book: 'Emma', as: 'want' } }]], nell);
    library = new Library({ ...library.data, memories: [{ ...library.memories[0], text: 'Reads on the train' }], states: [{ user: 'me', work: 'Emma', status: 'read' }] });
    expect(lines([notes])).toEqual(['Noted: reads on the train']); // the page of the book knows better
  });
});

describe('a talk', () => {
  const says = (...events: LibrarianEvent[]) =>
    vi.spyOn(api, 'ask').mockImplementation(async function* () {
      yield* events;
    });
  const asked = async (...events: LibrarianEvent[]) => {
    says(...events);
    const talk = new Conversation('talk');
    await talk.ask('Hello');
    return talk;
  };
  const done: LibrarianEvent = { books: [], done: true };
  beforeEach(() => {
    vi.stubGlobal('window', {});
    for (const name of ['talk', 'talks', 'visit']) keep.set(name, undefined);
    persona.choose('nell');
  });
  afterEach(() => vi.restoreAllMocks());

  it('saves what was told when the answer is complete, once, also after a reload', async () => {
    const talk = await asked({ text: 'Good.' }, { remember: 'Likes short books' }, done);
    expect(texts()).toEqual(['Likes short books']);
    expect(talk.state.said).toMatchObject([{ who: 'nell', text: 'Good.', notes: [{ memory: { by: 'nell' } }] }]);
    const later = new Conversation('talk');
    expect(later.state.past[0].said[0].notes).toHaveLength(1);
    later.forget();
    later.bringBack((JSON.parse(keep.get('talks')!) as { id: string }[])[0].id);
    expect(later.state.past[0].said[0].notes).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it('takes the title before a wrong number', async () => {
    const talk = await asked({ text: 'So you loved Dune' }, { mark: { book: 'Emma', as: 'loved' } }, { text: '.' }, done);
    expect(sent).toEqual([{ kind: 'reading', work: 'Dune', status: 'read', rating: 5 }]);
    expect(talk.state.said[0].books).toEqual(['Dune']);
  });

  it('saves nothing of an answer that broke off, or that somebody stopped', async () => {
    const talk = await asked({ text: 'Good.' }, { remember: 'Likes short books' }, { mark: { book: 'Emma', as: 'read' } });
    expect(talk.state.trouble).toBe('The answer stopped halfway.');
    vi.spyOn(api, 'ask').mockImplementation(async function* () {
      yield { remember: 'Reads in bed' };
      yield { text: 'Good.' };
      talk.stop();
      yield done;
    });
    await talk.ask('Again');
    expect(sent).toEqual([]);
    expect(talk.state.said.flatMap((s) => s.notes ?? [])).toEqual([]);
  });

  it('is never silent when there was only a mark', async () => {
    const talk = await asked({ remember: 'Likes short books' }, done);
    expect(talk.state.said).toMatchObject([{ text: 'I’ll keep that in mind.', notes: [{}] }]);
  });

  it('tells the librarian what they took back', async () => {
    const talk = await asked({ text: 'Good.' }, { remember: 'Likes short books' }, done);
    lineOf(library, talk.state.said[0].notes![0])!.undo!();
    const ask = says({ text: 'Yes.' }, done);
    await talk.ask('And now?');
    expect(ask.mock.lastCall![0].screen).toContain('they took it back, so don\'t note it again unless they ask: "likes short books"');
  });
});
