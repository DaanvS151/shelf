import { describe, expect, it, vi } from 'vitest';
import type { Verdict } from '../api';
import { Library } from '../data/library';
import type { Copy, Item, Point, Snapshot, Unit } from '../data/types';
import { hunt } from './finding';

// The pieces that write a place also draw links; nobody taps one here.
vi.mock('./router', () => ({ go: () => {}, goBack: () => {}, carriedAs: () => 'spine', reducedMotion: () => true }));

const box = (x: number, y: number): Point[] => [[x, y], [x + 780, y], [x + 780, y + 300], [x, y + 300]];
/** Two columns of three shelves in the study, and a bookcase with one shelf in the loft. */
const unit = (id: string, room: string, shelves: string[]): Unit => ({
  id, room, label: id, name: `${id} bookcase`, kind: 'bookcase', width: 1600, height: 1000, depth: 280,
  compartments: shelves.map((s, n) => ({ id: s, label: s, name: `shelf ${s}`, polygon: box((n % 2) * 800, Math.floor(n / 2) * 325) })),
});
const ON = { A1: ['Dune', 'Emma', 'Stoner'], A2: ['Mort'], A3: ['Beloved'], A5: ['Ulysses', 'Solaris'], B1: ['Lolita', 'Persuasion'] };

function home(change: (copy: Copy) => Copy = (c) => c) {
  const books = Object.entries(ON).flatMap(([shelf, titles]) => titles.map((title, order) => ({ shelf, title, order })));
  return new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [],
    rooms: [{ id: 'study', name: 'Study' }, { id: 'loft', name: 'Loft' }],
    units: [unit('Black', 'study', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']), unit('White', 'loft', ['B1'])],
    authors: [], works: books.map((b) => ({ id: b.title, title: b.title })),
    copies: books.map((b) => change({ id: `c-${b.title}`, work: b.title, status: 'on_shelf' })),
    items: books.map((b): Item => ({ id: `i-${b.title}`, copy: `c-${b.title}`, kind: 'book', shelf: b.shelf, order: b.order, where: { room: b.shelf === 'B1' ? 'Loft' : 'Study', unit: '', shelf: `shelf ${b.shelf}`, spot: '', label: b.shelf } })),
    series: [], states: [], wishlist: [],
  } satisfies Snapshot);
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
    expect(plain(answer.head)).toBe("The right shelf, but I don't see it");
    expect(answer).toMatchObject({ line: 'It should stand between Dune and Stoner', near: [0, 1] });
  });

  it('on another shelf of that bookcase it tells which way to go', () => {
    expect(hunt(home(), 'Ulysses', photo('Dune', 'Emma')).head).toBe('Two shelves down');
    expect(hunt(home(), 'Dune', photo('Ulysses')).head).toBe('Two shelves up');
    expect(hunt(home(), 'Mort', photo('Dune')).head).toBe('Same height, to the right');
    expect(hunt(home(), 'Beloved', photo('Mort'))).toMatchObject({ head: 'One shelf down, to the left', way: [-1, 1] });
  });

  it('at another bookcase it names the right one', () => {
    expect(hunt(home(), 'Dune', photo('Lolita', 'Persuasion'))).toMatchObject({ head: 'Another bookcase', line: 'This is the Loft. Go to the Study · shelf A1' });
  });

  it('when nothing in the photo is known it says where the book should be', () => {
    expect(hunt(home(), 'Dune', photo('Something new'))).toMatchObject({ head: 'Not in this photo', line: 'It should be in the Study · shelf A1' });
    expect(hunt(home(), 'Dune', [])).toMatchObject({ head: 'Not in this photo' });
  });

  it('is of use for a book that went missing too', () => {
    const lost = home((c) => (c.work === 'Emma' ? { ...c, status: 'missing' } : c));
    expect(hunt(lost, 'Emma', photo('Dune', 'Emma')).head).toBe('There it is');
    expect(hunt(lost, 'Nothing', photo('Dune')).head).toBe('Not in this photo');
  });
});
