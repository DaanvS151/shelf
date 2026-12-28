/**
 * Finds a bookcase in the pictures of a camera and stays with it.
 *
 * What it looks like is known: every book has the picture of its spine and its place, and together those are a picture of the
 * front. First that is recognised as a whole (features, match), which takes a moment. From then on it is followed from picture to
 * picture (follow): the camera's own picture from a moment ago, in the same light, says how the phone moved, and the
 * known front keeps saying where that was, so nothing drifts and it gets more exact the longer somebody looks.
 */
import { featuresOf, SIZE, type Features } from './features';
import { known, look, type Known } from './follow';
import { agreed, matched, nearby, sorted, type Drawers } from './match';
import { blurred, quarter, resized, shifted, warped, type Grey } from './picture';
import { after, back, fitWell, possible, put, scaled, sizeAt, type Pair, type Plane, type Point } from './plane';

/** The front of a bookcase as it should look, in millimetres. */
export interface Front {
  id: string;
  width: number;
  height: number;
  picture: Grey;
}

interface Learnt extends Front {
  drawers: Drawers;
  pieces: Known;
  /** From points of its picture to millimetres. */
  toFront: Plane;
}

export interface Sight {
  id: string;
  /** From millimetres on the front to points in the picture. */
  plane: Plane;
  /** How many places on the front say so by now. */
  count: number;
  /** How far the mark may be off, in millimetres. */
  loose: number;
}

/** Where a book is in the picture. */
export interface Mark {
  shape: Point[];
  /** How many places close to it are recognised. */
  near: number;
  /** How far it may be off, in millimetres. */
  off: number;
}

/** Seen from the side everything is narrower, so the front is learnt that way as well. */
const NARROW = 0.62;

export function learnt(front: Front): Learnt {
  const { picture, width, height } = front;
  const straight = featuresOf(picture, 2500);
  const aside = featuresOf(resized(blurred(picture, 0.8), Math.round(picture.w * NARROW), picture.h), 1500);
  const count = straight.count + aside.count;
  const at = new Float32Array(3 * count);
  const looks = new Uint8Array(straight.looks.length + aside.looks.length);
  const [fx, fy] = [width / picture.w, height / picture.h];
  for (let n = 0; n < straight.count; n++) at.set([(straight.at[3 * n] + 0.5) * fx, (straight.at[3 * n + 1] + 0.5) * fy, straight.at[3 * n + 2] * fx], 3 * n);
  for (let n = 0; n < aside.count; n++) at.set([((aside.at[3 * n] + 0.5) * fx) / NARROW, (aside.at[3 * n + 1] + 0.5) * fy, aside.at[3 * n + 2] * fx], 3 * (n + straight.count));
  looks.set(straight.looks);
  looks.set(aside.looks, straight.looks.length);
  return { ...front, drawers: sorted({ at, looks, count }), pieces: known(picture, 900), toFront: Float64Array.of(fx, 0, fx / 2, 0, fy, fy / 2, 0, 0, 1) };
}

/** A picture of the camera that the next ones are held against. */
interface Frame {
  pieces: Known;
  plane: Plane;
  /** What is known about where it is: x and y on the front, and in this picture. */
  pairs: Pair[];
  /** This picture in the last one that was seen. */
  now: Plane;
  size: number;
}

/** Ways to look: how steep the shelves run, and how narrow everything is. Straight on more often than from the side. */
const ASIDE: [slope: number, narrow: number][] = [[0, 1], [0, 1], [0.2, 0.75], [-0.2, 0.75], [0, 1], [0.35, 0.7], [-0.35, 0.7]];

/** The places in a picture that is first pushed into another shape: `m` makes the new one out of the old. */
function placesSeen(seen: Grey, m: Plane | undefined, most: number): Features {
  if (!m) return featuresOf(seen, most);
  const corners = [[0, 0], [seen.w, 0], [seen.w, seen.h], [0, seen.h]].map(([x, y]) => put(m, x, y));
  const [left, top] = [0, 1].map((k) => Math.min(...corners.map((c) => c[k])));
  const [w, h] = [Math.max(...corners.map((c) => c[0])) - left, Math.max(...corners.map((c) => c[1])) - top].map(Math.round);
  const from = back(after(Float64Array.of(1, 0, -left, 0, 1, -top, 0, 0, 1), m));
  const found = featuresOf(warped(seen, from, w, h), most);
  let count = 0;
  for (let n = 0; n < found.count; n++) {
    const [x, y] = put(from, found.at[3 * n], found.at[3 * n + 1]);
    if (x < 6 || y < 6 || x > seen.w - 6 || y > seen.h - 6) continue; // on the edge of the picture itself
    found.at.set([x, y, found.at[3 * n + 2]], 3 * count);
    found.looks.copyWithin(count * SIZE, n * SIZE, (n + 1) * SIZE);
    count++;
  }
  return { ...found, count };
}

