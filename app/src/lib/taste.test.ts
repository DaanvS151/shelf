import { beforeEach, expect, it, vi } from 'vitest';
import { apply, MEMORY_LENGTH } from '../data/changes';
import { Library } from '../data/library';
import type { Change, Reading, Snapshot } from '../data/types';

let library: Library;
let sent: Change[];
const made = (what: Change) => {
  sent.push(what);
  library = new Library(apply(library.data, { ...what, id: `op${sent.length}`, at: '2026-12-22T10:00:00Z' }));
};
vi.mock('../data/store', () => ({
  library: () => library,
  change: async (what: Change) => made(what),
  changeAll: (all: Change[]) => all.forEach(made),
  sync: async () => undefined,
}));
const taste = vi.fn<(who: string) => Promise<object>>();
vi.mock('../api', () => ({ api: { taste: (who: string) => taste(who) } }));
const { keep } = await import('./keep');
const { answer, decide, deck, hear, mayInvite, noteKinds, plainly, round, save, standing, undo } = await import('./taste');
const { KINDS, kindsHere, kindsOf, sayKinds } = await import('./kinds');

/** Title, writer, how well known, and what the catalogue calls it. */
const BOOKS: [title: string, writer: string, known: number, subjects?: string[]][] = [
  ['Dune', 'Herbert', 40, ['Science fiction']],
  ['Dune Messiah', 'Herbert', 20, ['Science fiction']],
  ['Children of Dune', 'Herbert', 15, ['Science fiction']],
  ['Nemesis', 'Christie', 30, ['Detective stories']],
  ['Sleeping Murder', 'Christie', 29, ['Detective stories']],
  ['Emma', 'Austen', 35, ['Love stories', 'Courtship']],
  ['Persuasion', 'Austen', 34, ['Love stories']],
  ['Mort', 'Pratchett', 28, ['Fantasy fiction', 'Humorous stories']],
  ['Solaris', 'Lem', 10, ['Science fiction']],
  ['The Trial', 'Kafka', 0],
  ['Concise Oxford Dictionary', 'Fowler', 40],
  ['Jamie at Home', 'Oliver', 40, ['Cookery']],
];
const home = (states: Partial<Reading>[] = [], more: object = {}) =>
  new Library({
    me: 'me', rooms: [], units: [], items: [], wishlist: [], people: [],
    works: BOOKS.map(([title, writer, known, subjects]) => ({ id: title, title, authors: [writer], known, subjects })),
    authors: [...new Set(BOOKS.map(([, writer]) => writer))].map((name) => ({ id: name, name })),
    copies: BOOKS.map(([title]) => ({ id: `c-${title}`, work: title, status: 'on_shelf' })),
    series: [{ id: 'dune', name: 'Dune', volumes: BOOKS.slice(0, 3).map(([title], n) => ({ title, work: title, number: n + 1 })) }],
    states: states.map((s) => ({ user: 'me', ...s })),
    ...more,
  } as unknown as Snapshot);
const keys = () => deck(library).map((c) => c.key);
const card = (key: string) => deck(library).find((c) => c.key === key)!;
const texts = () => library.memories.map((m) => m.text);

beforeEach(() => {
  [library, sent] = [home(), []];
  keep.set('taste', undefined);
  taste.mockReset();
});

it('begins with what people know, and every time with another writer and kind', () => {
  const [first, ...rest] = keys();
  expect(first).toBe('dune'); // the series, as one card
  expect(rest.slice(0, 3).sort()).toEqual(['Emma', 'Mort', 'Nemesis']);
  expect(rest.at(-1)).toBe('The Trial');
  expect(keys()).not.toContain('Dune'); // it is in the series
  expect(keys()).not.toContain('Concise Oxford Dictionary');
});

it('asks nothing about a book that has an answer', () => {
  library = home([{ work: 'Emma', status: 'want' }, { work: 'Mort', rating: 4 }, { work: 'Nemesis', status: 'unread' }, { work: 'Dune', status: 'read' }]);
  expect(keys()).toEqual(expect.arrayContaining(['Nemesis', 'Dune Messiah', 'Children of Dune']));
  expect(keys()).not.toEqual(expect.arrayContaining(['Emma']));
  expect(keys()).not.toEqual(expect.arrayContaining(['Mort']));
  expect(keys()).not.toContain('dune'); // two of them left: no use to take them together
});

