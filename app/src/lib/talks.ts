/**
 * The last talks with the librarian, on whichever screen they were: to read again, to go on with, or
 * to throw away. They have no time limit; a new one takes the place of the oldest.
 */
import { useSyncExternalStore } from 'react';
import { keep } from './keep';
import type { Exchange } from './talk';

export interface EarlierTalk {
  id: string;
  at: number;
  /** The first question, and what it was about. */
  asked: string;
  about?: string;
  past: Exchange[];
}

/** So many are shown; one more is kept, as the talk of this moment isn't shown among them. */
const MOST = 5;
const LONGEST = 12; // questions of one talk, the last ones
const ROOM = 90_000; // characters for all of them, as the preview keeps them in one document

const listeners = new Set<() => void>();
let known: { text?: string; talks: EarlierTalk[] } = { talks: [] };

function read(): EarlierTalk[] {
  const text = keep.get('talks');
  if (text !== known.text) known = { text, talks: text ? (JSON.parse(text) as EarlierTalk[]) : [] };
  return known.talks;
}

function write(talks: EarlierTalk[]) {
  const all = talks.sort((a, b) => b.at - a.at).slice(0, MOST + 1);
  while (all.length > 1 && JSON.stringify(all).length > ROOM) all.pop();
  keep.set('talks', all.length ? JSON.stringify(all) : undefined);
  listeners.forEach((tell) => tell());
}

/** The same talk may come out of a book again, under another name. */
const sameStart = (a: EarlierTalk, b: EarlierTalk) => a.asked === b.asked && a.past[0].said[0]?.text === b.past[0].said[0]?.text;

/** Keeps a talk in which something was asked. A photo goes when the page does, and a loan they told about is old news by then. */
export function fileTalk(id: string, talk: Exchange[]) {
  const first = talk.find((e) => e.heard);
  if (!first) return;
  const past = talk.slice(-LONGEST).map(({ photo: _, ...e }) => ({ ...e, said: e.said.map(({ loans: __, ...turn }) => turn) }));
  const filed: EarlierTalk = { id, at: Date.now(), asked: first.heard, about: first.about, past };
  write([filed, ...read().filter((t) => t.id !== id && !sameStart(t, filed))]);
}

/** Throws one away. Gives what brings it back. */
export function dropTalk(id: string): () => void {
  const gone = read().find((t) => t.id === id);
  write(read().filter((t) => t.id !== id));
  return () => gone && write([gone, ...read().filter((t) => t.id !== id)]);
}

export const earlierTalk = (id: string) => read().find((t) => t.id === id);

const listen = (tell: () => void) => (listeners.add(tell), () => void listeners.delete(tell));
/** Those before the talk of this moment, the latest first. */
export const useEarlier = (now: string) => useSyncExternalStore(listen, read).filter((t) => t.id !== now).slice(0, MOST);