/** What makes the front look straight in the middle of the picture. Nothing when it does so already. */
function straightener(plane: Plane, seen: Grey, front: Front): Plane | undefined {
  const at = put(back(plane), seen.w / 2, seen.h / 2);
  const [x, y] = [Math.max(0, Math.min(front.width, at[0])), Math.max(0, Math.min(front.height, at[1]))];
  const o = put(plane, x, y);
  const [p, q] = [put(plane, x + 1, y), put(plane, x, y + 1)];
  const [a, b, c, d] = [p[0] - o[0], q[0] - o[0], p[1] - o[1], q[1] - o[1]];
  const size = Math.sqrt(a * d - b * c);
  const m = Float64Array.of((size * d) / (a * d - b * c), (-size * b) / (a * d - b * c), 0, (-size * c) / (a * d - b * c), (size * a) / (a * d - b * c), 0, 0, 0, 1);
  return Math.abs(m[0] - 1) + Math.abs(m[4] - 1) + Math.abs(m[1]) + Math.abs(m[3]) < 0.12 ? undefined : m;
}

const ENOUGH = 14;
/** So many pictures in a row may be missed, as a shake is over soon. */
const SHAKE = 3;
const KEPT = 700;
const TINY = 8;
const tiny = (seen: Grey) => resized(quarter(seen), Math.round(seen.w / TINY), Math.round(seen.h / TINY));

export class Finder {
  private fronts: Learnt[] = [];
  private frame?: Frame;
  private on?: Learnt;
  private turn = 0;
  private missed = 0;
  /** The last picture that it was followed in, very small. */
  private last?: Grey;

  learn(front: Front) {
    this.fronts.push(learnt(front));
  }

  /** These are looked for first. */
  first(ids: string[]) {
    const rank = (front: Front) => (ids.includes(front.id) ? ids.indexOf(front.id) : ids.length);
    this.fronts.sort((a, b) => rank(a) - rank(b));
  }

  forget() {
    this.frame = undefined;
  }

  /** `seen` in grey, some 640 points along its longest side. */
  see(seen: Grey): Sight | undefined {
    if (!this.frame) return this.recognise(seen);
    const sight = this.follow(seen);
    if (sight || this.missed <= SHAKE) return sight;
    // It can't have gone far: around where it was is sooner looked through than everything.
    this.again(seen);
    if (this.missed > SHAKE) this.frame = undefined;
    return this.frame && this.sight();
  }

  get following() {
    return Boolean(this.frame);
  }

  private recognise(seen: Grey): Sight | undefined {
    if (!this.fronts.length) return undefined;
    // Two looks out of three are for the one that is wanted.
    const n = this.turn++;
    const front = this.fronts[n % 3 === 2 ? 1 + (Math.floor(n / 3) % Math.max(1, this.fronts.length - 1)) : 0] ?? this.fronts[0];
    const loose = Math.max(2.5, seen.w / 250);
    const [slope, narrow] = ASIDE[n % ASIDE.length];
    const places = placesSeen(seen, slope || narrow !== 1 ? Float64Array.of(1 / narrow, 0, 0, -slope / narrow, 1, 0, 0, 0, 1) : undefined, n % 2 ? 1400 : 800);
    const first = agreed(matched(places, front.drawers), front.width, front.height, loose);
    if (!first) return undefined;
    const pairs = this.closer(front, seen, first.plane);
    const plane = pairs && fitWell(pairs, first.plane, loose, 6);
    if (!plane || !possible(plane, front.width, front.height)) return undefined;
    this.on = front;
    this.start(front, seen, plane, pairs.filter(fits(plane, 4)));
    return this.sight();
  }

