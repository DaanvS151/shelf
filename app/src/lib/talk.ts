/** One conversation with the librarian, or with a book club: listen, think, answer aloud, listen again. */
import { useEffect, useMemo, useState, useSyncExternalStore, type RefObject } from 'react';
import { api, Offline, type Named } from '../api';
import { library } from '../data/store';
import type { Id } from '../data/types';
import { whenBack } from './again';
import { cueFor } from './cue';
import { keep } from './keep';
import { listed, putOnList, takeOffList } from './listing';
import { persona, personaOf } from './persona';
import { shrink } from './photo';
import { leaveInBook } from './slips';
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
}

/** A question and everything that was said to it. */
export interface Exchange {
  /** The question, as it is being understood. */
  heard: string;
  /** What they showed with it. */
  photo?: string;
  /** What was in front of them when they asked (see subject.ts). */
  about?: string;
  /** Who would answer whom, and how (see cue.ts). */
  cue?: string;
  said: Said[];
  trouble?: string;
  /** Nothing was asked: they pulled a slip of paper with these words out of the book. */
  slip?: true;
  /** Another question came before there was an answer to this one; the answer to that is for both. */
  joined?: true;
}

export interface TalkState extends Exchange {
  phase: 'idle' | 'listening' | 'thinking' | 'answering';
  /** What is being looked up. */
  doing?: string;
  /** Spoken question, spoken answer. */
  aloud: boolean;
  /** What was said before this. */
  past: Exchange[];
  /** The talk before this one. It can come back until something is asked. */
  before?: Earlier;
}

/** A talk that made way for a new one. */
interface Earlier {
  id: string;
  past: Exchange[];
}

export interface Talk extends TalkState {
  /** The question that counts: while they think of the next one, that is still the last one. */
  shown: Exchange;
  /** Everything said to it, and the books in it. */
  answer: string;
  books: Id[];
  ask: (text: string, how?: { aloud?: boolean; photo?: Blob }) => Promise<void>;
  /** A question that got no answer once more: this one, or else the last. */
  again: (question?: Exchange) => void;
  listen: () => void;
  type: () => string;
  stop: () => void;
  /** That was the question; no need to wait for the silence after it. */
  done: () => void;
  /** Clear what was said; the next question starts a new conversation. Until then the old one can come back. */
  forget: () => void;
  bringBack: () => void;
  /** How loud it is now, 0 to 1. */
  level: RefObject<number>;
  /** A question that is typed but not asked yet: it is still there after a look at something else. */
  draft: { current: string };
}

const TROUBLE: Record<Trouble, string> = {
  refused: 'The microphone is off for this app. Allow it in the browser’s site settings, or type your question.',
  nothing: 'I didn’t hear anything. Tap to try again.',
  failed: 'Listening didn’t work just now. Try again, or type your question.',
};

/** Somebody who was stopped in the middle of a sentence. */
const cutOff = (text: string) => (/[\p{L}\p{N},;:]$/u.test(text) ? `${text} …` : text);

const LATER = 'No connection. I’ll answer as soon as it is back.';
const BROKEN = 'The answer broke off halfway.';
const EMPTY = 'No answer came.';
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
  before?: Earlier;
}

const LIFETIME = 3 * 3600_000; // as long as the server knows what was said
const LONGEST = 40;
const BEFORE = 8; // questions a server is told that doesn't know the talk

const NOTHING = { heard: '', said: [], photo: undefined, about: undefined, cue: undefined, slip: undefined, trouble: undefined, joined: undefined, doing: undefined };
/** Somebody tapped stop, or asked something else, before there was an answer. */
export const STOPPED = 'Stopped before the answer came.';
const closed = (e: Exchange): Exchange => (e.said.length || e.trouble || e.joined ? e : { ...e, trouble: STOPPED });
const settle = ({ past, heard, said, photo, about, cue, slip, trouble }: TalkState, joined?: true): Exchange[] =>
  heard || said.length ? [...past, closed({ heard, said, photo, about, cue, trouble, ...(slip && { slip }), ...(joined && { joined }) })] : past;

/** What they asked last and never got an answer to: they still see it, so they may well mean it. The next question takes it along. */
const openIn = (past: Exchange[]) => past.slice(past.findLastIndex((e) => e.said.length) + 1).slice(-3);
/** The questions that got their answer with a later one. */
export const answeredLater = (all: Exchange[]) => new Set(all.flatMap((e, n) => (e.said.length ? openIn(all.slice(0, n)) : [])));

