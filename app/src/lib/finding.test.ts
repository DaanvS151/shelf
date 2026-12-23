import { describe, expect, it, vi } from 'vitest';
import type { Verdict } from '../api';
import { Library } from '../data/library';
import type { Compartment, Copy, Id, Item, Point, Snapshot, Unit } from '../data/types';
import { hunt, whereToLook } from './finding';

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
/** What the reader saw, side by side in the photo; a title we don't have is new. */
const photo = (...titles: string[]): Verdict[] =>
  titles.map((title, n) => {
    const ours = Object.values(ON).flat().includes(title);
    return { title, authors: [], confidence: 1, verdict: ours ? 'have' : 'new', work: ours ? title : undefined, copies: ours ? [`c-${title}`] : undefined, box: [100 + n * 60, 100, 150 + n * 60, 900] };
  });
const plain = (text?: string) => text?.replaceAll('’', "'");

describe('looking for a book with the camera', () => {
  it('points at it, and says what it stands between', () => {
    expect(hunt(home(), 'Emma', photo('Dune', 'Emma', 'Stoner'))).toMatchObject({ head: 'There it is', line: 'Between Dune and Stoner', target: [1] });
    expect(hunt(home(), 'Dune', photo('Dune', 'Emma')).line).toBe('Beside Emma');
    expect(hunt(home(), 'Dune', photo('Dune')).line).toBeUndefined();
  });

  it('in a stack it is what lies above and below', () => {
    const stack = photo('Dune', 'Emma', 'Stoner').map((v, n): Verdict => ({ ...v, box: [100, 100 + n * 60, 900, 150 + n * 60] }));
    expect(hunt(home(), 'Emma', stack).line).toBe('Between Dune and Stoner');
  });

  it('on the right shelf it points at the books beside it when the spine could not be read', () => {
    const answer = hunt(home(), 'Emma', photo('Dune', 'Stoner'));
    expect(plain(answer.head)).toBe("This is the right shelf, but I don't see it");
    expect(answer).toMatchObject({ line: 'It should stand between Dune and Stoner', near: [0, 1] });
  });

  it('on another shelf of that bookcase it tells which way to go', () => {
    expect(hunt(home(), 'Ulysses', photo('Dune', 'Emma')).head).toBe('Two shelves down');
    expect(hunt(home(), 'Dune', photo('Ulysses')).head).toBe('Two shelves up');
    expect(hunt(home(), 'Mort', photo('Dune')).head).toBe('Same height, to the right');
    expect(hunt(home(), 'Beloved', photo('Mort'))).toMatchObject({ head: 'One shelf down, to the left', way: [-1, 1] });
  });

  it('with a whole bookcase in the photo it says where to come closer', () => {
    const found = hunt(home(), 'Solaris', photo('Dune', 'Emma', 'Mort', 'Beloved'));
    expect(found.head).toBe('Come closer');
    expect(found.way).toBeUndefined();
    expect(plain(found.line)).toBe('I see more than one shelf. Go to the Study · shelf A5');
  });

  it('at another bookcase it names the right one', () => {
    expect(hunt(home(), 'Dune', photo('Lolita', 'Persuasion'))).toMatchObject({ head: 'Another bookcase', line: 'This is the Loft. Go to the Study · shelf A1' });
  });

  it('when nothing in the photo is known it says so, and where the book should be', () => {
    const answer = hunt(home(), 'Dune', photo('Something new'));
    expect(plain(answer.head)).toBe("I can't tell which shelf this is");
    expect(answer.line).toBe('It should be in the Study · shelf A1');
  });

  it('a photo that could not be read is no proof that the book is not there', () => {
    const answer = hunt(home(), 'Dune', []);
    expect(plain(answer.head)).toBe("I couldn't read this photo");
    expect(answer.line).toBe('Hold the phone closer and keep it still. It should be in the Study · shelf A1');
    expect(plain(answer.say)).not.toContain("don't see");
  });

  it('counts shelves instead of guessing from their height', () => {
    // The second one is twice as high as the others, and the fourth is in halves.
    const row = (id: string, x: number, y: number, w: number, h: number): Compartment => ({ id, label: id, name: `shelf ${id}`, polygon: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] });
    const shelves = [row('A1', 0, 0, 780, 300), row('A2', 0, 325, 780, 600), row('A3', 0, 950, 380, 300), row('A4', 400, 950, 380, 300), row('A5', 0, 1275, 780, 300)];
    const library = home(undefined, shelves);
    expect(hunt(library, 'Ulysses', photo('Dune')).head).toBe('Three shelves down');
    expect(hunt(library, 'Ulysses', photo('Mort')).head).toBe('Two shelves down');
    expect(hunt(library, 'Mort', photo('Beloved')).head).toBe('One shelf up');
    expect(hunt(library, 'Dune', photo('Ulysses')).head).toBe('Three shelves up');
  });

  it('says the number in a high bookcase too', () => {
    const shelves = Array.from({ length: 9 }, (_, n): Compartment => ({ id: ['A1', 'A2', 'A3'][n] ?? (n === 8 ? 'A5' : `x${n}`), label: '', name: `shelf ${n}`, polygon: box(0, n * 325) }));
    expect(hunt(home(undefined, shelves), 'Ulysses', photo('Dune')).head).toBe('Eight shelves down');
  });

  it('is of use for a book that went missing too', () => {
    const lost = home((c) => (c.work === 'Emma' ? { ...c, status: 'missing' } : c));
    expect(hunt(lost, 'Emma', photo('Dune', 'Emma')).head).toBe('There it is');
    expect(plain(hunt(lost, 'Nothing', photo('Dune')).head)).toBe("I don't see it here");
  });

  it('finds a book inside the volume it is part of, and says so', () => {
    const library = and(home(), 'c-Trio', 'A1', { work: 'Trio', contents: ['Trio', 'Middle'] }, 'A Trio of Novels');
    const inside = new Library({ ...library.data, works: [...library.data.works, { id: 'Middle', title: 'The Middle One' }] });
    const trio: Verdict = { title: 'A Trio of Novels', authors: [], confidence: 1, verdict: 'have', work: 'Trio', copies: ['c-Trio'], box: [400, 100, 450, 900] };
    expect(whereToLook(inside, 'Middle').line).toBe('It is inside A Trio of Novels, which should be in the Study · shelf A1');
    expect(hunt(inside, 'Middle', [...photo('Dune', 'Emma'), trio])).toMatchObject({ head: 'There it is', line: 'Inside A Trio of Novels', target: [2], copies: [{ id: 'c-Trio' }] });
    expect(hunt(inside, 'Middle', photo('Dune', 'Emma')).line).toBe('A Trio of Novels should stand beside Stoner');
    expect(hunt(inside, 'Middle', photo('Ulysses')).line).toBe('A Trio of Novels is in the Study · shelf A1');
  });
});

