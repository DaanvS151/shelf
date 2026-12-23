/** "Do I have this?" in the preview: Claude reads the photo, the library decides (backend services/lens.py). */
import type { Verdict } from '../api';
import { fold, inWords, type Library } from '../data/library';
import { heldIn, type Copy, type Id, type Series, type Volume, type Work } from '../data/types';
import { likeness, SAME_BOOK, SAME_WRITER, seriesNames, volumeLikeness, writersOf, writtenBy } from '../lib/likeness';
import { claude, explain, listed } from './claude';
import { cut, load } from './image';
import { sameAuthors, sameTitle, seriesKey } from './match';
import { found, type Found, type Raw } from './shelf';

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

const isSameWriter = (some: string[], others: string[]) => !some.length || !others.length || sameAuthors(some, others)! >= 0.8;
const isHeld = (work: Id, library: Library) => Boolean(library.book(work)?.copies.length);

/** The books we know by this title. */
const called = (title: string, library: Library) => library.data.works.filter((w) => [title, inWords(title)].some((t) => sameTitle(t, w.title, w.subtitle, SAME_BOOK) >= SAME_BOOK));

/**
 * On a spine or cover that names several books: "Emma; Persuasion", "Nineteen Eighty-Four and Animal Farm".
 * A single title may have "and" in it too, or a subtitle after the semicolon ("Emma; A Novel"), so then we
 * have to know two of them.
 */
function titlesOn({ title, authors }: Found, library: Library): string[] {
  // But Dune is a book as well as a series.
  const series = seriesNames(library.data.series.filter((s) => !s.volumes.some((v) => sameTitle(v.title, s.name) >= SAME_BOOK)));
  // "Frankenstein; or, The Modern Prometheus" is one book.
  const isTitle = (part: string) => !/^or\b/i.test(part) && !series.has(seriesKey(part)) && !authors.includes(part);
  const parts = [/\s*[/|]\s*/, /\s*;\s*/, /\s*(?:,| and | & )\s*/i].map((sign) => title.split(sign).filter(Boolean));
  const at = parts.findIndex((all) => all.length > 1);
  const [titles, enough] = [(parts[at] ?? []).filter(isTitle), at ? 2 : 1];
  return titles.length > 1 && titles.filter((t) => called(t, library).length).length >= enough ? titles : [];
}

/** The collection of ours with all of these books in it, whatever we call it. */
function collection(titles: string[], authors: string[], library: Library): Copy | undefined {
  const wanted = titles.map((t) => called(t, library).map((w) => w.id));
  return library.data.copies.find((c) => c.contents && isSameWriter(authors, writtenBy(c.work, library)) && wanted.every((works) => works.some((w) => c.contents!.includes(w))));
}

/** Ours has the same words, and not just those of the first title. */
const isAllOf = (title: string, ours: string) => {
  const [a, b] = [title, ours].map((t) => fold(t).replace(/[^\p{L}\p{N}]+/gu, ' '));
  return sameTitle(a, b) >= SAME_BOOK;
};

/**
 * Do we have it? The title is compared with every book we have, and with every volume we lack of
 * the series we collect. Whatever fits best is what it is: "The Black Company: Shadows Linger" is
 * the gap, not the first volume that is called The Black Company. Of two books with the same
 * title it is the one that is `wanted`, if that is one of them.
 */
