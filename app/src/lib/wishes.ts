/**
 * The books in an answer that aren't in the house, each with a "Wish list" button under it. Only what the
 * librarian marked counts, not the words around it: guesses gave a button for "don't put The Road on my list".
 */
import type { Named } from '../api';
import { sortable, sortBy, surnameFirst, type Library, type Sign } from '../data/library';
import { heldIn, type Id, type Series, type Volume, type Wish } from '../data/types';
import { isSame } from './same';
import type { Exchange } from './talk';
import { numbers, theSeries, volumeNumber } from './text';

const by = ({ author }: Named) => (author ? [author] : []);

/** Not when it is on our shelves, by itself or inside a volume. Perhaps on a spine that nobody has confirmed yet: then only when they want it all the same. */
function isToOffer(library: Library, book: Named): boolean {
  const sign = library.probably(book.title, by(book));
  return !sign || Boolean(sign.item && book.put);
}

/** With who wrote it, when only the series we collect says so. */
function signed(library: Library, book: Named): Named {
  const series = !book.author && library.data.series.find((s) => s.volumes.some((v) => sortable(v.title) === sortable(book.title)));
  const [author] = series ? library.writersOf(series) : [];
  return author ? { ...book, author } : book;
}

/** For each turn of an answer, the books to offer. */
export const wishesIn = (library: Library, { said }: Pick<Exchange, 'said'>): Named[][] =>
  said.map(({ wishes = [] }) => wishes.filter((book) => isToOffer(library, book)).map((book) => signed(library, book)));

/** The series a new book belongs to, also when we have only its title: one that stands somewhere, so it can go next to the others. */
export const seriesOf = (library: Library, { title, series }: Pick<Wish, 'title' | 'series'>): Id | undefined =>
  series ?? library.data.series.find((s) => s.volumes.some((v) => !heldIn(v) && sortable(v.title) === sortable(title)) && library.besides(s.id))?.id;

/** The wish for this book, when it is on the list. */
export const wished = (library: Library, { title, author }: Named): Wish | undefined => library.data.wishlist.find((w) => isSame({ title, authors: author ? [author] : [] }, w));

/** The volume of a series of ours that a wish is for. */
function volumeOf(library: Library, wish: Wish): [Series, Volume] | undefined {
  for (const series of library.data.series) {
    if (wish.series && wish.series !== series.id) continue;
    const volume = series.volumes.find((v) => sortable(v.title) === sortable(wish.title));
    if (volume && (wish.series || isSame({ title: wish.title, authors: wish.authors }, { title: volume.title, authors: library.writersOf(series, volume) }))) return [series, volume];
  }
  return undefined;
}

/** A wish with what somebody needs to find it in a shop, and what says that it is at home after all. */
interface Listed {
  wish: Wish;
  authors: string[];
  /** "No. 6 of The Wheel of Time" */
  which?: string;
  sign?: Sign;
}

/** The wish list by the surname of the writer, as books stand in a shop. */
export function inShopOrder(library: Library): Listed[] {
  const listed = library.data.wishlist.map((wish): Listed => {
    const [series, volume] = volumeOf(library, wish) ?? [];
    const authors = series && (wish.series || !wish.authors?.length) ? library.writersOf(series, volume) : (wish.authors ?? []);
    const which = series && (volume?.number !== undefined ? `No. ${volumeNumber(volume.number)} of ${theSeries(series.name)}` : `Part of ${theSeries(series.name)}`);
    return { wish, authors, which, sign: library.probably(wish.title, authors) };
  });
  return sortBy(listed, ({ wish, authors }) => `${authors[0] ? surnameFirst(authors[0]) : '\uffff'} ${sortable(wish.title)}`);
}

/** The series that somebody seems to collect, and that need only a few more. */
export const toComplete = (library: Library) => library.gaps.filter((s) => s.have > 1).slice(0, 8);

/** The list as a message: the wishes and the numbers to look for, without what is probably at home. */
export function listToSend(library: Library): string {
  const wishes = inShopOrder(library).flatMap(({ wish, authors, which, sign }) => (sign ? [] : [`- ${[authors.join(' & '), wish.title].filter(Boolean).join(': ')}${which ? ` (${which})` : ''}`]));
  const gaps = toComplete(library).map(({ series, missing }) => {
    const numbered = missing.every((v) => v.number !== undefined);
    const titles = missing.map((v) => v.title).join(', ');
    // Few books have their number on them: the titles are there too, as long as that is short.
    return `- ${library.writersOf(series).join(' & ')}: ${series.name}, ${numbered ? `${missing.length === 1 ? 'number' : 'numbers'} ${numbers(missing.map((v) => v.number!))}${missing.length < 4 ? ` (${titles})` : ''}` : titles}`;
  });
  return [wishes.length && ['Books we would like:', ...wishes].join('\n'), gaps.length && ['To complete our series:', ...gaps].join('\n')].filter(Boolean).join('\n\n');
}
