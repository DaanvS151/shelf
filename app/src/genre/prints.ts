/**
 * What is printed on the books of a genre: their spines on one sheet and their covers on another, both put together here
 * from what the app has. They fill while the books are flying already, a few in every picture so that none takes longer.
 */
import { Box2, DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture, Vector2, type WebGLRenderer } from 'three';
import { api, bytes, picture } from '../api';
import { inkOn } from '../components/Cover';
import type { Id, Item } from '../data/types';
import { pictureData } from '../demo/packs';
import { lightFor } from '../twin/exposure';
import { paintSpine } from '../twin/books';
import { hurry } from '../lib/sharp';

const PREVIEW = import.meta.env.MODE === 'demo';
const SIDE = 2048;
const GAP = 2;
const SMALL = [128, 192]; // dots of a cover that passes further off
const LARGE = [256, 384]; // and of one that comes close
const HAND = [768, 1152]; // of one in your hand
const PRINTED = 0.62; // white paper is not as white as a screen can be
const TOGETHER = 6;
const CLOSE = [170, 1020]; // dots of a spine that somebody reads from close by
const SEATS = 12; // of those at once

export type Rect = [x: number, y: number, wide: number, high: number];

export interface Print {
  id: Id;
  title: string;
  writer?: string;
  /** What stands on a shelf of ours, with its own spine. */
  item?: Item;
  unit?: Id;
  /** Metres. */
  thick: number;
  high: number;
  /** The key of the picture of its cover. */
  cover?: string;
  colour: string;
  /** It comes close by, or stands with its cover to you. */
  close: boolean;
}

/** What a book looks like, for the shader. Rectangles are parts of their sheet, from its top. */
export interface Look {
  spine?: Rect;
  /** How many times lighter its picture has to be than it is. */
  light: number;
  cover?: Rect;
  /** Its spine once more, sharper, while somebody is close by. */
  fine?: Rect;
  /** Its boards: the colour along the edges of what is printed. */
  cloth?: [number, number, number];
}

/** A place on a sheet for each of these sizes, row by row, the highest first. Also how high all of it is. */
export function shelve(sizes: [wide: number, high: number][], side = SIDE): { at: [x: number, y: number][]; rows: { top: number; high: number; of: number[] }[]; bottom: number } {
  const at: [number, number][] = [];
  const rows: { top: number; high: number; of: number[]; filled: number }[] = [];
  let bottom = 0;
  for (const n of sizes.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1])) {
    const [w, h] = sizes[n];
    let row = rows.find((r) => r.filled + w + 2 * GAP <= side && h + 2 * GAP <= r.high);
    if (!row) {
      row = { top: bottom, high: h + 2 * GAP, of: [], filled: 0 };
      rows.push(row);
      bottom += row.high;
    }
    at[n] = [row.filled + GAP, row.top + GAP];
    row.filled += w + 2 * GAP;
    row.of.push(n);
  }
  return { at, rows, bottom };
}

const sheetOf = (high: number) => {
  const sheet = new DataTexture(null, SIDE, high);
  sheet.colorSpace = SRGBColorSpace;
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.magFilter = LinearFilter;
  sheet.generateMipmaps = true;
  sheet.mipmapsAutoUpdate = false; // see `rest`
  sheet.anisotropy = 4;
  sheet.needsUpdate = true;
  return sheet;
};

const board = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const linear = (v: number) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);

/** A picture for a list, as it is in this phone already or as the server makes it. */
async function small(key: string, wide: number, signal: AbortSignal): Promise<Blob> {
  const here = PREVIEW ? pictureData(key) : undefined;
  return here ?? bytes(PREVIEW ? picture(key) : `/media/${key}?w=${wide}`, signal);
}

