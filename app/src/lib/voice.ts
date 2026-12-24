/**
 * Talking with the phone: hearing a question, and reading an answer aloud while it is still
 * being written. The phone's own voice and hearing are used where they exist, because they
 * answer at once. A page that brings its own voice or ears hands them over (demo/voice.ts). A
 * server at home with a voice server beside it speaks in the librarians' own voices.
 */
import { api } from '../api';
import { note } from './diary';
import { keep } from './keep';
import { persona, type Persona } from './persona';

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

/** Says one sentence in somebody's voice; resolves when it has been said, or cut off by `stop`. */
export interface Voice {
  say: (text: string, who: Persona) => Promise<void>;
  stop: () => void;
  /** Can take the next sentence while it is still saying this one, so there is no pause between them. */
  ahead?: boolean;
}

export const phone: Voice = {
  say: (text, { voice: character }) =>
    new Promise((done) => {
      const synth = window.speechSynthesis;
      if (!synth) return done();
      const words = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      const wanted = (settings.tongue === 'en' && character.tongues) || TONGUES[settings.tongue];
      const voice = wanted
        .map((l) => voices.filter((v) => v.lang.replace('_', '-').startsWith(l)))
        .filter((found) => found.length)
        .map((found) => found.find((v) => character.like.test(v.name)) ?? found[0])[0];
      if (voice) words.voice = voice;
      words.lang = voice?.lang ?? wanted[0];
      words.rate = character.rate;
      words.pitch = character.pitch;
      // Some phones never report the end; don't wait for ever.
      const patience = () => setTimeout(done, 2500 + (text.length * 110) / character.rate);
      let limit = patience();
      words.onstart = () => (clearTimeout(limit), (limit = patience()));
      const over = () => (clearTimeout(limit), done());
      words.onend = over;
      words.onerror = ({ error }) => {
        if (error !== 'interrupted' && error !== 'canceled') note('refused', { what: 'sound', why: error });
        over();
      };
      synth.speak(words);
    }),
  stop: () => window.speechSynthesis?.cancel(),
};

/** The voice server at home. While one sentence is heard the next is already being made. */
export function homeVoice(): Voice {
  const PATIENCE = 6000;
  let round = new AbortController(); // ends when all is hushed
  let after: Promise<unknown> = Promise.resolve();
  let playing: HTMLAudioElement | undefined;
  let away = 0; // it didn't answer: until then the phone speaks
  const play = async (sound: Blob) => {
    const url = URL.createObjectURL(sound);
    const heard = await new Promise<boolean>((done) => {
      playing = new Audio(url);
      playing.onended = playing.onpause = () => done(true);
      playing.onerror = () => done(false);
      playing.play().catch(() => done(false));
    });
    playing = undefined;
    URL.revokeObjectURL(url);
    return heard;
  };
  return {
    ahead: true,
    say(text, who) {
      const mine = round;
      const needless = new AbortController(); // the server then goes on with what is still wanted
      mine.signal.addEventListener('abort', () => needless.abort());
      // The voice server speaks no Afrikaans.
      const made = settings.tongue === 'af' || Date.now() < away ? Promise.resolve(undefined) : api.speak(text, who.key, needless.signal).catch(() => undefined);
      const said = after.then(async () => {
        if (mine !== round) return;
        let timer: ReturnType<typeof setTimeout>;
        const sound = await Promise.race([made, new Promise<undefined>((late) => (timer = setTimeout(late, PATIENCE)))]).finally(() => clearTimeout(timer));
        if (mine !== round) return;
        if (sound && (await play(sound))) return;
        if (mine !== round) return;
        if (!sound) {
          needless.abort();
          away = Math.max(away, Date.now() + 60_000);
        }
        await phone.say(text, who);
      });
      after = said;
      return said;
    },
    stop() {
      round.abort();
      round = new AbortController();
      after = Promise.resolve();
      playing?.pause();
      phone.stop();
    },
  };
}

let voice: Voice = phone;
/** Use another voice than the phone's own. */
export const useVoice = (which: Voice) => void (voice = which);
/** Some apps show web pages in a window that has no voice at all. */
export const canSpeak = () => voice !== phone || 'speechSynthesis' in window;

