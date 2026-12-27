import { describe, expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Item, Snapshot, Unit } from '../data/types';
import { asItIs, inOrder, lastName, lch, shelfAt, solidsOf, sorted, spacesOf, withoutSolids, type Order, type Pose, type Solid } from './arrange';
import { ornamentsOf } from './decor';

const square = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

const unit: Unit = {
  id: 'u',
  room: 'r',
  label: 'A',
  name: 'Case',
  kind: 'bookcase',
  width: 1000,
  height: 1000,
  depth: 280,
  compartments: [
    { id: 'low', label: '3', name: '', polygon: square(20, 670, 980, 980) },
    { id: 'slope', label: '1', name: '', polygon: [[20, 20], [500, 320], [20, 320]] },
    { id: 'right', label: '2b', name: '', polygon: square(510, 345, 980, 650) },
    { id: 'left', label: '2a', name: '', polygon: square(20, 345, 490, 650) },
  ],
};

function library(items: Partial<Item>[], works: Partial<Snapshot['works'][number]>[] = []): Library {
  const authors = [...new Set(works.flatMap((w) => w.authors ?? []))].map((name) => ({ id: name, name }));
  return new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [],
    rooms: [{ id: 'r', name: 'Room' }], units: [unit], authors, series: [], states: [], wishlist: [],
    works: works as Snapshot['works'],
    copies: works.map((w) => ({ id: `c-${w.id}`, work: w.id!, status: 'on_shelf' })),
    items: items.map((i, n) => ({ id: `i${n}`, kind: 'book', shelf: 'low', where: {} as Item['where'], ...i })),
  });
}

/** The outline of what you see of a book, on the plane of the shelves. */
function seen(s: Solid, p: Pose): [number, number, number, number] {
  const [t, h, d] = s.size;
  if (p.yaw) return [p.x, p.y - h / 2, p.x + d, p.y + h / 2];
  const [w, tall] = Math.abs(p.roll) > 1 ? [h, t] : [t, h];
  return [p.x - w / 2, p.y - tall / 2, p.x + w / 2, p.y + tall / 2];
}

