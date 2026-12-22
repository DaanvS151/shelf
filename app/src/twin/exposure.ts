/**
 * The light that a photo of a shelf was taken in, taken out again.
 *
 * A low shelf is dark in its photo, and so are the spines cut out of it. In the 3D room the shadow
 * of the shelf falls on them once more, which made whole shelves black. So for each shelf we look
 * how bright its lightest parts are, and bring them to where they would be in good light.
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

/** For every book with a picture on this sheet, how many times brighter it should be. */
export function exposures(solids: Solid[], atlas: Atlas, sheet: ImageBitmap): Map<Id, number> {
  const [w, h] = [Math.ceil(atlas.width / SMALLER), Math.ceil(atlas.height / SMALLER)];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const draw = canvas.getContext('2d', { willReadFrequently: true })!;
  draw.imageSmoothingQuality = 'low';
  draw.drawImage(sheet, 0, 0, w, h);
  const { data } = draw.getImageData(0, 0, w, h);
  const shelves = new Map<Id, number[]>();
  for (const { id, item } of solids) {
    const at = atlas.at[id];
    if (!at) continue;
    const pixels = shelves.get(item.shelf) ?? [];
    shelves.set(item.shelf, pixels);
    const [x0, y0, x1, y1] = [at[0], at[1], at[0] + at[2], at[1] + at[3]].map((v) => Math.round(v / SMALLER));
    for (let y = y0; y < Math.max(y1, y0 + 1); y++)
      for (let x = x0; x < Math.max(x1, x0 + 1); x++) {
        const i = ((h - 1 - y) * w + x) * 4; // the sheet stands on its head, as the graphics chip wants it
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]].map((v) => (v / 255) ** 2.2);
        pixels.push(0.21 * r + 0.72 * g + 0.07 * b);
      }
  }
  const light = new Map([...shelves].map(([shelf, pixels]) => [shelf, lightFor(pixels)]));
  return new Map(solids.flatMap((s) => (atlas.at[s.id] ? [[s.id, light.get(s.item.shelf)!] as const] : [])));
}
