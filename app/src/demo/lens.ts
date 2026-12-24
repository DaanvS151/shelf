/** "Do I have this?" in the preview: Claude reads the photo, the library decides (backend services/lens.py). */
import type { Verdict } from '../api';
import type { Library } from '../data/library';
import type { Id } from '../data/types';
import { check } from '../lib/have';
import { claude, explain, listed } from './claude';
import { cut, load } from './image';
import { found } from './shelf';

const FORMAT = `
Also give the year of first publication and the series with the volume number when you know the
book well enough to be certain; leave them out otherwise.

Answer with JSON only: {"books":[{"title":"","authors":[""],"year":1965,"series":"","volume":"",
"isbn":"","language":"en","confidence":0.0,"box":{"x0":0,"y0":0,"x1":1000,"y1":1000}}]}
"confidence" is how sure you are of title and author, 0 to 1. "box" is where the book is in the
photo, in thousandths of its width and height. No books: {"books":[]}.`;

/** Somebody is looking for this book of ours on the shelf in the photo (backend ai/lens.py). */
function lookingFor(wanted: Id, library: Library): string {
  const book = library.book(wanted);
  if (!book) return '';
  const name = [book.work.title, book.authors.map((a) => a.name).join(', ')].filter(Boolean).join(' by ');
  return `
Somebody stands at a shelf and looks for ${name}. Look at every spine. List that book first if its
title can really be read in this photo, with a tight box round it; leave it out if it can't. Then
list the other books you can read, spread over the whole photo, each with its box: they tell which
shelf this is.
`;
}

/** The whole photo, no larger than it takes to read it. */
export async function smaller(photo: Blob): Promise<Blob> {
  const image = await load(photo);
  const small = await cut(image, [0, 0, image.width, image.height], 1500);
  image.close();
  return small;
}

export async function look(photo: Blob, library: Library, instructions: string, signal?: AbortSignal | null, wanted?: Id): Promise<Verdict[]> {
  const small = await smaller(photo);
  const sample = await claude();
  let read: unknown;
  try {
    read = await sample.json(`${instructions}\n${wanted ? lookingFor(wanted, library) : ''}${FORMAT}`, { images: [small], modelTier: 'default', signal: signal ?? undefined, cache: false });
  } catch (error) {
    const { code, reason } = (error ?? {}) as { code?: string; reason?: string };
    if ((reason ?? code) === 'refused') throw new Error('This photo can’t be looked at. Take it again, or choose another one.');
    throw explain(error);
  }
  return listed(read, 'books').filter((b) => typeof b.title === 'string' && b.title).map((raw) => check(found(raw), library, raw, wanted));
}
