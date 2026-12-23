/** Working on photos in the page: cutting, straightening and scaling. */
import type { Box, Matrix, Point } from '../data/types';
import { bounds, project } from '../lib/geometry';

/** Long work in short pieces: called after every piece, it lets the page draw and react when it's time for that. */
export function breather(): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < 12) return;
    await new Promise((next) => setTimeout(next));
    since = performance.now();
  };
}

export async function load(photo: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(photo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error("That file isn't a photo I can open");
  }
}

const canvas = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });

const toBlob = (from: HTMLCanvasElement, type = 'image/jpeg', quality = 0.86) =>
  new Promise<Blob>((done, fail) => from.toBlob((b) => (b ? done(b) : fail(new Error('No picture'))), type, quality));

/** A part of a picture (in its own pixels), scaled down to at most `longest`. */
export async function cut(from: ImageBitmap, [x0, y0, x1, y1]: Box, longest = 1600, quality?: number): Promise<Blob> {
  const [w, h] = [x1 - x0, y1 - y0];
  const k = Math.min(1, longest / Math.max(w, h));
  const to = canvas(w * k, h * k);
  const pen = to.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(from, x0, y0, w, h, 0, 0, to.width, to.height);
  return toBlob(to, undefined, quality);
}

/** A picture as text, to be kept among other text, and back. */
export async function asText(picture: Blob): Promise<string> {
  let bytes = '';
  for (const byte of new Uint8Array(await picture.arrayBuffer())) bytes += String.fromCharCode(byte);
  return btoa(bytes);
}
export const fromText = (text: string) => new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });

/** The whole photo and, where that shows more, closer views of its parts from left to right. */
export async function views(from: ImageBitmap, most: number): Promise<Blob[]> {
  const all = [await cut(from, [0, 0, from.width, from.height], 1500)];
  const parts = Math.min(most - 1, Math.max(from.width, from.height) > 1900 ? (from.width > from.height * 1.15 ? 3 : 2) : 0);
  for (let n = 0; n < parts; n++) {
    const step = 1 / parts;
    const [a, b] = [Math.max(0, n * step - 0.04), Math.min(1, (n + 1) * step + 0.04)];
    all.push(await cut(from, from.width >= from.height ? [a * from.width, 0, b * from.width, from.height] : [0, a * from.height, from.width, b * from.height], 1500));
  }
  return all;
}

/** Straightens a four-sided part of a photo: `to` maps the wanted picture (0 to 1) onto the photo. */
export async function straighten(from: ImageBitmap, to: Matrix, width: number, height: number): Promise<Blob> {
  // Only the pixels around that part are read: a whole photo is 50 MB of them.
  const [x0, y0, x1, y1] = bounds(([[0, 0], [1, 0], [1, 1], [0, 1]] as Point[]).map((p) => project(to, p)));
  const [left, top] = [Math.max(0, Math.floor(x0) - 1), Math.max(0, Math.floor(y0) - 1)];
  const source = canvas(Math.min(from.width, Math.ceil(x1) + 2) - left, Math.min(from.height, Math.ceil(y1) + 2) - top);
  const look = source.getContext('2d', { willReadFrequently: true })!;
  look.drawImage(from, left, top, source.width, source.height, 0, 0, source.width, source.height);
  const [w, h] = [source.width, source.height];
  const seen = look.getImageData(0, 0, w, h).data;
  const target = canvas(width, height);
  const pen = target.getContext('2d')!;
  const out = pen.createImageData(target.width, target.height);
  const [[a, b, c], [d, e, f], [g, i, j]] = to;
  const breathe = breather();
  for (let y = 0, o = 0; y < target.height; y++) {
    const v = (y + 0.5) / target.height;
    for (let x = 0; x < target.width; x++, o += 4) {
      const u = (x + 0.5) / target.width;
      const far = g * u + i * v + j;
      const px = (a * u + b * v + c) / far - 0.5 - left;
      const py = (d * u + e * v + f) / far - 0.5 - top;
      const col = Math.min(w - 2, Math.max(0, Math.floor(px)));
      const line = Math.min(h - 2, Math.max(0, Math.floor(py)));
      const fx = Math.min(1, Math.max(0, px - col));
      const fy = Math.min(1, Math.max(0, py - line));
      const at = (line * w + col) * 4;
      const below = at + w * 4;
      for (let k = 0; k < 3; k++) {
        out.data[o + k] = (seen[at + k] * (1 - fx) + seen[at + 4 + k] * fx) * (1 - fy) + (seen[below + k] * (1 - fx) + seen[below + 4 + k] * fx) * fy;
      }
      out.data[o + 3] = 255;
    }
    await breathe();
  }
  pen.putImageData(out, 0, 0);
  return toBlob(target);
}

