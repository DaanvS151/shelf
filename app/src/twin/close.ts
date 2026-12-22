/**
 * Sharp spines for close by. The one sheet with all books is enough to read a shelf from where you
 * stand. Come nearer, and the books before you get their full picture on a second sheet, a moment
 * later. It has two halves: the next view is laid out on one while the last is still shown from
 * the other.
 */
import { LinearFilter, SRGBColorSpace, Texture, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { Id } from '../data/types';
import type { Books, Place } from './books';
import { bytes } from '../api';

const HALF = 2048;
const GAP = 2;
const FINEST = 6400; // pixels per metre; the pictures have no more than that
const WORTH = 1.15; // how much finer than the large sheet it must be to be worth fetching
const TOGETHER = 4;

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
  private readonly target = new WebGLRenderTarget(HALF * 2, HALF, { depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: SRGBColorSpace });
  private half = 0;
  /** What is on each half: how fine that book is there, and its place. */
  private readonly on: Map<Id, { fine: number; place: Place }>[] = [new Map(), new Map()];
  private loading?: AbortController;
  private asked = '';

  constructor(private readonly renderer: WebGLRenderer, private readonly books: Books, private readonly wake: () => void) {
    renderer.initRenderTarget(this.target);
    books.closeUps = this.target.texture;
  }

  /** These books are in view, at so many pixels per metre. */
  look(wanted: Wanted[], density: number) {
    const fine = Math.min(density, FINEST);
    const worth = wanted.filter((w) => fine > WORTH * this.books.fineness(w.id));
    const name = worth.map((w) => w.id).sort().join();
    if (name === this.asked) return;
    this.loading?.abort();
    const now = this.on[this.half];
    if (worth.every((w) => (now.get(w.id)?.fine ?? 0) > fine * 0.8)) return void (this.asked = '');
    this.asked = name;
    this.loading = new AbortController();
    void this.fill(layOut(worth, fine), worth, this.loading.signal);
  }

  private async fill(spots: Spot[], wanted: Wanted[], signal: AbortSignal) {
    const other = 1 - this.half;
    const next = this.on[other];
    // It is painted over, so what is still shown from it goes back to its place on the other half, or to the large sheet.
    for (const id of next.keys()) this.books.closer(id, this.on[this.half].get(id)?.place);
    next.clear();
    // What doesn't arrive is asked for again, later each time, or as soon as the connection is back.
    for (let [queue, wait] = [spots, 2000]; queue.length; wait *= 2) {
      const missed: Spot[] = [];
      const work = async () => {
        for (let spot = queue.shift(); spot && !signal.aborted; spot = queue.shift()) {
          const { id, url, x, y, w, h } = spot;
          const image = await bytes(url, signal)
            .then((blob) => createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }))
            .catch(() => undefined);
          if (signal.aborted) return image?.close();
          if (!image) {
            missed.push(spot); // it stays as it is
            continue;
          }
          this.put(image, spot, other);
          const place: Place = [(other * HALF + x + 0.5) / (2 * HALF), (y + 0.5) / HALF, (w - 1) / (2 * HALF), (h - 1) / HALF];
          next.set(id, { fine: h / wanted.find((one) => one.id === id)!.size[1], place });
          this.books.closer(id, place);
          this.wake();
        }
      };
      await Promise.all(Array.from({ length: TOGETHER }, work));
      if (signal.aborted) return;
      if (next.size) this.half = other;
      this.wake();
      queue = missed;
      if (queue.length) await later(wait, signal);
    }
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
    this.loading?.abort();
    this.asked = '';
    for (const half of this.on) {
      for (const id of half.keys()) this.books.closer(id, undefined);
      half.clear();
    }
    this.renderer.initRenderTarget(this.target);
  }

  dispose() {
    this.loading?.abort();
    this.target.dispose();
  }
}

/** So many milliseconds from now, or once there is a connection again. */
const later = (ms: number, signal: AbortSignal) =>
  new Promise<unknown>((go) => {
    setTimeout(go, ms);
    addEventListener('online', go, { once: true, signal });
  });
