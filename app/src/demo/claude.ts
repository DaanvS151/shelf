/** What a page on claude.ai may ask of the app around it. Every part of it may be missing. */
import { clock, heardOf, note, troubleOf } from '../lib/diary';

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

export interface SampleOptions {
  onText?: (update: { text: string; delta: string }) => void;
  signal?: AbortSignal;
  images?: Blob[];
  modelTier?: 'quick' | 'default' | 'complex';
  /** One by name; `modelTier` counts where it can't be had. */
  model?: string;
  effort?: 'low' | 'medium' | 'high';
  cache?: boolean;
  /** Claude may look on the web. Not together with tools: a tool can ask for it (librarian.ts). What it looks for leaves the house, so nothing private goes in. */
  webSearch?: boolean;
}

export interface Sample {
  (input: string | Turn[], options?: SampleOptions): Promise<{ text: string; truncated: boolean; /** With `webSearch`: the pages it used, and none when it didn't search. */ sources?: { url: string; title?: string }[] }>;
  json: <T>(input: string | Turn[], options?: SampleOptions) => Promise<T>;
  limits: () => Promise<{ images?: { maxCount: number }; tools?: { maxCount: number }; webSearch?: unknown }>;
}

export async function use<T>(name: string): Promise<T | null> {
  const around = (window as { claude?: { use: (name: string) => Promise<unknown> } }).claude;
  try {
    return ((await around?.use(name)) as T | null | undefined) ?? null;
  } catch {
    return null;
  }
}

