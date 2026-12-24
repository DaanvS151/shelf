/**
 * "Tell your librarian what you like": a round through your books, one tap for each. What you say is
 * a mark on the book like any other, and what you say about kinds of books is a memory. Kept here is
 * only how far you are, so the round goes on where it stopped, also after the app was closed.
 */
import type { Book, Library } from '../data/library';
import { api } from '../api';
import { knows, refusal } from '../data/changes';
import { changeAll, library as current, sync } from '../data/store';
import { heldIn, runOf, type Change, type Id, type Reading } from '../data/types';
import { keep } from './keep';
import { isForReading, KINDS, kindsOf, sayKinds } from './kinds';
import { forget, LOVED, MEMORY_LENGTH, note, reword } from './memory';
import { asFact } from './noting';
import { capital } from './text';

/** What you can say of a book. */
export type Answer = 'read' | 'loved' | 'no' | 'want';
export const MARKS: Record<Answer, Partial<Reading>> = { read: { status: 'read' }, loved: LOVED, no: { status: 'not_for_me' }, want: { status: 'want' } };

/** One book, or a series that is asked about in one go. */
export interface Card {
  key: string;
  books: Id[];
  /** The name of the series. */
  series?: string;
}

interface Step {
  card: Card;
  /** `skip`: another time. `split`: this series book by book. */
  did: Answer | 'skip' | 'split';
}

/** The memories that come from the first screen: what you like, what you don't, and your own words. */
type Slot = 'likes' | 'dislikes' | 'own';

/** What a librarian made of it. `kept`: the memory that came of it, or that you said no. */
export interface Told {
  who: string;
  say: string;
  remember: { text: string; kept?: Id | 'no' }[];
}

export interface Round {
  /** The first screen has been seen. */
  begun?: boolean;
  /** You stopped, with enough to go on. */
  done?: boolean;
  /** The card on Home was put away. */
  away?: boolean;
  /** Tapped once: like. Twice: not for me. */
  kinds: Record<string, 'like' | 'not'>;
  own: string;
  noted: Partial<Record<Slot, { id?: Id; text: string }>>;
  skipped: string[];
  split: string[];
  steps: Step[];
  /** How many books you said something about. */
  count: number;
  /** The card that was on the screen. */
  next?: string;
  /** With what was marked by then: when that is still the same, nobody is asked again. */
  told?: Told & { marks: string };
}

/** What it is called everywhere. */
export const tellThem = (room: readonly unknown[]) => (room.length > 1 ? 'Tell the book club what you like' : 'Tell your librarian what you like');

const KEY = 'taste';
const FRESH: Round = { kinds: {}, own: '', noted: {}, skipped: [], split: [], steps: [], count: 0 };
const STEPS = 25; // as far back as Undo goes
/** By then the librarians have something to go on. */
export const PLENTY = 20;

export function round(): Round {
  try {
    return { ...FRESH, ...(JSON.parse(keep.get(KEY) ?? '{}') as Partial<Round>) };
  } catch {
    return FRESH;
  }
}
export const save = (more: Partial<Round>) => keep.set(KEY, JSON.stringify({ ...round(), ...more }));

/* --------------------------------------------------------------------- kinds of books */

/** Notes, changes or takes back the memory of one slot. What you did to it yourself since then stays. Says why when it can't be. */
function settle(slot: Slot, text: string): string | undefined {
  const { noted } = round();
  const was = noted[slot];
  if ((was?.text ?? '') === text) return undefined;
  const there = was?.id && current()?.memories.some((m) => m.id === was.id) ? was.id : undefined;
  let id = there;
  let refused: string | undefined;
  if (there && text) refused = reword(there, text);
  else if (there) {
    forget(there);
    id = undefined;
  } else if (text) {
    const result = note(text);
    if ('refused' in result) refused = result.refused;
    // It was there already, so it isn't ours to change.
    id = 'memory' in result ? result.memory.id : undefined;
  }
  if (!refused) save({ noted: { ...noted, [slot]: text ? { id, text } : undefined } });
  return refused;
}

/** Whoever taps everything gets a list that nobody can remember. */
const short = (list: string, otherwise: string) => (list.length > MEMORY_LENGTH ? otherwise : list);

/** Everything on the first screen, as at most three memories. Says why when your own words can't be remembered. */
export function noteKinds(): string | undefined {
  const { kinds, own } = round();
  const those = (how: 'like' | 'not') => KINDS.filter((k) => kinds[k.key] === how);
  const [likes, dislikes] = [those('like'), those('not')];
  const refused = [
    settle('likes', likes.length ? short(`Likes ${sayKinds(likes, 'and')}`, 'Likes nearly every kind of book') : ''),
    settle('dislikes', dislikes.length ? short(`Doesn’t like ${sayKinds(dislikes, 'or')}`, 'Doesn’t like most kinds of books') : ''),
    settle('own', capital(own.trim())),
  ];
  return refused.find(Boolean);
}

