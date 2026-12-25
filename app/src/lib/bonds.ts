/**
 * What the librarians remember of other evenings: what each of them made of a book, and what has
 * happened between two of them. Nobody wrote this beforehand. It comes out of the talks of the book
 * club (club.ts), and goes along with the next one.
 */
import { useSyncExternalStore } from 'react';
import type { Id } from '../data/types';
import { keep } from './keep';
import { personaOf } from './persona';

/** What somebody made of a book when they were alone with it. */
export interface Mind {
  /** In notes, for the model. */
  note: string;
  /** How much they want to talk about it, 0 to 5. */
  cares: number;
}
export interface Bond {
  who: string[];
  what: string;
  at: number;
  /** The title of the book it was about. */
  book?: string;
}
export interface Kept {
  between: Bond[];
  minds: { [work: Id]: { at: number; of: Record<string, Mind> } };
  /** How much each of them has said lately: every question counts for less than the one after it. */
  words?: Record<string, number>;
}

const MOST = 60; // things that happened
const EACH = 5; // of those, for one pair
const BOOKS = 50;
const TOLD = 8;
const LONGEST = 200;

const NOTHING: Kept = { between: [], minds: {} };
let known: { text?: string; kept: Kept } = { kept: NOTHING };
const listeners = new Set<() => void>();

function read(): Kept {
  const text = keep.get('bonds');
  if (text !== known.text) {
    let kept = NOTHING;
    try {
      kept = text ? { ...NOTHING, ...(JSON.parse(text) as Kept) } : NOTHING;
    } catch {
      /* then they begin again */
    }
    known = { text, kept };
  }
  return known.kept;
}

function write(kept: Kept | undefined) {
  keep.set('bonds', kept && JSON.stringify(kept));
  listeners.forEach((tell) => tell());
}

export const mindsOf = (book: Id): Record<string, Mind> => read().minds[book]?.of ?? {};

export function madeUp(book: Id, who: string, mind: Mind, at = Date.now()) {
  const { minds, ...rest } = read();
  const all = { ...minds, [book]: { at, of: { ...minds[book]?.of, [who]: mind } } };
  write({ ...rest, minds: Object.fromEntries(Object.entries(all).sort(([, a], [, b]) => b.at - a.at).slice(0, BOOKS)) });
}

const pair = ({ who }: { who: string[] }) => [...who].sort().join();

export function happened(things: { who: string[]; what: string }[], book?: string, at = Date.now()) {
  if (!things.length) return;
  const { between, ...rest } = read();
  const count = new Map<string, number>();
  const all = [...things.map(({ who, what }) => ({ who, what: what.slice(0, LONGEST), at, ...(book && { book }) })), ...between].filter((bond) => {
    count.set(pair(bond), (count.get(pair(bond)) ?? 0) + 1);
    return count.get(pair(bond))! <= EACH;
  });
  write({ ...rest, between: all.slice(0, MOST) });
}

const FADES = 0.8;
const SWAYS = 1.5; // for one turn less than the others
const TIPS = 2; // more than this it never gives or takes, or whoever cares wouldn't get the word

/** Who said something to a question, a name for every time, and who else was there. */
export function spokeUp(room: string[], who: string[]) {
  const kept = read();
  const words = { ...kept.words };
  const usual = mean(room, words);
  for (const key of room) words[key] = (words[key] ?? usual) * FADES + who.filter((one) => one === key).length;
  write({ ...kept, words });
}
const mean = (room: string[], words: Record<string, number>) => {
  const known = room.flatMap((key) => words[key] ?? []);
  return known.length ? known.reduce((sum, n) => sum + n, 0) / known.length : 0;
};

/** Whose turn it is: above 0 for somebody who has said less lately than the rest of this room, below 0 for who has said more. */
export function dueIn(room: string[], who: string): number {
  const { words = {} } = read();
  const usual = mean(room, words);
  return Math.max(-TIPS, Math.min(TIPS, SWAYS * (usual - (words[who] ?? usual))));
}

const DAY = 86_400_000;
export const ago = (at: number, now = Date.now()) => {
  const days = Math.floor(now / DAY) - Math.floor(at / DAY);
  return days < 1 ? 'today' : days < 2 ? 'yesterday' : days < 14 ? `${days} days ago` : `${Math.round(days / 7)} weeks ago`;
};

/** What has happened between people of this room, a line each; with `who`, only what that one was part of. */
export const between = (room: string[], who?: string, now = Date.now()) =>
  read()
    .between.filter((bond) => bond.who.every((key) => room.includes(key)) && (!who || bond.who.includes(who)))
    .slice(0, TOLD)
    .map((b) => `- ${b.who.map((key) => personaOf(key).called).join(' and ')}, ${ago(b.at, now)}${b.book ? `, over "${b.book}"` : ''}: ${b.what}`)
    .join('\n');

/** They begin again. Gives the way back. */
export function forgetBonds() {
  const before = read();
  write(undefined);
  return () => write(before);
}

const listen = (tell: () => void) => (listeners.add(tell), () => void listeners.delete(tell));
export const useBonds = () => useSyncExternalStore(listen, () => read().between);
