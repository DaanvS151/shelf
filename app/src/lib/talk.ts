/** One conversation with the librarian, or with a book club: listen, think, answer aloud, listen again. */
import { asThemselves } from './asthemselves';
import { useEffect, useMemo, useState, useSyncExternalStore, type RefObject } from 'react';
import { api, Offline, type Loan, type Named, type Page } from '../api';
import { library } from '../data/store';
import type { Id } from '../data/types';
import { whenBack } from './again';
import type { Book, Library } from '../data/library';
import { evening } from './club';
import { keep, onForgetPerson } from './keep';
import { listed, putOnList, takeOffList } from './listing';
import { bookMeant, booksIn } from './marked';
import { noteDown, takenBack, type Note, type Told } from './noting';
import { persona, personaOf, type Persona } from './persona';
import { shrink } from './photo';
import { leaveInBook } from './slips';
import { lastBook, pointsAtBook, subject } from './subject';
import { earlierTalk, fileTalk } from './talks';
import { turnsOf } from './turns';
import { canHear, hush, listen as hear, onSpeaking, Reader, settings, warmUp, type Hearing, type Trouble } from './voice';

export interface Said {
  who: string;
  /** Whom of the others it is an answer to. */
  to?: string;
  text: string;
  /** Books named in it for the first time, in order. */
  books: Id[];
  /** Ornaments named in it, and spines nobody has confirmed. */
  things?: Id[];
  /** Books that aren't here, for the wish list. */
  wishes?: Named[];
  /** Books of ours they told were lent or have come back (see loans.ts). */
  loans?: Loan[];
  /** The pages on the web it was looked up on. */
  pages?: Page[];
  /** What they noted about you, once the answer was complete (see noting.ts). */
  notes?: Note[];
}

/** A question and everything that was said to it. */
export interface Exchange {
  /** The question, as it is being understood. */
  heard: string;
  /** What they showed with it. */
  photo?: string;
  /** What was in front of them when they asked (see subject.ts). */
  about?: string;
  said: Said[];
  /** Who was there to answer it. */
  people?: string[];
  trouble?: string;
  /** Nothing was asked: they pulled a slip of paper with these words out of the book. */
  slip?: true;
  /** Nothing was asked: they tapped a paper figure in the bookcase or at the chess table, and it said this. */
  figure?: true;
  /** Another question came before there was an answer to this one; the answer to that is for both. */
  joined?: true;
}

export interface TalkState extends Exchange {
  phase: 'idle' | 'listening' | 'thinking' | 'answering';
  /** What is being looked up. */
  doing?: string;
  /** Spoken question, spoken answer. */
  aloud: boolean;
  /** Only the answer is aloud: they typed the question, so the field stays and nobody listens afterwards. */
  typed?: boolean;
  /** All of the answer is there, and it is still being read. */
  whole?: boolean;
  /** Why nothing was heard just now. */
  ear?: string;
  /** What was said before this. */
  past: Exchange[];
}

export interface Talk extends TalkState {
  /** The question that counts: while they think of the next one, that is still the last one. */
  shown: Exchange;
  id: string;
  /** Everything said to it, and the books in it. */
  answer: string;
  books: Id[];
  ask: (text: string, how?: { aloud?: boolean; photo?: Blob }) => Promise<void>;
  /** A question that got no answer once more: this one, or else the last. */
  again: (question?: Exchange) => void;
  /** `first`: what comes before the words that are heard, like the name of whoever should answer; `asked` is told when the question goes. */
  listen: (first?: string, asked?: () => void) => void;
  type: () => string;
  stop: () => void;
  /** Nobody speaks or listens any more, but the answer still comes. */
  mute: () => void;
  /** Reads the answer of this moment aloud: the one that is coming, or the last one. */
  read: () => void;
  /** That was the question; no need to wait for the silence after it. */
  done: () => void;
  /** Clear what was said; the next question starts a new conversation. The old one is among the earlier ones (see talks.ts). */
  forget: () => void;
  /** Goes on with an earlier talk. */
  bringBack: (id: string) => void;
  /** Begins with what somebody said to them. */
  begin: (past: Exchange[]) => void;
  /** How loud it is now, 0 to 1. */
  level: RefObject<number>;
  /** They typed the last time, so they get the field again. */
  byHand: boolean;
  /** A question that is typed but not asked yet: it is still there after a look at something else. */
  draft: { current: string };
}

