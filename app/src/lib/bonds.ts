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
  const { between, minds } = read();
  const all = { ...minds, [book]: { at, of: { ...minds[book]?.of, [who]: mind } } };
  write({ between, minds: Object.fromEntries(Object.entries(all).sort(([, a], [, b]) => b.at - a.at).slice(0, BOOKS)) });
}

const pair = ({ who }: { who: string[] }) => [...who].sort().join();

export function happened(things: { who: string[]; what: string }[], book?: string, at = Date.now()) {
  if (!things.length) return;
  const { between, minds } = read();
  const count = new Map<string, number>();
  const all = [...things.map(({ who, what }) => ({ who, what: what.slice(0, LONGEST), at, ...(book && { book }) })), ...between].filter((bond) => {
    count.set(pair(bond), (count.get(pair(bond)) ?? 0) + 1);
    return count.get(pair(bond))! <= EACH;
  });
  write({ between: all.slice(0, MOST), minds });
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
