/**
 * Talking with the phone: hearing a question, and reading an answer aloud while it is still
 * being written. The phone's own voice and hearing are used where they exist, because they
 * answer at once; a server with its own voice (see /api/about) takes over when it has one.
 */
import { api } from '../api';
import { keep } from './keep';
import { persona } from './persona';

// ------------------------------------------------------------------------------ settings

export type Tongue = 'en' | 'af';
const TONGUES: Record<Tongue, string[]> = { en: ['en-ZA', 'en-GB', 'en-AU', 'en-US', 'en'], af: ['af-ZA', 'af', 'nl-NL'] };

export const settings = {
  get sound() {
    return keep.get('sound') !== 'off';
  },
  set sound(on: boolean) {
    keep.set('sound', on ? 'on' : 'off');
    if (!on) hush();
  },
  get tongue(): Tongue {
    return keep.get('tongue') === 'af' ? 'af' : 'en';
  },
  set tongue(tongue: Tongue) {
    keep.set('tongue', tongue);
  },
};

// ------------------------------------------------------------------------------ speaking

/** Says one sentence; resolves when it has been said, or cut off by `stop`. */
export interface Voice {
  say: (text: string) => Promise<void>;
  stop: () => void;
  /** Can take the next sentence while it is still saying this one, so there is no pause between them. */
  ahead?: boolean;
}

export const phone: Voice = {
  say: (text) =>
    new Promise((done) => {
      const synth = window.speechSynthesis;
      if (!synth) return done();
      const words = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      const wanted = TONGUES[settings.tongue];
      const { voice: character } = persona.current;
      const voice = wanted
        .map((l) => voices.filter((v) => v.lang.replace('_', '-').startsWith(l)))
        .filter((found) => found.length)
        .map((found) => found.find((v) => character.like.test(v.name)) ?? found[0])[0];
      if (voice) words.voice = voice;
      words.lang = voice?.lang ?? wanted[0];
      words.rate = character.rate;
      words.pitch = character.pitch;
      // Some phones never report the end; don't wait for ever.
      const limit = setTimeout(done, 1500 + text.length * 110);
      words.onend = words.onerror = () => (clearTimeout(limit), done());
      synth.speak(words);
    }),
  stop: () => window.speechSynthesis?.cancel(),
};

const server: Voice = (() => {
  let playing: HTMLAudioElement | undefined;
  return {
    async say(text) {
      const sound = await api.speak(text);
      const url = URL.createObjectURL(sound);
      await new Promise<void>((done) => {
        playing = new Audio(url);
        playing.onended = playing.onerror = playing.onpause = () => done();
        playing.play().catch(() => done());
      });
      URL.revokeObjectURL(url);
    },
    stop: () => playing?.pause(),
  };
})();

let voice: Voice = phone;
/** Use the server's voice, or one a host page offers. */
export const useVoice = (which: Voice | 'server') => void (voice = which === 'server' ? server : which);

let line: Promise<void> = Promise.resolve();
let turn = 0;
let left = 0;
const watchers = new Set<(speaking: boolean) => void>();
const tell = () => watchers.forEach((w) => w(left > 0));

export function onSpeaking(watcher: (speaking: boolean) => void) {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}

/** Say this after whatever is being said now. */
export function speak(text: string): Promise<void> {
  const words = plain(text);
  if (!settings.sound || !words) return Promise.resolve();
  const mine = turn;
  left++;
  tell();
  const before = line;
  line = (voice.ahead ? Promise.all([before, voice.say(words)]) : before.then(() => (mine === turn ? voice.say(words) : undefined)))
    .catch(() => undefined)
    .then(() => {
      if (mine === turn) left--;
      tell();
    });
  return line;
}

export function hush() {
  turn++;
  left = 0;
  voice.stop();
  tell();
}

/** Reads a text aloud while it grows: every sentence as soon as it is complete. */
export class Reader {
  private rest = '';
  private last: Promise<void> = Promise.resolve();
  add(text: string) {
    this.rest += text;
    for (;;) {
      const end = this.rest.match(/^[\s\S]*?[.!?…:;](?=[\s”"’)]|\n)[”"’)]?|^[^\n]+\n/);
      if (!end || (end[0].length < 12 && this.rest.length < 60)) return;
      this.rest = this.rest.slice(end[0].length);
      this.last = speak(end[0]);
    }
  }
  finish(): Promise<void> {
    if (this.rest.trim()) this.last = speak(this.rest);
    this.rest = '';
    return this.last;
  }
}