/** What they said, for the librarian. A slip lay in the book: then what is on it was said first. */
export const heardIn = ({ heard, slip }: Exchange) => heard || (slip ? '(They found a slip of paper in this book, in your handwriting, and want to talk about it. This is what you wrote on it:)' : '');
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
  private id = crypto.randomUUID() as string;
  private at = Date.now();
  private watched = false;
  private running?: AbortController;
  private hearing?: Hearing;
  /** What was shown with a question, under the address it has on the screen. */
  private readonly photos = new Map<string, Blob>();
  /** Calls off the next try. */
  private waiting?: () => void;
  /** How often this question found no connection. */
  private failed = 0;
  private byHand = false;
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
    this.state = { ...NOTHING, phase: 'idle', aloud: false, past: (kept?.past ?? []).map(closed), before: kept?.before };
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
    if (this.name && (this.state.phase !== before.phase || this.state.past !== before.past)) this.store();
    for (const listener of this.listeners) listener();
  }

  private store() {
    this.at = Date.now();
    // A photo lives as long as the page does.
    const lasting = (all: Exchange[]) => all.slice(-LONGEST).map(({ photo: _, ...rest }) => rest);
    const { before } = this.state;
    const kept: Kept = { id: this.id, at: this.at, past: lasting(settle(this.state)), before: before && { id: before.id, past: lasting(before.past) } };
    keep.set(this.name!, kept.past.length || before ? JSON.stringify(kept) : undefined);
  }

  private quiet() {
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
    hush();
    this.set({ aloud: false });
  }

  stop = () => {
    const { phase } = this.state;
    this.quiet();
    if (phase === 'listening') this.back();
    else if (phase !== 'idle')
      this.set((s) => ({
        phase: 'idle',
        doing: undefined,
        said: s.said.map((turn, n) => (n === s.said.length - 1 ? { ...turn, text: cutOff(turn.text) } : turn)),
        trouble: s.said.length ? s.trouble : STOPPED,
      }));
  };

  /** That was the question; no need to wait for the silence after it. */
  done = () => {
    if (this.state.phase === 'listening' && this.state.heard) this.hearing?.stop();
    else this.stop();
  };

  /** Nothing was asked, so the last answer is still the last. */
  private back(trouble?: string) {
    this.set((s) => ({ ...NOTHING, ...s.past.at(-1), past: s.past.slice(0, -1), phase: 'idle', ...(trouble && { trouble }) }));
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
    if (failed?.heard) void this.put(failed.heard, { aloud: this.state.aloud, photo: this.photos.get(failed.photo ?? ''), about: failed.about }, all.filter((e) => e !== failed));
  };

  private async put(text: string, { aloud = false, photo, about: again }: How, past: Exchange[]) {
    this.quiet();
    const mine = (this.running = new AbortController());
    const over = () => mine.signal.aborted;
    const shown = photo && URL.createObjectURL(photo);
    if (shown) this.photos.set(shown, photo);
    const { room } = persona;
    const { about, tells } = this.screen(again);
    const cue = cueFor(text, room, past, about && tells.split('\n', 1)[0]) || undefined;
    this.set({ ...NOTHING, phase: 'thinking', aloud: aloud && settings.sound, past, heard: text, photo: shown, about, cue, before: undefined });
    const readers: Reader[] = [];
    const named: [turn: number, book: Id][] = [];
    const things: [turn: number, thing: Id][] = [];
    const wanted: [turn: number, book: Named][] = [];
    let answer = '';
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
      const said = turns.map((turn, n) => ({ ...turn, books: those(named, n), things: those(things, n), wishes: those(wanted, n) }));
      this.set((s) => ({ phase: said.length ? 'answering' : s.phase, doing: undefined, said }));
    };
    try {
      const open = openIn(past);
      const view = photo ?? (await this.see?.());
      const views = [...open.map((e) => this.photos.get(e.photo ?? '')), view].filter((v) => v !== undefined);
      const question = {
        text,
        conversation: this.id,
        photo: await Promise.all(views.map((v) => shrink(v, 1280))),
        voice: this.state.aloud,
        persona: room.map((p) => p.key).join(','),
        screen: [tells, unanswered(open), writtenOn(past.findLast((e) => e.said.length))].filter(Boolean).join('\n'),
        clock: new Date().toTimeString().slice(0, 5),
        cue,
        // For a server that wasn't there, or has been started again since.
        before: past.length ? JSON.stringify(past.filter((e) => e.said.length).slice(-BEFORE).map((e) => ({ front: this.screen(e.about).tells.split('\n', 1)[0], heard: heardIn(e), said: e.said.map(({ who, to, text: words }) => ({ who, to, text: words })) }))) : undefined,
      };
      for await (const event of api.ask(question, mine.signal)) {
        if (over()) return;
        if ('text' in event) {
          answer += event.text;
          tell(true);
        } else if ('book' in event) {
          if (named.some(([, book]) => book === event.book)) continue;
          named.push([Math.max(0, turnsOf(answer, room, true).length - 1), event.book]);
          tell(true);
        } else if ('thing' in event) {
          if (things.some(([, thing]) => thing === event.thing)) continue;
          things.push([Math.max(0, turnsOf(answer, room, true).length - 1), event.thing]);
          tell(true);
        } else if ('wish' in event) {
          const there = wanted.find(([, { title }]) => title === event.wish.title);
          if (there) {
            if (event.wish.put || event.wish.off) there[1] = event.wish;
            continue;
          }
          wanted.push([Math.max(0, turnsOf(answer, room, true).length - 1), event.wish]);
          tell(true);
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
      tell(false);
      if (!this.state.said.length) throw new Error(EMPTY);
      const home = library();
      const { put, off } = home ? listed(home, this.state) : { put: [], off: [] };
      put.forEach(putOnList);
      off.forEach(takeOffList);
      if (home && this.name) leaveInBook(home, settle(this.state));
      if (!this.watched) {
        this.came?.(this.state.said);
        if (this.name) tidings.set(this.name, true);
      }
      await read;
    } catch (error) {
      if (over()) return;
      this.set({ phase: 'idle', doing: undefined, trouble: troubleWith(error) });
      // Nobody has to ask it again: that goes by itself as soon as there is a connection.
      if (offline(error)) this.waiting = whenBack(() => this.again(), this.failed++);
      return;
    }
    if (over()) return;
    // A spoken conversation goes on until somebody says nothing, or taps to stop.
    if (this.state.aloud && settings.sound && !this.byHand) this.hear(true);
    else this.set({ phase: 'idle', doing: undefined });
  }

  listen = () => {
    this.byHand = false;
    this.hear(false);
  };

  /**
   * Somebody would rather type: from now on nobody listens, but an answer that is under way still
   * comes. Gives what was heard of a question so far, to go on with.
   */
  type = (): string => {
    this.byHand = true;
    const { phase, heard, trouble } = this.state;
    if (phase === 'idle' && Object.values(TROUBLE).includes(trouble ?? '')) this.set({ trouble: undefined }); // that was about the microphone
    if (phase !== 'listening') return '';
    this.stop();
    return heard;
  };

  private hear(again: boolean) {
    this.quiet();
    warmUp();
    this.set((s) => ({ ...NOTHING, phase: 'listening', aloud: true, past: settle(s) }));
    this.hearing = hear({
      words: (heard) => {
        this.level.current = 1;
        this.set({ heard });
      },
      level: (loud) => void (this.level.current = loud),
      done: (heard, trouble) => {
        this.level.current = 0;
        if (heard) {
          this.set({ heard: '' }); // it comes back as the question
          return void this.ask(heard, { aloud: true });
        }
        this.back(trouble && !(again && trouble === 'nothing') ? TROUBLE[trouble] : undefined);
      },
    });
  }

  /** Clear what was said; the next question starts a new conversation. Until then the old one can come back. */
  forget = () => {
    this.quiet();
    const past = settle(this.state);
    const before = past.length ? { id: this.id, past } : this.state.before;
    this.id = crypto.randomUUID();
    this.draft.current = '';
    persona.visit();
    this.set({ ...NOTHING, phase: 'idle', aloud: false, past: [], before });
  };

  /** A talk that begins with what stood on a slip, or goes on where it stopped, with those who said it. */
  begin = (past: Exchange[]) => {
    this.forget();
    persona.visit(...past.at(-1)!.said.map((s) => s.who));
    this.set({ past });
  };

  bringBack = () => {
    const { before } = this.state;
    if (!before) return;
    this.quiet();
    persona.visit();
    this.id = before.id;
    this.set({ ...NOTHING, phase: 'idle', past: before.past, before: undefined });
  };
}

const open = new Map<string, Conversation>();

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

function conversation(name: string | undefined, came?: (answer: Said[]) => void): Conversation {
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
  const { ask, again, listen, type, stop, done, forget, bringBack, level, draft } = talk;
  return { ...state, shown, answer, books, ask, again, listen, type, stop, done, forget, bringBack, level, draft };
}

const WAITS = [
  { after: 15_000, say: 'Still looking' },
  { after: 45_000, say: 'Still at it' },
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
