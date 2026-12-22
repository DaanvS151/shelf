/** Puts a book on the wish list, says so, and lets them take it back. */
import type { Named } from '../api';
import { toast } from '../components/Toasts';
import { changeWithUndo, library } from '../data/store';
import type { TalkState } from './talk';
import { ours, wished, wishesIn } from './wishes';

export function putOnList({ title, author }: Named) {
  const undo = changeWithUndo({ kind: 'wish', title, authors: author ? [author] : [] });
  toast(`${title} is on the wish list`, { action: { label: 'Undo', run: () => void undo() } });
}

const LIST = /\bwish ?-?list\b|\bwens ?lys/i;
const PUT = /\b(put|add|stick|pop|write|save|sit|voeg|skryf)\b/i;
const NOT = /^(what|which|who|why|when|how|is|are|do|does|did|should|shall|was|wat|watter|hoekom|moet)\b|\b(don['’]?t|do not|not|never|moenie|nie|remove|take|off)\b/i;
/** "Put that one on my wish list": they want it done, not offered. */
export const asksToList = (question: string) => LIST.test(question) && PUT.test(question) && !NOT.test(question.trim());

/**
 * What goes on the list at once, now that an answer is there: the books the librarian says it puts
 * there, or the only one it can be when that was asked. For any other there is a button.
 */
export function toList(talk: TalkState): Named[] {
  const now = library();
  if (!now) return [];
  const named = wishesIn(now, talk, talk.past.at(-1)).flat();
  const put = named.filter((book) => book.put);
  const all = put.length ? put : named.length === 1 && asksToList(talk.heard) ? named : [];
  return all.filter((book) => !ours(now, book) && !wished(now, book.title));
}
