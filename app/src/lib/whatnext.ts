/**
 * "What next?": three of your own books, each held out by another librarian, for when a book is finished and there has to
 * be another. First those you want to read, then others from the shelves. The phone chooses them itself, so they are there
 * at once, and they stay until something is done with them. What was said of a book comes with the library (backend
 * services/whatnext.py); where nobody said anything there is a plain line of what is known.
 */
import { fold, words, type Book, type Library } from '../data/library';
import { change } from '../data/store';
import { heldIn, runOf, type Id, type Reading, type ReadStatus, type Volume } from '../data/types';
import { keep } from './keep';
import { isForReading, kindsOf, KINDS, type Kind } from './kinds';
import { calledBy } from './lists';
import type { Persona } from './persona';
import { saying, today } from './reading';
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

export interface Kept {
  /** The kind that was tapped (lib/kinds.ts). */
  kind?: string;
  /** The three of every kind that was looked at; under '' those of any kind. Null: another has to come. */
  held: Record<string, (Held | null)[]>;
  /** Held out before and not chosen, the last ones at the end. */
  passed: Id[];
  /** "This one", on which day, and what was marked before. */
  taken?: { work: Id; day: string; was?: Pick<Reading, 'status' | 'begun' | 'finished'> };
  /** Put away on Home, until a book is finished. */
  away?: boolean;
  /** They were reading when Home was last looked at. */
  busy?: boolean;
}

const KEY = 'next';
const PASSED = 250; // books: many more than anybody goes through before the first of them comes again

function kept(): Kept {
  try {
    return { held: {}, passed: [], ...(JSON.parse(keep.get(KEY) ?? '{}') as Partial<Kept>) };
  } catch {
    return { held: {}, passed: [] };
  }
}
const save = (more: Partial<Kept>) => stay({ ...kept(), ...more });
/** What has to be kept so that the three stay. */
export const stay = (next: Kept) => {
  const text = JSON.stringify(next);
  if (keep.get(KEY) !== text) keep.set(KEY, text);
};
const passing = (passed: Id[], more: Id[]) => [...passed.filter((id) => !more.includes(id)), ...more].slice(-PASSED);

const isWanted = (library: Library, work: Id) => library.reading(work)?.status === 'want';

/** As it was left. After a book was read it begins anew, and what they want to read has its turn again. */
function since(library: Library): Kept {
  const was = kept();
  if (!was.busy || library.underway.length) return was;
  const seen = Object.values(was.held).flatMap((three) => three.flatMap((h) => h?.work ?? []));
  return { held: {}, passed: passing(was.passed, [...new Set(seen)]).filter((id) => !isWanted(library, id)) };
}

/** Whether it stands on Home: only when they aren't reading anything. */
export const isDue = (library: Library) => !library.underway.length && !since(library).away;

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

/** Somebody went through it and had nothing to say to whoever looks for something to read: a textbook, or half a set. */
const isPassedOver = ({ work }: Book) => Boolean(work.kinds && !work.says?.length);

/** At home, not read or refused, and not in the hands of somebody else here. What they want to read themselves always can be. */
export function candidates(library: Library): Book[] {
  const { me, states } = library.data;
  const theirs = new Set(states.filter((s) => s.user !== me && s.status === 'reading').map((s) => s.work));
  const volumes = library.data.copies.flatMap((c) => (c.contents?.length ? [library.book(c.work)!] : []));
  const spoken = ({ work }: Book) => Boolean(work.says?.length);
  // Of a volume with several novels: the novels, or the volume itself when that is what somebody has a word on.
  const whole = new Set(volumes.filter((b) => spoken(b) && isForReading(b)));
  const isInside = ({ work, copies }: Book) => copies.every((c) => c.work !== work.id && whole.has(library.book(c.work)!));
  const others = [...readable(library).filter((b) => spoken(b) || !isInside(b)), ...whole].filter((b) => !said(b) && !isPassedOver(b) && inTurn(library, b));
  return [...library.wanted, ...others].filter((b) => b.copies.some((c) => c.status === 'on_shelf') && !theirs.has(b.work.id));
}

const FIRST = ['short', 'funny', 'crime', 'fantasy', 'afrikaans'];

/** The kinds there is a choice in: those people ask for first. */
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

const FIRST_OF_ALL = 100; // more than anything else can count for

