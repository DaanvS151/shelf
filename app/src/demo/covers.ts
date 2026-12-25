/**
 * The front of a book that isn't ours. On the home server it comes from the catalogue, but a page of claude.ai may show
 * no picture from elsewhere. So the covers of books they may well come across travel with the page, in packs of which
 * one is fetched when such a book turns up. Of any other book, their own photo of the front does it.
 */
import type { Verdict } from '../api';
import { fold, type Library } from '../data/library';
import type { Box } from '../data/types';
import { missed } from '../lib/diary';
import { isSame } from '../lib/same';
import { shrunk, soon } from './changes';
import { asText, cut, load } from './image';
import { open, pictureData } from './packs';

/** A title, its first writer, and the pack with its cover, where it is called after its place in this list. */
type Known = [title: string, author: string, pack: number];

/** A photo with more books than this is of a shelf: there the spines are what they see. */
const FEW = 3;
/** Seconds that an answer waits for its covers. */
const PATIENCE = 4;
const WIDTH = 240;

let index: Promise<Known[]> | undefined;
const packs = new Map<number, Promise<void>>();

const known = () =>
  (index ??= fetch('./data/covers.json').then((r) => {
    if (r.status === 404) return []; // made without them
    if (!r.ok) throw new Error(`covers: ${r.status}`);
    return r.json() as Promise<Known[]>;
  }));

const pack = (n: number) => {
  const coming = packs.get(n) ?? open(`./data/covers-${n}.bin`, { full: true });
  packs.set(n, coming);
  return coming;
};

/** Which one of these it is. A name in full goes before one that is nearly the same, and a book without a writer is nobody's. */
export function whichOf(all: Known[], { title, authors }: { title: string; authors: string[] }): number {
  if (!authors.length) return -1;
  const same = all.flatMap(([name, author], n) => (isSame({ title, authors }, { title: name, authors: [author] }) ? [n] : []));
  return same.find((n) => fold(all[n][0]) === fold(title)) ?? same[0] ?? -1;
}

async function published(book: Verdict): Promise<string | undefined> {
  try {
    const all = await known();
    const n = whichOf(all, book);
    if (n < 0) return undefined;
    await pack(all[n][2]);
    const picture = pictureData(`covers/${n}`);
    return picture && `data:${picture.type};base64,${await asText(picture)}`;
  } catch (error) {
    index = undefined; // the next book asks again
    packs.clear();
    missed('the cover of a book', undefined)(error);
    return undefined;
  }
}

/** Whether what stands here in the photo has the shape of a front, and not of a spine or a book at an angle. */
export function isFront([x0, y0, x1, y1]: Box, width: number, height: number): boolean {
  const [wide, tall] = [((x1 - x0) / 1000) * width, ((y1 - y0) / 1000) * height];
  return tall > 0 && wide / tall > 0.52 && wide / tall < 0.92 && tall / height > 0.3;
}

async function photographed({ box }: Verdict, photo: Blob): Promise<string | undefined> {
  if (!box) return undefined;
  const image = await load(photo);
  try {
    if (!isFront(box, image.width, image.height)) return undefined;
    const [x0, y0, x1, y1] = box.map((v, n) => (v / 1000) * (n % 2 ? image.height : image.width)) as Box;
    return `data:image/webp;base64,${await shrunk(await cut(image, [x0, y0, x1, y1], 800), WIDTH * 1.5)}`;
  } finally {
    image.close();
  }
}

/** The same books, with a cover where there is one. `photo`: only when it can be of the front. */
export async function covered(books: Verdict[], library: Library, photo?: Blob): Promise<Verdict[]> {
  if (books.length > FEW) return books;
  return Promise.all(
    books.map(async (book) => {
      if (book.coverUrl || (book.work && library.book(book.work)?.work.cover)) return book;
      const coverUrl = (await soon(published(book), PATIENCE * 1000)) ?? (photo && (await photographed(book, photo).catch(missed('the front in the photo', undefined))));
      return coverUrl ? { ...book, coverUrl } : book;
    }),
  );
}
