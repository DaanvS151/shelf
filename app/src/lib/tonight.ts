/**
 * "Three for tonight" on Home: three of your own books, each held out by another librarian. The phone chooses them
 * itself, so they are there at once. They are the same all day, and different ones tomorrow. What was said of a book
 * comes with the library (backend services/tonight.py); where nobody said anything there is a plain line of what is known.
 */
import { now } from '../data/changes';
import { fold, words, type Book, type Library } from '../data/library';
import { change } from '../data/store';
import { heldIn, runOf, type Id, type Reading, type Volume } from '../data/types';
import { keep } from './keep';
import { isForReading, kindsOf, KINDS, type Kind } from './kinds';
import { calledBy } from './lists';
import type { Persona } from './persona';
import { saying } from './reading';
import { firstWords } from './slips';
import { readable, said } from './taste';
import { prose } from './text';

export const THREE = 3;

/** A book in somebody's hands. Without `who` nobody here has a word on it. */
interface Held {
  work: Id;
  who?: string;
}
export interface Offer {
  book: Book;
  who?: string;
  text: string;
}

interface Kept {
  day: string;
  /** The kind that was tapped (lib/kinds.ts). */
  kind?: string;
  /** The three of every kind that was looked at today; under '' those of any kind. Null: another has to come. */
  held: Record<string, (Held | null)[]>;
  /** "Another": not again today. */
  passed: Id[];
  /** "This one", and what was marked before. */
  picked?: { work: Id; was?: Pick<Reading, 'status' | 'begun' | 'finished'> };
  /** Held out on the days before, the last ones at the end. */
  before: Id[];
}

const KEY = 'tonight';
const BEFORE = 45; // books: two weeks without the same one
const NIGHT = 4; // hours after midnight that still belong to the evening

export const evening = (at = new Date()) => now(new Date(at.getTime() - NIGHT * 3_600_000)).slice(0, 10);

/** What is kept, for this day. */
export function tonight(day = evening()): Kept {
  let kept: Partial<Kept> = {};
  try {
    kept = JSON.parse(keep.get(KEY) ?? '{}') as Partial<Kept>;
  } catch {
    /* then it begins again */
  }
  const { held = {}, passed = [], before = [] } = kept;
  if (kept.day === day) return { ...kept, day, held, passed, before };
  const seen = [...passed, ...Object.values(held).flatMap((three) => three.flatMap((h) => h?.work ?? []))];
  return { day, held: {}, passed: [], before: [...before.filter((id) => !seen.includes(id)), ...new Set(seen)].slice(-BEFORE) };
}
const save = (more: Partial<Kept>) => keep.set(KEY, JSON.stringify({ ...tonight(), ...more }));

/* ------------------------------------------------------------------------ which books can be */

const LOOSE = 20; // volumes: nobody reads so many in order, and each stands by itself

/** Not a later volume of a series, unless they have read the one before it. In one of its series that is enough. */
function inTurn(library: Library, { work }: Book): boolean {
  const all = library.seriesWith(work.id);
  return !all.length || all.some((series) => {
    const run = runOf(series);
    const isRead = (volume?: Volume) => Boolean(volume && heldIn(volume) && library.reading(heldIn(volume)!)?.status === 'read');
    const at = run.findIndex((v) => heldIn(v) === work.id);
    if (at < 0) return run.some(isRead); // a story on the side
    const { number = 0 } = run[at]; // what came before number one was written later, and without numbers there is no order
    return number <= 1 || run.length > LOOSE || isRead(run[at - 1]);
  });
}

/** Somebody went through it and had nothing to say to whoever wants to read tonight: a textbook, or half a set. */
const isPassedOver = ({ work }: Book) => Boolean(work.kinds && !work.says?.length);

/** At home, not read or refused, and not in the hands of somebody else here. */
export function candidates(library: Library): Book[] {
  const { me, states } = library.data;
  const theirs = new Set(states.filter((s) => s.user !== me && s.status === 'reading').map((s) => s.work));
  const volumes = library.data.copies.flatMap((c) => (c.contents?.length ? [library.book(c.work)!] : []));
  const spoken = ({ work }: Book) => Boolean(work.says?.length);
  // Of a volume with several novels: the novels, or the volume itself when that is what somebody has a word on.
  const whole = new Set(volumes.filter((b) => spoken(b) && isForReading(b)));
  const isInside = ({ work, copies }: Book) => copies.every((c) => c.work !== work.id && whole.has(library.book(c.work)!));
  const books = [...readable(library).filter((b) => spoken(b) || !isInside(b)), ...whole];
  return books.filter((b) => (!said(b) || (b.mine?.status === 'want' && !b.mine.rating)) && b.copies.some((c) => c.status === 'on_shelf') && !theirs.has(b.work.id) && !isPassedOver(b) && inTurn(library, b));
}

const FIRST = ['short', 'funny', 'crime', 'fantasy', 'afrikaans'];