it('leaves out a volume with several novels that are here as books', () => {
  library = home([], { copies: [{ id: 'c1', work: 'The Trial', contents: ['Emma', 'Persuasion'], status: 'on_shelf' }] });
  expect(keys().sort()).toEqual(['Emma', 'Persuasion']);
});

it('one tap is one mark, for every book of a series', () => {
  answer(card('Emma'), 'loved');
  answer(card('dune'), 'no');
  expect(sent).toEqual([{ kind: 'reading', work: 'Emma', status: 'read', rating: 5 }, ...['Dune', 'Dune Messiah', 'Children of Dune'].map((work) => ({ kind: 'reading', work, status: 'not_for_me' }))]);
  expect(round().count).toBe(4);
  expect(keys()).not.toEqual(expect.arrayContaining(['Emma', 'dune', 'Dune']));
});

it('takes steps back one by one, also after the app was closed, and shows that book again', () => {
  answer(card('Emma'), 'loved', card('Mort'));
  answer(card('Mort'), 'skip', card('Nemesis'));
  expect(keys()[0]).toBe('Nemesis');
  expect(keys()).not.toContain('Mort');
  undo(library);
  expect(keys()[0]).toBe('Mort');
  undo(library);
  expect(keys()[0]).toBe('Emma');
  expect(library.reading('Emma')).toMatchObject({ status: 'unread', rating: undefined });
  expect(round()).toMatchObject({ count: 0, steps: [], skipped: [] });
  expect(undo(library)).toBeUndefined();
});

it('leaves a mark alone that was changed since', () => {
  answer(card('Emma'), 'read');
  made({ kind: 'reading', work: 'Emma', rating: 3 });
  undo(library);
  expect(library.reading('Emma')).toMatchObject({ status: 'read', rating: 3 });
});

it('takes a series apart, and puts it together again', () => {
  const series = card('dune');
  answer(series, 'split');
  expect(keys()).toEqual(expect.arrayContaining(['Dune', 'Dune Messiah', 'Children of Dune']));
  undo(library);
  expect(keys()[0]).toBe('dune');
});

it('makes at most two short memories of the kinds, and changes those', () => {
  save({ kinds: { space: 'like', crime: 'like', love: 'not' } });
  library = home([], { works: [...library.data.works, { id: 'x', title: 'X', subjects: ['Crime'] }, { id: 'y', title: 'Y', subjects: ['Romance'] }], copies: [...library.data.copies, { id: 'cx', work: 'x' }, { id: 'cy', work: 'y' }] });
  noteKinds();
  expect(texts().sort()).toEqual(['Doesn’t like love stories', 'Likes science fiction and crime stories']);
  noteKinds();
  expect(sent).toHaveLength(2); // nothing changed, nothing sent

  save({ kinds: { space: 'like' }, own: ' I like dystopian science fiction ' });
  expect(noteKinds()).toBeUndefined();
  expect(texts().sort()).toEqual(['I like dystopian science fiction', 'Likes science fiction']);
  expect(library.memories.every((m) => !m.by)).toBe(true); // they said it themselves
  save({ own: '' });
  noteKinds();
  expect(texts()).toEqual(['Likes science fiction']);
});

it('doesn’t bring back what was forgotten elsewhere', () => {
  save({ kinds: { space: 'like' } });
  noteKinds();
  made({ kind: 'forget', memory: library.memories[0].id });
  noteKinds();
  expect(texts()).toEqual([]);
});

it('says why their own words can’t be remembered', () => {
  save({ own: 'x'.repeat(MEMORY_LENGTH + 1) });
  expect(noteKinds()).toContain('too long');
});

