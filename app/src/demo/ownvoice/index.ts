import { keep } from '../../lib/keep';
import { browser, can, gpu } from './can';
import * as files from './files';
import { note, Own } from './own';
import type { Loudspeaker } from './speaker';

const PATIENCE = 1500; // for a loudspeaker that was asleep
const QUIET = 20_000;

function loudspeaker(): Loudspeaker & { wake: () => Promise<boolean> } {
  let context: AudioContext | undefined;
  let sounding = 0;
  let rest: ReturnType<typeof setTimeout> | undefined;
  const open = () => {
    if (!context || context.state === 'closed') context = new AudioContext({ sampleRate: 24_000, latencyHint: 'balanced' });
    if (context.state !== 'running') void context.resume().catch(() => undefined);
    return context;
  };
  /** Nobody has said anything for a while: then the loudspeaker may sleep, which spares the battery. */
  const over = (less: number) => {
    sounding -= less;
    clearTimeout(rest);
    if (!sounding) rest = setTimeout(() => void context?.suspend().catch(() => undefined), QUIET);
  };
  // Phones only let a page sound after a tap, and silence it for a call or in the background.
  document.addEventListener('pointerup', () => void (context?.state === 'running' || (open(), over(0))), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => void (!document.hidden && sounding && open()));
  return {
    get now() {
      return open().currentTime;
    },
    async wake() {
      try {
        const speaker = open();
        const sounds = () => speaker.state === 'running';
        if (!sounds()) await Promise.race([speaker.resume(), new Promise((late) => setTimeout(late, PATIENCE))]);
        return sounds();
      } catch {
        return false;
      }
    },
    play(sound, at, heard) {
      const speaker = open();
      const buffer = speaker.createBuffer(1, sound.length, 24_000);
      buffer.copyToChannel(sound, 0);
      const source = speaker.createBufferSource();
      source.buffer = buffer;
      source.connect(speaker.destination);
      source.onended = () => (over(1), heard());
      sounding++;
      clearTimeout(rest);
      source.start(at);
      return () => {
        over(1);
        source.onended = null;
        source.stop();
        source.disconnect();
      };
    },
  };
}

export const own = new Own({ ...files, can, loudspeaker });

const VERSION = 1; // of what is asked below
/** What this app allows, found out once in a quiet moment, also when nobody asks for these voices: see `note`. */
export function tellAbout() {
  setTimeout(async () => {
    if (keep.get('ownvoice')?.includes(`"asked":"${VERSION} ${browser()}"`)) return;
    const [{ maker, wasm, worker, quick }, chip] = await Promise.all([can(), gpu()]);
    maker?.end();
    note({ asked: `${VERSION} ${browser()}`, wasm, worker, quick, gpu: chip, cores: navigator.hardwareConcurrency, stored: await files.lasts() });
  }, 6000);
}
