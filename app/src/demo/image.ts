/** Working on photos in the page: cutting, straightening and scaling. */
import type { Matrix, Point } from '../data/types';
import { project } from '../lib/geometry';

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
export async function cut(from: ImageBitmap, [x0, y0, x1, y1]: [number, number, number, number], longest = 1600): Promise<Blob> {
  const [w, h] = [x1 - x0, y1 - y0];
  const k = Math.min(1, longest / Math.max(w, h));
  const to = canvas(w * k, h * k);
  const pen = to.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(from, x0, y0, w, h, 0, 0, to.width, to.height);
  return toBlob(to);
}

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
export function straighten(from: ImageBitmap, to: (p: Point) => Point, width: number, height: number): Promise<Blob> {
  const source = canvas(from.width, from.height);
  const look = source.getContext('2d', { willReadFrequently: true })!;
  look.drawImage(from, 0, 0);
  const seen = look.getImageData(0, 0, from.width, from.height).data;
  const target = canvas(width, height);
  const pen = target.getContext('2d')!;
  const out = pen.createImageData(target.width, target.height);
  for (let y = 0; y < target.height; y++) {
    for (let x = 0; x < target.width; x++) {
      const [px, py] = to([(x + 0.5) / target.width, (y + 0.5) / target.height]);
      const [x0, y0] = [Math.min(from.width - 2, Math.max(0, Math.floor(px - 0.5))), Math.min(from.height - 2, Math.max(0, Math.floor(py - 0.5)))];
      const [fx, fy] = [Math.min(1, Math.max(0, px - 0.5 - x0)), Math.min(1, Math.max(0, py - 0.5 - y0))];
      const [i, j, o] = [(y0 * from.width + x0) * 4, ((y0 + 1) * from.width + x0) * 4, (y * target.width + x) * 4];
      for (let c = 0; c < 3; c++) {
        out.data[o + c] = (seen[i + c] * (1 - fx) + seen[i + 4 + c] * fx) * (1 - fy) + (seen[j + c] * (1 - fx) + seen[j + 4 + c] * fx) * fy;
      }
      out.data[o + 3] = 255;
    }
  }
  pen.putImageData(out, 0, 0);
  return toBlob(target);
}

/** A part of a front, in millimetres, as a mapping for `straighten`. */
export const partOf =
  (m: Matrix, [x0, y0, x1, y1]: [number, number, number, number]) =>
  ([u, v]: Point): Point =>
    project(m, [x0 + u * (x1 - x0), y0 + v * (y1 - y0)]);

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
