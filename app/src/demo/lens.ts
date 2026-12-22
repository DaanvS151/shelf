/** "Do I have this?" in the preview: Claude reads the photo, the library decides (backend services/lens.py). */
import type { Verdict } from '../api';
import { fold, inWords, type Library } from '../data/library';
import { heldIn, type Copy, type Id, type Series, type Volume, type Work } from '../data/types';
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

export async function look(photo: Blob, library: Library, instructions: string, signal?: AbortSignal | null, wanted?: Id): Promise<Verdict[]> {
  const image = await load(photo);
  const small = await cut(image, [0, 0, image.width, image.height], 1500);
  image.close();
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

const SAME_BOOK = 0.86;
const SAME_WRITER = 0.75;
const AN_EDITION = /\b(edition|novel|anniversary|classics?|bestseller|deluxe|illustrated|collector|hardcover|paperback)\b/;
const DERIVED = /\b(adapt(ed|ation)|abridged|retold|graphic novel|study guide|summary|sparknotes|cliffsnotes|york notes|companion to|teacher'?s|colou?ring|screenplay|audiobook)\b/i;

/** "Midnight Tides (Malazan Book of the Fallen, Book 5)" is called "Midnight Tides". */
const bare = (title: string) => title.replace(/\s*\((?=[^()]*(\bbook\b|\bbk\b|\bvol|\bseries\b|#|, *\d+ *\)))[^()]*\)\s*$/i, '') || title;

/** What comes before the colon, and what comes after it. */
const parts = (title: string) => {
  const [, main, more = ''] = /^(.*?)(?:\s*(?:[:;([]|\s[-–—]\s)\s*(.*))?$/s.exec(title)!;
  return [fold(main), fold(more)];
};

/** On a spine with several titles, or a cover: "Emma; Persuasion", "Nineteen Eighty-Four / Animal Farm". */
const titlesIn = (title: string) => {
  const [marked, joined] = [/\s*[;/|]\s*/, /\s*(?:,| and | & )\s*/i].map((sign) => title.split(sign).filter(Boolean));
  return marked.length > 1 ? marked : joined;
};

/** The collection of ours with these titles in it, whatever we call it. */
function collection(title: string, library: Library): Copy | undefined {
  const titles = titlesIn(title);
  if (titles.length < 2) return undefined;
  const both = (copy: Copy) => {
    const inside = copy.contents!.flatMap((id) => library.works.get(id)?.title ?? []);
    return titles.filter((t) => inside.some((i) => sameTitle(t, i, undefined, SAME_BOOK) >= SAME_BOOK)).length;
  };
  return library.data.copies.filter((c) => c.contents).find((c) => both(c) > Math.max(1, titles.length / 2));
}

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

  const names = new Set(data.series.map((s) => seriesKey(s.name)));
  let score = 0;
  let work: Work | undefined;
  let gap: [Series, Volume] | undefined;
  for (const ours of data.works) {
    const s = likeness(book, names, ours.title, namesOf(ours.id, library), ours.subtitle);
    if (s > score || (ours.id === wanted && s === score)) [score, work] = [s, ours];
  }
  const ours = (work?: Work) => Boolean(work && library.book(work.id)?.copies.length);
  for (const series of data.series) {
    const writers = writersOf(series, library);
    for (const volume of series.volumes) {
      if (volume.work) continue;
      const s = Math.max(...[volume.title, `${series.name}: ${volume.title}`].map((title) => likeness(book, names, title, writers)));
      // One that is only wished for is known too, and still fills the gap.
      if (s > score || (s && s === score && !gap && !ours(work))) [score, gap] = [s, [series, volume]];
    }
  }

  const whole = score >= SAME_BOOK && data.copies.some((c) => c.work === work?.id) ? undefined : collection(book.title, library);
  if (whole) {
    isWork(answer, whole.work, library);
    Object.assign(answer, { title: book.title, as: answer.title, copies: [whole.id] });
  } else if (score >= SAME_BOOK && gap) isVolume(answer, ...gap, library);
  else if (score >= SAME_BOOK && work) isWork(answer, work.id, library);
  else for (const ref of book.series) partOf(answer, ref, library);
  const wished = () => data.wishlist.some((w) => likeness(book, names, w.title, w.authors ?? []) >= SAME_BOOK);
  if ((answer.verdict === 'new' || answer.verdict === 'missing') && wished()) answer.verdict = 'wished';
  return answer;
}

/** How sure we are that this is that book, 0 to 1. `names`: the series we collect. */
function likeness(book: Found, names: Set<string>, title: string, writers: string[], subtitle?: string): number {
  const [first, rest] = bare(book.title).split(/:\s+(.*)/s);
  const said = rest && (sameAuthors([first], book.authors) ?? 0) > 0.9 ? rest : bare(book.title); // "Jules Verne: Seven Novels"
  const score = Math.max(sameTitle(said, title, subtitle, 0.75), sameTitle(inWords(said), title, subtitle, 0.75));
  if (score < 0.75) return 0;
  if (DERIVED.test(said) && !DERIVED.test(`${title} ${subtitle ?? ''}`)) return 0; // the graphic novel, not the book
  const [main, after] = parts(said);
  const [ours, moreOfOurs] = parts(title);
  if (after && moreOfOurs && sameTitle(after, moreOfOurs) < 0.7) return 0;
  const more = after && (AN_EDITION.test(after) || after === fold(subtitle ?? '')) ? moreOfOurs : after;
  // "Dune: House Atreides" is not Dune, and The Two Towers is not all of The Lord of the Rings.
  if (Boolean(more) !== Boolean(moreOfOurs) && names.has(seriesKey(more ? main : ours))) return 0;
  const agreement = sameAuthors(book.authors, writers);
  if (agreement === undefined) return score * 0.96;
  return agreement >= SAME_WRITER ? 0.65 * score + 0.35 * agreement : 0;
}

const namesOf = (work: Id, library: Library) => library.book(work)?.authors.map((a) => a.name) ?? [];

/** Who wrote the volumes we have; the lists of volumes don't say. */
const writersOf = (series: Series, library: Library) => [...new Set(series.volumes.flatMap((v) => (heldIn(v) ? namesOf(heldIn(v)!, library) : [])))];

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