  /**
   * Whether it stands up to a closer look: straightened, as it is known how by now, and over all of the front. Gives everything
   * that says so.
   */
  private closer(front: Learnt, seen: Grey, from: Plane): Pair[] | undefined {
    const loose = Math.max(2.5, seen.w / 250);
    const places = placesSeen(seen, straightener(from, seen, front), 1200);
    let plane: Plane | undefined = from;
    let pairs: Pair[] = [];
    for (const reach of [40, 24, 14, 9]) {
      pairs = nearby(places, front.drawers.features, plane, reach);
      plane = fitWell(pairs, plane, reach / 4, 5);
      if (!plane || !possible(plane, front.width, front.height)) return undefined;
    }
    const good = pairs.filter(fits(plane, loose));
    if (good.length < 18 || good.length < 0.35 * pairs.length) return undefined;
    return [...good, ...this.held(front, seen, plane, 6)];
  }

  /** For when it isn't sure of the place that somebody looks for: takes as long as recognising it. */
  again(seen: Grey) {
    const { frame, on } = this;
    if (!frame || !on) return;
    const h = after(frame.now, frame.plane);
    const pairs = this.closer(on, seen, h);
    const plane = pairs && fitWell(pairs, h, 3, 6);
    if (plane && possible(plane, on.width, on.height)) this.start(on, seen, plane, pairs.filter(fits(plane, 4)));
  }

  private held(front: Learnt, seen: Grey, plane: Plane, reach: number): Pair[] {
    const { pairs } = look(front.pieces, seen, after(plane, front.toFront), reach, 140, 0.6);
    return pairs.map(([x, y, u, v, weight]) => {
      const [a, b] = put(front.toFront, x, y);
      return [a, b, u, v, weight];
    });
  }

  private start(front: Learnt, seen: Grey, plane: Plane, pairs: Pair[]) {
    const there = back(plane);
    const edge = 0.02 * front.width;
    const inside = (u: number, v: number) => {
      const [x, y] = put(there, u, v);
      return x > -edge && y > -edge && x < front.width + edge && y < front.height + edge;
    };
    this.frame = { pieces: known(seen, 420, 28, inside), plane, pairs, now: scaled(1), size: seen.w };
    this.missed = 0;
    this.last = tiny(seen);
  }

  private follow(seen: Grey): Sight | undefined {
    const [frame, front] = [this.frame!, this.on!];
    const small = tiny(seen);
    // A jerk of the hand, or a while without looking: first how far the picture went as a whole.
    let moved = this.moved(frame, seen);
    if (!moved && this.last) {
      const jump = shifted(this.last, small);
      if (jump) {
        const before = frame.now;
        const [dx, dy, size] = jump;
        const [cx, cy] = [seen.w / 2, seen.h / 2];
        frame.now = after(Float64Array.of(size, 0, cx - size * cx + TINY * dx, 0, size, cy - size * cy + TINY * dy, 0, 0, 1), before);
        moved = this.moved(frame, seen);
        if (!moved) frame.now = before;
      }
    }
    if (!moved) {
      this.missed++;
      return undefined;
    }
    this.missed = 0;
    this.last = small;
    frame.now = moved;
    // What the front says now is put where it lies in the frame, with all that it said before.
    const h = after(moved, frame.plane);
    const there = back(moved);
    const fresh = this.turn++ % 2 && frame.pairs.length > 200 ? [] : this.held(front, seen, h, 5).filter(fits(h, 6));
    for (const [x, y, u, v, weight] of fresh) frame.pairs.push([x, y, ...put(there, u, v), weight]);
    if (frame.pairs.length > KEPT) frame.pairs.splice(0, frame.pairs.length - KEPT);
    if (fresh.length > 5) {
      const plane = fitWell(frame.pairs, frame.plane, 2.5, 3);
      if (plane && possible(after(moved, plane), front.width, front.height)) frame.plane = plane;
    }
    const sight = this.sight();
    // From another distance or another side the frame no longer serves, so this picture takes its place.
    const [cx, cy] = [seen.w / 2, seen.h / 2];
    const [x, y] = put(moved, cx, cy);
    const size = sizeAt(moved, cx, cy);
    if (size < 0.85 || size > 1.12 || Math.hypot(x - cx, y - cy) > 0.22 * Math.min(seen.w, seen.h)) {
      const pairs = frame.pairs.map(([a, b, u, v, w]): Pair => [a, b, ...put(moved, u, v), w]);
      this.start(front, seen, after(moved, frame.plane), pairs);
    }
    return sight;
  }