describe('as it is', () => {
  it('puts each book where the photo showed it', () => {
    const lib = library([
      { box: [30, 780, 60, 980] },
      { box: [100, 940, 300, 980], flat: true },
      { box: [400, 770, 480, 980], lean: 15 },
      { box: [600, 740, 790, 980], front: true },
    ]);
    const solids = solidsOf(lib, unit);
    const { poses } = asItIs(solids, unit);
    const [a, b, c, d] = solids.map((s) => ({ s, p: poses.get(s.id)! }));
    expect(seen(a.s, a.p).map((v) => Math.round(v * 1000))).toEqual([30, 20, 60, 220]);
    expect(seen(b.s, b.p).map((v) => Math.round(v * 1000))).toEqual([100, 20, 300, 60]);
    expect(c.p.roll).toBeCloseTo((-15 * Math.PI) / 180);
    expect(d.s.faceOut).toBe(true);
    expect(seen(d.s, d.p).map((v) => Math.round(v * 1000))).toEqual([600, 20, 790, 260]);
  });

  it('lets a book slant the way it does, also past 45 degrees and when it lies propped up', () => {
    const lib = library([
      { box: [100, 740, 300, 980], lean: 50, size: [30, 230] },
      { box: [400, 800, 600, 980], flat: true, lean: -30, size: [28, 210] },
      { box: [650, 940, 850, 985], flat: true, lean: 4, size: [30, 200] }, // the photo was a little askew
    ]);
    const solids = solidsOf(lib, unit);
    const { poses } = asItIs(solids, unit);
    const degrees = solids.map((s) => Math.round((poses.get(s.id)!.roll * 180) / Math.PI));
    expect(degrees).toEqual([-50, 120, 90]);
    expect(solids.map((s) => s.size.slice(0, 2).map((m) => Math.round(m * 1000)))).toEqual([[30, 230], [28, 210], [30, 200]]);
  });

  it('parts lying books whose measured boxes overlap', () => {
    const lib = library([
      { box: [100, 940, 300, 980], flat: true },
      { box: [100, 910, 300, 960], flat: true },
      { box: [340, 940, 480, 980], flat: true },
    ]);
    const { poses } = asItIs(solidsOf(lib, unit), unit);
    const edges = ['i0', 'i1', 'i2'].map((id) => poses.get(id)!).map((p) => [p.y - p.thick! / 2, p.y + p.thick! / 2].map((v) => Math.round(v * 1000)));
    expect(edges).toEqual([[20, 50], [50, 90], [20, 60]]);
  });

  it('gives a book without a photo a free spot on its shelf', () => {
    const lib = library([{ box: [20, 780, 400, 980], flat: true }, {}, {}]);
    const solids = solidsOf(lib, unit);
    const { poses } = asItIs(solids, unit);
    const boxes = solids.map((s) => seen(s, poses.get(s.id)!));
    expect(boxes[1][0]).toBeGreaterThanOrEqual(0.4);
    expect(boxes[2][0]).toBeGreaterThanOrEqual(boxes[1][2] - 1e-6);
    expect(boxes[1][1]).toBeCloseTo(0.02);
  });

  it('leaves a book lying on a box, and lets none hang beside it', () => {
    const lib = library([
      { kind: 'prop', label: 'garden gnome', box: [100, 840, 300, 980] },
      { box: [100, 806, 300, 840], flat: true },
      { box: [280, 806, 480, 840], flat: true },
    ]);
    const solids = solidsOf(lib, unit);
    const { poses } = asItIs(solids, unit);
    const feet = solids.map((s) => Math.round((poses.get(s.id)!.y - s.size[0] / 2) * 1000));
    expect(feet).toEqual([160, 20]);
  });

  it('leaves out ornaments that are modelled, and those that are no box', () => {
    const lib = library([
      { kind: 'prop', label: 'clay owl', box: [0, 0, 50, 50] },
      { kind: 'prop', label: 'green tin box', box: [0, 0, 50, 50] },
      { kind: 'prop', label: 'stack of notebooks', box: [0, 0, 50, 50] },
    ]);
    expect(solidsOf(lib, unit).map((s) => s.id)).toEqual(['i2']);
  });

  it('draws each thing once: a notebook is a book, an owl is an owl', () => {
    const lib = library([
      { kind: 'prop', label: 'clay owl', box: [0, 0, 50, 50] },
      { kind: 'prop', label: 'notebook; cut off at right edge', box: [60, 0, 90, 50] },
      { kind: 'prop', label: 'garden gnome', box: [100, 0, 150, 50] },
    ]);
    const ornaments = withoutSolids(ornamentsOf(lib, unit, []), solidsOf(lib, unit));
    expect(ornaments.map((o) => o.spec.kind)).toEqual(['owl', 'standee']);
    expect([...ornaments, ...solidsOf(lib, unit)].map((o) => o.id).sort()).toEqual(['i0', 'i1', 'i2']);
  });

  it('leaves out what only stood before the shelves in the photo', () => {
    const lib = library([
      { kind: 'prop', label: 'garden gnome', box: [0, 0, 50, 50] },
      { kind: 'prop', label: 'clay owl', box: [60, 0, 90, 50] },
    ]);
    expect(ornamentsOf(lib, unit, []).map((o) => o.spec.kind)).toEqual(['standee', 'owl']);
    expect(ornamentsOf(lib, unit, [], ['standee']).map((o) => o.spec.kind)).toEqual(['owl']);
  });

  it('goes by what a thing is, not by its name', () => {
    const lib = library([
      { kind: 'prop', label: 'Hedwig', is: 'clay owl', box: [0, 0, 50, 50] },
      { kind: 'prop', label: 'The Keys of the Kingdom', is: 'object', box: [60, 0, 90, 50] }, // taken for a book, and no book
      { kind: 'prop', label: 'Our diary', is: 'notebook', box: [100, 0, 150, 50] },
    ]);
    const ornaments = withoutSolids(ornamentsOf(lib, unit, []), solidsOf(lib, unit));
    expect(ornaments.map((o) => o.spec.kind)).toEqual(['owl']);
    expect(solidsOf(lib, unit).map((s) => s.id)).toEqual(['i1', 'i2']);
  });
});

