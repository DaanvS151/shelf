/** Books at any angle, from the answer about a photo to the library (reading.ts, slant.ts, scan.ts, settle.ts). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, Point, Snapshot, Unit } from '../data/types';
import { ASKEW, bounds, sizeOf } from '../lib/geometry';
import { Scans } from './scan';
import { Shelf, type Raw } from './shelf';

let taken = 0; // no two photos are the same
const [WIDE, HIGH, ABOVE] = [1600, 900, 60]; // pixels of a photo, two to a millimetre; it begins this far above the shelf
const FLOOR = 330;
const bookcase: Unit = {
  id: 'u', room: 'r', label: 'A', name: 'Bookcase', kind: 'bookcase', width: 800, height: FLOOR, depth: 280,
  compartments: [{ id: 'a', label: 'A-1', name: 'shelf', polygon: [[0, 0], [800, 0], [800, FLOOR], [0, FLOOR]] }],
};

/** A book on the shelf: where its foot is, how thick and long it is and how far it is turned to the right: 0 is straight up. */
interface Book {
  title?: string;
  x: number;
  turned?: number;
  size?: [thick: number, long: number];
  /** What the answer calls it. */
  flat?: boolean;
  /** How far its lowest corner is from the board. */
  up?: number;
  colour?: string;
}
/** The four corners of it in millimetres: the two at its head, then the two at its foot. */
function corners({ x, turned = 0, size: [t, l] = [30, 220], up = 0 }: Book): Point[] {
  const a = (turned * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const all = ([[-t / 2, -l], [t / 2, -l], [t / 2, 0], [-t / 2, 0]] as Point[]).map(([u, v]): Point => [x + u * c - v * s, u * s + v * c]);
  const down = FLOOR - up - Math.max(...all.map((p) => p[1]));
  return all.map(([px, py]) => [px, py + down]);
}
const straight = ({ turned = 0 }: Book) => turned % 90 === 0;

/** As it is written in the answer: whole numbers, and the corners from anywhere and either way round. */
function read(book: Book, n = 0): Raw {
  const points = corners(book).map(([x, y]): Point => [Math.round((x * 2000) / WIDE), Math.round(((y + ABOVE) * 2000) / HIGH)]);
  const round = n % 2 ? [...points].reverse() : points;
  const place = straight(book) ? { box: bounds(points) } : { corners: [...round.slice(n % 4), ...round.slice(0, n % 4)].flat() };
  return { kind: 'book', title: book.title, text: book.title, authors: book.title ? [`Writer of ${book.title}`] : [], confidence: book.title ? 0.95 : 0.2, flat: book.flat ?? (book.turned === 90), ...place };
}

function library(books: Book[]): Snapshot {
  const titles = books.flatMap((b) => b.title ?? []);
  return {
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [], rooms: [{ id: 'r', name: 'Study' }], units: [bookcase],
    authors: titles.map((t) => ({ id: `w-${t}`, name: `Writer of ${t}` })),
    works: titles.map((t) => ({ id: t, title: t, authors: [`w-${t}`] })),
    copies: titles.map((t) => ({ id: `c-${t}`, work: t, status: 'on_shelf' })),
    items: books.map((b, order): Item => ({
      id: `i-${b.title}`, copy: `c-${b.title}`, kind: 'book', shelf: 'a', order, box: bounds(corners(b)), flat: b.turned === 90 || undefined,
      ...(!straight(b) && { lean: b.turned, size: b.size ?? [30, 220] }),
      where: { room: 'Study', unit: 'Bookcase', shelf: 'shelf', spot: '', label: 'A-1' },
    })),
    series: [], states: [], wishlist: [],
  };
}

function preview(data: Snapshot) {
  const readings: Raw[][] = [];
  const sample = Object.assign(async () => ({ text: JSON.stringify({ items: readings.shift() }), truncated: false }), { limits: async () => ({ images: { maxCount: 1 } }) });
  vi.stubGlobal('window', { claude: { use: async (what: string) => (what === 'sample' ? sample : null) } });
  const pixels = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const pen = { drawImage: () => {}, putImageData: () => {}, getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h), createImageData: pixels };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, toBlob: (done: (b: Blob) => void) => done(new Blob(['cut out'])) }) });
  vi.stubGlobal('createImageBitmap', async () => ({ width: WIDE, height: HIGH, close: () => {} }));
  const shelf = new Shelf(data);
  let n = 0;
  const scans = new Scans(shelf, 'Read the spines.', () => `preview/${++n}`, [], () => {});
  return {
    shelf, scans,
    async scan(...photos: Raw[][]) {
      const { id } = scans.start();
      for (const items of photos) (readings.push(items), await scans.add(id, new Blob([`photo ${++taken}`]), 'a'));
      scans.finish(id);
      await vi.waitFor(() => expect(['done', 'failed']).toContain(scans.get(id).status), { interval: 2, timeout: 10_000 });
      return scans.get(id);
    },
    items: () => shelf.library.itemsOn('a'),
    standing: () => shelf.library.itemsOn('a').map((i) => shelf.library.titleOf(i)),
  };
}

