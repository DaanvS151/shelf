/**
 * Slips of paper in books. One waits between the pages until its shelf is looked at; then it may
 * come to stick out. Never more than three in the whole house, and one a day: a new one only takes
 * the place of one that was read or thrown away. The server keeps to the same (services/ops.py).
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { Library } from '../data/library';
import { mayComeOut, now } from '../data/changes';
import { change } from '../data/store';
import type { Id, KeptTalk, Slip } from '../data/types';
import { keep } from './keep';
import { storyIn, storyTitle } from './story';
import type { Exchange } from './talk';

const SOON = 1200; // they look at the shelf first
const LONGEST = 160; // characters on a slip
const KEPT = 12; // questions of a talk, the last ones

// ------------------------------------------------------------------------------ the switch

const listeners = new Set<() => void>();
const isOn = () => keep.get('slips') !== 'off';
export const notes = {
  get on() {
    return isOn();
  },
  set on(on: boolean) {
    keep.set('slips', on ? undefined : 'off');
    listeners.forEach((tell) => tell());
  },
};
const listen = (tell: () => void) => (listeners.add(tell), () => void listeners.delete(tell));
export const useNotes = () => useSyncExternalStore(listen, isOn);

// ----------------------------------------------------------------------- which are sticking out

/** The slips in a book that nobody threw away: what somebody wrote first, then the talk. */
export const slipsIn = (library: Library, copy?: Id): Slip[] =>
  copy && notes.on ? (library.data.slips ?? []).filter((s) => s.copy === copy && s.state !== 'away').sort((a, b) => Number(Boolean(a.talk)) - Number(Boolean(b.talk))) : [];

/** The same choice on both phones, and another one every day. */
function rank(text: string): number {
  let hash = 7;
  for (const letter of text) hash = (Math.imul(hash, 31) + letter.codePointAt(0)!) >>> 0;
  return hash;
}

/** The slip that may come out on this shelf now, if any. */
export function nextOut(library: Library, shelf: Id, today = now().slice(0, 10)): Slip | undefined {
  if (!mayComeOut(library.data, today)) return;
  const here = new Set(library.itemsOn(shelf).flatMap((i) => (i.copy && library.copies.get(i.copy)?.status === 'on_shelf' ? [i.copy] : [])));
  return (library.data.slips ?? []).filter((s) => s.state === 'waiting' && here.has(s.copy)).sort((a, b) => rank(today + a.id) - rank(today + b.id))[0];
}

/** Somebody looks at this shelf: after a moment a slip may come out of one of its books. */
export function useSlipsOn(library: Library, shelf: Id, looking = true): Map<Id, Slip> {
  const on = useNotes();
  const next = on && looking ? nextOut(library, shelf)?.id : undefined;
  useEffect(() => {
    if (!next) return;
    const soon = setTimeout(() => void change({ kind: 'slip', slip: next, state: 'out' }), SOON);
    return () => clearTimeout(soon);
  }, [next]);
  return new Map(on ? (library.data.slips ?? []).flatMap((s) => (s.state === 'out' ? [[s.copy, s]] : [])) : []);
}

// --------------------------------------------------------------------------------- and talks

/** As much of what somebody said as goes on a slip, in whole sentences where that can be. */
export function firstWords(text: string, most = LONGEST): string {
  const all = text.replace(/[*_]/g, '').replace(/\s+/g, ' ').trim();
  if (all.length <= most) return all;
  const whole = all.slice(0, most).match(/^.*[.?!…]["”’)]*(?=\s)/)?.[0];
  return whole ?? `${all.slice(0, all.lastIndexOf(' ', most - 1))}…`;
}

/** What a slip has to say, as the beginning of a talk about its book. */
export const asTalk = (slip: Slip, about: string): Exchange[] =>
  slip.talk
    ? slip.talk.map(({ heard, slip: written, said }) => ({ heard, about, ...(written && { slip: true as const }), said: said.map((s) => ({ ...s, books: [] })) }))
    : [{ heard: '', about, slip: true, said: [{ who: slip.who, text: slip.text, books: [] }, ...(slip.under ? [{ ...slip.under, to: slip.who, books: [] }] : [])] }];

/** A talk about a book stays in the book, behind earlier ones: on the outside the last
 * words that were said about it, if they can be read alone: not those that answer another librarian. Where the
 * story was told it only says that, for whoever hasn't read so far. */
export function leaveInBook(library: Library, talk: Exchange[]) {
  const about = talk.at(-1)?.about;
  const copies = (about?.startsWith('book:') && library.book(about.slice(5))?.copies) || [];
  // Where they have the book twice: in the one the slip came out of, or where the talk is already.
  const pulled = talk.find((e) => e.slip)?.said[0]?.text;
  const holds = (which: (slip: Slip) => boolean) => copies.find((c) => library.data.slips?.some((s) => s.copy === c.id && s.state !== 'away' && which(s)));
  const copy = holds((s) => !s.talk && s.text === pulled) ?? holds((s) => Boolean(s.talk)) ?? copies.find((c) => library.placeOf(c)) ?? copies[0];
  const words = talk.at(-1)?.said.filter((s) => s.text);
  const last = words?.findLast((s) => !s.to) ?? words?.at(-1);
  if (!notes.on || !copy || !last) return;
  const fresh: KeptTalk[] = talk
    .filter((e) => e.about === about && e.said.length)
    .map(({ heard, slip, said }) => ({ heard, ...(slip && { slip }), said: said.map(({ who, to, text }) => ({ who, ...(to && { to }), text })) }));
  const before = library.data.slips?.find((s) => s.copy === copy.id && s.talk && s.state !== 'away')?.talk?.filter((e) => !fresh.some((f) => f.heard === e.heard)) ?? [];
  const story = talk.map((_, n) => storyIn(talk.slice(0, n + 1))).findLast(Boolean);
  const outside = story ? storyTitle(story, library.reading(about!.slice(5))?.reached) : last.text;
  void change({ kind: 'keep_talk', copy: copy.id, who: last.who, text: firstWords(outside), talk: [...before, ...fresh].slice(-KEPT) });
}
