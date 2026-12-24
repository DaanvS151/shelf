/** "Do I have it?" for whoever types it: what our own library says to a title, a writer or a number, on this phone. */
import type { LookedUp, Verdict } from '../api';
import { fold, initials, inWords, sortable, within, type Hit, type Library } from '../data/library';
import type { Item, Series, Volume } from '../data/types';
import { isbnIn } from './text';
import { renew } from './verdict';

export interface Typed {
  /** The number that was typed. */
  isbn?: string;
  /** Books of ours that are called this, wholly or in part, or are by this writer; then what is missing from a series or on the wish list. */
  books: Verdict[];
  /** The first of them is the very book that was typed, and not just one by its writer. */
  exact: boolean;
  /** What only comes close. */
  near: Hit[];
  /** The series that was typed. What is missing from it isn't among the books. */
  series?: Series;
  /** Spines at home nobody has recognised yet, with this on them. */
  spines: Item[];
  /** One of them is what was typed, so nobody has to look further. */
  sure: boolean;
}

const MOST = 30;
const words = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Whether each word that was typed begins one of these. */
function fits(text: string, names: string[]): boolean {
  const there = names.flatMap(words);
  return [text, inWords(text)].some((typed) => words(typed).every((w) => there.some((one) => one.startsWith(w))));
}
const signed = (authors: string[]) => authors.flatMap((name) => [name, initials(name)]);

/** All of the title was typed and nothing that isn't in it or in the name of its writer; or only the name of the writer. */
function isIt({ title, authors }: Verdict, text: string): boolean {
  const bare = (line: string) => words(sortable(line)).join(' ');
  if ([text, inWords(text)].some((one) => bare(one) === bare(title))) return true;
  const [typed, called, by] = [words(text), words(title), authors.map(words)];
  const more = typed.filter((w) => !called.includes(w));
  const whole = called.every((w) => typed.includes(w)) && by.some((name) => more.every((w) => name.includes(w)));
  return whole || by.some((name) => typed.length > 0 && typed.every((w) => name.includes(w)) && typed.includes(name.at(-1)!));
}

export function typed(text: string, library: Library, looks: LookedUp[] = []): Typed {
  const isbn = isbnIn(text);
  const { hits, certain, series } = library.look(text, MOST);
  const near: Hit[] = [];
  /** One that isn't called this may be meant all the same, but not when hardly anything was typed. */
  const isCalled = (hit: Hit, names: string[]) => {
    const is = Boolean(isbn || certain) || fits(text, names);
    if (!is && words(text).some((w) => w.length > 2)) near.push(hit);
    return is;
  };
  const volumeIn = (series: Series, volume: Volume) => {
    const about = { id: series.id, name: series.name, number: volume.number, position: volume.position, have: [], missing: [] };
    return renew({ title: volume.title, authors: library.writersOf(series, volume), year: volume.year, confidence: 1, verdict: volume.extra ? 'new' : 'missing', series: about }, library);
  };
  const books = hits.flatMap((hit): Verdict[] => {
    if (hit.kind === 'book') {
      const { work, authors, copies } = hit.book;
      if (hit.holds) return [volumeIn(hit.holds.series, hit.holds.volume)];
      const inside = copies.flatMap((c) => (c.work === work.id ? (c.contents ?? []) : [])).flatMap((id) => library.works.get(id)?.title ?? []);
      const called = [work.title, work.subtitle ?? '', ...inside, ...library.seriesWith(work.id).map((s) => s.name), ...signed(authors.map((a) => a.name))];
      if (!isCalled(hit, called)) return [];
      return [renew({ title: work.title, authors: authors.map((a) => a.name), year: work.year, confidence: 1, verdict: 'new', work: work.id, book: isbn ? { isbn } : undefined }, library)];
    }
    if (hit.kind === 'missing') {
      if (hit.series === series || !isCalled(hit, [hit.volume.title, hit.series.name, ...signed(library.writersOf(hit.series, hit.volume))])) return [];
      return [volumeIn(hit.series, hit.volume)];
    }
    if (hit.kind === 'wish' && isCalled(hit, [hit.wish.title, ...signed(hit.wish.authors ?? [])])) return [renew({ title: hit.wish.title, authors: hit.wish.authors ?? [], confidence: 1, verdict: 'wished', work: hit.wish.work }, library)];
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
  const isOnIt = (item: Item) => certain || fits(text, [library.titleOf(item), ...within(item), ...signed(item.question?.candidate?.authors ?? [])]) || library.reads(text)?.id === item.id;
  const spines = hits.flatMap((hit) => (hit.kind === 'unknown' && hit.item.kind === 'book' && isOnIt(hit.item) ? [hit.item] : []));
  const all = certain ? once : [...once.filter(isOurs), ...once.filter((v) => !isOurs(v))];
  const isBy = ({ authors }: Verdict) => fits(text, signed(authors));
  return {
    isbn,
    books: all,
    exact: Boolean(isbn || certain) || (all.length > 0 && isIt(all[0], text) && !isBy(all[0])),
    near,
    series,
    spines,
    sure: Boolean(certain) || (isbn ? once.length > 0 : once.some((v) => isIt(v, text))),
  };
}

/** A number that somebody hasn't typed all of, or not right. */
export function halfNumber(text: string): 'short' | 'wrong' | undefined {
  const digits = text.replace(/^\s*isbn(-1[03])?[\s:]*/i, '').replace(/[\s-]/g, '');
  if (!/^\d{5,}x?$/i.test(digits) || isbnIn(text)) return undefined;
  return digits.length < 10 || (/^97[89]/.test(digits) && digits.length < 13) ? 'short' : 'wrong';
}
