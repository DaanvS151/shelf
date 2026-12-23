/** Puts books on the wish list and takes them off, says so, and lets them take it back. */
import type { Named } from '../api';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { change, changeWithUndo } from '../data/store';
import type { Wish } from '../data/types';
import type { Exchange } from './talk';
import { wished, wishesIn } from './wishes';

export function putOnList({ title, author }: Named) {
  const undo = changeWithUndo({ kind: 'wish', title, authors: author ? [author] : [] });
  toast(`${title} is on the wish list`, { action: { label: 'Undo', run: () => void undo() } });
}

export function takeOffList({ id, title, authors, series, note }: Wish) {
  void change({ kind: 'unwish', wish: id });
  toast(`${title} is off the wish list`, { action: { label: 'Undo', run: () => void change({ kind: 'wish', title, authors, series, note }) } });
}

/** What the librarian does with the list in this answer. Only its own mark counts: for any other book there is a button. */
export const listed = (library: Library, answer: Pick<Exchange, 'said'>): { put: Named[]; off: Wish[] } => ({
  put: wishesIn(library, answer).flat().filter((book) => book.put && !wished(library, book)),
  off: answer.said.flatMap(({ wishes = [] }) => wishes).flatMap((book) => (book.off && wished(library, book)) || []),
});
