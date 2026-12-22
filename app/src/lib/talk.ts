/** One conversation with the librarian, or with a book club: listen, think, answer aloud, listen again. */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { api, Offline } from '../api';
import type { Id } from '../data/types';
import { keep } from './keep';
import { persona, personaOf } from './persona';
import { shrink } from './photo';
import { turnsOf } from './turns';
import { canHear, hush, listen as hear, onSpeaking, Reader, settings, warmUp, type Hearing, type Trouble } from './voice';

export interface Said {
  who: string;
  text: string;
  /** Books named in it for the first time, in order. */
  books: Id[];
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
  trouble?: string;
}

export interface TalkState extends Exchange {
  phase: 'idle' | 'listening' | 'thinking' | 'answering';
  /** What is being looked up. */
  doing?: string;
  /** Spoken question, spoken answer. */
  aloud: boolean;
  /** What was said before this. */
  past: Exchange[];
}

export interface Talk extends TalkState {
  /** The question that counts: while they think of the next one, that is still the last one. */
  shown: Exchange;
  /** Everything said to it, and the books in it. */
  answer: string;
  books: Id[];
  ask: (text: string, how?: { aloud?: boolean; photo?: Blob }) => Promise<void>;
  /** The last question once more, when its answer went wrong. */
  again: () => void;
  listen: () => void;
  stop: () => void;
  /** Clear what was said; the next question starts a new conversation. */
  forget: () => void;
  /** How loud it is now, 0 to 1. */
  level: RefObject<number>;
}

const TROUBLE: Record<Trouble, string> = {
  refused: 'The microphone is off for this app. Allow it in the browser’s site settings, or type your question.',
  nothing: 'I didn’t hear anything. Tap to try again.',
  failed: 'Listening didn’t work just now. Try again, or type your question.',
};

/** Somebody who was stopped in the middle of a sentence. */
const cutOff = (text: string) => (/[\p{L}\p{N},;:]$/u.test(text) ? `${text} …` : text);

const OFFLINE = 'No connection to the library at home. Search still works.';
const BROKEN = 'The answer broke off halfway.';
/** What a browser says when a connection drops is for programmers. */
const troubleWith = (error: unknown) => (error instanceof Offline ? OFFLINE : error instanceof TypeError ? BROKEN : (error as Error).message);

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

/** A conversation that outlives its screen: a look at a book in between, or a phone that closed the app. */
interface Kept {
  id: string;
  at: number;
  past: Exchange[];
}

const LIFETIME = 3 * 3600_000; // as long as the server knows what was said
const LONGEST = 40;
const here = new Map<string, Kept>();

function remembered(name?: string): Kept {
  const fresh = { id: crypto.randomUUID(), at: Date.now(), past: [] };
  if (!name) return fresh;
  let kept = here.get(name);
  try {
    kept ??= JSON.parse(keep.get(name) ?? 'null') ?? undefined;
  } catch {
    /* written by an older version */
  }
  return kept && Date.now() - kept.at < LIFETIME ? kept : fresh;
}

function remember(name: string, id: string, past: Exchange[]) {
  const kept = { id, at: Date.now(), past: past.slice(-LONGEST) };
  here.set(name, kept);
  // A photo lives as long as the page does.
  keep.set(name, past.length ? JSON.stringify({ ...kept, past: kept.past.map(({ photo: _, ...rest }) => rest) }) : undefined);
}

const NOTHING = { heard: '', said: [], photo: undefined, about: undefined, trouble: undefined, doing: undefined };
const settle = ({ past, heard, said, photo, about, trouble }: TalkState): Exchange[] => (heard || said.length ? [...past, { heard, said, photo, about, trouble }] : past);

// ----------------------------------------------------------------------------------- talking

/**
 * `screen` tells what they have in front of them at the moment they ask, and what that is about; `see`
 * gives what the camera sees, if it should go along with the question. A talk with a `name` is still
 * there when somebody comes back to it.
 */