/** How far a thing is turned to the right, from 0 to 180: a lying one is at 90. */
const turnOf = ({ flat, lean = 0 }: Item) => ((flat ? 90 : 0) + lean + 180) % 180;
const near = (a: readonly number[], b: readonly number[], by: number) => b.forEach((v, n) => expect(Math.abs(a[n] - v), `${a.join()} is not ${b.join()}`).toBeLessThanOrEqual(by));
/** They stand straight at the start of the shelf, so that the photo can be laid on it. */
const KNOWN: Book[] = ['Dune', 'Emma', 'Stoner', 'Beloved'].map((title, n) => ({ title, x: 25 + n * 32 }));

beforeEach(() => void vi.unstubAllGlobals());

describe('a book in a photo', () => {
  const ANGLES = [0, 10, 30, 45, 60, 80, 90, 100, 120, 135, 150, 170];
  const kinds = { thin: [12, 200], plain: [30, 220], 'thick and short': [70, 150] } as const;
  it.each([
    ...ANGLES.map((turned) => ['plain', turned] as const),
    ...[45, 80, 135].flatMap((turned) => (['thin', 'thick and short'] as const).map((kind) => [kind, turned] as const)),
  ])('that is %s and turned %i degrees is stored like that', async (kind, turned) => {
    const size: [number, number] = [...kinds[kind]];
    const { scan, items } = preview(library(KNOWN));
    const book: Book = { title: 'Piranesi', x: 350, turned, size };
    const { counts, captures } = await scan([...KNOWN, book].map(read));
    expect(counts).toEqual({ unchanged: 4, new: 1 });
    const item = items().find((i) => i.copy && !i.id.startsWith('i-'))!;
    near(item.box!, bounds(corners(book)), 2.5);
    near(sizeOf(item), size, 2.5);
    expect(Math.abs(turnOf(item) - turned)).toBeLessThan(1);
    expect(Boolean(item.size)).toBe(!straight(book));
    // And it is outlined like that in the photo, from the top left.
    const { quad } = captures![0].spines!.at(-1)!;
    const seen = quad.map(([x, y]): Point => [x * 800, y * 450 - ABOVE]);
    for (const corner of corners(book)) expect(Math.min(...seen.map(([x, y]) => Math.hypot(x - corner[0], y - corner[1])))).toBeLessThan(1);
    const [tl, tr, , bl] = seen;
    const across = tr[0] - tl[0] > Math.abs(tr[1] - tl[1]) - 1;
    expect([across, bl[1] > tl[1]]).toEqual([true, true]);
  });

  it.each([5, -8, 25])('that lies askew by %i degrees lies like that', async (askew) => {
    const { scan, items } = preview(library(KNOWN));
    const pile: Book[] = [{ title: 'Mort', x: 400, turned: 90, size: [40, 240] }, { title: 'Ulysses', x: 405, turned: 90 + askew, size: [35, 200], flat: true, up: 41 }];
    await scan([...KNOWN, ...pile].map(read));
    const item = items().find((i) => i.lean)!;
    expect(item).toMatchObject({ flat: true });
    expect(Math.abs(item.lean! - askew)).toBeLessThan(1);
    near(item.size!, [35, 200], 2);
    expect(Math.abs(askew) > ASKEW).toBe(Math.abs(item.lean!) > ASKEW); // drawn level, or as it is
  });

  it.each([[1.4, false], [-1.4, false], [92.4, true], [87.7, true]])('that is told by its corners at %f degrees is straight, and no thicker for that', async (turned, flat) => {
    const { scan, items } = preview(library(KNOWN));
    await scan([...KNOWN, { title: 'Piranesi', x: 350, turned, flat }].map(read));
    expect(items().at(-1)!.lean).toBeUndefined();
    near(sizeOf(items().at(-1)!), [30, 220], 2);
  });

  it('may be told in the old way: with a box around it and how far it leans', async () => {
    const lean = async (turned: number, size: [number, number]) => {
      const { scan, items } = preview(library(KNOWN));
      const book: Book = { title: 'Piranesi', x: 350, turned, size };
      const { corners: _, ...raw } = read(book);
      await scan([...KNOWN.map(read), { ...raw, lean: turned, box: bounds(corners(book)).map((v, n) => ((v + (n % 2 && ABOVE)) * 2000) / (n % 2 ? HIGH : WIDE)) }]);
      return items().at(-1)!;
    };
    near((await lean(20, [30, 220])).size!, [30, 220], 2);
    near((await lean(65, [30, 220])).size!, [30, 220], 2);
    // At 45 degrees every book fills the same box: then it is as thick as most are.
    const diagonal = await lean(45, [30, 220]);
    expect(diagonal.lean).toBeCloseTo(45, 0);
    near(diagonal.size!, [30, 220], 6);
  });

  it('may be a set in its box, wider than high: that stands, also when it is a little askew', async () => {
    const { scan, items } = preview(library(KNOWN));
    await scan([...KNOWN, { title: 'Piranesi', x: 400, turned: 6, size: [230, 180], flat: false } as Book].map(read));
    expect(items().at(-1)!.flat).toBeFalsy();
    expect(items().at(-1)!.lean).toBeCloseTo(6, 0);
    near(items().at(-1)!.size!, [230, 180], 3);
  });

  it('isn’t outlined outside the photo when its corners are', async () => {
    const { scan } = preview(library(KNOWN));
    const { captures } = await scan([...KNOWN.map(read), { kind: 'book', title: 'Piranesi', confidence: 0.9, corners: [900, 400, 950, 380, 1420, 900, 1370, 1240] }]);
    for (const v of captures![0].spines!.at(-1)!.quad.flat()) expect(Math.abs(v - 0.5)).toBeLessThanOrEqual(0.5);
  });

  it('with corners that can’t be right still has its place', async () => {
    const { scan, items } = preview(library(KNOWN));
    const raw = { kind: 'book', title: 'Piranesi', authors: ['Susanna Clarke'], confidence: 0.9 };
    await scan([...KNOWN.map(read), { ...raw, corners: [500, 300, 500, 300, 600, 800, 560, 810] }, { ...raw, title: 'Solaris', corners: [0, 0, 0, 0, 0, 0, 0, 0], box: [700, 300, 740, 860] }, { ...raw, title: 'Lolita', corners: ['?'] }]);
    expect(items().slice(4).map((i) => [Math.round(i.box![0] / 10) * 10, i.lean])).toEqual([[400, undefined], [560, undefined]]);
  });
});

