import { beforeEach, expect, it, vi } from 'vitest';
import { apply } from '../data/changes';
import { Library } from '../data/library';
import type { Change, Reading, Snapshot, Work } from '../data/types';

let library: Library;
let ops = 0;
vi.mock('../data/store', () => ({
  library: () => library,
  change: async (what: Change) => void (library = new Library(apply(library.data, { ...what, id: `op${ops++}`, at: '2026-12-24T19:00:00Z' }))),
}));
vi.mock('../api', () => ({ api: {} }));
const { keep } = await import('./keep');
const { personaOf } = await import('./persona');
const { another, candidates, chips, choose, goesOn, isDue, later, leaningIn, offers, plainly, putAway, putBack, stay, take, takenOf, tell } = await import('./whatnext');

const club = ['vimes', 'granny', 'poirot', 'nemo'].map(personaOf);
const say = (...who: string[]) => who.map((key) => ({ who: key, text: `${key} says so.` }));
/** Twelve novels, each by somebody else, and what a test is about. */
const PLAIN: Work[] = Array.from({ length: 12 }, (_, n) => ({ id: `n${n}`, title: `Novel ${n}`, authors: [`a${n}`], about: `It is about ${n}.`, kinds: n < 5 ? ['crime'] : ['modern'], pages: 100 + 20 * n, says: say(club[n % 4].key) }));
const home = (works: Work[] = PLAIN, more: Partial<Record<keyof Snapshot, unknown>> = {}) =>
  new Library({
    me: 'me', people: [], rooms: [], units: [], items: [], wishlist: [], series: [], states: [], memories: [],
    authors: [...new Set(works.flatMap((w) => w.authors ?? []))].map((id) => ({ id, name: `Writer ${id}` })),
    works,
    copies: works.map(({ id }) => ({ id: `c-${id}`, work: id, status: 'on_shelf' })),
    ...more,
  } as unknown as Snapshot);
const state = (work: string, more: Partial<Reading>) => ({ user: 'me', work, ...more });
const three = (room = club) => {
  const { three, kept } = offers(library, room)!;
  stay(kept);
  return three;
};
const titles = (room = club) => three(room).map((o) => o.book.work.id);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T19:00:00') });
  keep.set('next', undefined);
  library = home();
});

/** Weeks go by with a book, and Home is looked at now and then. */
const read = (work: string) => {
  tell(library, work, 'reading');
  goesOn(library);
  vi.setSystemTime(new Date('2027-01-20T19:00:00'));
  tell(library, work, 'read');
};

it('holds out three books by three librarians, and they stay, whatever day it is', () => {
  const first = three();
  expect(first).toHaveLength(3);
  expect(new Set(first.map((o) => o.who)).size).toBe(3);
  first.forEach((o) => expect(o.text).toBe(`${o.who} says so.`));

  library = home([...PLAIN, { id: 'new', title: 'Just added', says: say('vimes') }]);
  vi.setSystemTime(new Date('2027-01-03T09:00:00'));
  expect(titles()).toEqual(first.map((o) => o.book.work.id));
});

it('the books stay when others look after the library: one of them says something', () => {
  library = home(PLAIN.map((w) => ({ ...w, says: say('vimes', 'jo') })));
  const first = titles([personaOf('vimes')]);
  const after = three([personaOf('jo')]);
  expect(after.map((o) => o.book.work.id)).toEqual(first);
  expect(after.map((o) => o.who)).toEqual(['jo', 'jo', 'jo']);
});

it('begins with what they want to read, also when they say so later', () => {
  library = home(PLAIN, { states: [state('n7', { status: 'want' })] });
  const [first, b, c] = titles();
  expect(first).toBe('n7');
  tell(library, c === 'n3' ? 'n4' : 'n3', 'want');
  expect(titles()).toEqual(['n7', c === 'n3' ? 'n4' : 'n3', b]);
});

it('goes through what they want to read first, and then through the rest', () => {
  const wanted = ['n1', 'n3', 'n5', 'n8'];
  library = home(PLAIN, { states: wanted.map((id) => state(id, { status: 'want' })) });
  const seen = titles();
  another(seen[0]);
  seen.push(titles()[0]);
  expect(seen.sort()).toEqual(wanted);
  another(titles()[0]);
  expect(wanted).not.toContain(titles()[0]);
});

it('a book that was passed over comes back when they say that they want to read it', () => {
  const [first] = titles();
  another(first);
  expect(titles()).not.toContain(first);
  tell(library, first, 'want');
  expect(titles()[0]).toBe(first);
});

