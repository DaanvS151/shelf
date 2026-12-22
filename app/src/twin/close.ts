/**
 * Sharp spines for close by. The one sheet with all books is enough to read a shelf from where you
 * stand. Come nearer, and the books before you get their full picture on a second sheet, a moment
 * later. It has two halves: the next view is laid out on one while the last is still shown from
 * the other.
 */
import { LinearFilter, SRGBColorSpace, Texture, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { Id } from '../data/types';
import type { Books } from './books';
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
  /** What is on each half: the book, and how fine. */
  private readonly on: Map<Id, number>[] = [new Map(), new Map()];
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
    const now = this.on[this.half];
    if (worth.every((w) => (now.get(w.id) ?? 0) > fine * 0.8)) return;
    this.asked = name;
    this.loading?.abort();
    this.loading = new AbortController();
    void this.fill(layOut(worth, fine), worth, this.loading.signal);
  }

  private async fill(spots: Spot[], wanted: Wanted[], signal: AbortSignal) {
    const other = 1 - this.half;
    // Something may still be shown from there, if the last view never got complete.
    for (const id of this.on[other].keys()) if (!this.on[this.half].has(id)) this.books.closer(id, undefined);
    this.on[other].clear();
    const queue = [...spots];
    const work = async () => {
      for (let spot = queue.shift(); spot && !signal.aborted; spot = queue.shift()) {
        const image = await createImageBitmap(await bytes(spot.url, signal), {
          imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: spot.w, resizeHeight: spot.h, resizeQuality: 'high',
        }).catch(() => undefined);
        if (!image) continue; // it stays as it is
        if (signal.aborted) return image.close();
        this.put(image, spot, other);
        const size = wanted.find((w) => w.id === spot.id)!.size;
        this.on[other].set(spot.id, spot.h / size[1]);
        const [x, y] = [(other * HALF + spot.x + 0.5) / (2 * HALF), (spot.y + 0.5) / HALF];
        this.books.closer(spot.id, [x, y, (spot.w - 1) / (2 * HALF), (spot.h - 1) / HALF]);
        this.wake();
      }
    };
    await Promise.all(Array.from({ length: TOGETHER }, work)).catch(() => {});
    if (signal.aborted) return;
    for (const id of this.on[this.half].keys()) if (!this.on[other].has(id)) this.books.closer(id, undefined);
    this.on[this.half].clear();
    this.half = other;
    this.wake();
  }

  private put(image: ImageBitmap, spot: Spot, half: number) {
    const from = new Texture(image);
    from.flipY = false;
    this.renderer.copyTextureToTexture(from, this.target.texture, null, new Vector2(half * HALF + spot.x, spot.y));
    from.dispose();
    image.close();
  }

  dispose() {
    this.loading?.abort();
    this.target.dispose();
  }
}