describe('a mixed shelf', () => {
  /** Thin and tall next to thick and short, all leaning on one another. */
  const DOMINOES = ['Mort', 'Ulysses', 'Solaris', 'Lolita', 'Persuasion', 'Shantaram'].map((title, n): Book => ({ title, x: 260 + n * 21, turned: 40, size: n % 2 ? [14, 150] : [16, 250] }));

  it.each([40, -40])('has its books in the order in which they stand, however far their heads reach: %i degrees', async (turned) => {
    const { scan, standing } = preview(library(KNOWN));
    const row = DOMINOES.map((b) => ({ ...b, turned, x: b.x + 200 }));
    await scan([...KNOWN, ...row].map(read));
    expect(standing()).toEqual([...KNOWN, ...row].map((b) => b.title));
  });

  it.each([50, 58, 65, 72, -52, -65, -75])('can have fallen over like dominoes: each of them slants as it does, in the order of the row: %i degrees', async (turned) => {
    const step = Math.min(60, 26 / Math.cos((turned * Math.PI) / 180));
    const row = DOMINOES.map((b, n) => ({ ...b, turned, flat: true, size: [n % 2 ? 22 : 26, n % 2 ? 170 : 240] as [number, number], x: (turned > 0 ? 170 : 380) + n * step }));
    for (const shelf of [[...KNOWN, ...row], row]) {
      const { scan, items, standing } = preview(library(shelf === row ? [] : KNOWN));
      await scan(shelf.map(read));
      const fallen = items().slice(-6);
      for (const i of fallen) expect(Math.abs(turnOf(i) - ((turned + 180) % 180))).toBeLessThan(1.5);
      if (shelf !== row) fallen.forEach((i, n) => near(i.size!, row[n].size, 2.5));
      expect(standing()).toEqual(shelf.map((b) => b.title));
      expect(items().at(-1)!.where.spot).toMatch(/^far right/);
    }
  });

  it('that is photographed again has nothing to report', async () => {
    const shelf = [...KNOWN, ...DOMINOES, { title: 'Middlemarch', x: 560, turned: 90, size: [40, 230] } as Book, { title: 'Hamlet', x: 565, turned: 110, size: [30, 200], up: 41, flat: true } as Book];
    const { scan, items } = preview(library(KNOWN));
    await scan(shelf.map(read));
    const before = items();
    expect(before).toHaveLength(12);
    const again = await scan(shelf.map((b, n) => read({ ...b, x: b.x + 1 }, n + 1)));
    expect(again).toMatchObject({ counts: { unchanged: 12 }, entries: [] });
    expect(items().map((i) => [i.id, i.lean && Math.round(i.lean), i.size?.map((v) => Math.round(v / 4))])).toEqual(before.map((i) => [i.id, i.lean && Math.round(i.lean), i.size?.map((v) => Math.round(v / 4))]));
  });

  it('has two books that nobody can read when each photo shows another one of them, next to each other', async () => {
    const { scan, items } = preview(library(KNOWN));
    const [one, other]: Book[] = [{ x: 300, turned: 40 }, { x: 342, turned: 40 }];
    await scan([...KNOWN, one].map(read), [...KNOWN, other].map(read));
    expect(items()).toHaveLength(6);
  });

  it('has everything once when two photos overlap, also what can’t be read', async () => {
    const { scan, items } = preview(library(KNOWN));
    const unread = DOMINOES.map((b) => ({ ...b, title: undefined, x: b.x + 40 }));
    await scan([...KNOWN, ...unread.slice(0, 4)].map(read), [...KNOWN, ...unread].map((b, n) => read(b, n + 1)));
    expect(items()).toHaveLength(10);
  });
});