describe('looking for a book with two copies', () => {
  const two = (change?: (copy: Copy) => Copy) => and(home(change), 'c2', 'A5', { work: 'Emma' });
  /** The reader only knows the title, so both copies are in what it says. */
  const seen = (...titles: string[]) => photo(...titles).map((v) => (v.work === 'Emma' ? { ...v, copies: ['c-Emma', 'c2'] } : v));
  const ids = (copies?: Copy[]) => copies?.map((c) => c.id);

  it('a photo of the shelf where one stands is the right shelf', () => {
    expect(plain(hunt(two(), 'Emma', seen('Ulysses', 'Solaris')).head)).toBe("This is the right shelf, but I don't see it");
    expect(plain(hunt(two(), 'Emma', seen('Dune', 'Stoner')).head)).toBe("This is the right shelf, but I don't see it");
    expect(hunt(two(), 'Emma', seen('Beloved'), 'c2').head).toBe('One shelf down');
  });

  it('it starts from the copy somebody came from', () => {
    expect(whereToLook(two(), 'Emma', 'c2').item?.shelf).toBe('A5');
    expect(whereToLook(two(), 'Emma', 'c-Emma').item?.shelf).toBe('A1');
  });

  it('it is the copy of this shelf that was found, whichever was asked for', () => {
    expect(ids(hunt(two(), 'Emma', seen('Ulysses', 'Emma', 'Solaris'), 'c-Emma').copies)).toEqual(['c2']);
    expect(ids(hunt(two(), 'Emma', seen('Dune', 'Emma'), 'c2').copies)).toEqual(['c-Emma']);
    // Nothing tells which one it is; a person can.
    expect(ids(hunt(two(), 'Emma', seen('Emma')).copies)).toEqual(['c-Emma', 'c2']);
  });

  it('a copy that got lost is only back when none that belongs there explains it', () => {
    const lost = two((c) => (c.id === 'c-Emma' ? { ...c, status: 'missing' } : c));
    expect(ids(hunt(lost, 'Emma', seen('Ulysses', 'Emma', 'Solaris'), 'c-Emma').copies)).toEqual(['c2']);
    expect(ids(hunt(lost, 'Emma', seen('Dune', 'Emma', 'Stoner'), 'c-Emma').copies)).toEqual(['c-Emma']);
    expect(plain(hunt(lost, 'Emma', seen('Ulysses', 'Solaris'), 'c-Emma').head)).toBe('Two shelves up');
    const twins = and(home((c) => (c.id === 'c-Emma' ? { ...c, status: 'missing' } : c)), 'c2', 'A1', { work: 'Emma' });
    expect(ids(hunt(twins, 'Emma', seen('Dune', 'Emma', 'Stoner'), 'c-Emma').copies)).toEqual(['c2']);
  });

  it('is not said to stand beside itself', () => {
    expect(hunt(two(), 'Emma', seen('Dune', 'Emma', 'Emma', 'Stoner')).line).toBe('Between Dune and Stoner');
  });
});