/** A cover for a book of which we have none: bound in its own colour, with the title in a frame. */
export function paintCover(draw: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string, title: string, writer?: string) {
  draw.save();
  draw.beginPath();
  draw.rect(x, y, w, h);
  draw.clip();
  draw.translate(x, y);
  draw.fillStyle = colour;
  draw.fillRect(0, 0, w, h);
  // the weave, and the groove along the spine
  draw.globalAlpha = 0.05;
  draw.fillStyle = '#fff';
  const step = Math.max(2, w / 190);
  for (let i = 0; i < w; i += step * 2) draw.fillRect(i, 0, step, h);
  draw.fillStyle = '#000';
  for (let i = 0; i < h; i += step * 2) draw.fillRect(0, i, w, step);
  const groove = draw.createLinearGradient(0, 0, w * 0.1, 0);
  groove.addColorStop(0, 'rgb(0 0 0 / 0)');
  groove.addColorStop(0.55, 'rgb(0 0 0 / 1)');
  groove.addColorStop(0.8, 'rgb(255 255 255 / 0.5)');
  groove.addColorStop(1, 'rgb(0 0 0 / 0)');
  draw.globalAlpha = 0.22;
  draw.fillStyle = groove;
  draw.fillRect(0, 0, w * 0.1, h);
  const ink = inkOn(colour) === '#1b1b19' ? '#2a241c' : '#ecd9ac';
  draw.globalAlpha = 0.75;
  draw.strokeStyle = draw.fillStyle = ink;
  for (const [inset, line] of [[0.1, 0.008], [0.128, 0.003]]) {
    draw.lineWidth = Math.max(1, w * line);
    draw.strokeRect(w * (inset + 0.03), w * inset, w * (0.97 - 2 * inset), h - 2 * w * inset);
  }
  draw.globalAlpha = 0.95;
  draw.textAlign = 'center';
  draw.textBaseline = 'middle';
  const middle = w * 0.515;
  const wide = w * 0.62;
  const words = title.split(/\s+/);
  let size = w * 0.135;
  let lines: string[] = [];
  for (; size > w * 0.05; size *= 0.92) {
    draw.font = `600 ${size}px "Literata Variable", Georgia, serif`;
    lines = [];
    let fits = true;
    for (const word of words) {
      if (draw.measureText(word).width > wide) fits = false;
      const next = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && draw.measureText(next).width <= wide) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    if (fits && lines.length * size * 1.22 < h * 0.42) break;
  }
  lines.forEach((line, n) => draw.fillText(line, middle, h * 0.4 + (n - (lines.length - 1) / 2) * size * 1.22, w * 0.7));
  if (writer) {
    draw.globalAlpha = 0.85;
    draw.font = `500 ${w * 0.066}px "Literata Variable", Georgia, serif`;
    draw.fillText(writer, middle, h * 0.8, w * 0.66);
  }
  draw.restore();
}

/** It was seen from the front: what the sheet has of it is its cover. */
const faces = (item: Item) => Boolean(item.front) && !item.flat;

/**
 * Where the spines of one row stand side by side: from where, and how wide with the gap round them. What lies between two
 * runs belongs to a bookcase that was there before or is still coming, and must not be wiped.
 */
export function runs(at: Rect[]): [x: number, wide: number][] {
  const all: [number, number][] = [];
  for (const [x, , w] of [...at].sort((a, b) => a[0] - b[0])) {
    const last = all.at(-1);
    if (last && last[0] + last[1] === x - GAP) last[1] += w + 2 * GAP;
    else all.push([x - GAP, w + 2 * GAP]);
  }
  return all;
}

export class Prints {
  readonly spines: DataTexture;
  readonly covers: DataTexture;
  /** For the one or two that are in your hand: side by side. */
  readonly hand: DataTexture;
  /** The spines of those you stand close to. There is one as soon as somebody does. */
  sharp?: DataTexture;
  readonly looks: Look[];
  /** Resolves when every spine is there as well as it can be. */
  readonly whole: Promise<void>;
  /** Resolves when those that come close have their covers. */
  readonly fronts: Promise<void>;
  private readonly spineAt: Rect[];
  private readonly coverAt: Rect[];
  private readonly jobs: (() => void)[] = [];
  /** Which book has which place on the sharp sheet; the one that was looked at last comes last. */
  private readonly seats: { n: number; at: number; off?: AbortController }[] = [];
  private stale = new Set<DataTexture>();
  private wait = 0;
  private readonly off = new AbortController();
  /** Whose each half of the sheet for your hand is. */
  private readonly halves: number[] = [];

