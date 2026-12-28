/**
 * The front of a bookcase as a picture, put together from what the library has anyway: the shelves, and of every book the small
 * picture of its spine at the place where it stands. A book that was moved is in its new place here too.
 */
import type { Library } from '../data/library';
import type { Item, Unit } from '../data/types';
import { ASKEW, sizeOf } from '../lib/geometry';
import type { Front } from './finder';
import { greyOf } from './picture';
import type { Point } from './plane';

/** Points for a millimetre. A letter on a spine is no more than this from across the room either. */
const SCALE = 0.5;

/** The four corners of what stands or lies there, from the top left of its picture and round with the clock. */
export function shapeOf(item: Pick<Item, 'box' | 'lean' | 'flat' | 'size'>): Point[] | undefined {
  if (!item.box) return undefined;
  const [x0, y0, x1, y1] = item.box;
  const lean = item.lean ?? 0;
  if (!lean || (item.flat && Math.abs(lean) < ASKEW)) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const [thickness, height] = sizeOf(item);
  let [w, h] = item.flat ? [height, thickness] : [thickness, height];
  const a = (lean * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  // Turned like that it has to fit where it was seen.
  const fits = Math.min((x1 - x0) / (w * Math.abs(c) + h * Math.abs(s)), (y1 - y0) / (w * Math.abs(s) + h * Math.abs(c)));
  [w, h] = [w * fits, h * fits];
  const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return ([[-w, -h], [w, -h], [w, h], [-w, h]] as Point[]).map(([p, q]) => [x + (p * c - q * s) / 2, y + (p * s + q * c) / 2]);
}

export type Picture = ImageBitmap | HTMLImageElement;

/** Without so many of its pictures (a part of them) a bookcase isn't recognised, and it is better to try again. */
const MISSING = 0.2;

/**
 * `load` gives the picture of something on a shelf. What has none is drawn in its own colour.
 * Fails when too many pictures can't be fetched now.
 */
export async function frontOf(library: Library, unit: Unit, load: (item: Item) => Promise<Picture | undefined>): Promise<Front> {
  const items = unit.compartments.flatMap((shelf) => library.itemsOn(shelf.id));
  const pictures = await Promise.all(items.map((item) => load(item).catch(() => undefined)));
  const [due, got] = [items.filter((i) => i.image).length, pictures.filter(Boolean).length];
  if (got < (1 - MISSING) * due) throw new Error(`${due - got} of ${due} spines can't be fetched`);
  const [w, h] = [Math.round(unit.width * SCALE), Math.round(unit.height * SCALE)];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.imageSmoothingQuality = 'high';
  pen.fillStyle = (unit.appearance as { board_colour?: string } | undefined)?.board_colour ?? '#6b5a48';
  pen.fillRect(0, 0, w, h);
  pen.scale(SCALE, SCALE);
  const fill = (points: Point[], colour: string) => {
    pen.fillStyle = colour;
    pen.beginPath();
    points.forEach(([x, y]) => pen.lineTo(x, y));
    pen.fill();
  };
  for (const shelf of unit.compartments) fill(shelf.polygon, '#0e0e10'); // it is dark behind the books

  items.forEach((item, n) => {
    const shape = shapeOf(item);
    const picture = pictures[n];
    if (!shape) return;
    if (!picture) return void (item.colour && fill(shape, item.colour));
    const [o, p, , q] = shape;
    pen.save();
    pen.transform((p[0] - o[0]) / picture.width, (p[1] - o[1]) / picture.width, (q[0] - o[0]) / picture.height, (q[1] - o[1]) / picture.height, o[0], o[1]);
    pen.drawImage(picture, 0, 0);
    pen.restore();
    if ('close' in picture) picture.close();
  });
  return { id: unit.id, width: unit.width, height: unit.height, picture: greyOf(pen.getImageData(0, 0, w, h).data, w, h) };
}
