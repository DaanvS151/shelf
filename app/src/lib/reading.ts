/** When a book was read, as far as somebody knows: "2026-12-24", "2026-12", "2026", or long ago. Nothing is a good answer too. */
import { now } from '../data/changes';
import type { Reading, ReadStatus } from '../data/types';
import { when } from './text';

export const LONG_AGO = 'long ago';

export const today = () => now().slice(0, 10);
export function yesterday(): string {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  return now(day).slice(0, 10);
}

/**
 * What changes when somebody says how far they are. Only what happens now gets the date of today: starting on it, and
 * finishing a book they were reading. A book they once read has no date until they give one.
 */
export function saying(mine: Reading | undefined, status: ReadStatus): Pick<Reading, 'status' | 'begun' | 'finished'> {
  const day = today();
  const justNow = mine?.finished === day;
  if (status === 'reading' && mine?.status !== 'reading') {
    const goesOn = mine?.begun && (justNow || !mine.finished); // "Read" was a slip of the finger, or it lay aside for a while
    return { status, ...(!goesOn && { begun: day }), ...(justNow && { finished: '' }) };
  }
  // Read before, and only today they said that they are reading it: that was a mistake.
  const isAgain = !(mine?.finished && mine.begun === day);
  return { status, ...(status === 'read' && mine?.status === 'reading' && isAgain && { finished: day }) };
}

const month = new Intl.DateTimeFormat('en-GB', { month: 'long' });
export const MONTHS = Array.from({ length: 12 }, (_, n) => month.format(new Date(2001, n, 15)));

/** "today", "24 December", "3 March 2024", "in May 2019", "in 2019", "long ago": to stand after "Finished". */
export function dated(date: string, year = new Date().getFullYear()): string {
  if (date === LONG_AGO) return date;
  const [y, m, d] = date.split('-').map(Number);
  if (!m) return `in ${y}`;
  if (!d) return `in ${MONTHS[m - 1]} ${y}`;
  const said = when(date);
  return /^(today|yesterday)$/.test(said) ? said : `${d} ${MONTHS[m - 1]}${y === year ? '' : ` ${y}`}`;
}

/** The same under its year: "24 December", "May", or nothing when only the year is known. */
export const inItsYear = (date: string) => (date.length < 7 || date === LONG_AGO ? '' : dated(date, Number(date.slice(0, 4))).replace(/^in | \d{4}$/g, ''));

/** The last one first; of one year what only has that year comes after its months, and long ago after everything with a year. */
export const lastFirst = (a = '', b = '') => rank(b).localeCompare(rank(a));
const rank = (date: string) => (date === LONG_AGO ? '1' : date && `2${date}`);
