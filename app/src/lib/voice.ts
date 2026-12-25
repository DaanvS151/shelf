/**
 * Talking with the phone: hearing a question, and reading an answer aloud while it is still
 * being written. The phone's own voice and hearing are used where they exist, because they
 * answer at once. A page that brings its own voice or ears hands them over (demo/voice.ts). A
 * server at home with a voice server beside it speaks in the librarians' own voices.
 */
import { api } from '../api';
import { note } from './diary';
import { canFollow, Incoming } from './incoming';
import { keep } from './keep';
import { PASSAGE } from './passage';
import { persona, type Persona } from './persona';

// ------------------------------------------------------------------------------ settings

export type Tongue = 'en' | 'af';
const TONGUES: Record<Tongue, string[]> = { en: ['en-ZA', 'en-GB', 'en-AU', 'en-US', 'en'], af: ['af-ZA', 'af', 'nl-NL'] };

const soundTold = new Set<() => void>();
/** Hears when one of the choices about sound changes. */
export const onSound = (tell: () => void) => (soundTold.add(tell), () => void soundTold.delete(tell));

export const settings = {
  get sound() {
    return keep.get('sound') !== 'off';
  },
  set sound(on: boolean) {
    keep.set('sound', on ? 'on' : 'off');
    if (!on) hush();
    soundTold.forEach((tell) => tell());
  },
  /** Answers to what was typed are read aloud too. Without this only a spoken question gets a spoken answer. */
  get reads() {
    return settings.sound && keep.get('reads') === 'on';
  },
  set reads(on: boolean) {
    keep.set('reads', on ? 'on' : undefined);
    if (on) settings.sound = true;
    else hush();
    soundTold.forEach((tell) => tell());
  },
  get tongue(): Tongue {
    return keep.get('tongue') === 'af' ? 'af' : 'en';
  },
  set tongue(tongue: Tongue) {
    keep.set('tongue', tongue);
  },
};

// ------------------------------------------------------------------------------ speaking

/** Says something in somebody's voice; resolves when it has been said, or cut off by `stop`. */
export interface Voice {
  say: (text: string, who: Persona) => Promise<void>;
  stop: () => void;
  /** Can take the next sentence while it is still saying this one, so there is no pause between them. */
  ahead?: boolean;
  /** Would rather have a few sentences together, up to so many characters: then its pace follows the meaning. */
  readonly passage?: number;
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

/** The voice server at home. What it makes is heard while it is being made, and what comes next is asked for meanwhile. */
export function homeVoice(): Voice {
  const PATIENCE = 6000;
  let round = new AbortController(); // ends when all is hushed
  let after: Promise<unknown> = Promise.resolve();
  let begun: Promise<unknown> = Promise.resolve(); // the server has started on what was asked last
  let playing: HTMLAudioElement | undefined;
  let away = 0; // it didn't answer: until then the phone speaks
  const speaks = () => settings.tongue === 'en' && Date.now() >= away; // it has no Afrikaans
  const play = async (sound: Incoming) => {
    const url = sound.address();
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
    get passage() {
      return speaks() && canFollow() ? PASSAGE : undefined;
    },
    say(text, who) {
      const mine = round;
      const needless = new AbortController(); // the server then goes on with what is still wanted
      mine.signal.addEventListener('abort', () => needless.abort());
      // Asked in turn, or a short answer might overtake the one before it.
      const ask = () => (speaks() && !needless.signal.aborted ? api.speak(text, who.key, needless.signal) : Promise.reject(new Error('not now')));
      const sound = speaks() ? new Incoming(begun.then(ask)) : undefined;
      if (sound) begun = sound.ready;
      const said = after.then(async () => {
        if (mine !== round) return;
        let timer: ReturnType<typeof setTimeout>;
        const ready = sound && (await Promise.race([sound.ready, new Promise<false>((late) => (timer = setTimeout(() => late(false), PATIENCE)))]).finally(() => clearTimeout(timer)));
        if (mine !== round) return;
        if (ready && (await play(sound))) return;
        if (mine !== round) return;
        if (!ready) {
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
  if (!settings.sound || !/[\p{L}\p{N}]/u.test(words)) return Promise.resolve(); // an emoji by itself has no sound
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

const ENOUGH = 0.6; // of a passage: waiting for one more sentence takes longer than it is worth

/** Reads a text aloud while it grows: every sentence as soon as it is complete, or a few together for a voice that likes that. */
export class Reader {
  private rest = '';
  private together = '';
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
      this.say(end[0]);
    }
  }
  finish(): Promise<void> {
    if (this.rest.trim()) this.say(this.rest);
    this.rest = '';
    this.flush();
    return this.last;
  }
  private say(sentence: string) {
    const most = voice.passage ?? 0;
    if (this.together.length + sentence.length > most) this.flush();
    this.together += sentence;
    if (this.together.length >= most * ENOUGH) this.flush();
  }
  private flush() {
    // A line of a list has no full stop, and next to the others it needs one.
    const said = voice.passage ? this.together.replace(/(?<=[\p{L}\p{N}])\s*\n/gu, '.\n') : this.together;
    if (said.trim()) this.last = speak(said, this.who);
    this.together = '';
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