describe('sorted', () => {
  const many = (n: number, thick = 25) =>
    library(
      Array.from({ length: n }, (_, k) => ({
        box: [0, 0, thick + (k % 9), 160 + ((k * 37) % 130)] as Item['box'],
        colour: `#${((k * 2654435761) % 0xffffff).toString(16).padStart(6, '0')}`,
      })),
    );

  it.each<[Exclude<Order, 'real'>, number]>([
    ['colour', 40],
    ['height', 60],
    ['author', 95],
    ['year', 150],
  ])('by %s: %i books, none inside another, all under the roof', (order, count) => {
    const lib = many(count);
    const solids = solidsOf(lib, unit);
    const { poses } = sorted(lib, solids, unit, order);
    expect(poses.size).toBe(count);
    const boxes = solids.map((s) => seen(s, poses.get(s.id)!));
    for (const [n, a] of boxes.entries())
      for (const b of boxes.slice(n + 1)) {
        const wide = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
        const high = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
        expect(wide > 0.0005 && high > 0.0005).toBe(false);
      }
    const spaces = spacesOf(unit);
    for (const [x0, y0, x1, y1] of boxes) {
      const on = spaces.find((s) => x0 >= s.left - 0.001 && x1 <= s.right + 0.001 && y0 >= s.floor - 0.001 && y1 <= s.tallest + 0.001);
      if (!on) expect(y0).toBeGreaterThan(0.9999); // only on top of the case
      else expect(y1).toBeLessThanOrEqual(Math.min(on.roof(x0), on.roof(x1)) + 0.0011);
    }
  });

  it('goes by surname, and puts books nobody has read at the end', () => {
    const lib = library(
      [{ copy: 'c-1' }, {}, { copy: 'c-2' }, { copy: 'c-3' }],
      [
        { id: '1', title: 'The Hobbit', authors: ['J. R. R. Tolkien'], year: 1937 },
        { id: '2', title: 'Fiela', authors: ['Dalene Matthee'], year: 1985 },
        { id: '3', title: 'Old book', authors: ['Marita van der Vyver'], year: 1992 },
      ],
    );
    const solids = solidsOf(lib, unit);
    expect(inOrder(lib, solids, 'author').map((s) => s.id)).toEqual(['i2', 'i0', 'i3', 'i1']);
    expect(inOrder(lib, solids, 'year').map((s) => s.id)).toEqual(['i0', 'i2', 'i3', 'i1']);
    expect(sorted(lib, solids, unit, 'author').plates.map((p) => p.text)).toEqual(['Matthee – Van der Vyver']);
  });
});

it('reads the shelves row by row', () => {
  expect(spacesOf(unit).map((s) => s.shelf)).toEqual(['slope', 'left', 'right', 'low']);
  const [slope] = spacesOf(unit);
  expect(slope.roof(0.02)).toBeCloseTo(0.98);
  expect(slope.roof(0.26)).toBeCloseTo(0.83);
});

it('knows surnames and colours', () => {
  expect(lastName('Ursula K. Le Guin')).toBe('Le Guin');
  expect(lastName('Marita van der Vyver')).toBe('Van der Vyver');
  expect(lastName('Homer')).toBe('Homer');
  expect(lastName('Martin Luther King Jr.')).toBe('King');
  expect(lch('#ffffff')[0]).toBeCloseTo(1, 2);
  expect(lch('#808080')[1]).toBeLessThan(0.01);
  expect(lch('#ff0000')[2]).toBeCloseTo(29, 0);
});

describe('the shelf in front of you', () => {
  const at = (x: number, y: number) => shelfAt(spacesOf(unit), x, y);
  it('is the one at the middle of what you see', () => {
    expect(at(0.5, 0.2)).toBe('low');
    expect(at(0.2, 0.5)).toBe('left');
    expect(at(0.8, 0.5)).toBe('right');
  });
  it('is none beside the bookcase', () => expect(at(-0.4, 0.5)).toBeUndefined());
});