  constructor(private readonly renderer: WebGLRenderer, private readonly prints: Print[], private readonly told: (n: number) => void) {
    this.looks = prints.map(() => ({ light: 1 }));
    // As fine as the sheets of the bookcases are: 1.6 dots for a millimetre.
    let fine = 1600;
    let rows = shelve(prints.map((p) => this.dots(p, fine)));
    while (rows.bottom > SIDE) rows = shelve(prints.map((p) => this.dots(p, (fine *= 0.93))));
    this.spineAt = prints.map((p, n) => [...rows.at[n], ...this.dots(p, fine)]);
    const sizes = prints.map((p) => (p.close ? LARGE : SMALL) as [number, number]);
    let covers = shelve(sizes);
    for (let n = sizes.length - 1; covers.bottom > 2 * SIDE && n >= 0; n--) if (sizes[n] === LARGE) (sizes[n] = SMALL as [number, number]), (covers = shelve(sizes));
    this.coverAt = prints.map((_, n) => [...covers.at[n], ...sizes[n]]);
    const up = (v: number) => Math.max(64, Math.ceil(v / 4) * 4);
    this.spines = sheetOf(up(rows.bottom));
    this.covers = sheetOf(up(covers.bottom));
    this.hand = sheetOf(HAND[1]);
    // What has no picture anywhere is set in type at once.
    prints.forEach((p, n) => {
      if (!p.cover) this.jobs.push(() => this.coverSet(n));
    });
    this.whole = this.fetchSpines(rows.rows.map((r) => r.of));
    this.fronts = new Promise((done) => void this.fetchCovers(done));
  }

  private dots = ({ thick, high }: Print, fine: number): [number, number] => [Math.max(8, Math.round(thick * fine)), Math.max(16, Math.round(high * fine))];

  private put(on: DataTexture, from: ImageBitmap | HTMLCanvasElement, x: number, y: number, only: Box2 | null = null) {
    const image = new Texture(from as HTMLCanvasElement);
    image.flipY = false;
    this.renderer.copyTextureToTexture(image, on, only, new Vector2(x, y));
    image.dispose();
    this.stale.add(on);
  }

  private part = (on: DataTexture, [x, y, w, h]: Rect): Rect => {
    const { width, height } = on.image;
    return [(x + 0.5) / width, (y + 0.5) / height, (w - 1) / width, (h - 1) / height];
  };

  // ------------------------------------------------------------------------------- the spines

  private async fetchSpines(rows: number[][]) {
    const units = [...new Set(this.prints.flatMap((p) => (p.item && p.unit ? [p.unit] : [])))];
    const drawn = new Set<number>();
    const paint = (which: (n: number) => { from: ImageBitmap; at: Rect } | undefined, all: boolean) =>
      rows.map((row) => {
        const these = row.filter((n) => !drawn.has(n) && (all || which(n)));
        these.forEach((n) => drawn.add(n));
        return these.length ? new Promise<void>((done) => this.jobs.push(() => (this.spineRow(these, which), done()))) : undefined;
      });
    // Those that will never have a picture don't wait for the others.
    const none = this.prints.flatMap((p, n) => (p.item && p.unit && (p.item.art?.spine ?? p.item.image) && !faces(p.item) ? [] : [n]));
    for (const row of rows) {
      const these = row.filter((n) => none.includes(n));
      if (these.length) this.jobs.push(() => this.spineRow(these, () => undefined));
      these.forEach((n) => drawn.add(n));
    }
    await Promise.all(
      units.map(async (unit) => {
        try {
          const sheet = await hurry(api.spines(unit));
          if (this.off.signal.aborted || !sheet.image) return;
          const blob = await bytes(picture(sheet.image), this.off.signal);
          const image = await createImageBitmap(blob);
          if (this.off.signal.aborted) return image.close();
          await Promise.all(
            paint((n) => {
              const { item, unit: its } = this.prints[n];
              const at = item && its === unit ? sheet.at[item.id] : undefined;
              return at && { from: image, at };
            }, false),
          );
          image.close();
        } catch {
          /* set in type, below */
        }
      }),
    );
    if (!this.off.signal.aborted) await Promise.all(paint(() => undefined, true));
  }

