/** Pictures in grey, for a computer to look at. */
export interface Grey {
  w: number;
  h: number;
  data: Float32Array;
}

export const grey = (w: number, h: number): Grey => ({ w, h, data: new Float32Array(w * h) });

export function greyOf(pixels: Uint8ClampedArray | Uint8Array, w: number, h: number): Grey {
  const out = grey(w, h);
  for (let n = 0, p = 0; n < out.data.length; n++, p += 4) out.data[n] = 0.3 * pixels[p] + 0.59 * pixels[p + 1] + 0.11 * pixels[p + 2];
  return out;
}

/** Written out for each reach, as this is most of the work: a short loop for every point takes twice as long. */
export function blurred(from: Grey, sigma: number): Grey {
  const reach = Math.min(5, Math.max(2, Math.round(2.6 * sigma)));
  const parts = [0, 1, 2, 3, 4, 5].map((n) => (n > reach ? 0 : Math.exp((-n * n) / (2 * sigma * sigma))));
  const sum = parts.reduce((all, v, n) => all + (n ? 2 * v : v), 0);
  const [a, b, c, d, e, f] = parts.map((v) => v / sum);
  const { w, h, data } = from;
  const mid = new Float32Array(w * h);
  const line = new Float32Array(w + 10);
  for (let y = 0; y < h; y++) {
    const at = y * w;
    for (let x = 0; x < w; x++) line[x + 5] = data[at + x];
    for (let n = 0; n < 5; n++) {
      line[n] = data[at];
      line[w + 5 + n] = data[at + w - 1];
    }
    if (reach < 4) for (let x = 0, k = 5; x < w; x++, k++) mid[at + x] = a * line[k] + b * (line[k - 1] + line[k + 1]) + c * (line[k - 2] + line[k + 2]) + d * (line[k - 3] + line[k + 3]);
    else for (let x = 0, k = 5; x < w; x++, k++) mid[at + x] = a * line[k] + b * (line[k - 1] + line[k + 1]) + c * (line[k - 2] + line[k + 2]) + d * (line[k - 3] + line[k + 3]) + e * (line[k - 4] + line[k + 4]) + f * (line[k - 5] + line[k + 5]);
  }
  const out = grey(w, h);
  const to = out.data;
  for (let y = 0; y < h; y++) {
    const at = y * w;
    const row = (n: number) => Math.max(0, Math.min(h - 1, y + n)) * w;
    const [u1, d1, u2, d2, u3, d3] = [row(-1), row(1), row(-2), row(2), row(-3), row(3)];
    for (let x = 0; x < w; x++) to[at + x] = a * mid[at + x] + b * (mid[u1 + x] + mid[d1 + x]) + c * (mid[u2 + x] + mid[d2 + x]) + d * (mid[u3 + x] + mid[d3 + x]);
    if (reach < 4) continue;
    const [u4, d4, u5, d5] = [row(-4), row(4), row(-5), row(5)];
    for (let x = 0; x < w; x++) to[at + x] += e * (mid[u4 + x] + mid[d4 + x]) + f * (mid[u5 + x] + mid[d5 + x]);
  }
  return out;
}

/** In another size; for a smaller one it should be blurred first. */
export function resized(from: Grey, w: number, h: number): Grey {
  const out = grey(w, h);
  const [fx, fy] = [from.w / w, from.h / h];
  for (let y = 0; y < h; y++) {
    const v = Math.min(from.h - 1.001, Math.max(0, (y + 0.5) * fy - 0.5));
    const top = Math.floor(v) * from.w;
    const b = v - Math.floor(v);
    for (let x = 0; x < w; x++) {
      const u = Math.min(from.w - 1.001, Math.max(0, (x + 0.5) * fx - 0.5));
      const left = Math.floor(u);
      const a = u - left;
      const n = top + left;
      const d = from.data;
      out.data[y * w + x] = (1 - b) * ((1 - a) * d[n] + a * d[n + 1]) + b * ((1 - a) * d[n + from.w] + a * d[n + from.w + 1]);
    }
  }
  return out;
}

