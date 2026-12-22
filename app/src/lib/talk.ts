/** One conversation with the librarian: listen, think, answer aloud, listen again. */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { api, Offline } from '../api';
import type { Id } from '../data/types';
import { persona } from './persona';
import { shrink } from './photo';
import { canHear, hush, listen as hear, Reader, settings, warmUp, type Hearing, type Trouble } from './voice';

export interface TalkState {
  phase: 'idle' | 'listening' | 'thinking' | 'answering';
  /** The question, as it is being understood. */
  heard: string;
  answer: string;
  /** What is being looked up. */
  doing?: string;
  /** Books named in the answer, in order. */
  books: Id[];
  trouble?: string;
}

export interface Talk extends TalkState {
  ask: (text: string, how?: { aloud?: boolean; photo?: Blob }) => Promise<void>;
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

/** `see` gives what the camera sees, if it should go along with the question. */
export function useTalk(see?: () => Promise<Blob | undefined>): Talk {
  const [state, setState] = useState<TalkState>({ phase: 'idle', heard: '', answer: '', books: [] });
  const conversation = useRef(crypto.randomUUID());
  const running = useRef<AbortController>(undefined);
  const hearing = useRef<Hearing>(undefined);
  const level = useRef(0);
  const look = useRef(see);
  look.current = see;

  const quiet = useCallback(() => {
    running.current?.abort();
    hearing.current?.cancel();
    hearing.current = undefined;
    level.current = 0;
    hush();
  }, []);

  const stop = useCallback(() => {
    quiet();
    setState((s) => ({ ...s, phase: 'idle', doing: undefined }));
  }, [quiet]);

  const actions = useMemo(() => {
    const ask: Talk['ask'] = async (text, { aloud = false, photo } = {}) => {
      quiet();
      const mine = new AbortController();
      running.current = mine;
      setState({ phase: 'thinking', heard: text, answer: '', books: [] });
      const reader = aloud && settings.sound ? new Reader() : undefined;
      let said = '';
      try {
        const view = photo ?? (await look.current?.());
        const question = {
          text,
          conversation: conversation.current,
          photo: view && (await shrink(view, 1280)),
          voice: Boolean(reader),
          persona: persona.current.key,
        };
        for await (const event of api.ask(question, mine.signal)) {
          if (mine.signal.aborted) return;
          if ('text' in event) {
            said += event.text;
            reader?.add(event.text);
            setState((s) => ({ ...s, phase: 'answering', answer: said.trimStart(), doing: undefined }));
          } else if ('book' in event) {
            setState((s) => (s.books.includes(event.book) ? s : { ...s, books: [...s.books, event.book] }));
          } else if ('doing' in event) {
            setState((s) => ({ ...s, doing: event.doing }));
          } else if ('error' in event) {
            throw new Error(event.error);
          }
        }
        await reader?.finish();
      } catch (error) {
        if (mine.signal.aborted) return;
        const trouble = error instanceof Offline ? 'No connection to the library at home. Search still works.' : (error as Error).message;
        return setState((s) => ({ ...s, phase: 'idle', doing: undefined, trouble }));
      }
      if (mine.signal.aborted) return;
      // A spoken conversation goes on until somebody says nothing, or taps to stop.
      if (reader) listen(true);
      else setState((s) => ({ ...s, phase: 'idle', doing: undefined }));
    };

    const listen = (again = false) => {
      quiet();
      warmUp();
      setState((s) => ({ ...s, phase: 'listening', heard: '', trouble: undefined, ...(again ? {} : { answer: '', books: [] }) }));
      hearing.current = hear({
        words: (heard) => {
          level.current = 1;
          setState((s) => ({ ...s, heard }));
        },
        level: (loud) => void (level.current = loud),
        done: (heard, trouble) => {
          level.current = 0;
          if (heard) return void ask(heard, { aloud: true });
          const silent = again && trouble === 'nothing';
          setState((s) => ({ ...s, phase: 'idle', trouble: trouble && !silent ? TROUBLE[trouble] : undefined }));
        },
      });
    };
    const forget = () => {
      conversation.current = crypto.randomUUID();
      setState({ phase: 'idle', heard: '', answer: '', books: [] });
    };
    return { ask, listen: () => listen(), forget };
  }, [quiet]);

  useEffect(() => quiet, [quiet]);
  return { ...state, ...actions, stop, level };
}

export { canHear };