export function useTalk(screen: (about?: string) => { about?: string; tells: string }, { see, name }: { see?: () => Promise<Blob | undefined>; name?: string } = {}): Talk {
  const [kept] = useState(() => remembered(name));
  const [state, setState] = useState<TalkState>({ ...NOTHING, phase: 'idle', aloud: false, past: kept.past });
  const conversation = useRef(kept.id);
  const running = useRef<AbortController>(undefined);
  const hearing = useRef<Hearing>(undefined);
  const level = useRef(0);
  const look = useRef(see);
  look.current = see;
  const front = useRef(screen);
  front.current = screen;
  const shownPhoto = useRef<Blob>(undefined);
  useAwake(state.aloud && state.phase !== 'idle');

  const latest = useRef(state);
  latest.current = state;
  const store = useCallback(() => void (name && remember(name, conversation.current, settle(latest.current))), [name]);
  useEffect(() => {
    if (state.phase === 'idle') store();
  }, [state, store]);

  const quiet = useCallback(() => {
    running.current?.abort();
    hearing.current?.cancel();
    hearing.current = undefined;
    level.current = 0;
    hush();
  }, []);

  const stop = useCallback(() => {
    quiet();
    setState((s) => ({ ...s, phase: 'idle', doing: undefined, said: s.said.map((turn, n) => (n === s.said.length - 1 ? { ...turn, text: cutOff(turn.text) } : turn)) }));
  }, [quiet]);

  const actions = useMemo(() => {
    const ask = async (text: string, { aloud = false, photo, about: again }: { aloud?: boolean; photo?: Blob; about?: string } = {}, before = settle) => {
      quiet();
      const mine = new AbortController();
      running.current = mine;
      shownPhoto.current = photo;
      const spoken = aloud && settings.sound;
      const { room } = persona;
      const { about, tells } = front.current(again);
      setState((s) => ({ ...NOTHING, phase: 'thinking', aloud: spoken, past: before(s), heard: text, photo: photo && URL.createObjectURL(photo), about }));
      const readers: Reader[] = [];
      const named: [turn: number, book: Id][] = [];
      let answer = '';
      let read: Promise<void> | undefined;
      let whole = false;
      const tell = (more: boolean) => {
        const turns = turnsOf(answer, room, more);
        if (spoken)
          turns.forEach((turn, n) => {
            const reader = (readers[n] ??= new Reader(personaOf(turn.who)));
            reader.upTo(turn.text);
            if (!more || n < turns.length - 1) read = reader.finish();
          });
        const said = turns.map((turn, n) => ({ ...turn, books: named.flatMap(([at, book]) => (at === n ? [book] : [])) }));
        setState((s) => ({ ...s, phase: said.length ? 'answering' : s.phase, doing: undefined, said }));
        return turns.length;
      };
      try {
        const view = photo ?? (await look.current?.());
        const question = {
          text,
          conversation: conversation.current,
          photo: view && (await shrink(view, 1280)),
          voice: spoken,
          persona: room.map((p) => p.key).join(','),
          screen: tells,
          clock: new Date().toTimeString().slice(0, 5),
        };
        for await (const event of api.ask(question, mine.signal)) {
          if (mine.signal.aborted) return;
          if ('text' in event) {
            answer += event.text;
            tell(true);
          } else if ('book' in event) {
            if (named.some(([, book]) => book === event.book)) continue;
            named.push([Math.max(0, turnsOf(answer, room, true).length - 1), event.book]);
            tell(true);
          } else if ('doing' in event) {
            setState((s) => ({ ...s, doing: event.doing }));
          } else if ('error' in event) {
            throw new Error(event.error);
          } else {
            whole = true;
          }
        }
        if (mine.signal.aborted) return;
        if (!whole) throw new Error(BROKEN);
        tell(false);
        await read;
      } catch (error) {
        if (mine.signal.aborted) return;
        return setState((s) => ({ ...s, phase: 'idle', doing: undefined, trouble: troubleWith(error) }));
      }
      if (mine.signal.aborted) return;
      // A spoken conversation goes on until somebody says nothing, or taps to stop.
      if (spoken && settings.sound) listen(true);
      else setState((s) => ({ ...s, phase: 'idle', doing: undefined }));
    };

    const listen = (again = false) => {
      quiet();
      warmUp();
      setState((s) => ({ ...NOTHING, phase: 'listening', aloud: true, past: settle(s) }));
      hearing.current = hear({
        words: (heard) => {
          level.current = 1;
          setState((s) => ({ ...s, heard }));
        },
        level: (loud) => void (level.current = loud),
        done: (heard, trouble) => {
          level.current = 0;
          if (heard) {
            setState((s) => ({ ...s, heard: '' })); // it comes back as the question
            return void ask(heard, { aloud: true });
          }
          const silent = again && trouble === 'nothing';
          // Nothing was asked, so the last answer is still the last.
          setState((s) => ({ ...s, ...NOTHING, ...s.past.at(-1), past: s.past.slice(0, -1), phase: 'idle', ...(trouble && !silent && { trouble: TROUBLE[trouble] }) }));
        },
      });
    };
    const forget = () => {
      quiet();
      conversation.current = crypto.randomUUID();
      setState({ ...NOTHING, phase: 'idle', aloud: false, past: [] });
    };
    const again = () => {
      const all = settle(latest.current);
      const failed = all.at(-1);
      if (failed) void ask(failed.heard, { aloud: latest.current.aloud, photo: shownPhoto.current, about: failed.about }, () => all.slice(0, -1));
    };
    return { ask: ((text, how) => ask(text, how)) as Talk['ask'], again, listen: () => listen(), forget };
  }, [quiet]);

  useEffect(
    () => () => {
      quiet();
      store();
    },
    [quiet, store],
  );
  const shown = (state.phase === 'listening' && !state.heard && state.past.at(-1)) || state;
  const answer = shown.said.map((s) => s.text).join('\n\n');
  const books = useMemo(() => shown.said.flatMap((s) => s.books), [shown.said]);
  return { ...state, shown, answer, books, ...actions, stop, level };
}

/** Who is speaking at this moment. */
export function useSpeaker(): string | undefined {
  const [who, setWho] = useState<string>();
  useEffect(() => onSpeaking((_, person) => setWho(person?.key)), []);
  return who;
}

export { canHear };
