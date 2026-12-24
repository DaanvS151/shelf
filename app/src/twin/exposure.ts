/**
 * The light that a photo of a shelf was taken in, taken out again.
 *
 * A low shelf is dark in its photo, and so are the spines cut out of it. In the 3D room the shadow
 * of the shelf falls on them once more, which made whole shelves black. So for each shelf we look
 * how bright its lightest parts are, and bring them to where they would be in good light. A spine
 * that was made from the published cover has no light in it, so that only gets the light of the room.
 */
import type { Id } from '../data/types';
import type { Solid } from './arrange';
import type { Atlas } from './books';

const SMALLER = 8; // the picture is measured at an eighth of its size
const BRIGHT = 0.9; // the share of a shelf that is darker than what we go by: paper, white letters
const AIM = 0.32;
const [LEAST, MOST] = [0.8, 8]; // beyond this there is only noise in a photo

/** How many times brighter the pictures of a shelf should be, from the light (0..1) of every pixel on it. */
export function lightFor(pixels: number[]): number {
  if (!pixels.length) return 1;
  const bright = pixels.sort((a, b) => a - b)[Math.floor((pixels.length - 1) * BRIGHT)];
  // Not all the way: a shelf of dark leather is darker than one of paperbacks.
  return Math.min(MOST, Math.max(LEAST, (AIM / Math.max(bright, 1e-4)) ** 0.76));
}

export const DOTS = [40, 200]; // enough to know the mean colour of a spine
let board: CanvasRenderingContext2D | undefined;

/** The mean light, from 0 to 1, of a part of a picture. */
export function meanOf(image: ImageBitmap, x: number, y: number, w: number, h: number): [number, number, number] {
  const [wide, high] = [Math.min(DOTS[0], Math.ceil(w)), Math.min(DOTS[1], Math.ceil(h))];
  board ??= Object.assign(document.createElement('canvas'), { width: DOTS[0], height: DOTS[1] }).getContext('2d', { willReadFrequently: true })!;
  board.imageSmoothingQuality = 'high';
  board.drawImage(image, x, y, w, h, 0, 0, wide, high);
  const { data } = board.getImageData(0, 0, wide, high);
  const sum: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += LINEAR[data[i + c]] / (wide * high);
  return sum;
}

const LINEAR = Float32Array.from({ length: 256 }, (_, v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));

/** White paper is not as white as a screen can be. */
const PRINTED = 0.62;

export interface Looks {
  /** How many times brighter the picture of each book should be. */
  light: Map<Id, number>;
  /** The colour (linear) at the edges of a printed spine: the cover goes on in it. */
  edge: Map<Id, [number, number, number]>;
}

/** What the sheet tells about every book that has a picture on it. */
export function looksOf(solids: Solid[], atlas: Atlas, sheet: ImageBitmap): Looks {
  const [w, h] = [Math.ceil(atlas.width / SMALLER), Math.ceil(atlas.height / SMALLER)];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const draw = canvas.getContext('2d', { willReadFrequently: true })!;
  draw.imageSmoothingQuality = 'low';
  draw.drawImage(sheet, 0, 0, w, h);
  const { data } = draw.getImageData(0, 0, w, h);
  const shelves = new Map<Id, number[]>();
  const edge: Looks['edge'] = new Map();
  const at = (x: number, y: number) => {
    const i = ((h - 1 - y) * w + x) * 4; // the sheet stands on its head, as the graphics chip wants it
    return [data[i], data[i + 1], data[i + 2]].map((v) => (v / 255) ** 2.2) as [number, number, number];
  };
  for (const { id, item } of solids) {
    const spot = atlas.at[id];
    if (!spot) continue;
    const [x0, y0, x1, y1] = [spot[0], spot[1], spot[0] + spot[2], spot[1] + spot[3]].map((v) => Math.round(v / SMALLER));
    if (item.art) {
      const sides: [number, number, number][] = [];
      for (let y = y0 + Math.round((y1 - y0) * 0.12); y < Math.max(y1 - (y1 - y0) * 0.12, y0 + 1); y++) sides.push(at(x0, y), at(Math.max(x0, x1 - 1), y));
      const middle = (c: number) => sides.map((s) => s[c]).sort((a, b) => a - b)[sides.length >> 1];
      edge.set(id, [middle(0), middle(1), middle(2)]);
      continue;
    }
    const pixels = shelves.get(item.shelf) ?? [];
    shelves.set(item.shelf, pixels);
    for (let y = y0; y < Math.max(y1, y0 + 1); y++)
      for (let x = x0; x < Math.max(x1, x0 + 1); x++) {
        const [r, g, b] = at(x, y);
        pixels.push(0.21 * r + 0.72 * g + 0.07 * b);
      }
  }
  const light = new Map([...shelves].map(([shelf, pixels]) => [shelf, lightFor(pixels)]));
  return { light: new Map(solids.flatMap((s) => (atlas.at[s.id] ? [[s.id, s.item.art ? PRINTED : light.get(s.item.shelf)!] as const] : []))), edge };
}
