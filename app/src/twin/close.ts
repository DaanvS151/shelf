/**
 * Sharp spines for close by. The one sheet with all books is enough to read a shelf from where you
 * stand. When the camera sets off for a shelf, the books there get their full picture on a second
 * sheet. It has two halves: the next view is laid out on one, out of sight, while the last is still
 * shown from the other. Only when all of it is there it comes up over the last one, all books at once.
 */
import { LinearFilter, SRGBColorSpace, Texture, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { Id } from '../data/types';
import type { Books } from './books';
import { bytes } from '../api';
import { later } from '../lib/patient';
import { DOTS, meanOf } from './exposure';

const HALF = 2048;
const GAP = 2;
const FINEST = 6400; // pixels per metre; the pictures have no more than that
const WORTH = 1.15; // how much finer than the large sheet it must be to be worth fetching
const TOGETHER = 4;
const PIECE = 400_000; // pixels to the graphics chip in one frame, so that none takes longer
const PASSING = 80_000; // and while somebody moves the room
const [COMES, GOES] = [0.6, 0.3]; // seconds

/** A spine we would like to have sharp. `size` in metres, as its picture lies. */
export interface Wanted {
  id: Id;
  url: string;
  size: [wide: number, high: number];
}

export interface Spot {
  id: Id;
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A place for each on one half, as fine as was asked for or as fine as they fit. */
export function layOut(wanted: Wanted[], density: number, side = HALF): Spot[] {
  for (let fine = Math.min(density, FINEST); ; fine *= 0.93) {
    const sizes = wanted.map(({ size }) => size.map((m) => Math.max(2, Math.min(side - 2 * GAP, Math.round(m * fine)))));
    const rows: { top: number; high: number; filled: number }[] = [];
    let bottom = 0;
    const spots: Spot[] = [];
    for (const n of wanted.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1])) {
      const [w, h] = sizes[n];
      let row = rows.find((r) => r.filled + w + 2 * GAP <= side && h + 2 * GAP <= r.high);
      if (!row) {
        row = { top: bottom, high: h + 2 * GAP, filled: 0 };
        rows.push(row);
        bottom += row.high;
      }
      spots[n] = { id: wanted[n].id, url: wanted[n].url, x: row.filled + GAP, y: row.top + GAP, w, h };
      row.filled += w + 2 * GAP;
    }
    if (bottom <= side) return spots;
  }
}

export class CloseUps {
  private readonly target = new WebGLRenderTarget(2 * HALF, HALF, { depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: SRGBColorSpace });
  /** The half that lies on top. */
  private half = 0;
  /** How fine the books on each half were asked for, and those on their way. */
  private readonly on: Map<Id, number>[] = [new Map(), new Map()];
  private coming = new Map<Id, number>();
  private loading?: AbortController;
  /** Has arrived, but isn't on the sheet yet. */
  private arrived: { image: ImageBitmap; spot: Spot; light: [number, number, number] }[] = [];
  private all = false; // everything that could come has arrived
  private clean = false; // nothing is left on the other half of what was there before
  private pause = 2000;

  constructor(private readonly renderer: WebGLRenderer, private readonly books: Books, private readonly wake: () => void) {
    renderer.initRenderTarget(this.target);
    books.closeUps = this.target.texture;
  }

  /** These books are in view or will be, at so many pixels per metre; those `around` too if you go on a little. */
  look(seen: Wanted[], around: Wanted[], density: number) {
    const fine = Math.min(density, FINEST);
    const worth = (w: Wanted) => fine > WORTH * this.books.fineness(w.id);
    const [now, near] = [seen.filter(worth), around.filter(worth)];
    const good = (there: Map<Id, number>) => now.every(({ id }) => there.has(id) && Math.abs(Math.log2(there.get(id)! / fine)) < 0.4);
    if (good(this.coming) && this.coming.size) return;
    this.stop();
    if (good(this.on[this.half])) return;
    // As many of the books around it as fit without making the others smaller.
    let spots: Spot[];
    for (let n = near.length; ; n = Math.max(now.length, Math.floor(n * 0.8))) {
      const wanted = near.slice(0, n);
      spots = layOut(wanted, fine);
      if (n === now.length || spots.every((s, i) => s.h > wanted[i].size[1] * fine * 0.95 - 1)) break;
    }
    this.coming = new Map(spots.map((s) => [s.id, fine]));
    this.loading = new AbortController();
    void this.fetch(spots, this.loading.signal);
  }

