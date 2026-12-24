import { beforeEach, expect, it, vi } from 'vitest';
import { apply } from '../data/changes';
import { Library } from '../data/library';
import type { Change, Reading, Snapshot } from '../data/types';

let library: Library;
let sent: Change[];
vi.mock('../data/store', () => ({
  library: () => library,
  change: async (what: Change) => {
    sent.push(what);
    library = new Library(apply(library.data, { ...what, id: `op${sent.length}`, at: '2026-12-22T10:00:00Z' }));
  },
}));
const { bringBack, forget, known, memories, note, reword } = await import('./memory');

const works = ['Dune', 'Emma', 'Kim', 'Mort', 'Stoner', 'Ulysses'];
const home = (states: Reading[] = []) =>
  new Library({ me: 'me', rooms: [], units: [], authors: [], series: [], items: [], wishlist: [], people: [], states, works: [...works, 'Given away'].map((title) => ({ id: title, title })), copies: works.map((work) => ({ id: `c-${work}`, work, status: 'on_shelf' })) } as unknown as Snapshot);
const texts = () => memories(library).map((m) => m.text);

beforeEach(() => {
  [library, sent] = [home(), []];
});

it('notes a fact once, and says who noted it', () => {
  expect(note(' Reads  in bed ', 'nell')).toMatchObject({ memory: { text: 'Reads in bed', by: 'nell' } });
  expect(note('reads in bed.')).toMatchObject({ known: { text: 'Reads in bed' } });
  expect(sent).toHaveLength(1);
  expect(memories(library)).toMatchObject([{ text: 'Reads in bed', by: 'nell' }]);
});

it('says why something can’t be noted, and sends nothing', () => {
  expect(note(' ')).toEqual({ refused: 'There is nothing to remember in that' });
  expect(note('x'.repeat(201))).toMatchObject({ refused: expect.stringContaining('too long') as string });
  expect(sent).toEqual([]);
});

it('changes the words, which are the person’s own from then on', () => {
  note('Reads in bed', 'nell');
  const { id } = memories(library)[0];
  expect(reword(id, 'Reads on the train')).toBeUndefined();
  expect(memories(library)).toEqual([{ id, text: 'Reads on the train', at: '2026-12-22T10:00:00Z' }]);
  expect(reword(id, '')).toContain('nothing to remember');
  expect(reword(id, ' Reads on the train ')).toBeUndefined();
  expect(reword('gone', 'Hm')).toContain('any more');
  expect(sent).toHaveLength(2);
});

it('forgets one, and brings it back with who noted it', () => {
  note('Reads in bed', 'nell');
  const [memory] = memories(library);
  const undo = forget(memory.id);
  expect(texts()).toEqual([]);
  undo();
  expect(memories(library)).toEqual([memory]);
  bringBack(memory); // a second tap does no harm
  expect(texts()).toEqual(['Reads in bed']);
  forget('gone')();
  expect(sent).toHaveLength(4);
});

it('counts what is known about the books in the house', () => {
  const said = (work: string, more: Partial<Reading>, user = 'me') => ({ user, work, ...more });
  library = home([
    said('Dune', { status: 'read', rating: 5 }), said('Emma', { status: 'read', rating: 3 }), said('Kim', { status: 'not_for_me' }), said('Mort', { status: 'want' }),
    said('Stoner', { status: 'unread' }), said('Ulysses', { status: 'abandoned' }), said('Given away', { status: 'read' }), said('Stoner', { status: 'read' }, 'you'),
  ]);
  expect(known(library)).toEqual({ memories: 0, marked: 5, loved: 1, read: 2, reading: 0, want: 1, notForMe: 1, gaveUp: 1 });
});
