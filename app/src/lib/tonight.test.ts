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
const { another, candidates, chips, choose, evening, leaningIn, mark, offers, pickedOf, plainly, putBack, stay, take } = await import('./tonight');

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
  const { three, kept } = offers(library, room);
  stay(kept);
  return three;
};
const titles = (room = club) => three(room).map((o) => o.book.work.id);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T19:00:00') });
  keep.set('tonight', undefined);
  library = home();
});

it('holds out three books by three librarians, the same all day and others the next days', () => {
  const first = three();
  expect(first).toHaveLength(3);
  expect(new Set(first.map((o) => o.who)).size).toBe(3);
  first.forEach((o) => expect(o.text).toBe(`${o.who} says so.`));

  library = home([...PLAIN, { id: 'new', title: 'Just added', says: say('vimes') }]);
  vi.setSystemTime(new Date('2026-12-25T02:00:00')); // still the same evening
  expect(titles()).toEqual(first.map((o) => o.book.work.id));

  vi.setSystemTime(new Date('2026-12-25T09:00:00'));
  const next = titles();
  expect(next.filter((id) => first.some((o) => o.book.work.id === id))).toEqual([]);
});

it('is for each person another three', () => {
  const mine = titles();
  keep.set('tonight', undefined);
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
      states: [state('read', { status: 'read' }), state('refused', { status: 'not_for_me' }), state('starred', { rating: 4 }), state('busy', { status: 'reading' }), state('wanted', { status: 'want' }), { user: 'you', work: 'theirs', status: 'reading' }],
      copies: ['read', 'refused', 'starred', 'busy', 'lent', 'theirs', 'wanted', 'dict', 'cook', 'study', 'one', 'two', 'three', 'loose'].map((id) => ({ id: `c-${id}`, work: id, status: id === 'lent' ? 'lent' : 'on_shelf' })),
      series: [
        { id: 's', name: 'Three', volumes: ['one', 'two', 'three'].map((id, n) => ({ title: id, work: id, number: n + 1 })) },
        { id: 'l', name: 'Forty', volumes: Array.from({ length: 40 }, (_, n) => ({ title: `v${n}`, number: n + 1, ...(n === 30 && { work: 'loose' }) })) },
      ],
    },
  );
  const ids = () => candidates(library).map((b) => b.work.id).sort();
  expect(ids()).toEqual(['loose', 'one', 'wanted']);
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

it('no book comes back within two weeks when there are enough', () => {
  library = home(Array.from({ length: 60 }, (_, n) => ({ id: `b${n}`, title: `Book ${n}`, authors: [`a${n}`], about: 'Something.', ...(n < 20 && { says: say(club[n % 4].key) }) })));
  const seen = Array.from({ length: 14 }, (_, day) => {
    vi.setSystemTime(new Date(2026, 11, 1 + day, 19));
    return titles();
  }).flat();
  expect(new Set(seen).size).toBe(42);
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

it('this one is marked as reading, can be for later, and can be taken back with everything as it was', async () => {
  const before = titles();
  take(library, before[1]);
  expect(pickedOf(library)?.work.id).toBe(before[1]);
  expect(library.reading(before[1])).toMatchObject({ status: 'reading', begun: '2026-12-24' });
  mark(before[1], 'want');
  expect(library.reading(before[1])).toMatchObject({ status: 'want', begun: undefined });
  mark(before[1], 'reading');
  expect(library.reading(before[1])).toMatchObject({ status: 'reading', begun: '2026-12-24' });
  putBack();
  expect(library.reading(before[1])).toMatchObject({ status: 'unread', begun: undefined });
  expect(pickedOf(library)).toBeUndefined();
  expect(titles()).toEqual(before);
});

it('the next day the book of last night makes way', () => {
  take(library, titles()[0]);
  vi.setSystemTime(new Date('2026-12-25T19:00:00'));
  expect(evening()).toBe('2026-12-25');
  expect(pickedOf(library)).toBeUndefined();
  expect(titles()).toHaveLength(3);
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