describe('a photo that was taken from the side', () => {
  const PILE: Book[] = ['Mort', 'Ulysses', 'Solaris', 'Lolita'].map((title, n) => ({ title, x: 300 + 4 * n, turned: 90, size: [30, 200], up: 30 * n }));
  const ASIDE: Book[] = [{ title: 'Persuasion', x: 620, turned: -30, size: [24, 210] }, { title: 'Hamlet', x: 560, size: [30, 230] }];
  /** What is level on the shelf goes up to the right in the photo by this many degrees, and what is upright stays that. */
  const sloping = (degrees: number, book: Book): Raw => {
    const points = corners(book).map(([x, y]) => [Math.round((x * 2000) / WIDE), Math.round(((y + ABOVE + (200 - x) * Math.tan((degrees * Math.PI) / 180)) * 2000) / HIGH)] as Point);
    const { box: _, ...raw } = read(book);
    return { ...raw, ...(book.turned ? { corners: points.flat() } : { box: bounds(points) }) };
  };

  it.each([8, 13, -8])('has its piles level, its rows on the board, and what leans leans as it does: %i degrees', async (degrees) => {
    const { scan, items, shelf } = preview(library(KNOWN));
    await scan([...KNOWN, ...PILE, ...ASIDE].map((b) => sloping(degrees, b)));
    const found = new Map(items().map((i) => [shelf.library.titleOf(i), i]));
    for (const { title } of PILE) expect(found.get(title!)!.lean).toBeUndefined();
    for (const b of ASIDE) near(found.get(b.title!)!.box!, bounds(corners(b)), 9);
    expect(found.get('Persuasion')!.lean).toBeCloseTo(-30, -1);
    // The box around a straight book takes in its sloping ends, which makes the scale up to 3% too small.
    near(found.get('Persuasion')!.size!, [24, 210], 6);
  });

  it('isn’t what makes a pile slope that is propped up beside books on a level board', async () => {
    const { scan, items } = preview(library(KNOWN));
    const pile = PILE.slice(0, 3).map((b, n): Book => ({ ...b, turned: 102, flat: true, x: 300 - 6 * n, up: 31 * n }));
    await scan([...KNOWN, ...pile].map(read));
    expect(items().slice(-3).map((i) => i.lean && Math.round(i.lean))).toEqual([12, 12, 12]);
  });

  /** No pile in it: thin and thick, straight and leaning, up to both ends of the photo. */
  const ROW: Book[] = [...KNOWN, { title: 'Persuasion', x: 180, size: [40, 190] }, { title: 'Mort', x: 470, turned: -30, size: [24, 210] }, { title: 'Ulysses', x: 640, turned: 55, flat: true, size: [36, 160] }, { title: 'Hamlet', x: 560, size: [30, 230] }, { title: 'Solaris', x: 745, size: [26, 200] }];

  it.each([2, 5, -3, -6])('has every book on the board, also without a pile and at its edges: %i degrees', async (degrees) => {
    const { scan, items, shelf } = preview(library(KNOWN));
    await scan(ROW.map((b) => sloping(degrees, b)));
    for (const item of items()) {
      const book = ROW.find((b) => b.title === shelf.library.titleOf(item))!;
      expect(Math.abs(item.box![3] - FLOOR), book.title).toBeLessThan(3);
      expect(Math.abs(turnOf(item) - (((book.turned ?? 0) + 180) % 180)), book.title).toBeLessThan(5);
    }
  });

  /** The whole photo turned by this many degrees, as with a phone that isn't held level. */
  const askew = (degrees: number, book: Book): Raw => {
    const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
    const points = corners(book).map(([x, y]) => [(x - 400) * c - (y - 200) * s + 400, (x - 400) * s + (y - 200) * c + 200]);
    const { box: _, ...raw } = read(book);
    return { ...raw, corners: points.flatMap(([x, y]) => [Math.round((x * 2000) / WIDE), Math.round(((y + ABOVE) * 2000) / HIGH)]) };
  };

  it.each([2, 4, -3, -7])('with a phone that was held askew has straight books straight, and all of them on the board: %i degrees', async (degrees) => {
    const { scan, items, shelf } = preview(library(KNOWN));
    await scan(ROW.map((b) => askew(degrees, b)));
    for (const item of items()) {
      const book = ROW.find((b) => b.title === shelf.library.titleOf(item))!;
      if (!book.turned) expect(item.lean, book.title).toBeUndefined();
      else expect(Math.abs(turnOf(item) - ((book.turned + 180) % 180)), book.title).toBeLessThan(2);
      expect(Math.abs(item.box![3] - FLOOR), book.title).toBeLessThan(3);
    }
  });

  it('isn’t what makes a whole row lean a little on a level board', async () => {
    const { scan, items } = preview(library(KNOWN));
    await scan([...KNOWN, ...ROW.slice(4)].map((b) => read({ ...b, turned: b.turned ?? 5 })));
    expect(items().filter((i) => i.lean && Math.abs(i.lean - 5) < 1)).toHaveLength(7);
  });

  it('is no reason to put a single book level that lies askew', async () => {
    const { scan, items } = preview(library(KNOWN));
    await scan([...KNOWN, ...PILE.slice(0, 3), { title: 'Lolita', x: 312, turned: 77, size: [30, 200], up: 92, flat: true } as Book].map(read));
    expect(items().flatMap((i) => i.lean ?? [])).toEqual([expect.closeTo(-13, 0)]);
  });
});

