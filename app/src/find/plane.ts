/** From one flat thing to another, as a camera sees it: nine numbers, row by row. The front of a bookcase in millimetres lies in the picture this way. */
export type Plane = Float64Array;
export type Point = [x: number, y: number];
/** x, y there and x, y here, and how much it counts. */
export type Pair = [x: number, y: number, u: number, v: number, weight?: number];

export function put(h: ArrayLike<number>, x: number, y: number): Point {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}

/** First b, then a. */
export function after(a: ArrayLike<number>, b: ArrayLike<number>): Plane {
  const out = new Float64Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) out[3 * r + c] += a[3 * r + k] * b[3 * k + c];
  return out.map((v) => v / out[8]);
}

export function back(h: ArrayLike<number>): Plane {
  const [a, b, c, d, e, f, g, i, j] = Array.from(h);
  const out = Float64Array.of(e * j - f * i, c * i - b * j, b * f - c * e, f * g - d * j, a * j - c * g, c * d - a * f, d * i - e * g, b * g - a * i, a * e - b * d);
  return out.map((v) => v / out[8]);
}

export const scaled = (x: number, y = x): Plane => Float64Array.of(x, 0, 0, 0, y, 0, 0, 0, 1);

/** How many times larger a small thing gets at this place. */
export function sizeAt(h: ArrayLike<number>, x: number, y: number): number {
  const w = h[6] * x + h[7] * y + h[8];
  return Math.sqrt(Math.abs((h[0] * h[4] - h[1] * h[3]) * h[8] + (h[1] * h[5] - h[2] * h[4]) * h[6] + (h[2] * h[3] - h[0] * h[5]) * h[7])) / Math.abs(w) ** 1.5;
}

const M = new Float64Array(72);
/** Solves the eight equations in M. */
function solved(): Float64Array | undefined {
  for (let c = 0; c < 8; c++) {
    let best = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(M[9 * r + c]) > Math.abs(M[9 * best + c])) best = r;
    const top = M[9 * best + c];
    if (Math.abs(top) < 1e-12) return undefined;
    for (let k = c; k < 9; k++) [M[9 * c + k], M[9 * best + k]] = [M[9 * best + k], M[9 * c + k]];
    for (let r = c + 1; r < 8; r++) {
      const f = M[9 * r + c] / M[9 * c + c];
      if (f) for (let k = c; k < 9; k++) M[9 * r + k] -= f * M[9 * c + k];
    }
  }
  const x = new Float64Array(9);
  x[8] = 1;
  for (let r = 7; r >= 0; r--) {
    let v = M[9 * r + 8];
    for (let k = r + 1; k < 8; k++) v -= M[9 * r + k] * x[k];
    x[r] = v / M[9 * r + r];
  }
  return x;
}

const row = new Float64Array(9);
function add(weight: number) {
  for (let r = 0; r < 8; r++) {
    const f = weight * row[r];
    if (f) for (let c = 0; c < 9; c++) M[9 * r + c] += f * row[c];
  }
}

/** The plane that fits these pairs best. Four are enough. */
export function fit(pairs: Pair[]): Plane | undefined {
  if (pairs.length < 4) return undefined;
  // Round nought and about one large, or the numbers run away.
  const n = pairs.length;
  const m = [0, 0, 0, 0];
  for (const p of pairs) for (let k = 0; k < 4; k++) m[k] += p[k]! / n;
  let [s, t] = [0, 0];
  for (const p of pairs) {
    s += Math.hypot(p[0] - m[0], p[1] - m[1]) / n;
    t += Math.hypot(p[2] - m[2], p[3] - m[3]) / n;
  }
  if (!(s > 0 && t > 0)) return undefined;
  M.fill(0);
  for (const [px, py, pu, pv, weight = 1] of pairs) {
    if (!weight) continue;
    const [x, y, u, v] = [(px - m[0]) / s, (py - m[1]) / s, (pu - m[2]) / t, (pv - m[3]) / t];
    row.set([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    add(weight);
    row.set([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    add(weight);
  }
  const h = solved();
  if (!h) return undefined;
  const found = after(after(Float64Array.of(t, 0, m[2], 0, t, m[3], 0, 0, 1), h), Float64Array.of(1 / s, 0, -m[0] / s, 0, 1 / s, -m[1] / s, 0, 0, 1));
  return found.every(Number.isFinite) ? found : undefined;
}

/** The same, and whoever lies far off counts for little. `loose` is what a good one may be off, in the picture. */
export function fitWell(pairs: Pair[], from: Plane, loose: number, rounds = 4): Plane | undefined {
  let h: Plane | undefined = from;
  for (let n = 0; n < rounds && h; n++) {
    const now: Plane = h;
    h = fit(
      pairs.map(([x, y, u, v, weight = 1]) => {
        const [a, b] = put(now, x, y);
        const off = ((a - u) ** 2 + (b - v) ** 2) / loose ** 2;
        return [x, y, u, v, off > 9 ? 0 : weight / (1 + off) ** 2];
      }),
    );
  }
  return h;
}

/** Whether a camera that somebody holds upright can see the front of a bookcase like this: not mirrored, not on its side, nothing behind the phone. */
export function possible(h: ArrayLike<number>, width: number, height: number): boolean {
  const corners: Point[] = [];
  for (const [x, y] of [[0, 0], [width, 0], [width, height], [0, height]]) {
    if (h[6] * x + h[7] * y + h[8] <= 0.05) return false;
    corners.push(put(h, x, y));
  }
  const [a, b, c, d] = corners;
  const turn = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
  if (!(turn(a, b, c) > 0 && turn(b, c, d) > 0 && turn(c, d, a) > 0 && turn(d, a, b) > 0)) return false;
  const long = (p: Point, q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [top, right, bottom, left] = [long(a, b), long(b, c), long(d, c), long(a, d)];
  if (Math.max(top / bottom, bottom / top, left / right, right / left) > 5) return false;
  const shape = (top + bottom) / (left + right) / (width / height);
  if (shape < 0.3 || shape > 2.2) return false;
  // Upright: a shelf doesn't run steeper than this in the middle of it.
  const [o, x, y] = [put(h, width / 2, height / 2), put(h, width / 2 + 10, height / 2), put(h, width / 2, height / 2 + 10)];
  return x[0] > o[0] && y[1] > o[1] && Math.abs(x[1] - o[1]) < 0.9 * (x[0] - o[0]) && Math.abs(y[0] - o[0]) < 0.9 * (y[1] - o[1]);
}
