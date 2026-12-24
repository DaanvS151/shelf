/** When a book was read, as far as somebody knows: "2026-12-24", "2026-12", "2026", or long ago. Nothing is a good answer too. */
import { useSyncExternalStore } from 'react';
import { now } from '../data/changes';
import type { Library } from '../data/library';
import type { Copy, Reading, ReadStatus, Work } from '../data/types';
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
 * finishing a book they were reading. A book they once read has no date until they give one. Whoever has finished it,
 * or begins again, isn't halfway any more.
 */
export function saying(mine: Reading | undefined, status: ReadStatus): Pick<Reading, 'status' | 'begun' | 'finished' | 'reached'> {
  const day = today();
  const justNow = mine?.finished === day;
  const nowhere = mine?.reached && { reached: '' };
  if (status === 'reading' && mine?.status !== 'reading') {
    const goesOn = mine?.begun && (justNow || !mine.finished); // "Read" was a slip of the finger, or it lay aside for a while
    return { status, ...(!goesOn && { begun: day, ...nowhere }), ...(justNow && { finished: '' }) };
  }
  // Read before, and only today they said that they are reading it: that was a mistake.
  const isAgain = !(mine?.finished && mine.begun === day);
  return { status, ...(status === 'read' && { ...(mine?.status === 'reading' && isAgain && { finished: day }), ...nowhere }) };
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

// ------------------------------------------------------------------------------ back on the shelf

let back: Work | undefined;
const listeners = new Set<() => void>();
const ask = (work?: Work) => {
  back = work;
  listeners.forEach((l) => l());
};
const listen = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The book they are asked about (components/ReadWhen.tsx), until `asked`. */
export const useBack = () => useSyncExternalStore(listen, () => back);
export const asked = () => ask();

/** A book you are reading goes back: have you finished it? Somebody who had borrowed it doesn't know. */
export function askHowFar(library: Library, copy: Copy) {
  if (copy.status === 'lent') return;
  const work = [copy.work, ...(copy.contents ?? [])].find((id) => library.reading(id)?.status === 'reading');
  // The page that this was on may be going away: that comes first.
  if (work) setTimeout(() => ask(library.works.get(work)), 300);
}