describe('a book that lay level and lies askew now', () => {
  const ROW: Book[] = [...KNOWN, { title: 'Mort', x: 300, turned: 90 }];
  it.each([[4, true], [8, true], [-15, true], [25, true], [4, false], [8, false], [-15, false], [25, false]])('by %i degrees is the same book in the same place (can be read: %s)', async (askew, isRead) => {
    const { scan, items } = preview(library(ROW));
    const slid = askew > 0 ? 220 * (1 - Math.cos((askew * Math.PI) / 180)) : 0; // the end that stays down stays where it is
    const now: Book[] = [...KNOWN, { x: 300 + slid, turned: 90 + askew, flat: true, title: isRead ? 'Mort' : undefined }];
    expect(await scan(now.map(read))).toMatchObject({ counts: { unchanged: 5 }, entries: [] });
    const mort = items().find((i) => i.copy === 'c-Mort')!;
    expect(Math.abs(mort.lean! - askew)).toBeLessThan(1);
    near(mort.size!, [30, 220], 6); // half of the few points that the photo is laid on have moved with it
  });
});

describe('a book that stood straight and leans now', () => {
  const ROW: Book[] = [...KNOWN, { title: 'Mort', x: 160, size: [36, 200] }, { title: 'Ulysses', x: 330, size: [22, 240] }];
  it.each([[12, true], [35, true], [50, true], [70, true], [12, false], [35, false], [50, false], [70, false]])('by %i degrees is the same book in the same place (can be read: %s)', async (turned, isRead) => {
    const { scan, items, standing } = preview(library(ROW));
    const id = items().find((i) => i.copy === 'c-Mort')!.id;
    const now = ROW.map((b) => (b.title === 'Mort' ? { ...b, turned, title: isRead ? 'Mort' : undefined } : b));
    expect(await scan(now.map(read))).toMatchObject({ counts: { unchanged: 6 }, entries: [] });
    expect([...standing()].sort()).toEqual(ROW.map((b) => b.title).sort());
    const mort = items().find((i) => i.copy === 'c-Mort')!;
    expect(mort.id).toBe(id);
    near(mort.size!, [36, 200], 2);
  });

  it.each([true, false])('is still that, also when most of the row fell over with it (can be read: %s)', async (isRead) => {
    const { scan, items } = preview(library(ROW));
    const now = ROW.map((b, n) => (n < 5 ? { ...b, x: b.x + 4 * n, turned: 32 } : b));
    expect(await scan(now.map((b) => read({ ...b, title: b.title === 'Mort' && !isRead ? undefined : b.title })))).toMatchObject({ counts: { unchanged: 6 }, entries: [] });
    for (const b of now) near(items().find((i) => i.copy === `c-${b.title}`)!.box!, bounds(corners(b)), 9); // the photo is laid on what stood there
    near(items().find((i) => i.copy === 'c-Mort')!.size!, [36, 200], 6);
  });

  it('and stands as it did when the scan is taken back, and the other way round', async () => {
    const { scan, scans, shelf } = preview(library(ROW));
    const plain = () => JSON.parse(JSON.stringify([...shelf.data.items].sort((a, b) => a.id.localeCompare(b.id)))) as Item[];
    const upright = plain();
    const leaning = ROW.map((b) => (b.title === 'Mort' ? { ...b, turned: 35 } : b));
    await scan(leaning.map(read));
    const leans = plain();
    expect(leans.find((i) => i.copy === 'c-Mort')).toMatchObject({ size: [36, 200] });
    const { id } = await scan(ROW.map(read));
    expect(plain().find((i) => i.copy === 'c-Mort')!.size).toBeUndefined();
    await scans.undo(id);
    expect(plain()).toEqual(leans);
    await scans.undo(scans.list().find((s) => s.status === 'done')!.id);
    expect(plain()).toEqual(upright);
  });

  it('is missed when it has gone, though a leaning one reaches over its place', async () => {
    // The head of another one is where Mort stood; a box around it would cover all of that.
    const { scan, standing } = preview(library(ROW));
    const without: Book[] = [...ROW.filter((b) => b.title !== 'Mort'), { x: 300, turned: -40, size: [20, 230] }];
    expect((await scan(without.map(read))).entries).toMatchObject([{ type: 'needs_photo' }, { type: 'not_seen', title: 'Mort' }]);
    expect(standing()).toHaveLength(6);
  });
});

it('a slanting book grows with its bookcase when that is measured', () => {
  const shelf = new Shelf(library([...KNOWN, { title: 'Mort', x: 300, turned: 30 }]));
  shelf.op({ kind: 'measure_unit', unit: 'u', width_mm: 880, id: 'm', at: '' });
  const mort = shelf.data.items.find((i) => i.copy === 'c-Mort')!;
  near(mort.size!, [33, 242], 0.01);
});
