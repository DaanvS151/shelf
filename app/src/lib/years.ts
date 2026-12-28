/** The books along time: by century, and by decade where a century has many. */
import type { Book } from '../data/library';
import { ordinal } from './text';

/** Books: with more of them a century is shown by decade. */
export const MANY = 24;

export interface Period {
  /** Its first year. Below nought is before Christ. */
  from: number;
  /** "1840s", or "17th century" where that is shown as one. */
  name: string;
  century: string;
  /** The oldest first. */
  books: Book[];
}

const startOf = (year: number, span: number) => Math.floor(year / span) * span;
const sayCentury = (from: number) => (from < 0 ? `${ordinal(-from / 100)} century BC` : `${ordinal(from / 100 + 1)} century`);

/** Every period with books, the oldest first, and the books nobody knows the year of. */
export function alongTime(books: readonly Book[], many = MANY): { periods: Period[]; undated: Book[] } {
  const dated = books.filter((b) => Number.isFinite(b.work.year) && b.work.year !== 0).sort((a, b) => a.work.year! - b.work.year!);
  const centuries = new Map<number, Book[]>();
  for (const book of dated) {
    const from = startOf(book.work.year!, 100);
    if (centuries.has(from)) centuries.get(from)!.push(book);
    else centuries.set(from, [book]);
  }
  const periods = [...centuries].flatMap(([from, those]): Period[] => {
    const century = sayCentury(from);
    if (those.length <= many || from < 0) return [{ from, name: century, century, books: those }];
    const decades = [...new Set(those.map((b) => startOf(b.work.year!, 10)))];
    return decades.map((decade) => ({ from: decade, name: `${decade}s`, century, books: those.filter((b) => startOf(b.work.year!, 10) === decade) }));
  });
  const known = new Set(dated);
  return { periods, undated: books.filter((b) => !known.has(b)) };
}

/** How high each bar is, from 0 to 1. Bent, so that a few books beside a hundred stay in sight. */
export function bars(periods: readonly Period[]): number[] {
  const most = Math.max(1, ...periods.map((p) => p.books.length));
  return periods.map((p) => (p.books.length / most) ** 0.7);
}

/** Which bars get a year under them: the first, and the first of each later century, as long as they don't touch. */
export function yearMarks(periods: readonly Period[], each: number, wide = 38): { at: number; year: string }[] {
  const firsts = periods.flatMap(({ from, century }, at) => (at === 0 || century !== periods[at - 1].century ? [{ at, year: sayYear(startOf(from, 100)) }] : []));
  const [first, ...later] = firsts;
  const out: typeof firsts = [];
  const apart = (a: number, b: number) => (b - a) * each >= wide;
  // The latest centuries have most of the books, so after the first they choose.
  for (const mark of later.reverse()) if (apart(first.at, mark.at) && (!out.length || apart(mark.at, out[0].at))) out.unshift(mark);
  return first ? [first, ...out] : [];
}

export const sayYear = (year: number) => (year < 0 ? `${-year} BC` : String(year));