const TROUBLE: Record<Trouble, string> = {
  refused: 'The microphone is off for this app. Allow it in the browser’s site settings, or type your question.',
  nothing: 'I didn’t hear anything.',
  failed: 'Listening didn’t work just now. Try again, or type your question.',
};

/** Somebody who was stopped in the middle of a sentence. */
const cutOff = (text: string) => (/[\p{L}\p{N},;:]$/u.test(text) ? `${text} …` : text);
const brokenOff = (said: Said[]) => said.map((turn, n) => (n === said.length - 1 ? { ...turn, text: cutOff(turn.text) } : turn));

const LATER = 'No connection. I’ll answer as soon as it is back.';
const BROKEN = 'The answer stopped halfway.';
const EMPTY = 'No answer came.';
// A mark, and not a word with it.
const ONLY_NOTED = 'I’ll keep that in mind.';
const ONLY_FORGOTTEN = 'I’ll forget that.';
const offline = (error: unknown) => error instanceof Offline || globalThis.navigator?.onLine === false;
/** What a browser says when a connection drops is for programmers. */
const troubleWith = (error: unknown) => (offline(error) ? LATER : error instanceof TypeError ? BROKEN : (error as Error).message || EMPTY);

/** A phone that goes dark stops listening and speaking, so its screen stays on while people are talking. */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible') return; // the phone lets go by itself then
      try {
        lock = await navigator.wakeLock.request('screen');
        if (over) await lock.release();
      } catch {
        /* battery saver, or a frame that may not */
      }
    };
    void hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, [on]);
}

// ------------------------------------------------------------------------------- remembering

/** A conversation as it is kept: for a look at a book in between, or a phone that closed the app. */
interface Kept {
  id: string;
  at: number;
  past: Exchange[];
  given?: string;
}

const LIFETIME = 3 * 3600_000; // as long as the server knows what was said
const EVERY = 3000; // ms between two times that a growing answer is kept
const LONGEST = 40;
const BEFORE = 8; // questions a server is told that doesn't know the talk

const NOTHING = { heard: '', said: [], people: undefined, photo: undefined, about: undefined, slip: undefined, trouble: undefined, joined: undefined, doing: undefined, ear: undefined, typed: undefined, whole: undefined };
/** Somebody tapped stop, or asked something else, before there was an answer. */
export const STOPPED = 'Stopped before the answer came.';
const closed = (e: Exchange): Exchange => (e.said.length || e.trouble || e.joined ? e : { ...e, trouble: STOPPED });
const settle = ({ past, heard, said, people, photo, about, slip, trouble }: TalkState, joined?: true): Exchange[] =>
  heard || said.length ? [...past, closed({ heard, said, people, photo, about, trouble, ...(slip && { slip }), ...(joined && { joined }) })] : past;

/** How far a talk has come. */
const reach = (past: Exchange[]) => JSON.stringify([past.length, past.at(-1)?.heard, past.at(-1)?.said.map((s) => s.text)]);

/** The server remembers what one librarian said to them. After a round of the club it has to be told, so that is a new talk to it. */
const talkWith = (id: string, past: Exchange[]) => {
  const rounds = past.filter((e) => e.said.length > 1).length;
  return rounds ? `${id}:${rounds}` : id;
};

/** What they asked last and never got an answer to: they still see it, so they may well mean it. The next question takes it along. */
const openIn = (past: Exchange[]) => past.slice(past.findLastIndex((e) => e.said.length) + 1).slice(-3);
/** The questions that got their answer with a later one. */
export const answeredLater = (all: Exchange[]) => new Set(all.flatMap((e, n) => (e.said.length ? openIn(all.slice(0, n)) : [])));