/** Smaller and smaller; each is `step` times the one before. */
export function smaller(from: Grey, step: number, least: number): { scale: number; picture: Grey }[] {
  const out = [{ scale: 1, picture: from }];
  const need = 0.45 * Math.sqrt(1 / (step * step) - 1) + 0.15;
  for (;;) {
    const last = out[out.length - 1];
    const [w, h] = [Math.round(last.picture.w * step), Math.round(last.picture.h * step)];
    if (Math.min(w, h) < least) return out;
    out.push({ scale: w / from.w, picture: resized(blurred(last.picture, need), w, h) });
  }
}

/** In a quarter of the size, each point the average of sixteen. */
export function quarter({ w, h, data }: Grey): Grey {
  const out = grey(w >> 2, h >> 2);
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      let sum = 0;
      for (let j = 0, n = 4 * (y * w + x); j < 4; j++, n += w) sum += data[n] + data[n + 1] + data[n + 2] + data[n + 3];
      out.data[y * out.w + x] = sum / 16;
    }
  }
  return out;
}

/** Seen another way: `from` tells for a point of the new picture where it is in this one. What falls outside is grey. */
export function warped(picture: Grey, from: ArrayLike<number>, w: number, h: number): Grey {
  const out = grey(w, h);
  const { data } = picture;
  const [right, bottom] = [picture.w - 1.001, picture.h - 1.001];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const z = from[6] * x + from[7] * y + from[8];
      const u = (from[0] * x + from[1] * y + from[2]) / z;
      const v = (from[3] * x + from[4] * y + from[5]) / z;
      if (!(u >= 0 && v >= 0 && u < right && v < bottom)) {
        out.data[y * w + x] = 90;
        continue;
      }
      const [x0, y0] = [u | 0, v | 0];
      const [a, b] = [u - x0, v - y0];
      const n = y0 * picture.w + x0;
      out.data[y * w + x] = (1 - b) * ((1 - a) * data[n] + a * data[n + 1]) + b * ((1 - a) * data[n + picture.w] + a * data[n + picture.w + 1]);
    }
  }
  return out;
}

/** Somebody who walks up to it sees it this much larger after a while without looking. */
const LARGER = [1, 1.15, 0.87, 1.32];

/**
 * How far the whole picture went from one moment to the next, and how much larger it became round its middle, for small pictures
 * of the same size. Nothing when it isn't clear.
 */
export function shifted(before: Grey, now: Grey): [x: number, y: number, size: number] | undefined {
  const { w, h } = now;
  if (before.w !== w || before.h !== h) return undefined;
  let best: [number, number, number] | undefined;
  let most = 0.55;
  for (const size of LARGER) {
    const was = size === 1 ? before : warped(before, [1 / size, 0, (w / 2) * (1 - 1 / size), 0, 1 / size, (h / 2) * (1 - 1 / size), 0, 0, 1], w, h);
    const [like, x, y] = overlaid(was, now, Math.round(w * 0.36), Math.round(h * 0.36));
    if (like > most + (best ? 0.02 : 0)) [most, best] = [like, [x, y, size]];
    if (most > 0.93) break;
  }
  return best;
}

/** How alike the two are where they lie over each other, at the best of all places. */
function overlaid(before: Grey, now: Grey, far: number, high: number): [like: number, x: number, y: number] {
  const { w, h } = now;
  let [best, bx, by] = [-1, 0, 0];
  for (let dy = -high; dy <= high; dy++) {
    for (let dx = -far; dx <= far; dx++) {
      let [n, a, b, aa, bb, ab] = [0, 0, 0, 0, 0, 0];
      for (let y = Math.max(0, dy), end = Math.min(h, h + dy); y < end; y += 2) {
        for (let x = Math.max(0, dx), last = Math.min(w, w + dx), k = y * w, m = (y - dy) * w - dx; x < last; x += 2) {
          const [p, q] = [before.data[m + x], now.data[k + x]];
          n++;
          a += p;
          b += q;
          aa += p * p;
          bb += q * q;
          ab += p * q;
        }
      }
      const like = (n * ab - a * b) / Math.sqrt((n * aa - a * a) * (n * bb - b * b) || 1);
      if (like > best) [best, bx, by] = [like, dx, dy];
    }
  }
  return [best, bx, by];
}
