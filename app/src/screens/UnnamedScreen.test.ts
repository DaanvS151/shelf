import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { Library } from '../data/library';
import type { Item, Snapshot } from '../data/types';

// What needs a browser.
vi.mock('../lib/router', () => ({ reducedMotion: () => true, goBack: () => {}, go: () => {}, useRoute: () => ({}), depth: () => 0, cameBack: () => false, address: () => '/' }));
vi.mock('../components/ShelfCamera', () => ({ ShelfCamera: ({ children }: { children: unknown }) => children }));
vi.mock('../data/store', () => ({ change: () => Promise.resolve(), sync: () => Promise.resolve(), useStore: () => ({}) }));
vi.mock('../lib/slips', () => ({ useSlipsOn: () => new Map() }));

const where: Item['where'] = { room: 'Study', unit: 'Bookcase', shelf: '', spot: '', label: '' };
const spine = (id: string, shelf: string, n: number, more: Partial<Item> = {}): Item => ({ id, kind: 'book', shelf, order: n, box: [n * 30, 100, n * 30 + 25, 300], where, ...more });
const home = (items: Item[]) =>
  new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [{ id: 'r', name: 'Study' }],
    units: [
      {
        id: 'u', room: 'r', label: 'A', name: 'black bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280,
        compartments: ['one', 'two'].map((id, n) => ({ id, label: id, name: `shelf ${id}`, polygon: [[0, n * 330], [800, n * 330], [800, n * 330 + 330], [0, n * 330 + 330]] })),
      },
    ],
    authors: [], works: [{ id: 'dune', title: 'Dune', authors: [] }], series: [], copies: [{ id: 'c', work: 'dune', status: 'on_shelf' }], states: [], wishlist: [], items,
  } as Snapshot);
const { default: UnnamedScreen } = await import('./UnnamedScreen');
const shown = (items: Item[]) => renderToStaticMarkup(createElement(UnnamedScreen, { library: home(items) }));

test('every book without a name is there once to be named, with what was read or a suggestion', () => {
  const html = shown([
    spine('named', 'one', 0, { copy: 'c' }), spine('blank', 'one', 1), spine('read', 'one', 2, { label: 'EMMA' }),
    spine('asked', 'two', 0, { question: { candidate: { title: 'Kim', raw: {} } } }),
  ]);
  expect(html.match(/aria-label="Name book/g)).toHaveLength(3);
  expect(html).toContain('<b>3</b> of your 4 books have no name yet');
  expect(html).toContain('Name book 2: EMMA');
  expect(html).toContain('Yes, 1 is Kim');
  expect(html).toContain('Nothing to read');
  expect(html.match(/is not a book"/g)).toHaveLength(3);
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(3); // the bright ones on the shelf
});

test('when all have a name it says so', () => {
  expect(shown([spine('named', 'one', 0, { copy: 'c' })])).toContain('Every book has a name');
});
