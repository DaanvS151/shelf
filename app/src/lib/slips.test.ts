import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Library } from '../data/library';
import { change } from '../data/store';
import type { Item, Slip, Snapshot } from '../data/types';
import { asTalk, firstWords, leaveInBook, nextOut, notes, slipsIn } from './slips';
import type { Exchange } from './talk';

vi.mock('../data/store', () => ({ change: vi.fn() }));

const where = (shelf: string): Item['where'] => ({ room: 'Study', unit: 'White bookcase', shelf, spot: '', label: shelf });
const books = [['dune', 'top'], ['emma', 'top'], ['stoner', 'low'], ['mort', 'low'], ['hogfather', 'low']];
const slip = (book: string, more: Partial<Slip> = {}): Slip => ({ id: `s-${book}`, copy: `c-${book}`, who: 'vimes', text: `About ${book}.`, state: 'waiting', ...more });
const home = (...slips: Slip[]) =>
  new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [{ id: 'r', name: 'Study' }],
    units: [{
      id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280,
      compartments: ['top', 'low'].map((id, n) => ({ id, label: id, name: `${id} shelf`, polygon: [[0, n * 330], [800, n * 330], [800, n * 330 + 330], [0, n * 330 + 330]] })),
    }],
    authors: [], series: [], states: [], wishlist: [],
    works: books.map(([id]) => ({ id, title: id })),
    copies: books.map(([id]) => ({ id: `c-${id}`, work: id, status: id === 'emma' ? 'lent' : 'on_shelf' })),
    items: books.map(([id, shelf], n) => ({ id: `i-${id}`, copy: `c-${id}`, kind: 'book', shelf, order: n, box: [n * 30, 0, n * 30 + 25, 200], where: where(shelf) })),
    slips,
  } as Snapshot);
const today = '2026-12-22';

beforeEach(() => {
  vi.mocked(change).mockClear();
  notes.on = true;
});

describe('a slip that comes to stick out', () => {
  it('is in a book that stands on the shelf they look at', () => {
    const library = home(slip('dune'), slip('emma'), slip('stoner'));
    expect(nextOut(library, 'top', today)?.copy).toBe('c-dune'); // Emma is with somebody else
    expect(nextOut(library, 'low', today)?.copy).toBe('c-stoner');
  });

  it('is the only one that day, and never the fourth', () => {
    expect(nextOut(home(slip('dune'), slip('stoner', { state: 'read', out: today })), 'top', today)).toBeUndefined();
    const out = ['stoner', 'mort', 'hogfather'].map((book) => slip(book, { state: 'out', out: '2026-12-01' }));
    expect(nextOut(home(slip('dune'), ...out), 'top', today)).toBeUndefined();
    expect(nextOut(home(slip('dune'), ...out.slice(1)), 'top', today)?.copy).toBe('c-dune');
  });

  it('is never one that was read or thrown away', () => {
    expect(nextOut(home(slip('dune', { state: 'read' }), slip('dune', { id: 'other', state: 'away' })), 'top', today)).toBeUndefined();
  });
});

describe('a book', () => {
  it('has what somebody wrote in it first and the talk after, and nothing that was thrown away', () => {
    const talk = slip('dune', { id: 'talk', talk: [], state: 'read' });
    const library = home(talk, slip('dune'), slip('dune', { id: 'gone', state: 'away' }), slip('stoner'));
    expect(slipsIn(library, 'c-dune').map((s) => s.id)).toEqual(['s-dune', 'talk']);
    notes.on = false;
    expect(slipsIn(library, 'c-dune')).toEqual([]);
  });
});

describe('what goes on a slip', () => {
  it('is whole sentences, as many as there is room for', () => {
    expect(firstWords('Too long. *By far*, and he knew it.')).toBe('Too long. By far, and he knew it.');
    expect(firstWords('One is short. The other one goes on for longer.', 30)).toBe('One is short.');
    expect(firstWords('a sentence that never seems to end', 20)).toBe('a sentence that…');
  });
});

