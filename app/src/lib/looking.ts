/**
 * What the lens is looking at. It lives on without its screen: whoever opens a book, or answers the
 * phone, finds the photo and what was read in it when they come back. Whoever taps the eye again has
 * seen that answer, and gets the camera.
 */
import { useSyncExternalStore } from 'react';
import { api, Offline, type LookedUp, type Verdict } from '../api';
import type { Id } from '../data/types';
import { whenBack } from './again';
import { clock, missed, note, troubleOf, type Facts } from './diary';
import { tick } from './hooks';
import { loadLooks } from './looks';
import { shrink } from './photo';
import type { Groups } from './verdict';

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
  /** The books that are ours are in the list too, not just how many. */
  unfolded?: boolean;
  /** Looked up before, and opened again from the history. */
  past?: true;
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
  const codes = await new window.BarcodeDetector({ formats: ['ean_13'] }).detect(image).catch(missed('looking for a barcode', []));
  if (image instanceof ImageBitmap) image.close();
  const books = [...new Set(codes.map((c) => c.rawValue).filter((c) => /^97[89]\d{10}$/.test(c)))];
  return books.length === 1 ? books[0] : undefined;
}

/** What the lens is open for: any book, or one of ours to find. */
export const aboutOf = (wanted?: Id, asked?: Id) => [wanted, asked].join();

export class Looking {
  look?: Look;
  /** The talk lies over the photo. */
  talking = false;
  /** How far the list of books was scrolled. */
  scroll = 0;
  /** The number of a barcode nobody knows. The next photo is of the front of that book, and then it is known. */
  loose?: string;
  /** In which order the books were told. */
  order?: Groups;
  /** Told what was read, while the screen is there. */
  private told?: (books: Verdict[]) => void;
  /** There is a photo whose answer nobody has seen, or still has to come. */
  private unseen = false;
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

  /**
   * The screen opens, `about` this. Tells whether there still is what was here before: always for who
   * comes `back`, and for who opens it anew only as long as nobody has seen the answer.
   */
  enter(about: string, wanted?: Id, back = true): boolean {
    const kept = (back || this.unseen) && this.about === about && Date.now() - this.left < KEEP;
    [this.about, this.wanted] = [about, wanted];
    if (!kept) {
      this.clear();
      this.talk(false);
    } else if (!this.look) this.unseen = false;
    return kept;
  }

  /** Whether an answer waits here for whoever taps the eye. */
  waits = () => this.unseen && !this.told && !this.wanted && Boolean(this.look?.books || (this.look?.trouble && !this.look.offline));

  /** Somebody is looking. */
  attend(told: (books: Verdict[]) => void) {
    this.told = told;
    const { books, trouble, offline } = this.look ?? {};
    if (books || (trouble && !offline)) this.unseen = false;
  }

  leave() {
    this.told = undefined;
    this.left = Date.now();
  }

  talk(on: boolean) {
    this.talking = on;
    this.listeners.forEach((tell) => tell());
  }

  mark = (n: number, unfolded = this.look?.unfolded) => this.look && this.set({ ...this.look, marked: n, unfolded });
  fold = () => this.look && this.set({ ...this.look, unfolded: !this.look.unfolded });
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

  /** Back to the camera. `front`: for the front of the book whose barcode said nothing. */
  clear = (front = false) => {
    if (!front) this.loose = undefined;
    this.start().abort();
    this.failed = 0;
    this.unseen = false;
    [this.scroll, this.order] = [0, undefined];
    this.set(undefined);
  };

  /** It isn't the book that was found behind its barcode. The front of it says which one it is, and that counts from then on. */
  mistaken = () => this.unknown(this.look?.code);

  /** Nobody knows which book has this number, so the next photo is of the front of it. */
  unknown = (code?: string) => {
    this.clear();
    this.loose = code;
    [this.about, this.left] = [aboutOf(), Date.now()];
    this.unseen = true; // the screen that opens keeps the number
    this.listeners.forEach((tell) => tell());
  };

