/** "Do I have it?" for whoever types it: what our own library says to a title, a writer or a number, on this phone. */
import type { LookedUp, Verdict } from '../api';
import { fold, sortable, type Library } from '../data/library';
import type { Item } from '../data/types';
import { isbnIn } from './text';
import { renew } from './verdict';

export interface Typed {
  /** The number that was typed. */
  isbn?: string;
  /** Books of ours, then what is missing from a series or on the wish list. */
  books: Verdict[];
  /** Spines at home nobody has recognised yet, with this on them. */
  spines: Item[];
  /** One of them is what was typed, so nobody has to look further. */
  sure: boolean;
  /** None of them is what was typed; they only come close. */
  perhaps: boolean;
}

const MOST = 30;
const words = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** All of the title was typed and nothing that isn't in it or in the name of its writer; or only the name of the writer. */
function isIt({ title, authors }: Verdict, text: string): boolean {
  if (sortable(title) === sortable(text)) return true;
  const [typed, called, by] = [words(text), words(title), authors.map(words)];
  const more = typed.filter((w) => !called.includes(w));
  const whole = called.every((w) => typed.includes(w)) && by.some((name) => more.every((w) => name.includes(w)));
  return whole || by.some((name) => typed.length > 0 && typed.every((w) => name.includes(w)) && typed.includes(name.at(-1)!));
}

export function typed(text: string, library: Library, looks: LookedUp[] = []): Typed {
  const isbn = isbnIn(text);
  const { hits, perhaps: close } = library.find(text, MOST);
  const perhaps = close && hits.length > 0;
  const books = hits.flatMap((hit): Verdict[] => {
    if (hit.kind === 'book') {
      const { work, authors } = hit.book;
      return [renew({ title: work.title, authors: authors.map((a) => a.name), year: work.year, confidence: 1, verdict: 'new', work: work.id, book: isbn ? { isbn } : undefined }, library)];
    }
    if (hit.kind === 'missing') {
      const { series, volume } = hit;
      const about = { id: series.id, name: series.name, number: volume.number, position: volume.position, have: [], missing: [] };
      return [renew({ title: volume.title, authors: library.writersOf(series), year: volume.year, confidence: 1, verdict: volume.extra ? 'new' : 'missing', series: about }, library)];
    }
    if (hit.kind === 'wish') return [renew({ title: hit.wish.title, authors: hit.wish.authors ?? [], confidence: 1, verdict: 'wished', work: hit.wish.work }, library)];
    return [];
  });
  if (isbn && !books.length) {
    // A number that led to a book before still does.
    const before = looks.find((l) => l.isbn === isbn);
    if (before?.books.length === 1) books.push(renew(before.books[0], library));
  }
  // A volume that is missing can be on the wish list too.
  const once = books.filter((v, n) => books.findIndex((b) => sortable(b.title) === sortable(v.title) && (b.work === v.work || !b.work || !v.work)) === n);
  const isOurs = (v: Verdict) => v.verdict === 'have' || v.verdict === 'inside';
  const spines = hits.flatMap((hit) => (hit.kind === 'unknown' && hit.item.kind === 'book' ? [hit.item] : []));
  return {
    isbn,
    books: [...once.filter(isOurs), ...once.filter((v) => !isOurs(v))],
    spines,
    sure: !perhaps && (isbn ? once.length > 0 : once.some((v) => isIt(v, text))),
    perhaps,
  };
}

/** A number that somebody hasn't typed all of, or not right. */
export function halfNumber(text: string): 'short' | 'wrong' | undefined {
  const digits = text.replace(/^\s*isbn(-1[03])?[\s:]*/i, '').replace(/[\s-]/g, '');
  if (!/^\d{5,}x?$/i.test(digits) || isbnIn(text)) return undefined;
  return digits.length < 10 || (/^97[89]/.test(digits) && digits.length < 13) ? 'short' : 'wrong';
}