/** Markdown and symbols read badly aloud. */
export const plain = (text: string) =>
  text
    .replace(/[*_`#>|]+/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/** Phones only let a page speak after a tap; call this in the tap. */
export function warmUp() {
  window.speechSynthesis?.getVoices();
}

// ------------------------------------------------------------------------------- hearing

export interface Hearing {
  /** Stop listening and use what was heard. */
  stop: () => void;
  /** Forget it. */
  cancel: () => void;
}

export type Trouble = 'refused' | 'nothing' | 'failed';

export interface Ear {
  words: (heard: string, final: boolean) => void;
  done: (heard: string, trouble?: Trouble) => void;
  /** How loud it is, 0 to 1, for the picture. */
  level?: (loud: number) => void;
}

const Recognition = () => window.SpeechRecognition ?? window.webkitSpeechRecognition;
let serverEars = false;
let ownEars: ((ear: Ear) => Hearing) | null | undefined;
export const allowServerEars = () => void (serverEars = true);
/** Let a host page listen, or (`null`) say that nothing can be heard there. */
export const useEars = (listen: ((ear: Ear) => Hearing) | null) => void (ownEars = listen);
export const canHear = () => (ownEars === undefined ? Boolean(Recognition()) || (serverEars && Boolean(navigator.mediaDevices)) : ownEars !== null);

export function listen(ear: Ear): Hearing {
  hush();
  if (ownEars) return ownEars(ear);
  const Speech = Recognition();
  return Speech ? withPhone(new Speech(), ear) : withServer(ear);
}

function withPhone(speech: SpeechRecognition, ear: Ear): Hearing {
  let heard = '';
  let trouble: Trouble | undefined;
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    ear.done(heard.trim(), heard.trim() ? undefined : (trouble ?? 'nothing'));
  };
  speech.lang = TONGUES[settings.tongue][0];
  speech.interimResults = true;
  speech.continuous = false;
  speech.onresult = (e) => {
    heard = Array.from(e.results, (r) => r[0].transcript).join(' ');
    ear.words(heard.trim(), e.results[e.results.length - 1].isFinal);
  };
  speech.onerror = (e) => void (trouble = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'refused' : e.error === 'no-speech' ? 'nothing' : 'failed');
  speech.onend = end;
  try {
    speech.start();
  } catch {
    trouble = 'failed';
    queueMicrotask(end);
  }
  return {
    stop: () => speech.stop(),
    cancel: () => {
      over = true;
      speech.abort();
    },
  };
}

/** Records until it goes quiet, then lets the server write it down. */
function withServer(ear: Ear): Hearing {
  let cancelled = false;
  let stop = () => void (cancelled = true);
  void (async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return ear.done('', 'refused');
    }
    const audio = new AudioContext();
    const meter = audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(meter);
    const recorder = new MediaRecorder(stream);
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.start(250);
    const samples = new Float32Array(meter.fftSize);
    const started = performance.now();
    let spoke = 0;
    const timer = setInterval(() => {
      meter.getFloatTimeDomainData(samples);
      const loud = Math.min(1, Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length) * 9);
      ear.level?.(loud);
      const now = performance.now();
      if (loud > 0.12) spoke = now;
      if ((spoke && now - spoke > 1100) || (!spoke && now - started > 6000) || now - started > 30_000) stop();
    }, 60);
    stop = () => {
      clearInterval(timer);
      if (recorder.state !== 'inactive') recorder.stop();
    };
    if (cancelled) stop();
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      void audio.close();
      if (cancelled) return;
      if (!spoke) return ear.done('', 'nothing');
      try {
        const { text } = await api.hear(new Blob(parts, { type: recorder.mimeType }));
        ear.words(text, true);
        ear.done(text, text ? undefined : 'nothing');
      } catch {
        ear.done('', 'failed');
      }
    };
  })();
  return {
    stop: () => stop(),
    cancel: () => {
      cancelled = true;
      stop();
    },
  };
}
