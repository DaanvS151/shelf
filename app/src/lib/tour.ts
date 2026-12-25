/**
 * Two librarians take you past your own shelves. Some books they are both fond of, one of them only
 * one has read, and now and then they really differ: never the same turn at every stop.
 *
 * Which books those are is asked once, of somebody who knows both of them and what stands there
 * (`plan`). At each book one of them says why they stopped, the other hears it and answers, and so
 * on, as in the book club (club.ts): each is asked by themselves. While you read what they say here,
 * they get ready for the next book, so you never wait for long. It is kept, so you can go on later.
 */
import { useSyncExternalStore } from 'react';
import { api } from '../api';
import { fold, type Book, type Library } from '../data/library';
import type { Id, Item, Unit } from '../data/types';
import { asAnother } from './asthemselves';
import { between, madeUp, mindsOf, type Mind } from './bonds';
import { hash, lasting, noted, plain, repeats, spoken, toThem } from './club';
import { keep, onForgetPerson } from './keep';
import { persona, personaOf, type Persona } from './persona';
import { subject } from './subject';
import { inOne, type Turn } from './turns';

const STOPS = 6;
const FEWEST = 6; // books on the shelves, or there is nothing to choose
const LISTED = 220; // titles they choose from
const REMEMBERED = 60; // books of earlier tours, which aren't visited again soon
/** What somebody must want to say, to answer once more: the longer it gets, the more. */
const WANTS = [0, 2, 3];
const QUARRELS = 2; // of the six, or it gets old
const EARLIER = 2; // books back that they still have in their ears

export interface Stop {
  work: Id;
  item: Id;
  /** What each of them makes of it, in notes for the model. */
  notes: Record<string, string>;
  first: string;
  said: Turn[];
  /** Here they really differ, and may go on about it. */
  quarrel?: true;
  /** Everything is said about this one. */
  whole?: true;
}
export interface Tour {
  who: [string, string];
  unit: Id;
  stops: Stop[];
  /** Where they are, and which of the lines there is the last you have seen. */
  at: number;
  line: number;
  /** You have seen the last one. */
  over?: true;
}
interface Kept {
  tour?: Tour;
  /** Books of earlier tours, the latest first, and who gave the last ones. */
  seen: Id[];
  pairs: string[];
}

export interface Going {
  tour?: Tour;
  /** Those two are choosing their books. */
  planning?: [string, string];
  /** They didn't answer. */
  trouble?: string;
}

let kept: Kept | undefined;
let now: Going = {};
let running: AbortController | undefined;
const listeners = new Set<() => void>();

function memory(): Kept {
  if (!kept) {
    try {
      kept = { seen: [], pairs: [], ...(JSON.parse(keep.get('tour') ?? '{}') as Partial<Kept>) };
    } catch {
      kept = { seen: [], pairs: [] };
    }
    now = { tour: kept.tour };
  }
  return kept;
}
onForgetPerson(() => {
  running?.abort();
  kept = undefined;
  now = {};
});

function set(change: Partial<Going>, more: Partial<Kept> = {}) {
  const before = memory();
  now = { ...now, ...change };
  kept = { ...before, ...more, tour: now.tour };
  keep.set('tour', JSON.stringify(kept));
  listeners.forEach((tell) => tell());
}
const listen = (tell: () => void) => (listeners.add(tell), () => void listeners.delete(tell));
export const tourNow = (): Going => (memory(), now);
export const useTour = () => useSyncExternalStore(listen, tourNow);

// --------------------------------------------------------------------------- who and where

const pairOf = (two: string[]) => [...two].sort().join();

/** Two of the book club who haven't done it lately. */
export function guides(day = new Date().toDateString()): [string, string] {
  const able = (people: Persona[]) => people.map((p) => p.key).filter((key) => key !== 'plain');
  const there = able(persona.room).length > 1 ? able(persona.room) : able(persona.club);
  const { pairs } = memory();
  const all = there.flatMap((a, n) => there.slice(n + 1).map((b): [string, string] => [a, b]));
  const last = (two: string[]) => (pairs.includes(pairOf(two)) ? pairs.length - pairs.indexOf(pairOf(two)) : 0);
  return all.sort((a, b) => last(a) - last(b) || hash(day + pairOf(a)) - hash(day + pairOf(b)))[0] ?? ['vimes', 'granny'];
}

