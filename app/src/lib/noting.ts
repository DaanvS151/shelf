/**
 * What a librarian noted about you in an answer: facts, and what you did with a book. It is saved once, when the
 * answer is complete, and stays with that answer as a line with Undo. Whether the line says "Noted" or "Forgotten"
 * comes from the library itself, so it is still true tomorrow, in an earlier talk, or after a change on another screen.
 */
import type { Done, Mark } from '../api';
import { knows } from '../data/changes';
import type { Library } from '../data/library';
import { change, library as current } from '../data/store';
import type { Id, Memory, Reading } from '../data/types';
import { keep } from './keep';
import { bringBack, forget, isLoved, LOVED, note } from './memory';
import { saying } from './reading';
import { capital } from './text';

/** As the marks in the answer say it. */
export type Told = { remember: string } | { forget: string } | { mark: Mark };

export type Note = (
  | { memory: Memory }
  | { forgot: Memory }
  | ({ before?: Pick<Reading, 'status' | 'rating' | 'begun' | 'finished' | 'reached'> } & Mark)
  /** Why it couldn't be noted. */
  | { refused: string }
) & {
  /** The first one ever: then it also says where to find them. */
  first?: true;
};

const MOST = 3; // facts out of one answer: nobody tells more than that at once

const VERBS: Record<string, string> = { are: 'is', '’re': 'is', '’m': 'is', am: 'is', have: 'has', '’ve': 'has', do: 'does', 'don’t': 'doesn’t', 'aren’t': 'isn’t', 'haven’t': 'hasn’t', go: 'goes', '’d': 'would', '’ll': 'will' };
/** What people say of themselves as readers. Of any other word nobody knows here whether it is a verb. */
const KNOWN =
  'like dislike love hate enjoy prefer adore appreciate admire detest loathe dread mind miss read reread re-read finish start begin stop skip skim abandon devour want need wish hope try avoid find think feel know believe care choose pick look watch listen learn study teach work live travel commute collect buy borrow lend own keep get give take see speak understand struggle tend lose forget remember fall sleep laugh cry write use follow come turn wait ask bring share value expect'.split(' ');
const third = (verb: string) => verb.replace(/(?<=[^aeiou])y$/, 'ie').replace(/(?<=[sc]h|ss|x)$/, 'e') + 's';
const VERB = new Map([...KNOWN.map((verb) => [verb, third(verb)] as const), ...KNOWN.map((verb) => [third(verb), third(verb)] as const), ...Object.entries(VERBS)]);
/** What may stand before the verb. */
const BEFORE = /^(?:(?:no longer|not|never|always|only|often|usually|really|mostly|also|still|sometimes|rarely|seldom|hardly|generally|normally|especially|particularly|quite|just|now|even)\s+)+/iu;
const AS_IS = /^(?:can|can’t|cannot|could|couldn’t|will|won’t|would|wouldn’t|might|may|must|should|shouldn’t|did|didn’t|was|wasn’t|were|weren’t|used)$/;

/** "The user likes short books" and "they like short books" are both "Likes short books". What can't be turned into that stays as it was said. */
export function asFact(words: string): string {
  const text = words.trim().replaceAll("'", '’').replace(/^(?:(?:(?:the|this) )?(?:user|reader|owner|person)(?:’s)?|(?:their|your|my)(?= favou?rite\b))\s+(?=\S)/i, '');
  const said = /^(?:they|you|i)(?:\s+|(?=’))(.+)$/isu.exec(text)?.[1];
  if (!said) return capital(text);
  const before = BEFORE.exec(said)?.[0] ?? '';
  const [, verb, rest] = /^([\p{L}’-]+)(.*)$/su.exec(said.slice(before.length)) ?? [];
  if (!verb) return capital(text);
  const word = verb.toLowerCase();
  const does = VERB.get(word) ?? (AS_IS.test(word) ? word : undefined);
  return capital(does ? `${before}${does}${rest}` : text);
}

/** In the middle of a line: "likes short books", but "Terry Pratchett is a favourite". */
const SMALL = /^(?:(?:dis)?likes|loves|hates|enjoys|prefers|reads|wants|needs|has|is|isn’t|does|doesn’t|can|can’t|cannot|never|always|only|avoids|finds|collects|speaks|gets|buys|listens|thinks|would|will|might|may|must|usually|often|mostly|also|still|sometimes|rarely|really|no longer|not|they|favourite|knows|likes|hou|lees|verkies|wil|het|kan)(?!\p{L})/iu;
export const inLine = (text: string) => (SMALL.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text);

const bookIn = (library: Library, id: Id) => {
  const book = library.book(id);
  return book?.copies.length ? book : undefined;
};
const isSo = (reading: Reading | undefined, as: Done) => (as === 'loved' ? isLoved(reading) : reading?.status === as);
const say = ({ book, as }: Mark, mine?: Reading) => void change({ kind: 'reading', work: book, ...(as === 'loved' ? { ...LOVED, ...saying(mine, 'read') } : saying(mine, as)) });
/** The dates, and how far they were, as it was before, where that changed. */
const datesOf = (now: Reading | undefined, before: Partial<Reading> = {}) => Object.fromEntries((['begun', 'finished', 'reached'] as const).filter((d) => now?.[d] !== before[d]).map((d) => [d, before[d] ?? '']));

