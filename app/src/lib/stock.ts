/** What we have of a series, what to look for, and what is probably at home: in the same words wherever it is said. */
import type { Library, Sign } from '../data/library';
import { heldIn, runOf, type Series, type Volume } from '../data/types';
import { placeLine } from '../components/Bits';
import { numbers, plural } from './text';

export function stockLine(library: Library, series: Series): string {
  const { have, probably, missing } = library.stock(series);
  const run = runOf(series);
  const perhaps = run.filter((v) => probably.has(v));
  if (series.partial) return `You have ${plural(have, 'volume')}. I haven't looked up yet how many there are.`;
  if (have === run.length) return have === 2 ? 'You have both.' : have === 1 ? 'You have it.' : `You have all ${have}.`;
  const is = perhaps.length === 1 ? 'is' : 'are';
  if (run.some((v) => v.number === undefined)) return [`You have ${have} of these ${run.length}.`, perhaps.length && `${perhaps.length} more ${is} probably at home.`].filter(Boolean).join(' ');
  const which = (volumes: Volume[]) => numbers(volumes.map((v) => v.number!));
  return [
    `You have ${have ? `${have === 1 ? 'number' : 'numbers'} ${which(run.filter(heldIn))}` : 'none of these'}.`,
    missing.length && `Look for ${which(missing)}.`,
    perhaps.length && `${perhaps.length === 1 ? 'Number' : 'Numbers'} ${which(perhaps)} ${is} probably at home.`,
  ].filter(Boolean).join(' ');
}

/** The same on a small card: "6 of 15, 1 more probably". */
export function countLine(library: Library, series: Series): string {
  const { have, probably } = library.stock(series);
  const run = runOf(series);
  const perhaps = run.filter((v) => probably.has(v)).length;
  return `${have} of ${run.length}${perhaps ? `, ${perhaps} more probably` : ''}`;
}

/** Where a book is that is probably at home, and the page of the spine or the book that says so. */
export function signOf(library: Library, { item, copy }: Sign): { line: string; where: string; to: string } {
  const where = item ? placeLine(item) : `In ${library.book(copy.work)!.work.title}`;
  return { line: `Probably at home: ${where.replace(/^In /, 'in ')}`, where, to: item ? `/item/${item.id}` : `/book/${copy.work}?copy=${copy.id}` };
}