/** Fills what is empty of the three, with as many different librarians, writers and kinds as there are. */
function fill(library: Library, room: Persona[], pool: Book[], three: (Held | null)[], { passed, kind }: Kept): Held[] {
  const all = three.flatMap((h) => h ?? []);
  if (all.length === THREE) return all;
  const like = leanings(library);
  const worth = new Map(
    pool.map((book) => {
      const { work, authors } = book;
      const writers = authors.map((a) => like.get(a.id) ?? 0);
      const liked = within(kindsOf(book).reduce((sum, key) => sum + (like.get(key) ?? 0), 0)) + within(Math.max(0, ...writers) + Math.min(0, ...writers));
      const known = speakers(book, room).length ? 1.5 : work.about ? 0 : -1;
      // Each time in another order: with one order the same books would keep coming round.
      return [book, chance(`${passed.at(-1) ?? ''} ${library.data.me} ${work.id}`) + liked + known + (isWanted(library, work.id) ? FIRST_OF_ALL : 0)];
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

/** What was held out and still can be. Whoever said it may have left the room: then another says something. */
function standing(library: Library, room: Persona[], pool: Book[], { held, passed }: Kept, kind: string): (Held | null)[] {
  const ids = new Set(pool.map((b) => b.work.id));
  const three = (held[kind] ?? []).map((h, _, all) => {
    if (!h || !ids.has(h.work)) return null;
    const who = speakers(library.book(h.work)!, room);
    return h.who && who.includes(h.who) ? h : { work: h.work, who: who.find((key) => !all.some((o) => o?.who === key)) ?? who[0] };
  });
  // What they said since that they want to read goes in front of what they didn't.
  const isMine = (h: Held | null) => Boolean(h && isWanted(library, h.work));
  const more = pool.filter(({ work: { id } }) => isWanted(library, id) && !passed.includes(id) && !three.some((h) => h?.work === id));
  const others = three.filter((h) => h && !isMine(h));
  if (!more.length || !others.length) return three;
  return [...three.filter(isMine), ...more.slice(0, THREE).map(() => null), ...others].slice(0, THREE);
}

export interface Next {
  three: Offer[];
  /** The kind that was chosen, and those there is a choice in. */
  kind?: Kind;
  kinds: Kind[];
  /** There are others than these three. */
  more: boolean;
  /** For `stay`. */
  kept: Kept;
}

/** The three for now. Nothing when there is no book to choose. */
export function offers(library: Library, room: Persona[], pool = candidates(library)): Next | undefined {
  if (!pool.length) return undefined;
  const now = since(library);
  const kinds = chips(pool);
  const kind = kinds.find((k) => k.key === now.kind);
  const key = kind?.key ?? '';
  const here = kind ? pool.filter((b) => kindsOf(b).includes(key)) : pool;
  const three = fill(library, room, here, standing(library, room, here, now, key), { ...now, kind: key });
  return {
    three: three.map(({ work, who }) => {
      const book = library.book(work)!;
      return { book, who, text: book.work.says?.find((s) => s.who === who)?.text ?? plainly(library, book) };
    }),
    kind,
    kinds,
    more: here.length > THREE,
    kept: { ...now, kind: kind?.key, held: { ...now.held, [key]: three } },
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

export const choose = (kind?: string) => save({ kind });
export const putAway = (away: boolean) => save({ away: away || undefined });

/** This one goes back, and another comes in its place. */
export function another(work: Id) {
  const { held, kind = '', passed } = kept();
  save({ passed: passing(passed, [work]), held: { ...held, [kind]: (held[kind] ?? []).map((h) => (h?.work === work ? null : h)) } });
}

/** This one: they are reading it from now on. */
export function take(library: Library, work: Id) {
  const mine = library.reading(work);
  void change({ kind: 'reading', work, ...saying(mine, 'reading') });
  save({ taken: { work, day: today(), ...(mine && { was: { status: mine.status, begun: mine.begun, finished: mine.finished } }) } });
}

const as = (work: Id, { status = 'unread', begun = '', finished = '' }: Partial<Reading> = {}) => void change({ kind: 'reading', work, status, begun, finished });

/** Everything as it was, the three as well. */
export function putBack() {
  const { taken } = kept();
  if (!taken) return;
  as(taken.work, taken.was);
  save({ taken: undefined });
}

/** They can't get at it now: it is for later, and another comes in its place. Gives what undoes that. */
export function later(library: Library, work: Id): () => void {
  const [was, mine] = [kept(), library.reading(work)];
  as(work, { ...was.taken?.was, status: 'want' });
  another(work);
  save({ taken: undefined });
  return () => {
    as(work, mine);
    stay(was);
  };
}

/** The book they took today, as long as they are reading it and it stands on its shelf: they may still be on their way to it. */
export function takenOf(library: Library): Book | undefined {
  const { taken } = kept();
  const book = taken?.day === today() && library.reading(taken.work)?.status === 'reading' ? library.book(taken.work) : undefined;
  return book?.copies.some((c) => c.status === 'on_shelf') ? book : undefined;
}

/** While they read, Home has seen it: once they no longer do, it begins anew. */
export const goesOn = (library: Library) => {
  if (library.underway.length && !takenOf(library)) save({ busy: true, taken: undefined });
};

/** How far they are with a book. Whoever finishes one or stops has to choose another, also when this was put away. */
export function tell(library: Library, work: Id, status: ReadStatus) {
  const mine = library.reading(work);
  void change({ kind: 'reading', work, ...saying(mine, status) });
  if (status !== mine?.status && (status === 'read' || status === 'abandoned')) putAway(false);
  if (status === 'want') save({ passed: kept().passed.filter((id) => id !== work) }); // it wasn't, when it was passed over
}
