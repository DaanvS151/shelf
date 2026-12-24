/**
 * One passage after the other, each in the voice of who says it: while the first is heard the next is already being
 * made. Every 80 milliseconds go to the loudspeaker as they come, right behind each other.
 */
import type { FromWorker, ToWorker } from './worker';

/** The loudspeaker: an AudioContext, or a test. */
export interface Loudspeaker {
  readonly now: number;
  /** Plays this from that moment on; calls back when it was heard. Gives what cuts it off. */
  play: (sound: Float32Array<ArrayBuffer>, at: number, heard: () => void) => () => void;
}

const START = 0.2; // seconds in hand before somebody begins, so that a stumble isn't heard
const MORE = 0.1; // and so much more after every time that it ran out
const MOST = 0.6;
const OTHER = 0.15; // between two people, on top of the silence that is part of what they say

interface Line {
  id: number;
  who: string;
  text: string;
  /** When it was asked for, if nobody was speaking then. */
  asked?: number;
  waiting: Float32Array<ArrayBuffer>[];
  /** Pieces that are at the loudspeaker. */
  playing: Set<() => void>;
  begun?: boolean;
  /** Everything has been made. */
  made?: boolean;
  done: (heard: boolean) => void;
}

const inHand = ({ waiting }: Line) => waiting.reduce((sum, sound) => sum + sound.length, 0) / 24_000;

/** What it was like to make it. */
export type Made = Extract<FromWorker, { did: 'say' }>;

export class Speaker {
  private lines: Line[] = [];
  private count = 0;
  private until = 0; // the moment up to which there is sound
  private last?: string;
  /** How often the sound ran out before a sentence was over. */
  gaps = 0;
  /** How many seconds it was quiet before somebody who was asked something began to speak. */
  readonly waits: number[] = [];
  private start = START;

  constructor(
    private readonly send: (what: ToWorker) => void,
    private readonly speaker: Loudspeaker,
    private readonly made: (how: Made) => void = () => {},
  ) {}

  get speaking() {
    return this.lines.length > 0;
  }

  /** Resolves when it was heard or stopped: true. False when it couldn't be said. */
  say(text: string, who: string): Promise<boolean> {
    return new Promise((done) => {
      const id = ++this.count;
      this.lines.push({ id, who, text, asked: this.speaking ? undefined : performance.now(), waiting: [], playing: new Set(), done });
      this.send({ do: 'say', id, text, who });
    });
  }

  stop() {
    const lines = this.lines;
    this.lines = [];
    this.until = 0;
    this.last = undefined;
    if (lines.length) this.send({ do: 'stop', id: this.count });
    for (const line of lines) {
      line.playing.forEach((cut) => cut());
      line.done(true);
    }
  }

  /** It doesn't go any more. What nobody has heard yet, somebody else has to say. */
  fail() {
    const lines = this.lines;
    this.lines = [];
    for (const line of lines) {
      line.playing.forEach((cut) => cut());
      line.done(Boolean(line.begun)); // half a sentence twice is worse than half a sentence
    }
  }

  take(what: FromWorker) {
    if (what.did !== 'sound' && what.did !== 'say') return;
    const line = this.lines.find(({ id }) => id === what.id);
    if (what.did === 'say') this.made(what);
    if (!line) return; // stopped in the meantime
    if (what.did === 'sound') line.waiting.push(what.sound);
    else line.made = true;
    this.play();
  }

  private play() {
    const { speaker } = this;
    for (const line of [...this.lines]) {
      if (!line.begun) {
        if (!line.made && inHand(line) < this.start) return;
        line.begun = true;
        if (line.asked !== undefined) this.waits.push((performance.now() - line.asked) / 1000);
        const rest = this.last === undefined || this.last === line.who ? 0 : OTHER;
        this.until = Math.max(speaker.now + 0.02, this.until + rest);
        this.last = line.who;
      } else if (line.waiting.length && this.until < speaker.now) {
        // It ran out: take the same moment in hand again, or it stumbles at every step.
        if (!line.made && inHand(line) < this.start) return;
        this.gaps++;
        this.start = Math.min(MOST, this.start + MORE);
        this.until = speaker.now + 0.02;
      }
      for (const sound of line.waiting.splice(0)) {
        const cut = speaker.play(sound, this.until, () => {
          line.playing.delete(cut);
          this.over(line);
        });
        line.playing.add(cut);
        this.until += sound.length / 24_000;
      }
      this.over(line);
      if (!line.made) return;
    }
  }

  private over(line: Line) {
    if (!line.made || line.waiting.length || line.playing.size || !this.lines.includes(line)) return;
    this.lines.splice(this.lines.indexOf(line), 1);
    line.done(true);
  }
}
