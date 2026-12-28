/**
 * Every chat with the librarians, wherever in the app it began: to read again, to go on with, or to throw
 * away. The latest are together under one name. When they grow too many for that, the oldest go to a page of
 * their own (`talks-1`, `talks-2` and so on), so that keeping a new answer never means writing all of them.
 */
import { useSyncExternalStore } from 'react';
import { keep, PAGES, pagesOf } from './keep';
import type { Exchange } from './talk';

export interface EarlierTalk {
  id: string;
  at: number;
  /** The first question, and what it was about. */
  asked: string;
  about?: string;
  past: Exchange[];
}

const LONGEST = 40; // questions of one chat, the last ones
const ROOM = 90_000; // characters under one name, as the preview keeps that in one document
const MOST_PAGES = 40;

const listeners = new Set<() => void>();
const parsed = new Map<string, { text: string; talks: EarlierTalk[] }>();

function under(key: string): EarlierTalk[] {
  const text = keep.get(key);
  if (!text) return [];
  const before = parsed.get(key);
  if (before?.text === text) return before.talks;
  let talks: EarlierTalk[] = [];
  try {
    talks = JSON.parse(text) as EarlierTalk[];
  } catch {
    /* half written by a page that was closed */
  }
  parsed.set(key, { text, talks });
  return talks;
}

let known: { from: EarlierTalk[][]; all: EarlierTalk[] } = { from: [], all: [] };
/** All of them, the latest first. */
function read(): EarlierTalk[] {
  const from = ['talks', ...pagesOf()].map(under);
  if (from.length === known.from.length && from.every((talks, n) => talks === known.from[n] || (!talks.length && !known.from[n].length))) return known.all;
  const seen = new Set<string>();
  const all = from.flat().filter(({ id }) => !seen.has(id) && seen.add(id)).sort((a, b) => b.at - a.at);
  known = { from, all };
  return all;
}

const size = (talks: EarlierTalk[]) => JSON.stringify(talks).length;
const put = (key: string, talks: EarlierTalk[]) => keep.set(key, talks.length ? JSON.stringify(talks) : undefined);

/** Takes these out of whichever page they are on. */
function takeOut(gone: (talk: EarlierTalk) => boolean) {
  let changed = false;
  for (const key of pagesOf()) {
    const talks = under(key);
    if (!talks.some(gone)) continue;
    put(key, talks.filter((t) => !gone(t)));
    changed = true;
  }
  if (changed) stamp(pagesOf().length);
}

/** How many pages there are, and a mark that is new each time one of them changed: that is how another phone notices. */
const stamp = (pages: number) => keep.set(PAGES, pages ? `${pages} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` : undefined);

function write(talks: EarlierTalk[]) {
  const latest = talks.sort((a, b) => b.at - a.at);
  const old: EarlierTalk[] = [];
  while (latest.length > 1 && size(latest) > ROOM) old.unshift(latest.pop()!);
  if (old.length) {
    const pages = pagesOf();
    const last = pages.at(-1);
    const room = last && size([...old, ...under(last)]) <= ROOM;
    const key = room ? last : `talks-${pages.length + 1}`;
    if (room || pages.length < MOST_PAGES) {
      put(key, [...old, ...(room ? under(last) : [])]);
      stamp(room ? pages.length : pages.length + 1);
    }
  }
  put('talks', latest);
  listeners.forEach((tell) => tell());
}

/** The same chat may come out of a book again, under another name. */
const sameStart = (a: EarlierTalk, b: EarlierTalk) => a.asked === b.asked && a.past[0].said[0]?.text === b.past[0].said[0]?.text;

/** Keeps a chat in which something was asked. A photo goes when the page does, and a loan they told about is old news by then. */
export function fileTalk(id: string, talk: Exchange[]) {
  const first = talk.find((e) => e.heard);
  if (!first) return;
  const past = talk.slice(-LONGEST).map(({ photo: _, ...e }) => ({ ...e, said: e.said.map(({ loans: __, ...turn }) => turn) }));
  const filed: EarlierTalk = { id, at: Date.now(), asked: first.heard, about: first.about, past };
  const before = (t: EarlierTalk) => t.id === id || sameStart(t, filed);
  takeOut(before);
  write([filed, ...under('talks').filter((t) => !before(t))]);
}

/** Throws one away. Gives what brings it back. */
export function dropTalk(id: string): () => void {
  const gone = read().find((t) => t.id === id);
  takeOut((t) => t.id === id);
  write(under('talks').filter((t) => t.id !== id));
  return () => gone && write([gone, ...under('talks').filter((t) => t.id !== id)]);
}

export const earlierTalk = (id: string) => read().find((t) => t.id === id);

const listen = (tell: () => void) => (listeners.add(tell), () => void listeners.delete(tell));
/** All chats, the latest first. */
export const useTalks = () => useSyncExternalStore(listen, read);

/** Every word somebody typed is in the chat: in a question, in an answer, or in the name of who gave it. */
export function hasWords({ past }: EarlierTalk, typed: string, nameOf: (who: string) => string, title = ''): boolean {
  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const all = plain([title, ...past.flatMap((e) => [e.heard, ...e.said.flatMap((s) => [nameOf(s.who), s.text])])].join('\n'));
  return plain(typed).split(/\s+/).filter(Boolean).every((word) => all.includes(word));
}
