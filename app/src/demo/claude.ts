/** What a page on claude.ai may ask of the app around it. Every part of it may be missing. */

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

export interface SampleOptions {
  onText?: (update: { text: string; delta: string }) => void;
  signal?: AbortSignal;
  images?: Blob[];
  modelTier?: 'quick' | 'default' | 'complex';
  effort?: 'low' | 'medium' | 'high';
  cache?: boolean;
}

export interface Sample {
  (input: string | Turn[], options?: SampleOptions): Promise<{ text: string; truncated: boolean }>;
  json: <T>(input: string | Turn[], options?: SampleOptions) => Promise<T>;
  limits: () => Promise<{ images?: { maxCount: number }; tools?: { maxCount: number } }>;
}

export async function use<T>(name: string): Promise<T | null> {
  const around = (window as { claude?: { use: (name: string) => Promise<unknown> } }).claude;
  try {
    return ((await around?.use(name)) as T | null | undefined) ?? null;
  } catch {
    return null;
  }
}

const SAID: Record<string, string> = {
  not_granted: 'This preview needs your permission to use Claude. Reload the page and allow it.',
  sampling_disabled: 'Claude is not available for this account.',
  rate_limited: 'Too many questions in a short time. Try again in a minute.',
  session_expired: 'Sign in to claude.ai again, then try once more.',
  images_unavailable: 'Photos can’t be sent from here. Open this preview in Chrome.',
  image_rejected: 'That photo couldn’t be used. Try another one.',
  refused: 'Claude would rather not answer that.',
};

export class Trouble extends Error {
  constructor(code: string) {
    super(SAID[code] ?? 'Claude didn’t answer. Try again in a moment.');
  }
}

export const isStop = (error: unknown) => (error as { code?: string }).code === 'cancelled';

/** Claude, or a clear message why not. */
export async function claude(): Promise<Sample> {
  const sample = await use<Sample>('sample');
  if (!sample) throw new Error('This part needs Claude. Open the preview in a browser where you are signed in to claude.ai.');
  return sample;
}

/** The things in a list Claude was asked for. It may answer with anything at all. */
export function listed(answer: unknown, name: string): Record<string, unknown>[] {
  const list = (answer as Record<string, unknown> | null | undefined)?.[name];
  if (!Array.isArray(list)) throw new Trouble('');
  return list.filter((e) => typeof e === 'object' && e !== null);
}

export const explain = (error: unknown): Error => {
  const code = (error as { code?: string }).code;
  return code ? new Trouble(code) : (error as Error);
};