  private stop() {
    this.loading?.abort();
    this.coming = new Map();
    this.arrived.splice(0).forEach(({ image }) => image.close());
    this.all = this.clean = false;
  }

  private async fetch(spots: Spot[], signal: AbortSignal) {
    const missed: Id[] = [];
    const work = async () => {
      for (let spot = spots.shift(); spot && !signal.aborted; spot = spots.shift()) {
        const { w, h } = spot;
        // A small one too, to know how light it is: both are made beside the page, where no picture waits for it.
        const [image, small] = await bytes(spot.url, signal)
          .then((blob) => Promise.all([[w, h], [Math.min(w, DOTS[0]), Math.min(h, DOTS[1])]].map(([resizeWidth, resizeHeight]) => createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth, resizeHeight, resizeQuality: 'high' }))))
          .catch(() => []);
        const light = small && !signal.aborted && meanOf(small, 0, 0, Math.min(w, DOTS[0]), Math.min(h, DOTS[1]));
        small?.close();
        if (signal.aborted) return image?.close();
        if (image && light) this.arrived.push({ image, spot, light });
        else missed.push(spot.id); // it stays as it is
        this.wake();
      }
    };
    await Promise.all(Array.from({ length: TOGETHER }, work));
    if (signal.aborted) return;
    this.all = true;
    this.wake();
    // What didn't arrive is asked for again, later each time, or as soon as the connection is back.
    if (!missed.length) return void (this.pause = 2000);
    const those = this.coming;
    await later((this.pause *= 2) / 2);
    for (const id of missed) those.delete(id);
    this.wake();
  }

  /** Pictures are on their way. */
  get busy() {
    return this.coming.size > 0;
  }

  /**
   * One frame on: a few spines to the sheet, or the new half comes up. That only while something else moves too (`glides`):
   * at rest it waits, and comes with the sharp picture. Says whether it looks different, has more to do out of sight, has all of it ready for `turn`, or waits.
   */
  step(dt: number, glides = true): 'moves' | 'works' | 'ready' | 'waits' | undefined {
    const { books, half } = this;
    const other = 1 - half;
    const share = books.shares.value;
    const to = (n: number, end: number, long: number) => share.setComponent(n, Math.min(1, Math.max(0, share.getComponent(n) + (Math.sign(end - share.getComponent(n)) * dt) / long)));
    if (share.getComponent(half) < 1 && this.on[half].size) {
      if (!glides) return 'waits';
      to(half, 1, COMES);
      return 'moves';
    }
    // The other half makes room as soon as something is on its way.
    if (this.coming.size && share.getComponent(other)) {
      to(other, 0, GOES);
      return 'moves';
    }
    if (!this.arrived.length && !(this.all && this.coming.size)) return;
    if (!this.clean) {
      books.without(other);
      this.clean = true;
    }
    if (!this.arrived.length) return 'ready';
    for (let dots = 0; dots < (glides ? PASSING : PIECE) && this.arrived.length; ) {
      const { image, spot, light } = this.arrived.shift()!;
      const { id, x, y, w, h } = spot;
      dots += w * h;
      this.put(image, spot, other);
      books.closer(other, id, [(other * HALF + x + 0.5) / (2 * HALF), (y + 0.5) / HALF, (w - 1) / (2 * HALF), (h - 1) / HALF], light);
    }
    return 'works';
  }

  /** Shows the new half, at once or bit by bit. */
  turn(now: boolean) {
    const other = 1 - this.half;
    const share = this.books.shares.value;
    this.on[other] = this.coming;
    this.coming = new Map();
    this.all = this.clean = false;
    this.half = share.z = other;
    share.setComponent(other, now ? 1 : 1e-3); // just begun: in the sharp picture that counts in full
  }

  /** What waits halfway is there. */
  finish() {
    this.books.shares.value.setComponent(this.half, 1);
  }

  private put(image: ImageBitmap, spot: Spot, half: number) {
    const from = new Texture(image);
    from.flipY = false;
    this.renderer.copyTextureToTexture(from, this.target.texture, null, new Vector2(half * HALF + spot.x, spot.y));
    from.dispose();
    image.close();
  }

  /** The browser took away what was drawn here: everything starts afresh. */
  again() {
    this.stop();
    for (const half of [0, 1]) {
      this.on[half] = new Map();
      this.books.without(half);
    }
    this.books.shares.value.setScalar(0);
    this.half = 0;
    this.renderer.initRenderTarget(this.target);
  }

  dispose() {
    this.stop();
    this.target.dispose();
  }
}
