/** Speaking and hearing in the preview, through what claude.ai offers a page. */
import { phone, useEars, useVoice, type Ear, type Hearing } from '../lib/voice';
import { use } from './claude';

interface Speech {
  speak: (text: string, options?: { voice?: string; rate?: number }) => Promise<void>;
  add: (lines: { text: string; voice?: string; rate?: number }[]) => Promise<void>;
  stop: () => void;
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
  theo: { voice: 'glassy', rate: 1.05 },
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
};

export async function lendVoice() {
  if (!('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) useEars(null);
  const [speech, dictation] = await Promise.all([use<Speech>('tts'), use<Dictation>('dictation')]);
  if (speech) {
    let refused = false;
    useVoice({
      ahead: true,
      say: async (text, who) => {
        if (refused) return phone.say(text, who);
        try {
          await speech.add([{ text: text.slice(0, 1900), ...(VOICES[who.key] ?? VOICES.plain) }]);
        } catch (error) {
          const { code } = error as { code?: string };
          if (code !== 'not_granted' && code !== 'unavailable') return; // stopped, or too busy: the words are on the screen
          refused = true;
          await phone.say(text, who);
        }
      },
      stop: () => {
        speech.stop();
        phone.stop();
      },
    });
  }
  // A page here may not open the microphone by itself, so without dictation there is no hearing.
  useEars(dictation ? (ear) => take(dictation, ear) : null);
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
  const end = (trouble?: 'refused' | 'failed') => {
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
      if (state === 'listening') begun = true;
      else if (state === 'idle' && begun && reason !== 'stopped') end();
    },
  };
  current = mine;
  quiet = setTimeout(stop, 9000);
  dictation.start().catch((error: { code?: string }) => end(error.code === 'not_granted' || error.code === 'dismissed' ? 'refused' : 'failed'));
  return {
    stop,
    cancel: () => {
      if (current !== mine) return;
      current = undefined;
      clearTimeout(quiet);
      void dictation.stop().catch(() => undefined);
    },
  };
}