it('says it shorter for somebody who likes everything', () => {
  library = home([], { works: KINDS.flatMap(({ key }) => [1, 2, 3].map((n) => ({ id: `${key}${n}`, title: key, subjects: ['Fantasy', 'Crime', 'Romance', 'Thriller', 'Horror', 'Adventure', 'Humour', 'Children’s stories', 'Historical fiction', 'Biography', 'Poetry', 'Afrikaans', 'Families', 'Space opera'] }))), copies: KINDS.flatMap(({ key }) => [1, 2, 3].map((n) => ({ id: `c${key}${n}`, work: `${key}${n}` }))) });
  save({ kinds: Object.fromEntries(KINDS.map((k) => [k.key, 'like'])) });
  expect(kindsHere(library).length).toBeGreaterThan(11);
  expect(noteKinds()).toBeUndefined();
  expect(texts()[0].length).toBeLessThanOrEqual(MEMORY_LENGTH);
  expect(sayKinds(KINDS.filter((k) => ['fantasy', 'plays'].includes(k.key)), 'and')).toBe('fantasy, plays and poems');
});

it('asks about the kinds that stand on the shelves', () => {
  expect(kindsHere(library).map((k) => k.name)).toEqual(['Science fiction']);
  expect(kindsOf(library.book('Mort')!)).toEqual(['fantasy', 'funny']);
});

const five = () => home(['Dune', 'Emma', 'Mort', 'Solaris', 'Nemesis'].map((work) => ({ work, status: 'read', rating: 5 })), { memories: [{ id: 'm', text: 'Likes crime stories', at: '2026-12-01T00:00:00Z' }] });

it('hears what they make of it once, in plain words, without what is known', async () => {
  library = five();
  taste.mockResolvedValue({ say: ' Sand. ', remember: ['They like deserts.', 'likes crime stories', 'x'.repeat(300), 4, 'They don’t like long books', 'Prefers a slow start'] });
  const told = (await hear('nell'))!;
  expect(told).toMatchObject({ who: 'nell', say: 'Sand.', remember: [{ text: 'Likes deserts' }, { text: 'Doesn’t like long books' }, { text: 'Prefers a slow start' }] });
  expect(texts()).toEqual(['Likes crime stories']); // nothing yet

  const kept = decide(told, 0, true);
  expect(library.memories.at(-1)).toMatchObject({ text: 'Likes deserts', by: 'nell' });
  decide(decide(kept, 1, false), 0, false);
  expect(texts()).toEqual(['Likes crime stories']);
  expect(round().told!.remember.map((r) => r.kept)).toEqual(['no', 'no', undefined]);

  // Kept, and thrown away on another page: then it can be kept again.
  const again = decide(round().told!, 2, true);
  made({ kind: 'forget', memory: again.remember[2].kept! });
  expect(standing(again).remember[2].kept).toBeUndefined();
  decide(again, 2, true);
  expect(texts()).toEqual(['Likes crime stories', 'Prefers a slow start']);

  await hear('nell');
  expect(taste).toHaveBeenCalledTimes(1);
  made({ kind: 'reading', work: 'Persuasion', status: 'want' });
  await hear('nell');
  expect(taste).toHaveBeenCalledTimes(2);
});

it('doesn’t ask about a handful of marks, and takes no nonsense for an answer', async () => {
  answer(card('Emma'), 'loved');
  expect(await hear('nell')).toBeUndefined();
  expect(taste).not.toHaveBeenCalled();
  library = five();
  taste.mockResolvedValue({ remember: ['Likes deserts'] });
  expect(await hear('nell')).toBeUndefined();
});

it('writes a fact without "they"', () => {
  expect(['They enjoy the sea.', '- They have no patience', 'Likes ghosts', 'You prefer Austen', 'They do not care for war'].map(plainly)).toEqual(['Enjoys the sea', 'Has no patience', 'Likes ghosts', 'Prefers Austen', 'Does not care for war']);
});

it('invites until the round was done, put away, or needless', () => {
  expect(mayInvite(library)).toBe('new');
  answer(card('Emma'), 'read');
  save({ begun: true });
  expect(mayInvite(library)).toBe('begun');
  save({ away: true });
  expect(mayInvite(library)).toBeUndefined();
  save({ away: false, done: true });
  expect(mayInvite(library)).toBeUndefined();
});
