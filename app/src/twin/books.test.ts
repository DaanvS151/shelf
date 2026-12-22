import { Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Pose, Solid, Space } from './arrange';
import { Books, sheetFor } from './books';
import { lightFor } from './exposure';

describe('a finger on a book', () => {
  const shelf: Space = { shelf: 's', left: 0, right: 1, floor: 0, tallest: 0.3, roof: () => 0.3 };
  const book = (id: string, size: Solid['size']) => ({ id, size }) as Solid;
  const upright: Pose = { x: 0.2, y: 0.1, z: -0.02, roll: 0, yaw: 0 };
  const lying: Pose = { x: 0.6, y: 0.03, z: -0.02, roll: Math.PI / 2, yaw: 0 };
  const books = {
    solids: [book('upright', [0.03, 0.2, 0.14]), book('lying', [0.06, 0.24, 0.16])],
    poses: new Map([['upright', upright], ['lying', lying]]),
  };
  /** From where you stand, through this point at the front of the shelf. */
  const under = (x: number, y: number, eye = new Vector3(x, 0.6, 1)) =>
    Books.prototype.under.call(books, new Ray(eye, new Vector3(x, y, 0).sub(eye).normalize()), shelf)?.id;

  it('finds a spine, and nothing beside it', () => {
    expect(under(0.2, 0.12)).toBe('upright');
    expect(under(0.3, 0.12)).toBeUndefined();
  });

  it('finds a book by its top, which is seen from above on a low shelf', () => {
    expect(under(0.6, 0.03)).toBe('lying');
    expect(under(0.6, 0.1)).toBe('lying'); // above its spine, on the cover you look down on
    expect(under(0.6, 0.25)).toBeUndefined();
  });

  it('takes the book you see where a pile is drawn thinner than it was measured', () => {
    // Both were measured 40 mm thick, but lie in 50 mm together; the lower one stands a little further forward.
    const pile = { solids: [book('upper', [0.04, 0.24, 0.16]), book('lower', [0.04, 0.24, 0.16])] };
    const poses = new Map<string, Pose>([['upper', { ...lying, y: 0.0375, thick: 0.025 }], ['lower', { ...lying, y: 0.0125, z: -0.01, thick: 0.025 }]]);
    for (const [y, id] of [[0.03, 'upper'], [0.02, 'lower']] as const) {
      const ray = new Ray(new Vector3(0.6, y, 1), new Vector3(0, 0, -1));
      expect(Books.prototype.under.call({ ...pile, poses }, ray, shelf)?.id).toBe(id);
      expect(Books.prototype.at.call({ ...pile, poses }, 0.6, y, 0.01)?.id).toBe(id);
    }
  });

  it('leaves out a book in your hand and books on another shelf', () => {
    const ray = new Ray(new Vector3(0.2, 0.12, 1), new Vector3(0, 0, -1));
    expect(Books.prototype.under.call({ ...books, away: 'upright' }, ray, shelf)).toBeUndefined();
    expect(Books.prototype.under.call(books, ray, { ...shelf, floor: 0.4, tallest: 0.7 })).toBeUndefined();
  });
});

describe('spines set in type', () => {
  it.each([1, 63, 64, 250, 554, 1500])('has a place on its sheet for each of %i books', (count) => {
    const { side, w, h, across } = sheetFor(count);
    expect(across * w).toBeLessThanOrEqual(side);
    expect(Math.ceil(count / across) * h).toBeLessThanOrEqual(side);
    expect(side).toBeLessThanOrEqual(2048); // sixteen megabytes on a phone is enough
  });
});

describe('the light of the photo, taken out', () => {
  const shelf = (bright: number) => Array.from({ length: 100 }, (_, n) => (bright * n) / 90);

  it('makes a shelf from a dark corner about as light as one in good light', () => {
    const [good, dark] = [0.4, 0.03].map((bright) => bright * lightFor(shelf(bright)));
    expect(dark).toBeGreaterThan(0.15);
    expect(good / dark).toBeLessThan(2.5);
  });

  it('leaves a well-lit shelf nearly as it is, and never blows up noise', () => {
    expect(lightFor(shelf(0.32))).toBeCloseTo(1, 1);
    expect(lightFor(shelf(0.0005))).toBeLessThanOrEqual(8);
    expect(lightFor([])).toBe(1);
  });
});
