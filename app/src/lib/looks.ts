/** What this person looked up, with the lens or by typing, on whatever phone. The server has the list; this is what the screens show of it. */
import { useSyncExternalStore } from 'react';
import { api, type LookedUp } from '../api';
import { fold, type Library } from '../data/library';
import type { Id } from '../data/types';
import { onForgetPerson } from './keep';
import { tellHistory } from './subject';
import { when } from './text';
import { renew, tell } from './verdict';

interface Known {
  looks?: LookedUp[];
  error?: string;
}
let known: Known = {};
const listeners = new Set<() => void>();
const show = (next: Known) => {
  known = next;
  listeners.forEach((l) => l());
};
onForgetPerson(() => show({}));
/** Taken off the list, and gone for good as soon as nobody can undo it any more. */
const going = new Map<Id, ReturnType<typeof setTimeout>>();
const UNDO = 9000; // ms, a little longer than the message with "Undo" stays

export async function loadLooks() {
  try {
    show({ looks: (await api.looks()).filter((l) => !going.has(l.id)) });
  } catch (error) {
    show({ ...known, error: (error as Error).message });
  }
}
export const useLooks = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => known);

/** Gives what brings it back. `failed` hears why it couldn't be deleted. */
export function dropLook(id: Id, failed: (error: Error) => void): () => void {
  const before = known.looks ?? [];
  const look = before.find((l) => l.id === id);
  const back = () => {
    clearTimeout(going.get(id));
    if (going.delete(id) && look) show({ looks: [...(known.looks ?? []), look].sort((a, b) => b.at.localeCompare(a.at)) });
  };
  going.set(id, setTimeout(() => void api.dropLook(id).then(() => going.delete(id), (error: Error) => (back(), failed(error))), UNDO));
  show({ looks: before.filter((l) => l.id !== id) });
  return back;
}

export async function dropAllLooks() {
  await api.dropLooks();
  going.forEach(clearTimeout);
  going.clear();
  show({ looks: [] });
}

/** Everything that was typed is in a title, a writer or the number of it. */
export function matches({ books, isbn }: LookedUp, typed: string): boolean {
  const all = fold([isbn, ...books.flatMap((b) => [b.title, ...b.authors])].filter(Boolean).join(' '));
  return fold(typed).split(/\s+/).every((word) => all.includes(word));
}

const MOST = 12;
/** For the librarian, who may be asked about "that book I scanned yesterday". */
export function lookedUp(library: Library, looks = known.looks ?? []): string | undefined {
  const seen = new Set<string>();
  const told = looks.flatMap(({ at, books }) =>
    books.flatMap((v) => {
      if (seen.has(v.title) || seen.size >= MOST) return [];
      seen.add(v.title);
      const ours = tell(renew(v, library), library).tone === 'have';
      return `${v.title}${v.authors.length ? ` by ${v.authors.slice(0, 2).join(' and ')}` : ''} (${when(at)}, ${ours ? 'theirs' : 'not theirs'})`;
    }),
  );
  return told.length ? `Books they looked up lately, with the camera or by typing, the latest first. Only for when they ask about one: ${told.join('; ')}.` : undefined;
}
tellHistory((library) => lookedUp(library));
