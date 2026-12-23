/** A loan somebody told the librarian about: which copy it is, and whether that is noted already. */
import type { Loan } from '../api';
import type { Library } from '../data/library';
import type { Copy, Id } from '../data/types';
import { whoIs } from './text';
import type { Said } from './talk';

export interface Told {
  book: Id;
  copy: Copy;
  /** Who has it now; without anybody it is back. */
  to?: string;
  noted: boolean;
}

const same = (a = '', b = '') => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "Your sister", says the librarian. */
const borrower = (name: string) => whoIs(name.replace(/^your (?=\S)/i, 'my '));

const first = (...lists: Copy[][]) => lists.find((copies) => copies.length) ?? [];

/** When it can be more than one copy, they say which by the button they tap. */
function toldOf(library: Library, { book, to: name }: Loan, hand?: Id): Told[] {
  const copies = library.book(book)?.copies ?? [];
  const held = copies.filter((c) => c.id === hand);
  const away = copies.filter((c) => c.status !== 'on_shelf');
  const lent = away.filter((c) => c.status === 'lent');
  if (name) {
    const to = borrower(name);
    const theirs = lent.find((c) => same(c.loan?.to, to));
    if (theirs) return [{ book, copy: theirs, to: theirs.loan?.to, noted: true }];
    const there = copies.filter((c) => c.status === 'on_shelf');
    return first(held, there.filter((c) => library.placeOf(c)), there, away.filter((c) => c.status !== 'lent'), lent).map((copy) => ({ book, copy, to, noted: false }));
  }
  const back = first(held.filter((c) => away.includes(c)), lent, away);
  return back.length ? back.map((copy) => ({ book, copy, noted: false })) : first(held, copies.slice(0, 1)).map((copy) => ({ book, copy, noted: true }));
}

const loansIn = (said: Said[]) => said.flatMap((s) => s.loans ?? []);

/** The copy they had in their hand in the 3D room (see subject.ts). */
export const inHand = (library: Library, about = '') => (about.startsWith('item:') ? library.items.get(about.slice(5))?.copy : undefined);

/**
 * The loans they told about in these turns. What they said `later` about the same book counts instead;
 * `about` is what they had in front of them, as that is the copy they mean.
 */
export function toldIn(library: Library, said: Said[], { about, later = [] }: { about?: string; later?: Said[] } = {}): Told[] {
  const over = new Set(loansIn(later).map((loan) => loan.book));
  return loansIn(said).flatMap((loan) => (over.has(loan.book) ? [] : toldOf(library, loan, inHand(library, about))));
}