/* ------------------------------------------------------------------ which book comes next */

const SERIES = 3; // volumes: with fewer it saves nothing

const SPREAD = 80; // cards; nobody does more in one sitting, and the next time it is worked out again

export const said = ({ mine }: Book) => Boolean(mine?.rating || (mine?.status && mine.status !== 'unread'));

/** Books that people read from cover to cover. */
export function readable(library: Library): Book[] {
  const inside = new Set(library.data.copies.filter((c) => c.contents?.length).map((c) => c.work));
  const ofItself = (book: Book) => !inside.has(book.work.id); // one volume with several novels: those come by themselves
  return library.owned.filter((b) => ofItself(b) && isForReading(b));
}
/** Those that can be asked about: nothing was said of them. */
const open = (library: Library) => readable(library).filter((b) => !said(b));

/** How likely it is that somebody has an opinion on it, from 0 to 1. */
function fame({ work, authors }: Book): number {
  const known = work.known ?? (work.subjects?.length ?? 0) * 2;
  return (known / 40) * 0.8 + (work.cover ? 0.1 : 0) + (authors.some((a) => a.bio) ? 0.1 : 0);
}

/** What is still to come, in the order it comes. First what most people know, and every time another writer and another kind. */
export function deck(library: Library, { kinds, skipped, split, next }: Round = round()): Card[] {
  const books = open(library);
  const left = new Set(books.map((b) => b.work.id));
  const cards: Card[] = [];
  const put = (card: Card) => {
    card.books.forEach((id) => left.delete(id));
    if (!skipped.includes(card.key)) cards.push(card);
  };
  for (const series of library.data.series) {
    if (split.includes(series.id)) continue;
    const here = [...new Set(runOf(series).flatMap((v) => heldIn(v) ?? []))].filter((id) => left.has(id));
    if (here.length >= SERIES) put({ key: series.id, books: here, series: series.name });
  }
  for (const book of books) if (left.has(book.work.id)) put({ key: book.work.id, books: [book.work.id] });

  const first = cards.find((c) => c.key === next);
  return [...(first ? [first] : []), ...inTurn(library, cards.filter((c) => c !== first), kinds)];
}

/** Each time the best of what is left. A writer or a kind that has had a turn makes room for the others. */
function inTurn(library: Library, cards: Card[], likes: Round['kinds']): Card[] {
  const turns = new Map<string, number>();
  const had = (key: string) => turns.get(key) ?? 0;
  const count = (keys: string[]) => keys.forEach((key) => turns.set(key, had(key) + 1));
  for (const book of library.owned) if (said(book)) count([...book.authors.map((a) => a.id), ...kindsOf(book)]);

  const left = cards.map((card) => {
    const books = card.books.flatMap((id) => library.book(id) ?? []);
    const kinds = [...new Set(books.slice(0, 3).flatMap(kindsOf))];
    const liking = kinds.reduce((sum, k) => sum + (likes[k] === 'like' ? 0.1 : likes[k] === 'not' ? -0.2 : 0), 0);
    return { card, kinds, writers: [...new Set(books.flatMap((b) => b.authors.map((a) => a.id)))], worth: Math.max(...books.map(fame)) + (card.series ? 0.15 : 0) + Math.max(-0.3, Math.min(0.2, liking)) };
  });
  left.sort((a, b) => b.worth - a.worth);
  const score = ({ worth, kinds, writers }: (typeof left)[number]) => {
    const often = kinds.length ? kinds.reduce((sum, k) => sum + had(k), 0) / kinds.length : 3;
    return worth - 0.3 * writers.reduce((most, w) => Math.max(most, had(w)), 0) + 0.6 / (1 + often);
  };
  const out: Card[] = [];
  while (left.length && out.length < SPREAD) {
    let [best, most] = [0, -Infinity];
    left.forEach((one, n) => {
      const now = score(one);
      if (now > most) [best, most] = [n, now];
    });
    const [{ card, kinds, writers }] = left.splice(best, 1);
    count([...kinds, ...writers]);
    out.push(card);
  }
  return [...out, ...left.map(({ card }) => card)];
}

/* ------------------------------------------------------------------------------- the steps */