  /** A new photo, or a barcode with what the camera saw then. */
  async see(what: { photo?: Blob; isbn?: string }, view?: Blob) {
    const { signal } = this.start();
    this.failed = 0;
    this.unseen = true;
    const photo = what.photo ? await shrink(what.photo) : view;
    const code = what.isbn ?? (photo && !this.wanted ? await barcodeIn(photo) : undefined);
    const size = photo && (await createImageBitmap(photo).catch(() => undefined));
    if (signal.aborted) return;
    [this.scroll, this.order] = [0, undefined];
    if (photo && !size) {
      this.unseen = !this.told;
      note('photo', { what: 'the camera', why: 'can’t be opened', sort: photo.type, kilobytes: photo.size / 1000 });
      return this.set({ width: 0, height: 0, added: {}, trouble: BAD_PICTURE });
    }
    this.set({ photo, url: photo && URL.createObjectURL(photo), width: size?.width ?? 0, height: size?.height ?? 0, code, added: {} });
    size?.close();
    await this.read(signal);
  }

  /** What was looked up before is here again, as if it was read just now. The photo comes a little later. */
  recall = (looked: LookedUp) => {
    this.clear();
    this.talk(false);
    [this.about, this.left, this.unseen] = [aboutOf(), Date.now(), true];
    const { signal } = this.start();
    this.set({ width: 0, height: 0, code: looked.isbn ?? undefined, books: looked.books, added: {}, past: true });
    if (!looked.photo) return;
    void api
      .lookPhoto(looked)
      .then(async (photo) => {
        const size = await createImageBitmap(photo);
        if (!signal.aborted && this.look) this.set({ ...this.look, photo, url: URL.createObjectURL(photo), width: size.width, height: size.height });
        size.close();
      })
      .catch(() => undefined); // what was read in it is there anyway
  };

  /** The same photo once more. */
  again = () => {
    if (!this.look || this.look.books) return;
    const { signal } = this.start();
    this.set({ ...this.look, trouble: undefined, offline: undefined });
    void this.read(signal);
  };

  /** What was read, with the number that was still waiting for its book. */
  private numbered(books: Verdict[]): Verdict[] {
    const { loose } = this;
    const { code } = this.look!;
    this.loose = books.length || this.wanted ? undefined : (code ?? loose);
    if (!loose || code || books.length !== 1 || !books[0].book) return books;
    return [{ ...books[0], book: { ...books[0].book, isbn: loose } }];
  }

  private async read(signal: AbortSignal) {
    const took = clock();
    const { code, photo, width, height } = this.look!;
    const not = (why: string, because?: Facts[string]) => note(code ? 'barcode' : 'photo', { what: 'the camera', why, because, seconds: took(), kilobytes: photo && photo.size / 1000, wide: width || undefined, high: height || undefined });
    try {
      // With a barcode that no catalogue knows, the cover itself is read.
      const { books } = await api.lens({ isbn: this.look?.code, number: this.look?.code || this.wanted ? undefined : this.loose, photo: this.look?.photo, wanted: this.wanted }, signal);
      if (signal.aborted) return;
      if (!books.length) not(this.wanted ? 'not on this photo' : 'nothing found');
      this.unseen = !this.told;
      this.set({ ...this.look!, books: this.numbered(books) });
      if (books.length && !this.wanted) void loadLooks();
      if (!this.told) return;
      tick([18, 60, 18]);
      this.told(books);
    } catch (error) {
      if (signal.aborted) return;
      not('not read', error instanceof Offline ? 'connection' : troubleOf(error)?.why);
      const offline = error instanceof Offline || globalThis.navigator?.onLine === false;
      this.unseen = offline || !this.told;
      this.set({ ...this.look!, trouble: (error as Error).message, offline });
      if (offline) this.callOff = whenBack(this.again, this.failed++);
    }
  }
}

export const looking = new Looking();
export const useLook = () => useSyncExternalStore(looking.subscribe, looking.now);
export const useLookWaits = () => useSyncExternalStore(looking.subscribe, looking.waits);
export const useTalking = () => useSyncExternalStore(looking.subscribe, looking.isTalking);