it('stands on Home only when they read nothing', () => {
  expect(isDue(library)).toBe(true);
  tell(library, 'n0', 'reading');
  expect(isDue(library)).toBe(false);
  tell(library, 'n0', 'read');
  expect(isDue(library)).toBe(true);
});

it('once a book was read there are three others, and what they want to read has its turn again', () => {
  library = home(PLAIN, { states: [state('n7', { status: 'want' })] });
  const [want, b, c] = titles();
  another(want);
  const instead = titles()[0];
  read('n11' === b || 'n11' === c || 'n11' === instead ? 'n10' : 'n11');
  const after = titles();
  expect(after[0]).toBe('n7');
  expect(after).not.toEqual(expect.arrayContaining([b]));
  expect(after).not.toEqual(expect.arrayContaining([c]));
  expect(titles()).toEqual(after);
});

it('put away it stays away, until they finish a book or stop', () => {
  putAway(true);
  vi.setSystemTime(new Date('2027-01-03T09:00:00'));
  expect(isDue(library)).toBe(false);
  tell(library, 'n0', 'want');
  expect(isDue(library)).toBe(false);
  tell(library, 'n1', 'read');
  expect(isDue(library)).toBe(true);

  putAway(true);
  tell(library, 'n2', 'reading');
  goesOn(library);
  tell(library, 'n2', 'unread');
  expect(isDue(library)).toBe(true);
});

it('is for each person another three', () => {
  const mine = titles();
  keep.set('next', undefined);
  library = home(PLAIN, { me: 'you' });
  expect(titles()).not.toEqual(mine);
});

it('leaves out what is read, refused, looked up in, passed over, away, in other hands, or too early', () => {
  library = home(
    [
      ...['read', 'refused', 'starred', 'busy', 'lent', 'theirs', 'wanted'].map((id) => ({ id, title: id })),
      { id: 'dict', title: 'Concise Dictionary' },
      { id: 'cook', title: 'Soup', kinds: ['food'] },
      { id: 'study', title: 'Study Guide', kinds: ['science'] },
      ...['one', 'two', 'three', 'loose'].map((id) => ({ id, title: id })),
    ],
    {
      states: [state('read', { status: 'read' }), state('refused', { status: 'not_for_me' }), state('starred', { rating: 4 }), state('busy', { status: 'reading' }), state('wanted', { status: 'want' }), state('three', { status: 'want' }), { user: 'you', work: 'theirs', status: 'reading' }],
      copies: ['read', 'refused', 'starred', 'busy', 'lent', 'theirs', 'wanted', 'dict', 'cook', 'study', 'one', 'two', 'three', 'loose'].map((id) => ({ id: `c-${id}`, work: id, status: id === 'lent' ? 'lent' : 'on_shelf' })),
      series: [
        { id: 's', name: 'Three', volumes: ['one', 'two', 'three'].map((id, n) => ({ title: id, work: id, number: n + 1 })) },
        { id: 'l', name: 'Forty', volumes: Array.from({ length: 40 }, (_, n) => ({ title: `v${n}`, number: n + 1, ...(n === 30 && { work: 'loose' }) })) },
      ],
    },
  );
  const ids = () => candidates(library).map((b) => b.work.id).sort();
  expect(ids()).toEqual(['loose', 'one', 'three', 'wanted']); // whatever they want to read, they can
  library = new Library({ ...library.data, states: [state('one', { status: 'read' })] as Reading[] });
  expect(ids()).toContain('two');
  expect(ids()).not.toContain('three');
  expect(plainly(library, library.book('two')!)).toBe('You have read one. This is the next one. There is no description of it yet.');
});

it('a series begins with number one, also when something was written later that comes before it', () => {
  library = home(['zero', 'one', 'two'].map((id) => ({ id, title: id })), { series: [{ id: 's', name: 'S', volumes: ['zero', 'one', 'two'].map((id, number) => ({ title: id, work: id, number })) }] });
  expect(candidates(library).map((b) => b.work.id).sort()).toEqual(['one', 'zero']);
});

it('of a volume with several novels it is the volume, when that is what somebody has a word on', () => {
  const novels = ['north', 'south'].map((id) => ({ id, title: id }));
  const copies = [{ id: 'c', work: 'both', status: 'on_shelf', contents: ['north', 'south'] }];
  library = home([{ id: 'both', title: 'North / South', says: say('vimes') }, ...novels], { copies });
  expect(candidates(library).map((b) => b.work.id)).toEqual(['both']);
  library = home([{ id: 'both', title: 'North / South' }, ...novels], { copies });
  expect(candidates(library).map((b) => b.work.id).sort()).toEqual(['north', 'south']);
});