/** The kinds there is a choice in: those an evening asks for first. */
export function chips(books: Book[]): Kind[] {
  const there = KINDS.filter(({ key }) => books.filter((b) => kindsOf(b).includes(key)).length >= THREE);
  const place = ({ key }: Kind) => (FIRST.includes(key) ? FIRST.indexOf(key) : FIRST.length);
  return there.sort((a, b) => place(a) - place(b));
}

/* ------------------------------------------------------------------------- what they like */

const LIKES = /\b(likes?|loves?|enjoys?|prefers?|favou?rites?|fan of|fond of)\b/gi;
const NOT = /\b(does|do|did|can|will|is)(n['’]?t| ?not)\b|\bcan['’]?t\b|\b(never|no|hates?|dislikes?|avoids?|tired of)\b/i;

/** What a memory says about kinds of books and about writers: 1 for liking it, -1 for the opposite. */
export function leaningIn(text: string, library: Library): Map<string, number> {
  const out = new Map<string, number>();
  for (const part of text.replace(/’/g, "'").split(/[;.]|\bbut\b/i)) {
    const way = NOT.test(part) ? -1 : part.search(LIKES) >= 0 ? 1 : 0;
    if (!way) continue;
    let left = fold(part.replace(LIKES, ' '));
    const phrases = KINDS.flatMap(({ key, say }) => say.split(', ').map((phrase) => ({ key, phrase: fold(phrase) })));
    for (const { key, phrase } of phrases.sort((a, b) => b.phrase.length - a.phrase.length)) {
      if (!left.includes(phrase)) continue;
      out.set(key, way);
      left = left.replace(phrase, ' ');
    }
    const loose = new Set(words(left));
    for (const kind of KINDS) if (calledBy(kind).some((w) => loose.has(w))) out.set(kind.key, way);
    for (const { id, name } of library.data.authors) if (left.includes(fold(name))) out.set(id, way);
  }
  return out;
}

/** What they don't like weighs twice as much as what they do. */
const within = (n: number) => Math.max(-2, Math.min(1, n));

/** How much they like each kind and each writer, by what they told and what they said of their books. */
function leanings(library: Library): Map<string, number> {
  const out = new Map<string, number>();
  const add = (key: string, n: number) => out.set(key, (out.get(key) ?? 0) + n);
  for (const { mine, authors, work } of library.owned) {
    const way = mine?.rating ? (mine.rating - 3) / 2 : mine?.status === 'not_for_me' ? -1 : mine?.status === 'abandoned' ? -0.5 : 0;
    if (!way) continue;
    authors.forEach((a) => add(a.id, way * 0.5));
    kindsOf(library.book(work.id)!).forEach((key) => add(key, way * 0.05));
  }
  for (const { text } of library.memories) for (const [key, way] of leaningIn(text, library)) add(key, way < 0 ? -2 : 0.4);
  return out;
}

/* ------------------------------------------------------------------------- three of them */

/** Anything from 0 to 1, always the same for the same words. */
function chance(text: string): number {
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}

/** Whoever of the room has something to say about it. */
const speakers = ({ work }: Book, room: Persona[]) => (work.says ?? []).map((s) => s.who).filter((who) => room.some((p) => p.key === who));

/** Fills what is empty of the three, with as many different librarians, writers and kinds as there are. */
function fill(library: Library, room: Persona[], pool: Book[], three: (Held | null)[], { day, before, passed, kind }: Kept): Held[] {
  const all = three.flatMap((h) => h ?? []);
  if (all.length === THREE) return all;
  const like = leanings(library);
  const worth = new Map(
    pool.map((book) => {
      const { work, authors, mine } = book;
      const writers = authors.map((a) => like.get(a.id) ?? 0);
      const liked = within(kindsOf(book).reduce((sum, key) => sum + (like.get(key) ?? 0), 0)) + within(Math.max(0, ...writers) + Math.min(0, ...writers));
      const known = speakers(book, room).length ? 1.5 : work.about ? 0 : -1;
      const long = before.indexOf(work.id);
      const lately = long < 0 ? 0 : 4 - (2 * (before.length - long)) / BEFORE;
      return [book, chance(`${day} ${library.data.me} ${work.id}`) + liked + known + (mine?.status === 'want' ? 0.5 : 0) - lately];
    }),
  );
  const out: (Held | null | undefined)[] = [...three];
  const taken = () => new Set(out.flatMap((h) => h?.work ?? []));
  for (let n = 0; n < THREE; n++) {
    if (out[n]) continue;
    const there = out.flatMap((h) => (h ? [{ ...h, book: library.book(h.work)! }] : []));
    const free = pool.filter((b) => !taken().has(b.work.id));
    const fresh = free.filter((b) => !passed.includes(b.work.id));
    // When they have seen them all it goes round again.
    const left = fresh.length ? fresh : free.sort((a, b) => passed.indexOf(a.work.id) - passed.indexOf(b.work.id)).slice(0, 1);
    let [best, most]: [Held | undefined, number] = [undefined, -Infinity];
    for (const book of left) {
      const who = speakers(book, room).find((key) => !there.some((h) => h.who === key)) ?? speakers(book, room)[0];
      const same = there.reduce((sum, h) => {
        const kinds = kindsOf(h.book).filter((key) => key !== kind && kindsOf(book).includes(key)).length;
        return sum + 0.15 * kinds + (who && h.who === who && room.length > 1 ? 2 : 0) + (h.book.authors.some((a) => book.authors.includes(a)) ? 2 : 0);
      }, 0);
      const score = worth.get(book)! - same;
      if (score > most) [best, most] = [{ work: book.work.id, ...(who && { who }) }, score];
    }
    if (best) out[n] = best;
  }
  return out.flatMap((h) => h ?? []);
}

/** The three for now, and what has to be kept so that they stay. */
export function offers(library: Library, room: Persona[], pool = candidates(library)): { three: Offer[]; kept: Kept } {
  const kept = tonight();
  const kind = chips(pool).some((k) => k.key === kept.kind) ? kept.kind! : '';
  const here = kind ? pool.filter((b) => kindsOf(b).includes(kind)) : pool;
  const ids = new Set(here.map((b) => b.work.id));
  const isGood = ({ work, who }: Held) => ids.has(work) && (who ? speakers(library.book(work)!, room).includes(who) : !speakers(library.book(work)!, room).length);
  const three = fill(library, room, here, (kept.held[kind] ?? []).map((h) => (h && isGood(h) ? h : null)), { ...kept, kind });
  return {
    three: three.map(({ work, who }) => {
      const book = library.book(work)!;
      return { book, who, text: book.work.says?.find((s) => s.who === who)?.text ?? plainly(library, book) };
    }),
    kept: { ...kept, kind: kind || undefined, held: { ...kept.held, [kind]: three } },
  };
}

/** What is known, for a book that nobody here has a word on: why it would be one for them, and what it is about. */
export function plainly(library: Library, { work, authors, mine }: Book): string {
  const loved = library.owned.find((b) => b.mine?.rating === 5 && b.work.id !== work.id && b.authors.some((a) => authors.includes(a)));
  const before = library.seriesWith(work.id).flatMap((series) => {
    const run = runOf(series);
    const last = run[run.findIndex((v) => heldIn(v) === work.id) - 1];
    const held = last && heldIn(last);
    return held && library.reading(held)?.status === 'read' ? [last.title] : [];
  })[0];
  const why = before
    ? `You have read ${before}. This is the next one.`
    : loved
      ? `You gave ${loved.work.title} five stars, and this is by the same writer.`
      : mine?.status === 'want'
        ? 'You said that you want to read this.'
        : '';
  const about = firstWords(prose(work.about ?? '').map((part) => part.text).join(''), LINE);
  return [why, about || NOTHING].filter(Boolean).join(' ');
}
const LINE = 170; // characters
const NOTHING = 'There is no description of it yet.';

/* ----------------------------------------------------------------------- what they do with it */

export const stay = (kept: Kept) => {
  const text = JSON.stringify(kept);
  if (keep.get(KEY) !== text) keep.set(KEY, text);
};
export const choose = (kind?: string) => save({ kind });

/** This one goes back, and another comes in its place. */
export function another(work: Id) {
  const { held, kind = '', passed } = tonight();
  save({ passed: [...passed.filter((id) => id !== work), work], held: { ...held, [kind]: (held[kind] ?? []).map((h) => (h?.work === work ? null : h)) } });
}

/** This one: they are reading it from now on. */
export function take(library: Library, work: Id) {
  const mine = library.reading(work);
  save({ picked: { work, ...(mine && { was: { status: mine.status, begun: mine.begun, finished: mine.finished } }) } });
  void change({ kind: 'reading', work, ...saying(mine, 'reading') });
}

/** Not to read now, but to read next. */
export function mark(work: Id, status: 'reading' | 'want') {
  const { picked } = tonight();
  void change({ kind: 'reading', work, begun: picked?.was?.begun ?? '', ...(status === 'want' ? { status } : saying(picked?.was, status)) });
}

/** Everything as it was, the three as well. */
export function putBack() {
  const { picked } = tonight();
  if (!picked) return;
  save({ picked: undefined });
  const { status = 'unread', begun = '', finished = '' } = picked.was ?? {};
  void change({ kind: 'reading', work: picked.work, status, begun, finished });
}

/** The book of tonight, as long as it is marked as that. */
export function pickedOf(library: Library): Book | undefined {
  const { picked } = tonight();
  const status = picked && library.reading(picked.work)?.status;
  return status === 'reading' || status === 'want' ? library.book(picked!.work) : undefined;
}