  /** How the frame lies in this picture. First in a quarter of the size, for a large movement, and then exactly. */
  private moved(frame: Frame, seen: Grey): Plane | undefined {
    let h = frame.now;
    const small = quarter(seen);
    const down = scaled(1 / 4);
    const coarse = look(frame.pieces, small, after(down, h), 8, 60, 0.7).pairs;
    if (coarse.length >= 6) {
      const start = pushed(after(down, h), coarse);
      const found = coarse.length >= 12 ? fitWell(coarse, start, 2) : start;
      if (found) h = after(back(down), found);
    }
    const { pairs, asked } = look(frame.pieces, seen, h, 5, 120, 0.7);
    if (pairs.length < ENOUGH) return undefined;
    const plane = fitWell(pairs, pushed(h, pairs), 1.6, 5);
    if (!plane) return undefined;
    const good = pairs.filter(fits(plane, 2)).length;
    return good >= ENOUGH && good > 0.25 * asked ? plane : undefined;
  }

  private sight(): Sight {
    const { frame, on } = this;
    const { plane, pairs, now } = frame!;
    const good = pairs.filter(fits(plane, 2.5)).length;
    const mm = 1 / sizeAt(plane, on!.width / 2, on!.height / 2);
    return { id: on!.id, plane: after(now, plane), count: good, loose: (2 * mm) / Math.sqrt(Math.max(1, good / 30)) };
  }

  /**
   * Where a book lies in the picture that was seen last. The spines don't stand in one flat plane, and what is deeper in moves
   * when somebody looks from the side, so the places round it say how far it is from where the front has it.
   */
  mark(shape: Point[], far = 260): Mark | undefined {
    const { frame } = this;
    if (!frame) return undefined;
    const h = after(frame.now, frame.plane);
    const [x, y] = [0, 1].map((k) => shape.reduce((sum, p) => sum + p[k], 0) / shape.length);
    let [dx, dy, all, rest] = [0, 0, 0, 0];
    const places = new Set<number>();
    for (const [a, b, u, v, weight = 1] of frame.pairs) {
      const off = ((a - x) ** 2 + (b - y) ** 2) / far ** 2;
      if (off > 1) continue;
      const [p, q] = put(frame.plane, a, b);
      const [ex, ey] = [u - p, v - q];
      if (ex * ex + ey * ey > 36) continue;
      const w = weight * (1 - off) ** 2;
      dx += w * ex;
      dy += w * ey;
      all += w;
      rest += w * (ex * ex + ey * ey);
      places.add(Math.round(a / 8) * 1000 + Math.round(b / 8));
    }
    const size = sizeAt(h, x, y) / sizeAt(frame.plane, x, y);
    const [mx, my] = [(size * dx) / (all + 3), (size * dy) / (all + 3)];
    const spread = all ? Math.sqrt(Math.max(0, rest / all - (dx / all) ** 2 - (dy / all) ** 2)) : 0;
    const near = places.size;
    return {
      shape: shape.map(([a, b]) => {
        const [u, v] = put(h, a, b);
        return [u + mx, v + my];
      }),
      near,
      off: near ? (0.5 + (2 * spread) / Math.sqrt(near)) / sizeAt(frame.plane, x, y) : Infinity,
    };
  }
}

const fits = (h: Plane, loose: number) => ([x, y, u, v]: Pair) => {
  const [a, b] = put(h, x, y);
  return Math.hypot(a - u, b - v) < loose;
};

/** Moved as a whole by what most pieces say: a good start when the phone went fast. */
function pushed(h: Plane, pairs: Pair[]): Plane {
  const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1];
  const off = pairs.map(([x, y, u, v]) => {
    const [a, b] = put(h, x, y);
    return [u - a, v - b];
  });
  const [dx, dy] = [middle(off.map((o) => o[0])), middle(off.map((o) => o[1]))];
  return after(Float64Array.of(1, 0, dx, 0, 1, dy, 0, 0, 1), h);
}