/** The books they can stop at: each once, where it stands, and not one that either of them comes out of. */
export function choices(library: Library, unit: Unit, who: readonly string[] = []): { book: Book; item: Item }[] {
  const own = who.flatMap((key) => personaOf(key).own ?? []);
  const there = new Map<Id, { book: Book; item: Item }>();
  for (const shelf of unit.compartments)
    for (const item of library.itemsOn(shelf.id)) {
      const book = library.bookOf(item);
      const copy = library.copies.get(item.copy ?? '');
      if (!book || copy?.status !== 'on_shelf' || there.has(book.work.id)) continue;
      const name = `${book.work.title} ${book.authors.map((a) => a.name).join(' ')}`;
      if (!own.some((theirs) => theirs.test(name))) there.set(book.work.id, { book, item });
    }
  return [...there.values()];
}
export const canTour = (library: Library, unit?: Unit) => Boolean(unit) && choices(library, unit!).length >= FEWEST;

/** What they choose from: those of earlier tours only when there is little else, and never more than they can read. */
function offered(library: Library, unit: Unit, who: readonly string[]) {
  const all = choices(library, unit, who);
  const { seen } = memory();
  const fresh = all.filter(({ book }) => !seen.includes(book.work.id));
  const list = fresh.length >= FEWEST ? fresh : all;
  const day = seen.length + who.join();
  const few = new Set(list.length > LISTED ? [...list].sort((a, b) => hash(day + a.book.work.id) - hash(day + b.book.work.id)).slice(0, LISTED) : list);
  return list.filter((one) => few.has(one));
}

const byline = ({ authors }: Book) => (authors.length ? ` by ${authors.map((a) => a.name).join(' and ')}` : '');
const MARKS: Record<string, string> = { read: 'they have read it', reading: 'they are reading it', want: 'they want to read it', abandoned: 'they gave up on it', not_for_me: "it wasn't for them" };

/** A line for each: what it is, how far they are with it, and what these two said of it before. */
const listed = (library: Library, who: readonly string[], books: { book: Book }[]) =>
  books
    .map(({ book }, n) => {
      const minds = mindsOf(book.work.id);
      const more = [MARKS[library.reading(book.work.id)?.status ?? ''], ...who.flatMap((key) => (minds[key]?.cares ? `${personaOf(key).called} ${minds[key].note.split('.')[0]} it` : []))].filter(Boolean);
      return `${n + 1}. ${book.work.title}${byline(book)}${more.length ? ` (${more.join('; ')})` : ''}`;
    })
    .join('\n');

const FOR = /^(?:loves|enjoys)$/;
const AGAINST = /^(?:dislikes|loathes)$/;
const UNREAD = /read|know/;

/** The books out of the answer; what doesn't stand there is left out, and so is one quarrel too many. */
export function planned(answer: Record<string, unknown>, who: readonly [string, string], books: { book: Book; item: Item }[]): Stop[] {
  const stops = Array.isArray(answer.stops) ? (answer.stops as Record<string, unknown>[]) : [];
  const taken = new Set<Id>();
  let quarrels = 0;
  return stops
    .flatMap((stop) => {
      // They count badly now and then, and a title is right more often.
      const title = fold(String(stop?.title ?? ''));
      const same = books.filter(({ book }) => fold(book.work.title) === title);
      const there = same[0] ?? (title ? undefined : books[Number(stop?.n) - 1]);
      if (!there || taken.has(there.book.work.id)) return [];
      const notes: Record<string, string> = {};
      const minds: Record<string, Mind> = {};
      for (const key of who) {
        const [feels = '', why = ''] = [stop[personaOf(key).called]].flat().map((word) => String(word ?? '').trim());
        if (!why || !(FOR.test(feels) || AGAINST.test(feels) || feels === 'shrugs' || UNREAD.test(feels))) return [];
        const known = mindsOf(there.book.work.id)[key];
        const mind: Mind = UNREAD.test(feels) ? { note: `You haven't read this book. You would like to know: ${why}`, cares: 0 } : noted({ feels, [AGAINST.test(feels) ? 'minds' : 'likes']: why, cares: 4 })!;
        minds[key] = known?.cares ? known : mind;
        notes[key] = minds[key].note;
      }
      const reads = who.filter((key) => minds[key].cares);
      if (!reads.length) return [];
      const feel = who.map((key) => notes[key].split('.')[0]);
      const quarrel = feel.some((one) => FOR.test(one)) && feel.some((one) => AGAINST.test(one));
      if (quarrel && ++quarrels > QUARRELS) return [];
      for (const key of reads) if (!mindsOf(there.book.work.id)[key]?.cares) madeUp(there.book.work.id, key, minds[key]);
      taken.add(there.book.work.id);
      const first = reads.find((key) => String(stop.first).includes(personaOf(key).called)) ?? reads[taken.size % reads.length];
      return [{ work: there.book.work.id, item: there.item.id, notes, first, said: [], ...(quarrel && { quarrel: true as const }) }];
    })
    .slice(0, STOPS);
}

