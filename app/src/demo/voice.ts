/** Speaking and hearing in the preview, through what claude.ai offers a page. */
import type { Persona } from '../lib/persona';
import { note, troubleOf } from '../lib/diary';
import { keep } from '../lib/keep';
import { PASSAGE } from '../lib/passage';
import { onSpeaking, phone, settings, useEars, useVoice, type Ear, type Hearing, type Trouble, type Voice } from '../lib/voice';
import { use } from './claude';
import { own, tellAbout } from './ownvoice';

interface Speech {
  speak: (text: string, options?: { voice?: string; rate?: number }) => Promise<void>;
  add: (lines: { text: string; voice?: string; rate?: number; language?: string }[]) => Promise<unknown>;
  stop: () => Promise<void>;
}

interface Dictation {
  start: () => Promise<void>;
  stop: () => Promise<void>;
  onPartial: (tell: (heard: { text: string }) => void) => unknown;
  onFinal: (tell: (heard: { text: string }) => void) => unknown;
  onState: (tell: (now: { state: string; reason?: string }) => void) => unknown;
}

const VOICES: Record<string, { voice?: string; rate: number }> = {
  nell: { voice: 'rounded', rate: 1.05 },
  hester: { voice: 'buttery', rate: 0.96 },
  sam: { voice: 'airy', rate: 1.08 },
  plain: { rate: 1.03 },
  // Four voices for a whole cast: neighbours in the book club differ in voice or in pace.
  vimes: { voice: 'rounded', rate: 1.02 },
  gandalf: { voice: 'rounded', rate: 0.86 },
  atticus: { voice: 'buttery', rate: 0.88 },
  poirot: { voice: 'glassy', rate: 0.98 },
  granny: { voice: 'buttery', rate: 1 },
  elizabeth: { voice: 'airy', rate: 1.04 },
  ramotswe: { voice: 'buttery', rate: 0.92 },
  jo: { voice: 'airy', rate: 1.16 },
  becky: { voice: 'glassy', rate: 1.1 },
  nemo: { voice: 'glassy', rate: 0.88 },
};

export async function lendVoice() {
  if (!('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) useEars(null);
  const [speech, dictation] = await Promise.all([use<Speech>('tts'), use<Dictation>('dictation')]);
  // Which of the two this app has, kept with their choices: a report about sound can be understood from that.
  keep.set('offers', [speech && 'voice', dictation && 'ears', 'speechSynthesis' in window && 'phone voice'].filter(Boolean).join(', ') || 'nothing');
  let now = phone;
  if (speech) {
    let gone = false; // it doesn't work for this account: the phone's own voice does
    let enough = false; // stopped with the button claude.ai shows: not another word of this answer
    let round = 0;
    let after = Promise.resolve();
    const byPhone = (text: string, who: Persona) => {
      const mine = round;
      return (after = after.then(() => (mine === round ? phone.say(text, who) : undefined)));
    };
    now = {
      ahead: true,
      say: async (text, who) => {
        if (gone) return byPhone(text, who);
        if (enough) return;
        try {
          await speech.add([{ text: text.slice(0, 1900), language: settings.tongue, ...(VOICES[who.key] ?? VOICES.plain) }]);
        } catch (error) {
          const { code, reason } = error as { code?: string; reason?: string };
          // Whoever has switched reading aloud off for this page doesn't want to hear another voice instead.
          if (code === 'not_granted' || (code === 'stopped' && reason !== 'stopped')) enough = true;
          if (code !== 'stopped') note('refused', { what: 'sound', ...troubleOf(error) });
          if (code !== 'unavailable') return; // the words are on the screen
          gone = true;
          await byPhone(text, who);
        }
      },
      stop: () => {
        round++;
        enough = false;
        void Promise.resolve(speech.stop()).catch(() => undefined);
        phone.stop();
      },
    };
  }
  choose(now);
  // A page here may not open the microphone by itself, so without dictation there is no hearing.
  useEars(dictation ? (ear) => take(dictation, ear) : null);
}

/** The librarians' own voices when they are switched on and ready, and otherwise what there was. */
function choose(before: Voice) {
  const theirs = ownFirst(before);
  const take = () => useVoice(own.ready && settings.tongue === 'en' ? theirs : before);
  let speaking = false;
  // Whoever begins an answer ends it: two kinds of voices never sound at once.
  onSpeaking((now) => {
    if (now && !speaking) take();
    speaking = now;
  });
  own.subscribe(() => void (speaking || take()));
  take();
  setTimeout(() => void own.wake(), 2500); // the page itself goes first
  tellAbout();
}

function ownFirst(before: Voice): Voice {
  let round = 0;
  let after = Promise.resolve();
  return {
    ahead: true,
    passage: PASSAGE,
    async say(text, who) {
      const mine = round;
      if ((await own.say(text, who.key)) || mine !== round) return;
      // They stopped working in the middle of it.
      if (before.ahead) return before.say(text, who);
      return (after = after.then(() => (mine === round ? before.say(text, who) : undefined)));
    },
    stop() {
      round++;
      after = Promise.resolve();
      own.stop();
      before.stop();
    },
  };
}

let current: { words: (heard: string, final: boolean) => void; state: (now: { state: string; reason?: string }) => void } | undefined;
let wired = false;

function take(dictation: Dictation, ear: Ear): Hearing {
  if (!wired) {
    wired = true;
    dictation.onPartial(({ text }) => current?.words(text, false));
    dictation.onFinal(({ text }) => current?.words(text, true));
    dictation.onState((now) => current?.state(now));
  }
  let settled = '';
  let guess = '';
  let begun = false;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  const all = () => `${settled} ${guess}`.replace(/\s+/g, ' ').trim();
  const end = (trouble?: Trouble) => {
    if (current !== mine) return;
    current = undefined;
    clearTimeout(quiet);
    ear.done(all(), all() ? undefined : (trouble ?? 'nothing'));
  };
  const stop = () => {
    clearTimeout(quiet);
    dictation.stop().then(
      () => end(),
      () => end(),
    );
  };
  const mine: typeof current = {
    words(text, final) {
      if (final) [settled, guess] = [`${settled} ${text}`, ''];
      else guess = text;
      ear.words(all(), final);
      // Somebody who has said something and then nothing for a moment is waiting for the answer.
      clearTimeout(quiet);
      quiet = setTimeout(stop, final ? 1100 : 2200);
    },
    state({ state, reason }) {
      if (state === 'listening') listening();
      else if (state === 'idle' && begun && reason !== 'stopped') end();
    },
  };
  // The first time claude.ai asks permission; the time to say something begins after that.
  const listening = () => {
    if (begun || current !== mine) return;
    begun = true;
    quiet = setTimeout(stop, 9000);
  };
  current = mine;
  // It may only start from a tap, so a conversation can't go on by itself: that ends it, without a complaint.
  dictation.start().then(listening, ({ code }: { code?: string }) => end(code === 'not_granted' || code === 'dismissed' ? 'refused' : code === 'no_gesture' || code === 'stopped' ? 'nothing' : 'failed'));
  return {
    stop,
    cancel: () => {
      if (current !== mine) return;
      current = undefined;
      clearTimeout(quiet);
      void Promise.resolve(dictation.stop()).catch(() => undefined);
    },
  };
}
