/** What is asked of whoever looks at the pictures, and what comes back. The same beside the page as on it. */
import { Finder, type Front, type Mark } from './finder';
import { greyOf, type Grey } from './picture';
import type { Plane, Point } from './plane';

/** The books somebody looks for, by bookcase. */
export type Wanted = Record<string, Point[][]>;

export type ToEye = { do: 'learn'; front: Front } | { do: 'want'; wanted: Wanted } | { do: 'forget' } | { do: 'see'; n: number; picture: ImageBitmap | Grey };

export interface Seen {
  n: number;
  /** Which bookcase it is, and how it lies in the picture, from millimetres to points. */
  on?: string;
  plane?: Plane;
  marks: Told[];
}

export interface Told extends Mark {
  sure: boolean;
}

/**
 * This much round a book has to be recognised, and so exactly (mm), before it is pointed at as if it is certain. Held against
 * photos of both bookcases, 24 of 25 that pass are on the right book. Once certain it takes more to doubt again, or the
 * words would change with every picture.
 */
const SURE = { near: 3, off: 20 };
const STILL = { near: 2, off: 32 };
const passes = (mark: Mark, { near, off }: typeof SURE) => mark.near >= near && mark.off < off;
/** Pictures before it takes another good look at what it isn't sure of. That takes a moment, so not often. */
const PATIENCE = 24;

export class Work {
  private finder = new Finder();
  private wanted: Wanted = {};
  private unsure = 0;
  /** Which of them it was certain of in the last picture. */
  private sure = new Set<string>();
  private pen?: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

  do(what: ToEye): Seen | undefined {
    if (what.do === 'learn') this.finder.learn(what.front);
    else if (what.do === 'want') this.wanted = what.wanted;
    if (what.do === 'want' || what.do === 'forget') {
      this.sure.clear(); // what was certain of one book says nothing about the next
      this.unsure = 0;
    }
    if (what.do === 'learn' || what.do === 'want') this.finder.first(Object.keys(this.wanted));
    else if (what.do === 'forget') this.finder.forget();
    else return this.see(what.n, 'data' in what.picture ? what.picture : this.read(what.picture));
    return undefined;
  }

  private see(n: number, picture: Grey): Seen {
    const sight = this.finder.see(picture);
    if (!sight) {
      this.sure.clear();
      return { n, marks: [] };
    }
    const marks = () =>
      (this.wanted[sight.id] ?? []).flatMap((shape, k): Told[] => {
        const mark = this.finder.mark(shape);
        const key = `${sight.id} ${k}`;
        const sure = Boolean(mark && passes(mark, this.sure.has(key) ? STILL : SURE));
        if (sure) this.sure.add(key);
        else this.sure.delete(key);
        return mark ? [{ ...mark, sure }] : [];
      });
    let found = marks();
    if (found.some((mark) => !mark.sure && inside(mark.shape, picture))) {
      if (++this.unsure % PATIENCE === 6) {
        this.finder.again(picture);
        found = marks();
      }
    } else this.unsure = 0;
    return { n, on: sight.id, plane: sight.plane, marks: found };
  }

  private read(picture: ImageBitmap): Grey {
    const { width: w, height: h } = picture;
    if (this.pen?.canvas.width !== w || this.pen.canvas.height !== h) {
      const canvas = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : new OffscreenCanvas(w, h);
      this.pen = canvas.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
    }
    this.pen.drawImage(picture, 0, 0);
    picture.close();
    return greyOf(this.pen.getImageData(0, 0, w, h).data, w, h);
  }
}

const inside = (shape: Point[], { w, h }: Grey) => shape.some(([x, y]) => x > 0 && y > 0 && x < w && y < h);