/** The things in a list as far as it has been written: `{"items":[{…},{…},{…` has two. */
export function written(text: string): Record<string, unknown>[] {
  const all: Record<string, unknown>[] = [];
  let [depth, start, quoted] = [0, 0, false];
  for (let n = text.indexOf('[') + 1; n < text.length; n++) {
    const c = text[n];
    if (quoted) {
      if (c === '\\') n++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{' && !depth++) start = n;
    else if (c === '}' && depth && !--depth) {
      try {
        all.push(JSON.parse(text.slice(start, n + 1)) as Record<string, unknown>);
      } catch {
        /* one that can't be understood doesn't spoil the others */
      }
    } else if (c === ']' && !depth) break;
  }
  return all;
}

const SAID: Record<string, string> = {
  usage_limit: 'You have reached the limit of your Claude account for now. Try again later.',
  not_granted: 'I need your permission to use Claude. Close this page and open it again, then tap Allow.',
  sampling_disabled: 'Claude is not available for this account.',
  rate_limited: 'Too many questions in a short time. Try again in a minute.',
  session_expired: 'Sign in to claude.ai again, then try once more.',
  images_unavailable: 'Photos can’t be sent from here. Open this preview in Chrome.',
  image_rejected: 'That photo couldn’t be used. Try another one.',
  refused: 'Claude won’t answer that question. Try asking something else.',
  offline: 'No connection. Try again when you are online.',
  prompt_too_large: 'That was too much at once. Start a new conversation and ask again.',
  empty_completion: 'Claude had no answer to that. Ask it in other words.',
  garbled: 'Claude’s answer couldn’t be read. Try again.',
  ours: 'Something went wrong in this app, not with Claude. Reload the page and try again.',
  nobody: 'This part needs Claude. Open the preview in a browser where you are signed in to claude.ai.',
};

export class Trouble extends Error {
  constructor(readonly kind: string) {
    super(SAID[kind] ?? 'Claude didn’t answer. Try again in a moment.');
    heardOf(this);
  }
}

export const isStop = (error: unknown) => (error as { code?: string }).code === 'cancelled';

/** It comes from the app around this page: it has a code of its own. */
export const isClaudes = (error: unknown) => typeof (error as { code?: unknown } | undefined)?.code === 'string';

const PAUSE = 900; // ms, for a connection to come back

/**
 * A connection that broke, not an answer nobody wanted to give. A phone breaks it itself, when
 * somebody looks at another app or goes back while an answer is under way.
 */
const broke = (error: unknown) => {
  const { code, reason } = (error ?? {}) as { code?: unknown; reason?: string };
  return code ? (reason ?? code) === 'upstream_error' : error instanceof TypeError;
};

/** Asks once more when the connection broke before a word of the answer came. */
function patient<T>(ask: (input: string | Turn[], options?: SampleOptions) => Promise<T>) {
  return async (input: string | Turn[], options: SampleOptions = {}): Promise<T> => {
    let heard = false;
    const { onText, signal } = options;
    const first = onText ? { ...options, onText: (update: Parameters<typeof onText>[0]) => ((heard = true), onText(update)) } : options;
    try {
      return await ask(input, first);
    } catch (error) {
      if (heard || !broke(error) || signal?.aborted) throw error;
      await new Promise((next) => setTimeout(next, PAUSE));
      if (signal?.aborted || globalThis.navigator?.onLine === false) throw error;
      return ask(input, options);
    }
  };
}

/** Seconds before an answer is slow: until its first word, or the whole of one that isn't heard as it is written. */
const SLOW = 25;

/** Writes down which answers didn't come, or late (lib/diary.ts). Not what was asked or said. */
function timed<T>(ask: (input: string | Turn[], options?: SampleOptions) => Promise<T>) {
  return async (input: string | Turn[], options?: SampleOptions): Promise<T> => {
    const took = clock();
    const what = `Claude${options?.images?.length ? ', with a photo' : ''}${options?.webSearch ? ', with the web' : ''}`;
    let first: number | undefined;
    const { onText } = options ?? {};
    const heard = onText && ((update: Parameters<typeof onText>[0]) => ((first ??= took()), onText(update)));
    try {
      const answer = await ask(input, heard ? { ...options, onText: heard } : options);
      const seconds = first ?? took();
      if (seconds > SLOW) note('answer', { what, why: 'slow', seconds });
      return answer;
    } catch (error) {
      const trouble = options?.signal?.aborted ? undefined : troubleOf(error);
      if (trouble) note('answer', { what, ...trouble, seconds: took() });
      throw heardOf(error);
    }
  };
}
const listening = (sample: Sample): Sample =>
  Object.assign(timed((input, options) => sample(input, options)), { json: timed((input, options) => sample.json(input, options)) as Sample['json'], limits: sample.limits?.bind(sample) });

/** Claude, or a clear message why not. `plain` is for whoever has its own way to try again. */
export async function claude(plain = false): Promise<Sample> {
  const found = await use<Sample>('sample');
  if (!found) {
    note('answer', { what: 'Claude', why: 'nobody there' });
    throw new Trouble('nobody');
  }
  const sample = listening(found);
  if (plain) return sample;
  return Object.assign(patient((input, options) => sample(input, options)), {
    json: patient((input, options) => sample.json(input, options)) as Sample['json'],
    limits: sample.limits,
  });
}

/** Gives up on an answer that doesn't come, also when nobody hears that it isn't wanted any more. */
export async function inTime<T>(seconds: number, ask: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal | null): Promise<T> {
  const late = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<never>((_, no) => {
    timer = setTimeout(() => {
      note('answer', { what: 'Claude', why: 'too late', seconds });
      no(new Trouble(''));
      late.abort();
    }, seconds * 1000);
  });
  try {
    return await Promise.race([ask(signal ? AbortSignal.any([signal, late.signal]) : late.signal), waited]);
  } finally {
    clearTimeout(timer);
  }
}

/** Whether Claude can look on the web from here. */
export const canSearch = async (sample: Sample) => Boolean((await sample.limits?.().catch(() => undefined))?.webSearch);

/** The things in a list Claude was asked for. It may answer with anything at all. */
export function listed(answer: unknown, name: string): Record<string, unknown>[] {
  const list = (answer as Record<string, unknown> | null | undefined)?.[name];
  if (!Array.isArray(list)) {
    note('answer', { what: 'Claude', why: 'garbled' });
    throw new Trouble('garbled');
  }
  return list.filter((e) => typeof e === 'object' && e !== null);
}

/** What went wrong in words for people. What a browser or the app around this page says is for programmers. */
export const explain = (error: unknown): Error => {
  if (error instanceof Trouble) return error;
  const { code, reason, message } = (error ?? {}) as { code?: unknown; reason?: string; message?: string };
  if (globalThis.navigator?.onLine === false) return new Trouble('offline');
  if (typeof code === 'string' && code) return new Trouble(reason ?? code);
  if (error instanceof SyntaxError) return new Trouble('garbled'); // it wasn't the JSON that was asked for
  const ours = error instanceof Error && !(error instanceof TypeError) && !(error instanceof DOMException) && message;
  if (ours) return error;
  console.warn(error); // for whoever has to find out why
  // A slip in our own code must not look like Claude being silent. A browser says "fetch" or "network" when a connection broke.
  return new Trouble(error instanceof TypeError && !/fetch|network|load/i.test(error.message) ? 'ours' : '');
};