/** What they said, for the librarian. A slip lay in the book: then what is on it was said first. */
export const heardIn = ({ heard, slip, figure }: Exchange) =>
  heard ||
  (slip ? '(They found a note in this book, in your handwriting, and want to talk about it. This is what you wrote on it:)' : '') ||
  (figure ? '(You stand among the books here as a small paper figure. They walked up to you, and this is what you said to them:)' : '');
/** The slip once more beside the question they write back with, or "why?" is lost on some models. */
const writtenOn = (last?: Exchange) =>
  last?.slip && !last.heard ? `They write back to the slip from this book, so answer about that. On it: ${last.said.map(({ who, text }) => `${personaOf(who).called} wrote "${text}"`).join(', and under it ')}` : '';

function unanswered(open: Exchange[]): string {
  const asked = (all: Exchange[]) => all.map((e) => `"${e.heard}"${e.photo ? ' (with a photo, which is here too)' : ''}`).join(', then ');
  const [both, stopped] = [open.filter((e) => e.joined), open.filter((e) => !e.joined)];
  return [
    stopped.length && `Just before this they asked ${asked(stopped)}, and got no answer to it.`,
    both.length && `While you were still thinking about ${asked(both)}, they added this. Answer both in one go, the first one first, unless this one takes its place.`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Who has come since this was said, or who is left: "Gandalf is here now." */
export function arrived({ people, said }: Exchange, room: Persona[]): string | undefined {
  const spoke = said.map((s) => s.who);
  const were = people ?? (room.some((p) => spoke.includes(p.key)) ? [] : spoke); // a talk of before this was written down
  if (!were.length) return undefined;
  const fresh = room.filter((p) => !were.includes(p.key));
  const all = fresh.length === room.length;
  if (all && room.length > 1) return 'The book club is here now.';
  if (!fresh.length && room.length === were.length) return undefined;
  const names = (fresh.length ? fresh : room).map((p) => (p.key === 'plain' && !fresh.length ? 'the librarian' : p.called));
  return `${fresh.length ? '' : 'Only '}${names.join(', ').replace(/, (?=[^,]*$)/, ' and ')} ${names.length > 1 ? 'are' : 'is'} here now.`;
}

// ----------------------------------------------------------------------------------- talking

type Front = (about?: string) => { about?: string; tells: string };
interface How {
  aloud?: boolean;
  photo?: Blob;
  about?: string;
}

/** A conversation goes on by itself: whoever looks up a book while the answer is written finds it on coming back. */
export class Conversation {
  state: TalkState;
  readonly level = { current: 0 };
  readonly draft = { current: '' };
  /** What they have in front of them at the moment they ask, and what that is about. */
  screen: Front = () => ({ tells: '' });
  /** What the camera sees, if it should go along with the question. */
  see?: () => Promise<Blob | undefined>;
  id = crypto.randomUUID() as string;
  private at = Date.now();
  /** How far this talk had come when it was opened: what came with it isn't theirs of now. */
  private given = '';
  private watched = false;
  private running?: AbortController;
  private hearing?: Hearing;
  /** What was shown with a question, under the address it has on the screen. */
  private readonly photos = new Map<string, Blob>();
  /** Calls off the next try. */
  private waiting?: () => void;
  /** How often this question found no connection. */
  private failed = 0;
  /** An answer is on its way, and hasn't come to its end. */
  private coming = false;
  /** Whoever had it has signed out: nothing of it is kept any more. */
  private over = false;
  byHand = false;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly name?: string,
    /** Told when an answer came while nobody was looking. */
    public came?: (answer: Said[]) => void,
  ) {
    let kept: Kept | undefined;
    try {
      kept = name ? (JSON.parse(keep.get(name) ?? 'null') as Kept | null) ?? undefined : undefined;
    } catch {
      /* written by an older version */
    }
    if (kept && Date.now() - kept.at < LIFETIME) [this.id, this.at] = [kept.id, kept.at];
    else {
      kept = undefined;
      if (name) persona.visit();
    }
    this.state = { ...NOTHING, phase: 'idle', aloud: false, past: (kept?.past ?? []).map(closed) };
    this.given = kept?.given ?? '';
  }

  /** Whether it can be forgotten: nothing was said, or it was long ago. */
  get cold() {
    const { phase, past, heard } = this.state;
    return phase === 'idle' && ((!past.length && !heard) || Date.now() - this.at > LIFETIME);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  now = () => this.state;

  private set(change: Partial<TalkState> | ((s: TalkState) => Partial<TalkState>)) {
    const before = this.state;
    this.state = { ...before, ...(typeof change === 'function' ? change(before) : change) };
    // While it is being written too, now and then: a phone may close the page in the middle of an answer.
    const more = this.coming && this.state.said !== before.said && Date.now() - this.at > EVERY;
    if (this.name && (this.state.phase !== before.phase || this.state.past !== before.past || more)) this.store();
    for (const listener of this.listeners) listener();
  }

  private store() {
    if (this.over) return;
    this.at = Date.now();
    // A photo lives as long as the page does.
    const lasting = (all: Exchange[]) => all.slice(-LONGEST).map(({ photo: _, ...rest }) => rest);
    // Whoever finds it again has to see that this wasn't all of it. In a room, whoever was done may have been the last.
    const { said, people = [] } = this.state;
    const cut = this.coming && said.length > 0 && (people.length < 2 || cutOff(said.at(-1)!.text) !== said.at(-1)!.text);
    const now = cut ? { ...this.state, said: brokenOff(said), trouble: BROKEN } : this.state;
    const kept: Kept = { id: this.id, at: this.at, given: this.given, past: lasting(settle(now)) };
    keep.set(this.name!, kept.past.length ? JSON.stringify(kept) : undefined);
    if (this.state.phase === 'idle') this.file();
  }

  /** Among the last talks, once something was asked in it. */
  private file() {
    const past = settle(this.state);
    if (this.name && reach(past) !== this.given) fileTalk(this.id, past);
  }

  private quiet() {
    this.coming = false;
    this.running?.abort();
    this.hearing?.cancel();
    this.hearing = undefined;
    this.level.current = 0;
    this.waiting?.();
    this.waiting = undefined;
    hush();
  }

  enter() {
    if (this.name) tidings.set(this.name, false);
    this.watched = true;
  }

  /** The screen closes. Nobody listens or speaks any more, but a question that was asked gets its answer. */
  leave() {
    this.watched = false;
    if (!this.name || this.state.phase === 'listening') return this.stop();
    this.mute();
  }

  mute = () => {
    hush();
    this.set({ aloud: false });
  };

  read = () => {
    const { phase, said, aloud } = this.state;
    if ((aloud && phase !== 'idle') || phase === 'listening') return;
    if (phase !== 'idle') return this.set({ aloud: true, typed: true }); // from its beginning, with the next word that comes
    if (!said.length) return;
    this.quiet();
    const mine = (this.running = new AbortController());
    this.set({ phase: 'answering', aloud: true, typed: true, whole: true });
    const all = said.map(({ who, text }) => {
      const reader = new Reader(personaOf(who));
      reader.upTo(text);
      return reader.finish();
    });
    void Promise.all(all).then(() => mine.signal.aborted || this.set({ phase: 'idle' }));
  };

  stop = () => {
    const { phase } = this.state;
    this.quiet();
    if (phase === 'listening') this.back();
    else if (phase !== 'idle')
      this.set((s) => ({
        phase: 'idle',
        doing: undefined,
        said: brokenOff(s.said),
        trouble: s.said.length ? s.trouble : STOPPED,
      }));
  };

  /** That was the question; no need to wait for the silence after it. */
  done = () => {
    if (this.state.phase === 'listening') this.hearing?.stop();
    else this.stop();
  };

  /** Nothing was asked, so the last answer is still the last. */
  private back(ear?: string) {
    this.set((s) => ({ ...NOTHING, ...s.past.at(-1), past: s.past.slice(0, -1), phase: 'idle', ear }));
  }

  ask = (text: string, how: Omit<How, 'about'> = {}) => {
    const { phase } = this.state;
    if (phase === 'answering') this.stop();
    this.failed = 0;
    return this.put(text, how, settle(this.state, phase === 'thinking' || undefined));
  };

  again = (question?: Exchange) => {
    const all = settle(this.state);
    const at = question ? this.state.past.indexOf(question) : -1; // the one of this moment isn't there yet
    const failed = all.at(at);
    if (failed?.heard) void this.put(failed.heard, { aloud: this.state.aloud && !this.state.typed, photo: this.photos.get(failed.photo ?? ''), about: failed.about }, all.filter((e) => e !== failed));
  };

  private async put(text: string, { aloud = false, photo, about: again }: How, past: Exchange[]) {
    this.quiet();
    const mine = (this.running = new AbortController());
    const over = () => mine.signal.aborted;
    const shown = photo && URL.createObjectURL(photo);
    if (shown) this.photos.set(shown, photo);
    const { room } = persona;
    const { about, tells } = this.screen(again);
    this.coming = true;
    this.set({ ...NOTHING, phase: 'thinking', aloud: aloud ? settings.sound : settings.reads, typed: !aloud, past, heard: text, people: room.map((p) => p.key), photo: shown, about });
    const readers: Reader[] = [];
    const named: [turn: number, book: Id][] = [];
    const things: [turn: number, thing: Id][] = [];
    const wanted: [turn: number, book: Named][] = [];
    const loans: [turn: number, loan: Loan][] = [];
    const told: [turn: number, told: Told][] = [];
    const pages: [turn: number, page: Page][] = [];
    let answer = '';
    let marked = 0; // up to where the marks in it were read
    let read: Promise<void> | undefined;
    let whole = false;
    const tell = (more: boolean) => {
      const turns = turnsOf(answer, room, more);
      if (this.state.aloud)
        turns.forEach((turn, n) => {
          const reader = (readers[n] ??= new Reader(personaOf(turn.who)));
          reader.upTo(turn.text);
          if (!more || n < turns.length - 1) read = reader.finish();
        });
      const those = <T>(all: [number, T][], n: number) => all.flatMap(([at, one]) => (at === n ? [one] : []));
      const said = turns.map((turn, n) => ({ ...turn, books: those(named, n), things: those(things, n), wishes: those(wanted, n), ...(loans.length && { loans: those(loans, n) }), ...(pages.length && { pages: those(pages, n) }) }));
      this.set((s) => ({ phase: said.length ? 'answering' : s.phase, doing: undefined, said }));
    };
    const place = () => Math.max(0, turnsOf(answer, room, true).length - 1);
    const meant = (book: Id) => {
      const home = library();
      const said = answer.slice(marked);
      marked = answer.length;
      return home ? bookMeant(home, book, said, `${text}\n${subject(home, about)?.title ?? ''}`) : book;
    };
    const name = (book: Id) => void (named.some(([, one]) => one === book) || named.push([place(), book]));
    try {
      const open = openIn(past);
      const view = photo ?? (await this.see?.());
      const views = [...open.map((e) => this.photos.get(e.photo ?? '')), view].filter((v) => v !== undefined);
      const question = {
        text,
        conversation: talkWith(this.id, past),
        photo: await Promise.all(views.map((v) => shrink(v, 1280))),
        voice: this.state.aloud && !this.state.typed,
        persona: room.map((p) => p.key).join(','),
        screen: [tells, unanswered(open), writtenOn(past.findLast((e) => e.said.length)), takenBack(library(), past.flatMap((e) => e.said))].filter(Boolean).join('\n'),
        clock: new Date().toTimeString().slice(0, 5),
        // For a server that wasn't there, or has been started again since. The book club only knows it from this.
        before: past.length ? JSON.stringify(past.filter((e) => e.said.length).slice(-BEFORE).map((e) => ({ front: this.screen(e.about).tells.split('\n', 1)[0], heard: heardIn(e), said: e.said.map(({ who, to, text: words }) => ({ who, to, text: words })) }))) : undefined,
      };
      const events = room.length < 2 ? asThemselves(api.ask(question, mine.signal), room[0]) : this.inTheClub(question, room, past, about, mine.signal);
      for await (const event of events) {
        if (over()) return;
        if ('text' in event) {
          answer += event.text;
          tell(true);
        } else if ('book' in event) {
          name(meant(event.book));
          tell(true);
        } else if ('loan' in event) {
          const book = meant(event.loan.book);
          name(book);
          if (!loans.some(([, loan]) => loan.book === book)) loans.push([place(), { ...event.loan, book }]);
          tell(true);
        } else if ('mark' in event) {
          const book = meant(event.mark.book);
          name(book);
          told.push([place(), { mark: { ...event.mark, book } }]);
          tell(true);
        } else if ('remember' in event || 'forget' in event) {
          told.push([place(), event]); // an answer that breaks off saves nothing
        } else if ('thing' in event) {
          if (things.some(([, thing]) => thing === event.thing)) continue;
          things.push([place(), event.thing]);
          tell(true);
        } else if ('wish' in event) {
          const there = wanted.find(([, { title }]) => title === event.wish.title);
          if (there) {
            if (event.wish.put || event.wish.off) there[1] = event.wish;
            continue;
          }
          wanted.push([place(), event.wish]);
          tell(true);
        } else if ('found' in event) {
          pages.push(...event.found.pages.map((page): [number, Page] => [place(), page]));
        } else if ('doing' in event) {
          this.set({ doing: event.doing });
        } else if ('error' in event) {
          throw new Error(event.error);
        } else {
          whole = true;
        }
      }
      if (over()) return;
      this.failed = 0;
      if (!whole) throw new Error(BROKEN);
      this.coming = false;
      answer = answer.replace(/\s*:\s*$/, '.'); // the mark that came after it is gone
      if (!answer.trim() && told.length) answer = told.every(([, one]) => 'forget' in one) ? ONLY_FORGOTTEN : ONLY_NOTED;
      const home = library();
      if (home && ![named, things, wanted].some((marks) => marks.length)) turnsOf(answer, room, false).forEach((turn, n) => booksIn(home, turn.text).forEach((book) => named.some(([, one]) => one === book) || named.push([n, book])));
      tell(false);
      if (!this.state.said.length) throw new Error(EMPTY);
      const { put, off } = home ? listed(home, this.state) : { put: [], off: [] };
      put.forEach(putOnList);
      off.forEach(takeOffList);
      if (told.length) {
        const last = this.state.said.length - 1;
        const notes = noteDown(told.map(([turn, one]) => [Math.min(turn, last), one]), (turn) => this.state.said[turn].who);
        this.set((s) => ({ said: s.said.map((turn, n) => (notes[n] ? { ...turn, notes: notes[n] } : turn)) }));
      }
      if (this.name) this.store(); // all of it is there now, also when the page is loaded again while they still speak
      if (home && this.name) leaveInBook(home, settle(this.state));
      if (!this.watched) {
        this.came?.(this.state.said);
        if (this.name) tidings.set(this.name, true);
      }
      this.set({ whole: true });
      await read;
    } catch (error) {
      if (over()) return;
      this.coming = false;
      this.set({ phase: 'idle', doing: undefined, trouble: troubleWith(error) });
      // Nobody has to ask it again: that goes by itself as soon as there is a connection.
      if (offline(error)) this.waiting = whenBack(() => this.again(), this.failed++);
      return;
    }
    if (over()) return;
    // A spoken conversation goes on until somebody says nothing, or taps to stop.
    if (this.state.aloud && settings.sound && !this.byHand && !this.state.typed) this.hear(true);
    else this.set({ phase: 'idle', doing: undefined });
  }

  /** When the club was last asked something, and about which book. */
  private club: { at: number; book?: Book } = { at: 0 };

  /** "Is this one any good?", asked from the bar below: the book they looked at since the last question, or else the one they were on. */
  private pointed(home: Library, past: Exchange[]): Book | undefined {
    if (!past.length) return lastBook(home);
    return this.club.at ? (lastBook(home, this.club.at) ?? this.club.book) : undefined;
  }

  /** They all hear the question, and what the others say to it (club.ts). */
  private inTheClub(question: Parameters<typeof api.ask>[0], room: Persona[], past: Exchange[], about: string | undefined, signal: AbortSignal) {
    const home = library();
    const [named] = home && !about ? booksIn(home, question.text) : [];
    const book = home && (subject(home, about)?.book ?? (named ? home.book(named) : !about && pointsAtBook(question.text) ? this.pointed(home, past) : undefined));
    this.club = { at: Date.now(), book };
    return evening({
      question: question.text,
      room,
      past,
      library: home,
      book,
      screen: question.screen ?? '',
      signal,
      answer: (who, more) => asThemselves(api.ask({ ...question, ...more, conversation: '', persona: who.key }, signal), who),
    });
  }

  listen = (first?: string, asked?: () => void) => {
    this.byHand = false;
    this.hear(false, first, asked);
  };

  /**
   * Somebody would rather type: from now on nobody listens, but an answer that is under way still
   * comes. Gives what was heard of a question so far, to go on with.
   */
  type = (): string => {
    this.byHand = true;
    const { phase, heard, ear } = this.state;
    if (ear) this.set({ ear: undefined });
    if (phase !== 'listening') return '';
    this.stop();
    return heard;
  };

  private hear(again: boolean, first = '', asked?: () => void) {
    const whole = (heard: string) => `${first} ${heard}`.trim();
    this.quiet();
    warmUp();
    this.set((s) => ({ ...NOTHING, phase: 'listening', aloud: true, past: settle(s) }));
    this.hearing = hear({
      words: (heard) => {
        this.level.current = 1;
        this.set({ heard: whole(heard) });
      },
      level: (loud) => void (this.level.current = loud),
      done: (heard, trouble) => {
        this.level.current = 0;
        if (heard) {
          this.set({ heard: '' }); // it comes back as the question
          asked?.();
          return void this.ask(whole(heard), { aloud: true });
        }
        this.back(trouble && !(again && trouble === 'nothing') ? TROUBLE[trouble] : undefined);
      },
    });
  }

  /**
   * Clear what was said; the next question starts a new conversation. The old one is among the earlier
   * ones, and a question that was half typed is still there.
   */
  forget = () => {
    this.quiet();
    this.file();
    this.id = crypto.randomUUID();
    this.given = '';
    this.byHand = false;
    persona.visit();
    if (this.name) tidings.set(this.name, false);
    this.set({ ...NOTHING, phase: 'idle', aloud: false, past: [] });
  };

  /** For good, without a trace. */
  end() {
    this.over = true;
    this.quiet();
    this.draft.current = '';
    this.set({ ...NOTHING, phase: 'idle', aloud: false, past: [] });
  }

  /** A talk that begins with what stood on a slip, or goes on where it stopped, with those who said it. */
  begin = (past: Exchange[], id?: string) => {
    this.forget();
    const { people, said } = past.at(-1)!;
    persona.visit(...(people ?? said.map((s) => s.who)));
    if (id) this.id = id;
    this.given = reach(past);
    this.set({ past });
  };

  bringBack = (id: string) => {
    const earlier = earlierTalk(id);
    if (!earlier) return;
    for (const talk of open.values()) if (talk !== this && talk.id === id) talk.forget(); // it goes on here
    this.begin(earlier.past, id);
  };
}

const open = new Map<string, Conversation>();
onForgetPerson(() => {
  for (const [name, talk] of open) {
    talk.end();
    tidings.set(name, false);
  }
  open.clear();
});

/** Talks with an answer nobody has read yet. */
const tidings = {
  of: new Set<string>(),
  told: new Set<() => void>(),
  set(name: string, waits: boolean) {
    if (this.of.has(name) === waits) return;
    if (waits) this.of.add(name);
    else this.of.delete(name);
    this.told.forEach((tell) => tell());
  },
};
const onTidings = (tell: () => void) => (tidings.told.add(tell), () => void tidings.told.delete(tell));

/** Opens the talk of the app with something that was said before. */
export const beginTalk = (past: Exchange[]) => conversation('talk').begin(past);

/** Whether an answer waits in this talk. */
export const useAnswerWaits = (name: string) => useSyncExternalStore(onTidings, () => tidings.of.has(name));
/** Whether this talk is still going on: they left it with a question open, or with an answer they haven't seen. */
export const goesOn = (name: string) => tidings.of.has(name) || (open.get(name)?.state.phase ?? 'idle') !== 'idle';

export function conversation(name: string | undefined, came?: (answer: Said[]) => void): Conversation {
  if (!name) return new Conversation();
  const there = open.get(name);
  if (there && !(there.cold && keep.get(name))) {
    there.came ??= came; // a slip may have begun it
    return there;
  }
  const fresh = new Conversation(name, came);
  open.set(name, fresh);
  return fresh;
}

/**
 * `screen` tells what they have in front of them at the moment they ask, and what that is about; `see`
 * gives what the camera sees, if it should go along with the question. A talk with a `name` is still
 * there when somebody comes back to it, and goes on without its screen; `came` is then told of an answer.
 */
export function useTalk(screen: Front, { see, name, came }: { see?: () => Promise<Blob | undefined>; name?: string; came?: (answer: Said[]) => void } = {}): Talk {
  const [talk] = useState(() => conversation(name, came));
  [talk.screen, talk.see] = [screen, see];
  const state = useSyncExternalStore(talk.subscribe, talk.now);
  useEffect(() => {
    talk.enter();
    return () => talk.leave();
  }, [talk]);
  useAwake(state.aloud && state.phase !== 'idle');
  const shown = (state.phase === 'listening' && !state.heard && state.past.at(-1)) || state;
  const answer = shown.said.map((s) => s.text).join('\n\n');
  const books = useMemo(() => shown.said.flatMap((s) => s.books), [shown.said]);
  const { id, ask, again, listen, type, stop, mute, read, done, forget, bringBack, begin, level, byHand, draft } = talk;
  return { ...state, id, shown, answer, books, ask, again, listen, type, stop, mute, read, done, forget, bringBack, begin, level, byHand, draft };
}

const WAITS = [
  { after: 15_000, say: 'Still looking for an answer' },
  { after: 45_000, say: 'Still working on it' },
];

/** What they are doing, for whoever waits for the answer; after a while that they are still at it, and after a longer while `long`. */
export function useWait({ phase, doing, heard }: TalkState): { line: string; long: boolean } {
  const [long, setLong] = useState(0);
  const waiting = phase === 'thinking' && heard;
  useEffect(() => {
    if (!waiting) return;
    const timers = WAITS.map(({ after }, n) => setTimeout(() => setLong(n + 1), after));
    return () => {
      timers.forEach(clearTimeout);
      setLong(0);
    };
  }, [waiting]);
  return { line: long ? WAITS[long - 1].say : (doing ?? 'One moment'), long: long === WAITS.length };
}

/** Who is speaking at this moment. */
export function useSpeaker(): string | undefined {
  const [who, setWho] = useState<string>();
  useEffect(() => onSpeaking((_, person) => setWho(person?.key)), []);
  return who;
}

export { canHear };