  /** Some spines of one row, drawn beside the page and brought over in one go. */
  private spineRow(these: number[], from: (n: number) => { from: ImageBitmap; at: Rect } | undefined) {
    const [left, top] = [Math.min(...these.map((n) => this.spineAt[n][0])), Math.min(...these.map((n) => this.spineAt[n][1]))];
    const [right, bottom] = [Math.max(...these.map((n) => this.spineAt[n][0] + this.spineAt[n][2])), Math.max(...these.map((n) => this.spineAt[n][1] + this.spineAt[n][3]))];
    const canvas = board(right - left + 2 * GAP, bottom - top + 2 * GAP);
    const draw = canvas.getContext('2d', { willReadFrequently: true })!;
    draw.imageSmoothingQuality = 'high';
    const shelves = new Map<Id, number[]>();
    for (const n of these) {
      const [x0, y0, w, h] = this.spineAt[n];
      const [x, y] = [x0 - left + GAP, y0 - top + GAP];
      const { title, item, colour } = this.prints[n];
      const found = from(n);
      const look = this.looks[n];
      if (!found) {
        paintSpine(draw, x - GAP, y - GAP, w + 2 * GAP, h + 2 * GAP, colour, title);
        look.light = PRINTED * 1.1;
      } else {
        const [sx, sy, sw, sh] = found.at;
        // A lying book was cut out as it lies; one that shows its front has no spine to show.
        const lies = item!.flat && !item!.art && sw > sh;
        for (const more of [GAP, 0]) {
          draw.save();
          draw.translate(x + w / 2, y + h / 2);
          if (lies) draw.rotate(QUARTER);
          const [a, b] = lies ? [h, w] : [w, h];
          draw.drawImage(found.from, sx, sy, sw, sh, -a / 2 - more, -b / 2 - more, a + 2 * more, b + 2 * more);
          draw.restore();
        }
        const { data } = draw.getImageData(x, y, w, h);
        const edge = [0, 0, 0];
        let many = 0;
        const pixels = shelves.get(item!.shelf) ?? [];
        shelves.set(item!.shelf, pixels);
        for (let j = 4; j < h; j += 6)
          for (let i = 0; i < w; i += Math.max(1, Math.floor(w / 5))) {
            const o = (j * w + i) * 4;
            const c = [linear(data[o]), linear(data[o + 1]), linear(data[o + 2])];
            pixels.push(0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2]);
            if (i > w * 0.2 && i < w * 0.8) continue;
            many++;
            for (const k of [0, 1, 2]) edge[k] += c[k];
          }
        if (many) look.cloth = edge.map((v) => v / many) as [number, number, number];
        look.light = item!.art ? PRINTED * 1.15 : 0;
      }
      look.spine = this.part(this.spines, this.spineAt[n]);
    }
    for (const n of these) if (!this.looks[n].light) this.looks[n].light = lightFor([...shelves.get(this.prints[n].item!.shelf)!]) * 0.9;
    for (const [x, wide] of runs(these.map((n) => this.spineAt[n]))) this.put(this.spines, canvas, x, top - GAP, new Box2(new Vector2(x - left + GAP, 0), new Vector2(x - left + GAP + wide, canvas.height)));
    these.forEach(this.told);
  }

  // ------------------------------------------------------------------------------- the covers

  private async fetchCovers(fronts: () => void) {
    const queue = this.prints.flatMap((p, n) => (p.cover ? [n] : [])).sort((a, b) => Number(this.prints[b].close) - Number(this.prints[a].close));
    let close = queue.filter((n) => this.prints[n].close).length;
    if (!close) fronts();
    const came = (n: number) => this.prints[n].close && !--close && fronts();
    const work = async () => {
      for (let n = queue.shift(); n !== undefined && !this.off.signal.aborted; n = queue.shift()) {
        const at = this.coverAt[n];
        const one = n;
        try {
          const blob = await small(this.prints[n].cover!, at[2] > 200 ? 400 : 200, this.off.signal);
          const image = await fitted(blob, at[2], at[3]);
          this.jobs.push(() => {
            this.put(this.covers, image, at[0], at[1]);
            image.close();
            this.looks[one].cover = this.part(this.covers, at);
            this.told(one);
            came(one);
          });
        } catch {
          this.jobs.push(() => (this.coverSet(one), came(one)));
        }
      }
    };
    await Promise.all(Array.from({ length: TOGETHER }, work));
  }

  private coverSet(n: number) {
    const at = this.coverAt[n];
    const { colour, title, writer } = this.prints[n];
    const canvas = board(at[2], at[3]);
    paintCover(canvas.getContext('2d')!, 0, 0, at[2], at[3], colour, title, writer);
    this.put(this.covers, canvas, at[0], at[1]);
    this.looks[n].cover = this.part(this.covers, at);
    this.told(n);
  }

  /** These are close by, the nearest first: their spines come as sharp as there is a picture of them. */
  comeClose(these: number[], sheet: (sharp: DataTexture) => void) {
    const wanted = these.filter((n) => this.looks[n].spine && this.keyOf(n)).slice(0, SEATS);
    for (const n of wanted) {
      const had = this.seats.findIndex((s) => s.n === n);
      if (had >= 0) this.seats.push(...this.seats.splice(had, 1));
    }
    for (const n of wanted) {
      if (this.seats.some((s) => s.n === n)) continue;
      if (!this.sharp) {
        this.sharp = sheetOf(1024);
        this.renderer.initTexture(this.sharp);
        sheet(this.sharp);
      }
      const free = Array.from({ length: SEATS }, (_, at) => at).find((at) => !this.seats.some((s) => s.at === at));
      let at = free;
      if (at === undefined) {
        const last = this.seats.findIndex((s) => !wanted.includes(s.n));
        if (last < 0) return;
        const [old] = this.seats.splice(last, 1);
        old.off?.abort();
        this.looks[old.n].fine = undefined;
        this.told(old.n);
        at = old.at;
      }
      const seat = { n, at, off: new AbortController() as AbortController | undefined };
      this.seats.push(seat);
      void this.seat(seat);
    }
  }

  private keyOf(n: number) {
    const { item } = this.prints[n];
    return item && !faces(item) && this.looks[n].cloth ? (item.art?.spine ?? item.image) : undefined;
  }

  private async seat(seat: { n: number; at: number; off?: AbortController }) {
    const { n } = seat;
    const signal = seat.off!.signal;
    const { thick, high, item } = this.prints[n];
    const h = CLOSE[1];
    const w = Math.max(24, Math.min(CLOSE[0] - 2 * GAP, Math.round((h * thick) / high)));
    try {
      const whole = await createImageBitmap(await bytes(picture(this.keyOf(n)!), signal));
      if (signal.aborted || this.off.signal.aborted) return whole.close();
      const canvas = board(w, h);
      const draw = canvas.getContext('2d')!;
      draw.imageSmoothingQuality = 'high';
      draw.translate(w / 2, h / 2);
      const lies = item!.flat && !item!.art && whole.width > whole.height;
      if (lies) draw.rotate(QUARTER);
      const [a, b] = lies ? [h, w] : [w, h];
      draw.drawImage(whole, -a / 2, -b / 2, a, b);
      whole.close();
      this.jobs.push(() => {
        if (signal.aborted || !this.sharp) return;
        const at: Rect = [seat.at * CLOSE[0] + GAP, GAP, w, h];
        this.put(this.sharp, canvas, at[0], at[1]);
        this.looks[n].fine = this.part(this.sharp, at);
        this.told(n);
      });
    } catch {
      /* what there is does; it is asked for again when somebody comes back to it */
      const at = this.seats.indexOf(seat);
      if (at >= 0) this.seats.splice(at, 1);
    }
  }

  /** The cover of a book as sharp as there is one, on one half of the sheet for your hand. Resolves to where, or to nothing when that half is for another book by then. */
  async toHand(n: number, half: 0 | 1): Promise<Rect | undefined> {
    this.halves[half] = n;
    const { cover: front, colour, title, writer } = this.prints[n];
    const [w, h] = HAND;
    const at: Rect = [half * w, 0, w, h];
    let from: ImageBitmap | HTMLCanvasElement;
    try {
      if (!front) throw new Error('none');
      from = await fitted(await bytes(PREVIEW ? picture(front) : `/media/${front}?w=800`, this.off.signal), w, h);
    } catch {
      if (front) return undefined; // the small one does
      from = board(w, h);
      paintCover((from as HTMLCanvasElement).getContext('2d')!, 0, 0, w, h, colour, title, writer);
    }
    if (this.off.signal.aborted) return undefined;
    return new Promise((done) =>
      this.jobs.unshift(() => {
        if (this.halves[half] !== n) return done(undefined);
        this.put(this.hand, from, at[0], at[1]);
        done(this.part(this.hand, at));
      }),
    );
  }

  /** Something waits to be brought to the graphics chip. */
  get busy() {
    return this.jobs.length > 0 || this.stale.size > 0;
  }

  /** Does a little of that; `ms` is how long it may take. Whether something looks different. */
  step(ms: number): boolean {
    const until = performance.now() + ms;
    let did = false;
    while (this.jobs.length && (!did || performance.now() < until)) {
      this.jobs.shift()!();
      did = true;
    }
    // The smaller versions of a sheet are made once for a few pictures together.
    if (this.stale.size && (++this.wait > 4 || !this.jobs.length)) {
      this.wait = 0;
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      for (const sheet of this.stale) {
        const { __webglTexture: texture } = this.renderer.properties.get(sheet) as { __webglTexture?: WebGLTexture };
        if (!texture) continue;
        this.renderer.state.activeTexture(gl.TEXTURE0);
        this.renderer.state.bindTexture(gl.TEXTURE_2D, texture);
        gl.generateMipmap(gl.TEXTURE_2D);
        this.renderer.state.unbindTexture();
      }
      this.stale.clear();
      did = true;
    }
    return did;
  }

  dispose() {
    this.off.abort();
    this.jobs.length = 0;
    this.seats.forEach((s) => s.off?.abort());
    for (const sheet of [this.spines, this.covers, this.hand, this.sharp]) sheet?.dispose();
  }
}

const QUARTER = Math.PI / 2;

/** A picture in just this size: what is too much at the sides is cut off. */
async function fitted(blob: Blob, wide: number, high: number): Promise<ImageBitmap> {
  const whole = await createImageBitmap(blob);
  const { width, height } = whole;
  const shape = wide / high;
  const [w, h] = width / height > shape ? [height * shape, height] : [width, width / shape];
  // Up to a tenth is pressed together rather than cut off: titles come close to the edge.
  const [a, b] = [Math.min(width, w * 1.1), Math.min(height, h * 1.1)];
  const out = await createImageBitmap(whole, Math.round((width - a) / 2), Math.round((height - b) / 2), Math.round(a), Math.round(b), { resizeWidth: wide, resizeHeight: high, resizeQuality: 'high' });
  whole.close();
  return out;
}