/** The shortest way past them: along the shelves, from where they stand first. */
function inOrder(library: Library, stops: Stop[]): Stop[] {
  const at = (stop: Stop) => {
    const { shelf, box } = library.items.get(stop.item)!;
    const all = [...library.shelves.keys()];
    return all.indexOf(shelf) * 10_000 + (box?.[0] ?? 0);
  };
  return [...stops].sort((a, b) => at(a) - at(b));
}

// ----------------------------------------------------------------------------- going round

/** They choose their books, and begin. */
export async function begin(library: Library, unit: Unit, who: [string, string]) {
  running?.abort();
  const { signal } = (running = new AbortController());
  set({ tour: undefined, planning: who, trouble: undefined });
  try {
    const books = offered(library, unit, who);
    let stops: Stop[] = [];
    for (let n = 0; n < 2 && stops.length < 2; n++) {
      const answer = await api.club({ what: 'plan', who: who[0], others: who[1], books: listed(library, who, books) }, signal);
      if (signal.aborted) return;
      stops = planned(answer, who, books);
    }
    if (!stops.length) throw new Error('They couldn’t choose. Try again, or take two others.');
    const { pairs } = memory();
    set({ planning: undefined, tour: { who, unit: unit.id, stops: inOrder(library, stops), at: 0, line: 0 } }, { pairs: [pairOf(who), ...pairs.filter((pair) => pair !== pairOf(who))].slice(0, 20) });
    void goOn(library);
  } catch (error) {
    if (!signal.aborted) set({ planning: who, trouble: saying(error) });
  }
}
const saying = (error: unknown) => (error instanceof Error && error.message ? error.message : 'They didn’t answer. Try again in a moment.');

/** What they say here, and then at the next book. Goes on where it stopped. */
export async function goOn(library: Library) {
  running?.abort();
  const { signal } = (running = new AbortController());
  if (now.trouble) set({ trouble: undefined });
  let n = 0;
  try {
    for (;;) {
      const { tour } = now;
      if (!tour || signal.aborted) return;
      n = tour.stops.findIndex((stop, k) => k >= tour.at && k <= tour.at + 1 && !stop.whole);
      if (n < 0) return;
      await talkAt(library, n, signal);
    }
  } catch (error) {
    // For the next book it doesn't matter yet: it is asked again once they are there.
    if (!signal.aborted && now.tour && n <= now.tour.at) set({ trouble: saying(error) });
  }
}
/** Nobody looks: they wait. */
export const wait = () => running?.abort();

function change(n: number, more: Partial<Stop>) {
  const { tour } = now;
  if (tour) set({ tour: { ...tour, stops: tour.stops.map((stop, k) => (k === n ? { ...stop, ...more } : stop)) } });
}

/** What the book is and where it stands, for whoever has it in their hand. */
function told(library: Library, { item }: Stop): string {
  const { is = '', more = [] } = subject(library, `item:${item}`) ?? {};
  const about = more.find((line) => line.startsWith('What it is about: '));
  return plain(['The book is ' + is + '.', about, ...more.filter((line) => line !== about)].filter(Boolean).join(' ')).slice(0, 1400);
}