export function check(book: Found, library: Library, raw: Raw = {}, wanted?: Id): Verdict {
  const { data } = library;
  const answer: Verdict = { title: book.title, authors: book.authors, confidence: Number(raw.confidence ?? 1), verdict: 'new', year: book.year, book: { ...book } };
  const box = raw.box as { x0: number; y0: number; x1: number; y1: number } | undefined;
  if (box && [box.x0, box.y0, box.x1, box.y1].every(Number.isFinite)) answer.box = [box.x0, box.y0, box.x1, box.y1];

  const several = titlesOn(book, library);
  const like = likeness(several.length ? book : { ...book, title: book.title.replace(/\s*;\s*/g, ': ') }, seriesNames(data.series));
  // As alike, a book in the house goes before a gap, and a gap before what is only known by name.
  let best: { score: number; rank: number; work?: Work; gap?: [Series, Volume] } = { score: SAME_BOOK, rank: -1 };
  const offer = (one: typeof best) => {
    if (one.score > best.score || (one.score === best.score && one.rank > best.rank)) best = one;
  };
  for (const work of data.works) offer({ score: like(work.title, writtenBy(work.id, library), work.subtitle), rank: work.id === wanted ? 3 : isHeld(work.id, library) ? 2 : 0, work });
  for (const series of data.series) {
    const writers = writersOf(series, library);
    for (const volume of series.volumes) if (!volume.work) offer({ score: volumeLikeness(like, series, volume, writers), rank: volume.inside ? 2 : 1, gap: [series, volume] });
  }

  const { work, gap } = best;
  const titles = work && isAllOf(book.title, work.title) ? [] : several;
  const whole = titles.length ? collection(titles, book.authors, library) : undefined;
  // Of the books in it we may have only one.
  const isHome = titles.every((t) => called(t, library).some((w) => isHeld(w.id, library)));
  if (whole) {
    isWork(answer, whole.work, library);
    Object.assign(answer, { title: book.title, as: answer.title, copies: [whole.id] });
  } else if (isHome && gap) isVolume(answer, ...gap, library);
  else if (isHome && work) isWork(answer, work.id, library);
  else for (const ref of book.series) partOf(answer, ref, library);
  const wished = () => data.wishlist.some((w) => like(w.title, w.authors ?? []) >= SAME_BOOK);
  if ((answer.verdict === 'new' || answer.verdict === 'missing') && wished()) answer.verdict = 'wished';
  return answer;
}

function isWork(answer: Verdict, id: Id, library: Library) {
  const { work, authors, copies } = library.book(id)!;
  const own = copies.filter((c) => c.work === id);
  Object.assign(answer, { work: id, title: work.title, authors: authors.map((a) => a.name), year: work.year });
  answer.verdict = own.length ? 'have' : copies.length ? 'inside' : 'new';
  if (copies.length) answer.copies = (own.length ? own : copies).map((c) => c.id);
  const series = library.seriesWith(id)[0];
  if (series) answer.series = line(series, series.volumes.find((v) => v.work === id)?.number);
}

/** It is this volume of a series we collect: ours under another title, inside a one-volume edition, or a gap. */
function isVolume(answer: Verdict, series: Series, volume: Volume, library: Library) {
  answer.series = line(series, volume.number);
  if (volume.work) {
    const { title } = answer;
    isWork(answer, volume.work, library);
    if (sameTitle(title, answer.title) < SAME_BOOK) Object.assign(answer, { title, as: answer.title }); // The Golden Compass
  } else if (volume.inside) {
    Object.assign(answer, { verdict: 'inside', copies: library.book(volume.inside)?.copies.map((c) => c.id) });
  } else {
    if (sameTitle(answer.title, volume.title) >= 0.8) answer.title = volume.title; // as it is called next to the ones we have
    answer.year = volume.year ?? answer.year;
    if (answer.series.have.length && !volume.extra) answer.verdict = 'missing';
  }
}

/** The cover says which series it belongs to. */
function partOf(answer: Verdict, { name, position }: Found['series'][number], library: Library) {
  const ours = library.data.series.find((s) => seriesKey(s.name) === seriesKey(name));
  if (!ours) {
    answer.series ??= { name, position, have: [] };
    return;
  }
  const number = Number.parseFloat(position ?? '') || undefined;
  let volume = ours.volumes.find((v) => number !== undefined && v.number === number);
  // Number 1 of ours under another title? Only if the same person wrote it.
  const others = volume && heldIn(volume) && (sameAuthors(answer.authors, writersOf(ours, library)) ?? 1) < SAME_WRITER;
  if (!volume || others) volume = { title: answer.title, number: others ? undefined : number, extra: others || number === undefined };
  isVolume(answer, ours, volume, library);
}

function line(series: Series, number?: number): NonNullable<Verdict['series']> {
  const main = series.volumes.filter((v) => !v.extra);
  return {
    id: series.id,
    name: series.name,
    number: number ?? null,
    have: main.filter(heldIn).map((v) => v.number ?? null),
    missing: main.filter((v) => !heldIn(v)).map((v) => v.number ?? null),
    of: main.length,
  };
}
