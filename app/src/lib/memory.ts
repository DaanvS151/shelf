/**
 * What the librarians know about you: single facts, and what you said about your books. Everything here is a
 * change like any other, so it works offline and in the preview.
 */
import { knows, neat, refusal } from '../data/changes';
import type { Library } from '../data/library';
import { change, library as current } from '../data/store';
import type { Id, Memory, Reading } from '../data/types';
import { tidied } from './text';

export { MEMORY_LENGTH } from '../data/changes';

/** The memories, the oldest first. */
export const memories = (library: Library): readonly Memory[] => library.memories;

/** `known`: it was there already, so nothing was noted. `refused`: why it can't be, in words for the person. */
export type Noted = { memory: Memory } | { known: Memory } | { refused: string };

/** Notes a fact. `by`: the librarian who does it; without one the person wrote it. */
export function note(text: string, by?: string): Noted {
  const library = current();
  if (!library) return { refused: 'Your library isn’t here yet' };
  const known = knows(library.data, text);
  if (known) return { known };
  const memory: Memory = { id: crypto.randomUUID(), text: neat(text), ...(by && { by }), at: new Date().toISOString() };
  const refused = refusal(library.data, { memory: memory.id, text });
  if (refused) return { refused };
  bringBack(memory);
  return { memory };
}

/** Other words, by the person. Says why when that can't be. When another memory says this already, only that one stays. */
export function reword(id: Id, text: string): string | undefined {
  const library = current();
  const was = library?.memories.find((m) => m.id === id);
  if (!library || !was) return 'That isn’t there any more';
  if (was.text === neat(text)) return undefined;
  const refused = refusal(library.data, { memory: id, text });
  if (!refused) void change({ kind: 'remember', memory: id, text: neat(text) });
  return refused;
}

/** Forgets one at once. Gives what brings it back. */
export function forget(id: Id): () => void {
  const was = current()?.memories.find((m) => m.id === id);
  if (was) void change({ kind: 'forget', memory: id });
  return () => was && bringBack(was);
}

/** A memory as it was: Undo, also when the page was loaded again since. */
export const bringBack = ({ id, text, by }: Memory) => void change({ kind: 'remember', memory: id, text, ...(by && { by }) });

/** What this person is called, as it was typed. False: there is nothing in it. */
export function callMe(typed: string): boolean {
  const name = tidied(typed);
  const { me, people } = current()?.data ?? {};
  if (name && name !== people?.find((p) => p.id === me)?.name) void change({ kind: 'my_name', name });
  return Boolean(name);
}

/** Loved it: read, with all five stars. */
export const LOVED = { status: 'read', rating: 5 } as const satisfies Partial<Reading>;
export const isLoved = (reading?: Reading) => reading?.status === LOVED.status && reading.rating === LOVED.rating;

/** How much the librarians know. The books are those in the house; one that was loved is among those that were read. */
export function known(library: Library) {
  const mine = library.owned.flatMap(({ mine }) => mine ?? []);
  const count = (status: Reading['status']) => mine.filter((r) => r.status === status).length;
  return {
    memories: library.memories.length,
    /** Books you said anything about, stars and notes included. */
    marked: mine.filter((r) => (r.status && r.status !== 'unread') || r.rating || r.notes).length,
    loved: mine.filter(isLoved).length,
    read: count('read'),
    reading: count('reading'),
    want: count('want'),
    notForMe: count('not_for_me'),
    gaveUp: count('abandoned'),
  };
}