async function talkAt(library: Library, n: number, signal: AbortSignal) {
  const { who, stops } = now.tour!;
  const stop = stops[n];
  const book = library.book(stop.work);
  if (!book || !library.items.has(stop.item)) return change(n, { whole: true }); // it has gone since
  const title = `"${book.work.title}"${byline(book)}`;
  const earlier = stops.slice(Math.max(0, n - EARLIER), n).flatMap((s) => (s.said.length ? [`(Before "${library.works.get(s.work)?.title}")`, inOne(s.said)] : []));
  const before = [...stops.slice(0, n).flatMap((s) => s.said.map((turn) => turn.text))];
  const common = (key: string) => ({ who: key, others: who.find((other) => other !== key), book: title, thought: toThem(stop.notes[key]), since: between([...who], key), screen: told(library, stop) });
  const good = (text: string, key: string, said: Turn[]) => text && !asAnother(text, personaOf(key)) && !repeats(text, [...before, ...said.map((turn) => turn.text)]);
  const said = [...stop.said];

  while (!said.length) {
    const key = stop.first;
    let text = '';
    for (let again = 0; again < 2 && !good(text, key, said); again++) {
      text = spoken((await api.club({ what: 'stop', ...common(key), talk: earlier.join('\n') }, signal)).say, personaOf(key));
      if (signal.aborted) return;
    }
    if (!text) throw new Error();
    said.push({ who: key, text });
    change(n, { said: [...said] });
  }
  // Not every stop is as long as the last one.
  const most = stop.quarrel ? 1 + WANTS.length : 2 + (hash(stop.work) % 2);
  while (said.length < most) {
    const last = said.at(-1)!;
    const key = who.find((other) => other !== last.who)!;
    const enough = WANTS[said.length - 1];
    let next: { text: string; wants: number } | undefined;
    // The first answer is what they came for, so that one is asked for twice.
    for (let again = 0; again < (enough ? 1 : 2) && !next; again++) {
      const reply = await api.club({ what: 'reply', floor: 'round', ...common(key), talk: [...earlier, `(Before ${title})`, inOne(said)].join('\n'), last: personaOf(last.who).called, remark: last.text }, signal);
      if (signal.aborted) return;
      const text = spoken(reply.say, personaOf(key));
      if (good(text, key, said)) next = { text, wants: Number(reply.wants) || 0 };
    }
    if (!next || next.wants < enough) break;
    said.push({ who: key, to: last.who, text: next.text });
    change(n, { said: [...said] });
  }
  change(n, { whole: true });
}

/** What you see: which line of which book. */
export const shown = ({ stops, at, line }: Tour) => ({ stop: stops[at], turn: stops[at]?.said[line] });

/** One line further, or to the next book. False: that isn't there yet. */
export function further(library: Library): boolean {
  const { tour } = now;
  if (!tour) return false;
  const { stops, at, line } = tour;
  if (line + 1 < stops[at].said.length) return set({ tour: { ...tour, line: line + 1 } }), true;
  if (!stops[at].whole) return false;
  const { seen } = memory();
  const past = { seen: [stops[at].work, ...seen.filter((id) => id !== stops[at].work)].slice(0, REMEMBERED) };
  if (at + 1 === stops.length) {
    set({ tour: { ...tour, over: true } }, past);
    const turns = stops.flatMap((s) => s.said);
    void lasting(turns, tour.who.map(personaOf), inOne(turns));
    return true;
  }
  set({ tour: { ...tour, at: at + 1, line: 0 } }, past);
  void goOn(library);
  return true;
}
/** One line back, or to the last thing they said at the book before. */
export function backwards() {
  const { tour } = now;
  if (!tour) return;
  const { stops, at, line, over, ...rest } = tour;
  if (over) set({ tour: { ...rest, stops, at, line } });
  else if (line) set({ tour: { ...tour, line: line - 1 } });
  else if (at) set({ tour: { ...tour, at: at - 1, line: Math.max(0, stops[at - 1].said.length - 1) } });
}
/** It is done with, or somebody else will do it. */
export function end() {
  running?.abort();
  set({ tour: undefined, planning: undefined, trouble: undefined });
}