describe('writing back', () => {
  it('begins with what the slip says, and what somebody wrote under it', () => {
    const [first] = asTalk(slip('dune', { under: { who: 'becky', text: 'Nonsense.' } }), 'book:dune');
    expect(first).toMatchObject({ heard: '', about: 'book:dune', slip: true });
    expect(first.said).toMatchObject([{ who: 'vimes', text: 'About dune.' }, { who: 'becky', to: 'vimes', text: 'Nonsense.' }]);
  });

  it('leaves the talk in the book, and it opens again as it was', () => {
    const library = home(slip('dune'));
    const said = (text: string) => [{ who: 'vimes', text, books: [] }];
    const talk: Exchange[] = [
      { heard: 'Where is Emma?', said: said('Lent.') }, // that was about something else
      ...asTalk(slip('dune'), 'book:dune'),
      { heard: 'Why?', about: 'book:dune', said: said('Because of the sand.') },
    ];
    leaveInBook(library, talk);
    const kept = vi.mocked(change).mock.calls[0][0];
    expect(kept).toMatchObject({ kind: 'keep_talk', copy: 'c-dune', who: 'vimes', text: 'Because of the sand.' });
    if (kept.kind !== 'keep_talk') return;
    expect(asTalk(slip('dune', { talk: kept.talk }), 'book:dune')).toEqual(talk.slice(1));
  });

  it('has words on the outside that need nobody else', () => {
    const club: Exchange = {
      heard: 'Any good?', about: 'book:dune',
      said: [{ who: 'vimes', text: 'Sand gets into everything.', books: [] }, { who: 'becky', to: 'vimes', text: 'You said "sand", and I object.', books: [] }],
    };
    leaveInBook(home(), [club]);
    expect(vi.mocked(change).mock.calls[0][0]).toMatchObject({ who: 'vimes', text: 'Sand gets into everything.' });
  });

  it('does not tell the story on the outside', () => {
    const asked = (heard: string, text: string): Exchange => ({ heard, about: 'book:dune', said: [{ who: 'nell', text, books: [] }] });
    const { data } = home();
    leaveInBook(new Library({ ...data, states: [{ user: 'me', work: 'dune', status: 'reading', reached: 'chapter 3' }] }), [asked('Where was I?', 'His father is dead.'), asked('Thank you', 'He was betrayed.')]);
    expect(vi.mocked(change).mock.calls[0][0]).toMatchObject({ who: 'nell', text: 'The story so far, up to: chapter 3', talk: [{ heard: 'Where was I?' }, { heard: 'Thank you' }] });
  });

  it('leaves it in the copy the slip came out of, and goes on in that one', () => {
    const twice = (...slips: Slip[]) => {
      const { data } = home(...slips);
      return new Library({ ...data, copies: [...data.copies, { ...data.copies[0], id: 'c-second' }] });
    };
    const wrote = slip('dune', { id: 'other', copy: 'c-second', text: 'Mind the worms.' });
    const answer: Exchange = { heard: 'Why?', about: 'book:dune', said: [{ who: 'vimes', text: 'They bite.', books: [] }] };
    leaveInBook(twice(slip('dune'), wrote), [...asTalk(wrote, 'book:dune'), answer]);
    leaveInBook(twice(slip('dune', { id: 'talk', copy: 'c-second', talk: [] })), [answer]);
    leaveInBook(twice(), [answer]);
    expect(vi.mocked(change).mock.calls.map(([op]) => 'copy' in op && op.copy)).toEqual(['c-second', 'c-second', 'c-dune']);
  });

  it('puts a new talk about the book behind the old one, and a question asked again only once', () => {
    const asked = (heard: string, text: string): Exchange => ({ heard, about: 'book:dune', said: [{ who: 'nell', text, books: [] }] });
    const old = [asked('Why?', 'Sand.'), asked('Is it long?', 'Yes.')].map(({ heard, said: [{ who, text }] }) => ({ heard, said: [{ who, text }] }));
    leaveInBook(home(slip('dune', { id: 'talk', talk: old, state: 'read' })), [asked('Any good?', 'Mostly.'), asked('Is it long?', 'Very.')]);
    const [kept] = vi.mocked(change).mock.calls[0];
    expect(kept.kind === 'keep_talk' && kept.talk.map((e) => `${e.heard} ${e.said[0].text}`)).toEqual(['Why? Sand.', 'Any good? Mostly.', 'Is it long? Very.']);
  });

  it('leaves nothing behind when it was about no book, or when notes are off', () => {
    const answer: Exchange = { heard: 'Hello', said: [{ who: 'nell', text: 'Hello.', books: [] }] };
    leaveInBook(home(), [answer]);
    notes.on = false;
    leaveInBook(home(), [{ ...answer, about: 'book:dune' }]);
    expect(change).not.toHaveBeenCalled();
  });
});