it('no book comes back soon when there are enough', () => {
  library = home(Array.from({ length: 300 }, (_, n) => ({ id: `b${n}`, title: `Book ${n}`, authors: [`a${n}`], about: 'Something.', ...(n < 100 && { says: say(club[n % 4].key) }) })));
  const seen = titles();
  for (let n = 0; n < 200; n++) {
    another(titles()[n % 3]);
    seen.push(titles()[n % 3]);
  }
  expect(new Set(seen).size).toBe(203);
});

it('another one comes in the place of one, and the others stay', () => {
  const [a, b, c] = titles();
  another(b);
  const after = titles();
  expect([after[0], after[2]]).toEqual([a, c]);
  expect(after[1]).not.toBe(b);
});

it('goes round again when every book was seen, the one put away first in front', () => {
  library = home(PLAIN.slice(0, 5));
  const [a, b, c] = titles();
  another(a);
  const [d] = titles();
  another(d);
  const [e] = titles();
  expect(new Set([a, b, c, d, e]).size).toBe(5);
  another(e);
  expect(titles()).toEqual([a, b, c]);
});

it('a kind has its own three, and only kinds with a choice are offered', () => {
  const mixed = titles();
  expect(chips(candidates(library)).map((k) => k.key)).toEqual(['short', 'crime', 'modern']);
  choose('crime');
  const crime = three();
  crime.forEach((o) => expect(o.book.work.kinds).toEqual(['crime']));
  choose();
  expect(titles()).toEqual(mixed);
});

it('only whoever was chosen has a word; without one there is a plain line and no name', () => {
  library = home([{ id: 'x', title: 'X', authors: ['a'], about: 'A boy finds a map. He sails away.', says: say('jo') }, { id: 'y', title: 'Y', authors: ['a'] }], { states: [state('y', { status: 'read', rating: 5 })] });
  expect(three([personaOf('jo')])[0]).toMatchObject({ who: 'jo', text: 'jo says so.' });
  const [plain] = three();
  expect(plain.who).toBeUndefined();
  expect(plain.text).toBe('You gave Y five stars, and this is by the same writer. A boy finds a map. He sails away.');
});

it('this one is marked as reading, and can be taken back with everything as it was', () => {
  const before = titles();
  take(library, before[1]);
  expect(takenOf(library)?.work.id).toBe(before[1]);
  expect(library.reading(before[1])).toMatchObject({ status: 'reading', begun: '2026-12-24' });
  expect(isDue(library)).toBe(false);
  goesOn(library);
  putBack();
  expect(library.reading(before[1])).toMatchObject({ status: 'unread', begun: undefined });
  expect(takenOf(library)).toBeUndefined();
  expect(titles()).toEqual(before);
});

it('what they can’t get at is for later: another comes, and that can be undone', () => {
  const before = titles();
  take(library, before[1]);
  const undo = later(library, before[1]);
  expect(library.reading(before[1])).toMatchObject({ status: 'want', begun: undefined });
  const after = titles();
  expect([after[0], after[2]]).toEqual([before[0], before[2]]);
  expect(after[1]).not.toBe(before[1]);
  undo();
  expect(takenOf(library)?.work.id).toBe(before[1]);
  expect(library.reading(before[1])).toMatchObject({ status: 'reading', begun: '2026-12-24' });
  putBack();
  expect(titles()).toEqual(before);
});

it('the way to the chosen book is there for that day, or until it is off the shelf', () => {
  const [work] = titles();
  take(library, work);
  const { data } = library;
  library = new Library({ ...data, copies: data.copies.map((c) => (c.work === work ? { ...c, status: 'out' } : c)) });
  expect(takenOf(library)).toBeUndefined();
  library = new Library(data);
  expect(takenOf(library)?.work.id).toBe(work);
  vi.setSystemTime(new Date('2026-12-25T09:00:00'));
  expect(takenOf(library)).toBeUndefined();
});

it.each([
  ['Likes fantasy, crime stories', { fantasy: 1, crime: 1 }],
  ['Doesn’t like horror or science fiction', { horror: -1, space: -1 }],
  ['Loves detectives, but hates poetry', { crime: 1, plays: -1 }],
  ['Likes Writer a3 and short books', { a3: 1, short: 1 }],
  ['Has two cats', {}],
  ['Likes true stories', { lives: 1 }],
])('hears in "%s" what they like', (text, leaning) => {
  expect(Object.fromEntries(leaningIn(text, library))).toEqual(leaning);
});

it('what they don’t like comes last', () => {
  library = home(PLAIN, { memories: [{ id: 'm', text: 'Doesn’t like modern novels', at: '2026-12-01' }] });
  three().forEach((o) => expect(o.book.work.kinds).toEqual(['crime']));
});
