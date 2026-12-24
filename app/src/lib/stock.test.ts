import { expect, it, vi } from 'vitest';
import { Library } from '../data/library';
import type { Series, Snapshot } from '../data/types';
import { stockLine } from './stock';

// The pieces that write a place also draw links; nobody taps one here.
vi.mock('./router', () => ({ go: () => {}, goBack: () => {}, carriedAs: () => 'spine', reducedMotion: () => true }));

/** A series of which we have the first few. */
const line = (have: number, all: number) => {
  const titles = Array.from({ length: all }, (_, n) => `Volume ${n + 1}`);
  const series: Series = { id: 's', name: 'S', volumes: titles.map((title, n) => ({ title, number: n + 1, work: n < have ? title : undefined })) };
  const library = new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], states: [], wishlist: [], authors: [], items: [], series: [series],
    works: titles.slice(0, have).map((title) => ({ id: title, title })), copies: titles.slice(0, have).map((title) => ({ id: title, work: title, status: 'on_shelf' })),
  } as unknown as Snapshot);
  return stockLine(library, series);
};

it('says what we have of a series as somebody would', () => {
  expect(line(2, 2)).toBe('You have both.');
  expect(line(7, 7)).toBe('You have all 7.');
  expect(line(2, 4)).toBe('You have numbers 1 and 2. Look for 3 and 4.');
});
