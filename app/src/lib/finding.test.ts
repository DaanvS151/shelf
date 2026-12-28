import { describe, expect, it, vi } from 'vitest';
import { Library } from '../data/library';
import type { Compartment, Copy, Id, Item, Point, Snapshot, Unit } from '../data/types';
import { neighbours, whereToLook } from './finding';

// The pieces that write a place also draw links; nobody taps one here.
vi.mock('./router', () => ({ go: () => {}, goBack: () => {}, carriedAs: () => 'spine', reducedMotion: () => true }));

const box = (x: number, y: number): Point[] => [[x, y], [x + 780, y], [x + 780, y + 300], [x, y + 300]];
/** Two columns of three shelves in the study, and a bookcase with one shelf in the loft. */
const unit = (id: string, room: string, shelves: string[]): Unit => ({
  id, room, label: id, name: `${id} bookcase`, kind: 'bookcase', width: 1600, height: 1000, depth: 280,
  compartments: shelves.map((s, n) => ({ id: s, label: s, name: `shelf ${s}`, polygon: box((n % 2) * 800, Math.floor(n / 2) * 325) })),
});
const ON = { A1: ['Dune', 'Emma', 'Stoner'], A2: ['Mort'], A3: ['Beloved'], A5: ['Ulysses', 'Solaris'], B1: ['Lolita', 'Persuasion'] };

function home(change: (copy: Copy) => Copy = (c) => c, shelves?: Compartment[]) {
  const books = Object.entries(ON).flatMap(([shelf, titles]) => titles.map((title, order) => ({ shelf, title, order })));
  return new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [],
    rooms: [{ id: 'study', name: 'Study' }, { id: 'loft', name: 'Loft' }],
    units: [{ ...unit('Black', 'study', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']), ...(shelves && { compartments: shelves }) }, unit('White', 'loft', ['B1'])],
    authors: [], works: books.map((b) => ({ id: b.title, title: b.title })),
    copies: books.map((b) => change({ id: `c-${b.title}`, work: b.title, status: 'on_shelf' })),
    items: books.map((b): Item => ({ id: `i-${b.title}`, copy: `c-${b.title}`, kind: 'book', shelf: b.shelf, order: b.order, where: { room: b.shelf === 'B1' ? 'Loft' : 'Study', unit: '', shelf: `shelf ${b.shelf}`, spot: '', label: b.shelf } })),
    series: [], states: [], wishlist: [],
  } satisfies Snapshot);
}
/** A second copy of a book, or a volume with several works in it. */
function and(library: Library, id: string, shelf: string, more: Partial<Copy> & { work: Id }, title?: string) {
  const { data } = library;
  const where = { ...data.items.find((i) => i.shelf === shelf)!.where };
  return new Library({
    ...data,
    works: title ? [...data.works, { id: more.work, title }] : data.works,
    copies: [...data.copies, { id, status: 'on_shelf', ...more }],
    items: [...data.items, { id: `i-${id}`, copy: id, kind: 'book', shelf, order: 9, where }],
  });
}

describe('where a book should be', () => {
  it('is with the volume it is part of', () => {
    const inside = and(home(), 'trio', 'A1', { work: 'Trio', contains: ['Middle'] } as Partial<Copy> & { work: Id }, 'A Trio of Novels');
    expect(whereToLook(inside, 'Trio').line).toBe('It should be in the Study · shelf A1');
  });

  it('is where the copy stands that somebody came from', () => {
    const two = and(home(), 'c2', 'A5', { work: 'Emma' });
    expect(whereToLook(two, 'Emma', 'c2').item?.shelf).toBe('A5');
    expect(whereToLook(two, 'Emma', 'c-Emma').item?.shelf).toBe('A1');
  });

  it('is between what stands on either side', () => {
    expect(neighbours(home(), home().items.get('i-Emma')!).map((b) => b.title)).toEqual(['Dune', 'Stoner']);
    expect(neighbours(home(), home().items.get('i-Dune')!).map((b) => b.title)).toEqual(['Emma']);
  });
});
