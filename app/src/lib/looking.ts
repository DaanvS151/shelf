/**
 * What the lens is looking at. It lives on without its screen: whoever opens a book, or answers the
 * phone, finds the photo and what was read in it when they come back.
 */
import { useSyncExternalStore } from 'react';
import { api, Offline, type Verdict } from '../api';
import type { Id } from '../data/types';
import { whenBack } from './again';
import { tick } from './hooks';
import { shrink } from './photo';

export interface Look {
  photo?: Blob;
  url?: string;
  width: number;
  height: number;
  /** The barcode that was read. */
  code?: string;
  books?: Verdict[];
  trouble?: string;
  /** There was no connection. It is read as soon as there is. */
  offline?: boolean;
  /** The book somebody tapped. */
  marked?: number;
  /** The ones they said they bought, and which books of ours they became once the server has said so.
   * `here`: the library has had it since, so from then on that tells whether we still do. */
  added: Record<number, { work?: Id; here?: true }>;
}

const KEEP = 15 * 60_000;
const BAD_PICTURE = 'This phone can’t open that picture. Take a new photo, or choose another one.';

/** The number of the one book whose barcode is in view. */
export async function barcodeIn(view: Blob | HTMLVideoElement): Promise<string | undefined> {
  if (!window.BarcodeDetector) return undefined;
  const image = view instanceof Blob ? await createImageBitmap(view).catch(() => undefined) : view;
  if (!image) return undefined;
  const codes = await new window.BarcodeDetector({ formats: ['ean_13'] }).detect(image).catch(() => []);
  if (image instanceof ImageBitmap) image.close();
  const books = [...new Set(codes.map((c) => c.rawValue).filter((c) => /^97[89]\d{10}$/.test(c)))];
  return books.length === 1 ? books[0] : undefined;
}

export class Looking {
  look?: Look;
  /** The talk lies over the photo. */
  talking = false;
  /** How far the list of books was scrolled. */
  scroll = 0;
  /** In which order the books were told. */
  order?: number[];
  /** Told what was read, while the screen is there. */
  told?: (books: Verdict[]) => void;
  private about?: string;
  private wanted?: Id;
  private left = 0;
  private running?: AbortController;
  /** How often there was no connection for this photo, and what stops waiting for one. */
  private failed = 0;
  private callOff = () => {};
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  now = () => this.look;
  isTalking = () => this.talking;

  private set(look: Look | undefined) {
    if (this.look?.url && this.look.url !== look?.url) URL.revokeObjectURL(this.look.url);
    this.look = look;
    this.listeners.forEach((tell) => tell());
  }

  /** The screen opens, `about` this. Tells whether there still is what was here before. `anew`: they come to ask something, so there isn't. */
  enter(about: string, wanted?: Id, anew = false): boolean {
    const kept = !anew && this.about === about && Date.now() - this.left < KEEP;
    [this.about, this.wanted] = [about, wanted];
    if (!kept) {
      this.clear();
      this.talk(false);
    }
    return kept;
  }

  leave() {
    this.told = undefined;
    this.left = Date.now();
  }

  talk(on: boolean) {
    this.talking = on;
    this.listeners.forEach((tell) => tell());
  }

  mark = (n: number) => this.look && this.set({ ...this.look, marked: n });
  /** They bought book `n`. Gives what to call with the book it became, or with nothing when it isn't in the library after all. */
  bought = (n: number) => {
    const read = this.look?.books;
    const note = (became?: { work?: Id }) => {
      if (!this.look || this.look.books !== read) return; // another photo by now
      const { [n]: _, ...added } = this.look.added;
      this.set({ ...this.look, added: became ? { ...added, [n]: became } : added });
    };
    note({});
    return note;
  };
  /** The library has book `n` now. */
  arrived = (n: number) => {
    const bought = this.look?.added[n];
    if (bought && !bought.here) this.set({ ...this.look!, added: { ...this.look!.added, [n]: { ...bought, here: true } } });
  };

  private start(): AbortController {
    this.running?.abort();
    this.callOff();
    return (this.running = new AbortController());
  }

  clear = () => {
    this.start().abort();
    this.failed = 0;
    [this.scroll, this.order] = [0, undefined];
    this.set(undefined);
  };

  /** A new photo, or a barcode with what the camera saw then. */
  async see(what: { photo?: Blob; isbn?: string }, view?: Blob) {
    const { signal } = this.start();
    this.failed = 0;
    const photo = what.photo ? await shrink(what.photo) : view;
    const code = what.isbn ?? (photo && !this.wanted ? await barcodeIn(photo) : undefined);
    const size = photo && (await createImageBitmap(photo).catch(() => undefined));
    if (signal.aborted) return;
    [this.scroll, this.order] = [0, undefined];
    if (photo && !size) return this.set({ width: 0, height: 0, added: {}, trouble: BAD_PICTURE });
    this.set({ photo, url: photo && URL.createObjectURL(photo), width: size?.width ?? 0, height: size?.height ?? 0, code, added: {} });
    size?.close();
    await this.read(signal);
  }

  /** The same photo once more. */
  again = () => {
    if (!this.look || this.look.books) return;
    const { signal } = this.start();
    this.set({ ...this.look, trouble: undefined, offline: undefined });
    void this.read(signal);
  };

  private async read(signal: AbortSignal) {
    try {
      // With a barcode that no catalogue knows, the cover itself is read.
      const { books } = await api.lens({ isbn: this.look?.code, photo: this.look?.photo, wanted: this.wanted }, signal);
      if (signal.aborted) return;
      this.set({ ...this.look!, books });
      if (!this.told) return;
      tick([18, 60, 18]);
      this.told(books);
    } catch (error) {
      if (signal.aborted) return;
      const offline = error instanceof Offline || globalThis.navigator?.onLine === false;
      this.set({ ...this.look!, trouble: (error as Error).message, offline });
      if (offline) this.callOff = whenBack(this.again, this.failed++);
    }
  }
}

export const looking = new Looking();
export const useLook = () => useSyncExternalStore(looking.subscribe, looking.now);
export const useTalking = () => useSyncExternalStore(looking.subscribe, looking.isTalking);
