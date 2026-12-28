import { expect, it, vi } from 'vitest';
import { Library } from '../data/library';
import type { Copy, Reading, Work } from '../data/types';

// What needs a browser.
vi.mock('../lib/router', () => ({ cameBack: () => false }));
vi.mock('./BrowseScreens', () => ({ BookLists: () => null }));
const { filtered, filtersFor, frontsOf, genresOf } = await import('./GenresScreen');

const home = (works: Partial<Work>[], more: { states?: Reading[]; died?: string } = {}) =>
  new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [], units: [], series: [], items: [], wishlist: [],
    authors: [...new Set(works.flatMap((w) => w.authors ?? []))].map((id) => ({ id, name: id, died: more.died })),
    works: works.map((w, n) => ({ id: `w${n}`, title: `Book ${n}`, ...w })),
    copies: works.map((_, n): Copy => ({ id: `c${n}`, work: `w${n}`, status: 'on_shelf' }) as Copy),
    states: more.states ?? [],
  });
const many = (n: number, work: (n: number) => Partial<Work>) => Array.from({ length: n }, (_, i) => work(i));

it('leaves out a genre with one book, unless there are few of any', () => {
  const four = ['fantasy', 'space', 'crime', 'love'].flatMap((kind) => many(3, () => ({ kinds: [kind] })));
  expect(genresOf(home([...four, { kinds: ['horror'] }])).map((g) => g.kind.key)).toEqual(['fantasy', 'space', 'crime', 'love']);
  expect(genresOf(home([{ kinds: ['horror'] }, { kinds: ['crime'] }])).map((g) => g.kind.key)).toEqual(['crime', 'horror']);
  expect(genresOf(home([]))).toEqual([]);
});

it('puts a cover on one card only, and lets the genre with few covers choose first', () => {
  const works = [...many(6, (n) => ({ kinds: ['fantasy'], cover: `f${n}`, authors: [`a${n}`] })), ...many(3, (n) => ({ kinds: ['fantasy', 'horror'], cover: `h${n}`, authors: [`b${n}`] })), { kinds: ['fantasy'] }];
  const fronts = frontsOf(genresOf(home(works)));
  expect(fronts.get('horror')!.map((b) => b.work.cover).sort()).toEqual(['h0', 'h1', 'h2']);
  expect(fronts.get('fantasy')).toHaveLength(3);
  expect(new Set([...fronts.values()].flat().map((b) => b.work.cover)).size).toBe(6);
});

it('takes three writers rather than one, and one when there is no other', () => {
  const by = (writer: string, known: number) => ({ kinds: ['crime'], authors: [writer], known });
  const works = [by('x', 9), by('x', 8), by('x', 7), by('y', 2), by('z', 1)].map((w, n) => ({ ...w, cover: `${n}` }));
  expect(frontsOf(genresOf(home(works))).get('crime')!.map((b) => b.authors[0].name)).toEqual(['x', 'y', 'z']);
  expect(frontsOf(genresOf(home(works.slice(0, 3)))).get('crime')).toHaveLength(3);
});

it('offers only filters that leave a few and take some away', () => {
  const works = [...many(3, () => ({ pages: 150, year: 2005 })), ...many(3, () => ({ pages: 400, year: 1890 }))];
  const { owned } = home(works);
  expect(filtersFor([...owned])).toEqual(['short', 'old', 'new']);
  expect(filtered([...owned], ['short', 'new'])).toHaveLength(3);
  expect(filtered([...owned], ['short', 'old'])).toEqual([]);
  const read = home(works, { states: [{ user: 'me', work: 'w0', status: 'read' }] });
  expect(filtersFor([...read.owned])).toContain('unread');
  expect(filtersFor([...home(many(5, () => ({}))).owned])).toEqual([]);
});

it('knows an old book by who wrote it, when its year is that of a later printing', () => {
  const { owned } = home(many(3, () => ({ year: 2003, authors: ['Austen'] })), { died: '18 July 1817' });
  expect(filtered([...owned], ['old'])).toHaveLength(3);
  expect(filtered([...owned], ['new'])).toEqual([]);
});
