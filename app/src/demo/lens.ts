/** "Do I have this?" in the preview: Claude reads the photo, the library decides (backend services/lens.py). */
import type { Verdict } from '../api';
import type { Library } from '../data/library';
import { heldIn, type Series } from '../data/types';
import { claude, explain } from './claude';
import { cut, load } from './image';
import { sameBook, sameTitle, seriesKey } from './match';
import { found, type Found, type Raw } from './shelf';

const FORMAT = `
Also give the year of first publication and the series with the volume number when you know the
book well enough to be certain; leave them out otherwise.

Answer with JSON only: {"books":[{"title":"","authors":[""],"year":1965,"series":"","volume":"",
"isbn":"","language":"en","confidence":0.0,"box":{"x0":0,"y0":0,"x1":1000,"y1":1000}}]}
"confidence" is how sure you are of title and author, 0 to 1. "box" is where the book is in the
photo, in thousandths of its width and height. No books: {"books":[]}.`;

export async function look(photo: Blob, library: Library, instructions: string, signal?: AbortSignal | null): Promise<Verdict[]> {
  const image = await load(photo);
  const small = await cut(image, [0, 0, image.width, image.height], 1500);
  image.close();
  const sample = await claude();
  let read: { books?: Raw[] };
  try {
    read = await sample.json<{ books?: Raw[] }>(`${instructions}\n${FORMAT}`, { images: [small], modelTier: 'default', signal: signal ?? undefined, cache: false });
  } catch (error) {
    throw explain(error);
  }
  return (read.books ?? []).filter((b) => typeof b.title === 'string' && b.title).map((raw) => check(found(raw), library, raw));
}

export function check(book: Found, library: Library, raw: Raw = {}): Verdict {
  const { data } = library;
  const answer: Verdict = { title: book.title, authors: book.authors, confidence: Number(raw.confidence ?? 1), verdict: 'new', year: book.year, book: { ...book } };
  const box = raw.box as { x0: number; y0: number; x1: number; y1: number } | undefined;
  if (box && [box.x0, box.y0, box.x1, box.y1].every(Number.isFinite)) answer.box = [box.x0, box.y0, box.x1, box.y1];
  let best = data.works[0];
  let score = 0;
  for (const work of data.works) {
    const s = sameBook(book, work.title, library.book(work.id)!.authors.map((a) => a.name), work.subtitle);
    if (s > score) [best, score] = [work, s];
  }
  if (score >= 0.86) {
    const known = library.book(best.id)!;
    Object.assign(answer, { work: best.id, title: best.title, authors: known.authors.map((a) => a.name), year: best.year });
    const own = known.copies.filter((c) => c.work === best.id);
    answer.verdict = own.length ? 'have' : known.copies.length ? 'inside' : 'wished';
    if (known.copies.length) answer.copies = (own.length ? own : known.copies).map((c) => c.id);
    const series = library.seriesWith(best.id)[0];
    if (series) answer.series = line(series, series.volumes.find((v) => v.work === best.id)?.number);
  }
  if (answer.verdict !== 'new' && answer.verdict !== 'wished') return answer;
  if (data.wishlist.some((w) => sameTitle(w.title, book.title) > 0.92)) answer.verdict = 'wished';
  for (const ref of book.series) {
    const ours = data.series.find((s) => seriesKey(s.name) === seriesKey(ref.name));
    if (!ours) {
      answer.series ??= { name: ref.name, position: ref.position, have: [] };
      continue;
    }
    const number = ref.position ? Number.parseFloat(ref.position) : ours.volumes.find((v) => sameTitle(v.title, book.title) > 0.9)?.number;
    answer.series = line(ours, Number.isFinite(number) ? number : undefined);
    const volume = ours.volumes.find((v) => v.number !== undefined && v.number === number);
    if (volume && sameTitle(book.title, volume.title) >= 0.8) Object.assign(answer, { title: volume.title, year: volume.year ?? answer.year });
    if (answer.series.have.length) answer.verdict = 'missing'; // we collect this series and lack this one
  }
  return answer;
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
