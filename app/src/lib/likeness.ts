/**
 * How sure we are that one book is another, also when the name of its series is in the title.
 * The lens, the library of the preview and its scans all ask it here.
 */
import { fold, inWords, type Library } from '../data/library';
import { heldIn, type Id, type Series, type Volume } from '../data/types';
import { sameAuthors, sameTitle, seriesKey } from '../demo/match';

export const SAME_BOOK = 0.86;
export const SAME_WRITER = 0.75;
const AN_EDITION = /\b(edition|novel|anniversary|classics?|bestseller|deluxe|illustrated|collector|hardcover|paperback)\b/;
const DERIVED = /\b(adapt(ed|ation)|abridged|retold|graphic novel|study guide|summary|sparknotes|cliffsnotes|york notes|companion to|teacher'?s|colou?ring|screenplay|audiobook)\b/i;

interface Named {
  title: string;
  authors: string[];
}

/** The series we collect, by the names that are the same for all ways to write them. */
export const seriesNames = (series: Series[]) => new Set(series.map((s) => seriesKey(s.name)));

const NUMBERED = /\b(book|volume|vol\.?|part|number|no\.?|#)\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b|#\s*\d+/i;

/**
 * What a book is called. "Midnight Tides (Malazan Book of the Fallen, Book 5)" and "Midnight Tides: Malazan
 * Book of the Fallen" are "Midnight Tides". "Mark Twain: Novels" can be that, or "Novels", and "Dune: Dune
 * Messiah" is "Dune Messiah" too. What comes after "; or" is a subtitle, not another book.
 */
function namesOf({ title, authors }: Named, series: Set<string>): string[] {
  const all = title.replace(/\s*;\s*(?=or\b)/i, ': ');
  const bare = all.replace(/\s*\((?=[^()]*(\bbook\b|\bbk\b|\bvol|\bseries\b|#|, *\d+ *\)))[^()]*\)\s*$/i, '') || all;
  const [first, rest] = bare.split(/(?::|\s[-–—])\s+(.*)/s);
  const isSeries = (name: string) => [name, name.replace(NUMBERED, '')].some((n) => series.has(seriesKey(n)));
  const unlisted = (name: string) => {
    const [, main, last] = /^(.*\S)(?:\s*:|\s[-–—])\s+(.*)$/s.exec(name) ?? [];
    return main && isSeries(last) ? main : name;
  };
  const isBefore = rest && (isSeries(first) || (sameAuthors([first], authors) ?? 0) > 0.9);
  return isBefore ? [unlisted(bare), unlisted(rest)] : [unlisted(bare)];
}

/** What comes before the colon, and what comes after it. */
const parts = (title: string) => {
  const [, main, more = ''] = /^(.*?)(?:\s*(?:[:;([]|\s[-–—]\s)\s*(.*))?$/s.exec(title)!;
  return [fold(main), fold(more)];
};

/**
 * Tells how sure we are that a book is the one with this title, 0 to 1. `series`: the names of the series
 * we collect. First only the book, because it is compared with everything we have.
 */
export function likeness(book: Named, series: Set<string>) {
  const names = namesOf(book, series);
  return (title: string, writers: string[], subtitle?: string): number => {
    let [said, score] = ['', 0];
    for (const name of names) {
      const s = Math.max(sameTitle(name, title, subtitle, 0.75), sameTitle(inWords(name), title, subtitle, 0.75));
      if (s > score) [said, score] = [name, s];
    }
    if (score < 0.75) return 0;
    if (DERIVED.test(said) && !DERIVED.test(`${title} ${subtitle ?? ''}`)) return 0; // the graphic novel, not the book
    const [main, after] = parts(said);
    const [ours, moreOfOurs] = parts(title);
    if (after && moreOfOurs && sameTitle(after, moreOfOurs) < 0.7) return 0;
    const more = after && (AN_EDITION.test(after) || after === fold(subtitle ?? '')) ? moreOfOurs : after;
    // "Dune: House Atreides" is not Dune, and The Two Towers is not all of The Lord of the Rings.
    if (Boolean(more) !== Boolean(moreOfOurs) && series.has(seriesKey(more ? main : ours))) return 0;
    const agreement = sameAuthors(book.authors, writers);
    if (agreement === undefined) return score * 0.96;
    return agreement >= SAME_WRITER ? 0.65 * score + 0.35 * agreement : 0;
  };
}
export type Likeness = ReturnType<typeof likeness>;

/** The same for a volume on the list of a series, which may be called by the name of that series too. */
export const volumeLikeness = (like: Likeness, series: Series, volume: Volume, writers: string[]) =>
  Math.max(...[volume.title, `${series.name}: ${volume.title}`].map((title) => like(title, writers)));

export const writtenBy = (work: Id, library: Library) => library.book(work)?.authors.map((a) => a.name) ?? [];

/** Who wrote the volumes we have; the lists of volumes don't say. */
export const writersOf = (series: Series, library: Library) => [...new Set(series.volumes.flatMap((v) => (heldIn(v) ? writtenBy(heldIn(v)!, library) : [])))];