/** A part of a front, in millimetres, as a mapping for `straighten`. */
export const partOf = (m: Matrix, [x0, y0, x1, y1]: Box): Matrix =>
  m.map(([a, b, c]) => [a * (x1 - x0), b * (y1 - y0), a * x0 + b * y0 + c]) as Matrix;

/** A spine to be read, along its length: once turned each way, as titles run up on some books and down on others. */
export async function bothWays(spine: Blob, longest = 1400): Promise<Blob> {
  const image = await createImageBitmap(spine);
  const upright = image.height > image.width;
  const [length, thick] = upright ? [image.height, image.width] : [image.width, image.height];
  const k = Math.min(3, longest / length);
  const [w, h] = [Math.round(length * k), Math.round(thick * k)];
  const to = canvas(w, 2 * h + 12);
  const pen = to.getContext('2d')!;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, w, 2 * h + 12);
  [upright ? -90 : 0, upright ? 90 : 180].forEach((turn, n) => {
    pen.setTransform(1, 0, 0, 1, w / 2, h / 2 + n * (h + 12));
    pen.rotate((turn * Math.PI) / 180);
    pen.drawImage(image, (-image.width * k) / 2, (-image.height * k) / 2, image.width * k, image.height * k);
  });
  image.close();
  return toBlob(to);
}

/** The colour a spine makes on you: the average of its middle, a little stronger. */
export async function colourOf(picture: Blob): Promise<string | undefined> {
  const image = await createImageBitmap(picture);
  const small = canvas(8, 8);
  const pen = small.getContext('2d')!;
  pen.drawImage(image, image.width * 0.2, image.height * 0.1, image.width * 0.6, image.height * 0.8, 0, 0, 8, 8);
  image.close();
  const { data } = pen.getImageData(0, 0, 8, 8);
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += data[i + c] / 64;
  return `#${sum.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** All spines of a bookcase on one sheet for the 3D view (backend services/atlas.py). */
export async function sheet(spines: { id: string; picture: Blob; longest: number }[]): Promise<{ picture: Blob; width: number; height: number; at: Record<string, [number, number, number, number]> }> {
  const width = 2048;
  const images = await Promise.all(spines.map(async (s) => ({ ...s, image: await createImageBitmap(s.picture) })));
  for (let shrink = 1; ; shrink *= 0.93) {
    const sizes = images.map(({ image, longest }) => {
      const k = Math.min(1, (1.6 * longest) / Math.max(image.width, image.height)) * shrink;
      return [Math.max(2, Math.round(image.width * k)), Math.max(2, Math.round(image.height * k))];
    });
    const rows: { top: number; height: number; filled: number }[] = [];
    let bottom = 0;
    const at: Record<string, [number, number, number, number]> = {};
    for (const n of images.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1])) {
      const [w, h] = sizes[n];
      let row = rows.find((r) => r.filled + w + 4 <= width && h + 4 <= r.height);
      if (!row) {
        row = { top: bottom, height: h + 4, filled: 0 };
        rows.push(row);
        bottom += h + 4;
      }
      at[images[n].id] = [row.filled + 2, row.top + 2, w, h];
      row.filled += w + 4;
    }
    if (bottom > 4096) continue;
    const to = canvas(width, Math.max(64, Math.ceil(bottom / 64) * 64));
    const pen = to.getContext('2d')!;
    pen.fillStyle = '#5a5a5a';
    pen.fillRect(0, 0, to.width, to.height);
    pen.imageSmoothingQuality = 'high';
    for (const { id, image } of images) {
      const [x, y, w, h] = at[id];
      pen.drawImage(image, x - 2, y - 2, w + 4, h + 4); // its edge runs on into the gap
      pen.drawImage(image, x, y, w, h);
      image.close();
    }
    return { picture: await toBlob(to, 'image/jpeg', 0.88), width, height: to.height, at };
  }
}