let asked = false;
/** Once signed in: is there a voice server at home? Then that one speaks, and hears where the browser can't. */
export async function askHome() {
  if (asked) return;
  asked = true;
  try {
    const { voice: speaks, hearing } = await api.about();
    if (speaks) useVoice(homeVoice());
    if (hearing) serverEars = true;
  } catch {
    asked = false; // no connection: ask again next time
  }
}

let line: Promise<void> = Promise.resolve();
let turn = 0;
let left = 0;
type Watcher = (speaking: boolean, who?: Persona) => void;
const watchers = new Set<Watcher>();
const tell = (who?: Persona) => watchers.forEach((w) => w(left > 0, left > 0 ? who : undefined));

/** Hears when somebody starts and stops speaking, and who it is. */
export function onSpeaking(watcher: Watcher) {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}

/** Say this after whatever is being said now. */
export function speak(text: string, who: Persona = persona.current): Promise<void> {
  const words = plain(text);
  if (!settings.sound || !words) return Promise.resolve();
  const mine = turn;
  if (!left++) tell(who);
  const before = line.then(() => void (mine === turn && tell(who)));
  line = (voice.ahead ? Promise.all([before, voice.say(words, who)]) : before.then(() => (mine === turn ? voice.say(words, who) : undefined)))
    .catch(() => undefined)
    .then(() => {
      if (mine !== turn) return;
      if (!--left) tell();
    });
  return line;
}

export function hush() {
  turn++;
  left = 0;
  voice.stop();
  recording?.pause();
  recording = undefined;
  tell();
}

let recording: HTMLAudioElement | undefined;

/** What somebody sounds like: recorded beforehand, and otherwise as they will sound on this phone. */
export async function introduce(who: Persona): Promise<void> {
  hush();
  const mine = turn;
  const sound = (recording = new Audio(`${import.meta.env.BASE_URL}people/${who.key}.mp3`));
  left = 1;
  tell(who);
  const played = await new Promise<boolean>((done) => {
    sound.onended = sound.onpause = () => done(true);
    sound.onerror = () => done(false);
    sound.play().catch(() => done(false));
  });
  if (mine !== turn) return;
  left = 0;
  tell();
  if (!played) await speak(who.sample, who);
}

/** Up to the end of a sentence; the dots in "J. R. R. Tolkien" and "Mr. Darcy" are none. */
const SENTENCE = /^[\s\S]*?(?:[!?…:;]|(?<!(?:^|[^\p{L}])(?:\p{Lu}|Mrs?|Ms|Dr|St))\.)(?=[\s”"’)]|\n)[”"’)]?|^[^\n]+\n/u;

/** Reads a text aloud while it grows: every sentence as soon as it is complete. */
export class Reader {
  private rest = '';
  private seen = 0;
  private last: Promise<void> = Promise.resolve();
  constructor(private readonly who: Persona = persona.current) {}
  /** The whole text as it is now; what is new gets read. */
  upTo(text: string) {
    this.add(text.slice(this.seen));
    this.seen = Math.max(this.seen, text.length);
  }
  add(text: string) {
    this.rest += text;
    for (;;) {
      const end = this.rest.match(SENTENCE);
      if (!end || (end[0].length < 12 && this.rest.length < 60)) return;
      this.rest = this.rest.slice(end[0].length);
      this.last = speak(end[0], this.who);
    }
  }
  finish(): Promise<void> {
    if (this.rest.trim()) this.last = speak(this.rest, this.who);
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
/** Let a host page listen, or (`null`) say that nothing can be heard there. */
export const useEars = (listen: ((ear: Ear) => Hearing) | null) => void (ownEars = listen);
export const canHear = () => (ownEars === undefined ? Boolean(Recognition()) || (serverEars && Boolean(navigator.mediaDevices)) : ownEars !== null);

export function listen(ear: Ear): Hearing {
  hush();
  const told: Ear = {
    ...ear,
    done: (heard, trouble) => {
      if (trouble) note('refused', { what: 'microphone', why: { refused: 'not allowed', nothing: 'heard nothing', failed: 'didn’t work' }[trouble] });
      ear.done(heard, trouble);
    },
  };
  if (ownEars) return ownEars(told);
  const Speech = Recognition();
  return Speech ? withPhone(new Speech(), told) : withServer(told);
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
    stop: () => {
      speech.stop();
      setTimeout(end, 1500); // some never say that they stopped
    },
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