function noteMark(library: Library, { book: id, as }: Mark): Note[] {
  const book = bookIn(library, id);
  const was = book?.mine;
  // Nobody wants to read what they have read: then the librarian mixed something up.
  if (!book || isSo(was, as) || (as === 'want' && was?.status === 'read')) return [];
  say({ book: id, as }, was);
  return [{ book: id, as, ...(was && { before: { status: was.status, rating: was.rating, begun: was.begun, finished: was.finished, reached: was.reached } }) }];
}

/**
 * Saves what was told in an answer that is complete: for each of its turns what came of it. The same thing twice, also
 * by two of the book club, is noted once; what was known already isn't noted again.
 */
export function noteDown(told: [turn: number, told: Told][], who: (turn: number) => string): Note[][] {
  const notes: Note[][] = [];
  const add = (turn: number, fresh: Note[]) => {
    if (!fresh.length) return;
    if (!keep.get('noted') && !('refused' in fresh[0])) {
      keep.set('noted', '1');
      fresh[0].first = true;
    }
    (notes[turn] ??= []).push(...fresh);
  };
  // Of one book the last word counts; who loved it has read it too.
  const marks = new Map<Id, [turn: number, mark: Mark]>();
  for (const [turn, one] of told) if ('mark' in one && !(one.mark.as === 'read' && marks.get(one.mark.book)?.[1].as === 'loved')) marks.set(one.mark.book, [turn, one.mark]);
  for (const [turn, mark] of marks.values()) if (current()) add(turn, noteMark(current()!, mark));
  // What is over goes first: the new fact may be nearly the same, or need its place.
  for (const [turn, one] of told) {
    const library = 'forget' in one ? current() : undefined;
    if (!library || !('forget' in one)) continue;
    const memory = library.memories.find((m) => m.id === one.forget) ?? knows(library.data, asFact(one.forget));
    if (!memory) continue;
    forget(memory.id);
    add(turn, [{ forgot: memory }]);
  }
  let facts = 0;
  for (const [turn, one] of told) {
    if (!('remember' in one) || facts >= MOST) continue;
    const done = note(asFact(one.remember), who(turn));
    if ('known' in done) continue;
    facts++;
    add(turn, [done]);
  }
  return notes;
}

const DID: Record<Done, (title: string) => string> = {
  loved: (title) => `you loved ${title}`,
  read: (title) => `you have read ${title}`,
  reading: (title) => `you are reading ${title}`,
  want: (title) => `you want to read ${title}`,
  abandoned: (title) => `you gave up on ${title}`,
  not_for_me: (title) => `${title} wasn’t for you`,
};

export interface NoteLine {
  key: string;
  /** "Noted", or "Forgotten" when it isn't known, or not any more. */
  state: 'Noted' | 'Forgotten' | 'Not noted';
  text: string;
  to: string;
  /** Turns it round. */
  undo?: () => void;
}

/** The line under the answer. None when the book was changed by hand since: then its page knows better. */
export function lineOf(library: Library, note: Note): NoteLine | undefined {
  if ('refused' in note) return { key: note.refused, state: 'Not noted', text: note.refused, to: '/you' };
  if ('book' in note) {
    const { book: id, as, before } = note;
    const book = bookIn(library, id);
    if (!book) return undefined;
    const line = { key: id, text: DID[as](book.work.title), to: `/book/${id}` };
    if (isSo(book.mine, as)) return { ...line, state: 'Noted', undo: () => void change({ kind: 'reading', work: id, status: before?.status ?? 'unread', ...(as === 'loved' && { rating: before?.rating ?? 0 }), ...datesOf(book.mine, before) }) };
    const back = (book.mine?.status ?? 'unread') === (before?.status ?? 'unread');
    return back ? { ...line, state: 'Forgotten', undo: () => say(note, book.mine) } : undefined;
  }
  const memory = 'memory' in note ? note.memory : note.forgot;
  const now = library.memories.find((m) => m.id === memory.id) ?? knows(library.data, memory.text);
  const line = { key: memory.id, text: inLine((now ?? memory).text), to: '/you' };
  return now ? { ...line, state: 'Noted', undo: () => void forget(now.id) } : { ...line, state: 'Forgotten', undo: () => bringBack(memory) };
}

/** What they took back in this talk, for the librarian: or it is noted again with the next answer, as the talk still says it. */
export function takenBack(library: Library | undefined, said: { notes?: Note[] }[]): string {
  const gone = library ? said.flatMap(({ notes = [] }) => notes).flatMap((note) => ('refused' in note || 'forgot' in note ? [] : lineOf(library, note)?.state === 'Forgotten' ? [`"${lineOf(library, note)!.text}"`] : [])) : [];
  return gone.length ? `You noted this about them, and they took it back, so don't note it again unless they ask: ${[...new Set(gone)].join(', ')}.` : '';
}