/** Says it of every book of the card that nothing was said about, and keeps how far you are. */
export function answer(card: Card, did: Step['did'], next?: Card) {
  const was = round();
  const mark = did === 'skip' || did === 'split' ? undefined : MARKS[did];
  save({
    steps: [...was.steps, { card, did }].slice(-STEPS),
    next: next?.key,
    ...(mark && { count: was.count + card.books.length }),
    ...(did === 'skip' && { skipped: [...was.skipped, card.key] }),
    ...(did === 'split' && { split: [...was.split, card.key] }),
  });
  if (mark) changeAll(card.books.map((work): Change => ({ kind: 'reading', work, ...mark })));
}

/** Takes the last step back, and gives the card that is there again. A mark that was changed since then stays. */
export function undo(library: Library): Card | undefined {
  const was = round();
  const last = was.steps.at(-1);
  if (!last) return undefined;
  const { card, did } = last;
  const without = (list: string[]) => list.filter((key) => key !== card.key);
  const mark = did === 'skip' || did === 'split' ? undefined : MARKS[did];
  save({
    steps: was.steps.slice(0, -1),
    next: card.key,
    ...(mark && { count: Math.max(0, was.count - card.books.length) }),
    ...(did === 'skip' && { skipped: without(was.skipped) }),
    ...(did === 'split' && { split: without(was.split) }),
  });
  if (mark) {
    const ours = card.books.filter((id) => {
      const mine = library.reading(id);
      return mine?.status === mark.status && (mine?.rating ?? 0) === (mark.rating ?? 0);
    });
    changeAll(ours.map((work): Change => ({ kind: 'reading', work, status: 'unread', rating: 0 })));
  }
  return card;
}

/** Everything somebody said about their books, to see whether it has changed. */
export const marksOf = (library: Library) =>
  library.data.states
    .filter((s) => s.user === library.data.me && ((s.status && s.status !== 'unread') || s.rating))
    .map((s) => `${s.work}${s.status ?? ''}${s.rating ?? ''}`)
    .sort()
    .join();

const ENOUGH = 5; // books: with fewer there is nothing to make of them

/** Whether a librarian can say something about it. */
export const isEnough = (library: Library) => library.owned.filter(said).length >= ENOUGH;

/** A fact as a memory has it: a model may write it as an item of a list, or with "They" before it. */
export const plainly = (fact: string) => asFact(fact.trim().replace(/^[-•*]\s*/, '').replace(/[.\s]+$/, ''));

const FACTS = 4;

/** What one of them makes of your taste, and what they would like to remember. Asks nothing when nothing has changed since the last time. */
export async function hear(who: string): Promise<Told | undefined> {
  await sync(); // the marks have to be there before anybody can look at them
  const library = current();
  if (!library || !isEnough(library)) return undefined;
  const marks = marksOf(library);
  const { told } = round();
  if (told && told.marks === marks) return told;
  const answer = await api.taste(who);
  const say = typeof answer.say === 'string' ? answer.say.trim() : '';
  if (!say) return undefined;
  const facts = Array.isArray(answer.remember) ? answer.remember.filter((f): f is string => typeof f === 'string').map(plainly) : [];
  const good = [...new Set(facts)].filter((text) => text.length > 3 && !refusal(library.data, { memory: '', text }) && !knows(library.data, text));
  const heard = { who, say, remember: good.slice(0, FACTS).map((text) => ({ text })), marks };
  save({ told: heard });
  return heard;
}

/** As it stands now: what was kept here and thrown away on another page can be kept again. */
export const standing = (told: Told, library = current()): Told => ({
  ...told,
  remember: told.remember.map((one) => (one.kept && one.kept !== 'no' && !library?.memories.some((m) => m.id === one.kept) ? { text: one.text } : one)),
});

/** Keep or No, and the other one after all. */
export function decide(before: Told, at: number, keepIt: boolean): Told {
  const told = standing(before);
  const one = told.remember[at];
  if (one.kept && keepIt === (one.kept !== 'no')) return told;
  let kept: Id | 'no' = 'no';
  if (keepIt) {
    const noted = note(one.text, told.who);
    if ('refused' in noted) throw new Error(noted.refused);
    kept = 'memory' in noted ? noted.memory.id : noted.known.id;
  } else if (one.kept && one.kept !== 'no') forget(one.kept);
  const next = { ...told, remember: told.remember.map((r, n) => (n === at ? { ...r, kept } : r)) };
  const { told: was } = round();
  if (was) save({ told: { ...was, ...next } });
  return next;
}

/** Whether Home says that there is such a round: until it was done or put away, and only when there is something to ask. */
export function mayInvite(library: Library): 'new' | 'begun' | undefined {
  const { done, away, begun, steps } = round();
  if (done || away || open(library).length < 5) return undefined;
  if (begun && steps.length) return 'begun';
  return library.owned.filter(said).length < PLENTY ? 'new' : undefined;
}
