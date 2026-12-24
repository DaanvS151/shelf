/**
 * What a phone does without, so that pictures come in time while something moves.
 *
 * A phone can be slow for want of a faster graphics chip, and then fewer pixels help. Or its processor holds it
 * back, as when its battery is spared, and then fewer pixels only blur. Nothing tells which it is. So each thing
 * is left out as a trial: what doesn't make pictures clearly quicker in the next movement comes back, and is left
 * alone for a while; each time in vain that while is twice as long. One movement shows more than another and takes
 * longer for that, so a verdict can be wrong. Fewer pixels therefore have to show again and again that they help, and
 * whether more of them would go is a question of its own: a phone that gets hotter can always have fewer.
 */

const FINE = 20; // ms a picture: on time on a screen of 50 or more a second, whether it could do 120 or not
const LATE = 25; // from here on something has to go
const POOR = 34; // and only from here on, so many movements in a row, something that you would miss
const OFTEN = 6;
const CRAWLS = 45; // too slow to wait until everything stands still
const AIM = 17;
const HELPS = 0.85; // so much of the time it took before, or less
const HURTS = 1.18;
const ENOUGH = 10; // pictures to go by
const UP = 1.1; // how much larger the share gets at a time
const [FIRST, LONGEST] = [6, 96]; // movements until something is tried again
const BLURRED = 12; // and at most so many until there are more pixels again to see whether that goes
const RECENT = 3; // movements that tell what a picture takes as it is now

/** What can be left out, in this order. `floor`: it mirrors only in every second picture; `shine`: it doesn't at all. */
const PARTS = ['pixels', 'floor', 'shine', 'air'] as const;
export type Part = (typeof PARTS)[number];
const missed = (part: Try) => part === 'shine' || part === 'air';

interface Trial {
  part: Part;
  before: number; // ms a picture
  from: number; // the share of the pixels then
  back: boolean; // it is given back and not left out
  vain?: boolean; // because leaving it out seemed no use
}
type Try = Part | `${Part} back`;

export class Pace {
  /** The share of the pixels, in width and height, that is drawn while something moves. */
  share = 1;
  /** What is left out besides pixels. */
  readonly out = new Set<Part>();
  /** Fewer pixels help, but not enough: not even a sharper picture at rest is for this phone. */
  spent = false;
  /** How long a picture takes just now. */
  now = 0;
  private last = 0;
  private sum = 0;
  private count = 0;
  private fine = 0; // movements in a row that went well
  private poor = 0; // and that went badly
  private trial?: Trial;
  private recent: number[] = []; // what the last ones took, with all as it is now
  private readonly wait = new Map<Try, number>();
  private readonly patience = new Map<Try, number>();

  /** `has`: whether this room has it at all, and it is to be seen. */
  constructor(private readonly has: (part: Part) => boolean = () => true) {}

  /** One picture while something moves. One that is late is a hiccup; two in a row count. True when fewer pixels are drawn at once. */
  took(ms: number, least: number): boolean {
    const before = this.last;
    this.last = ms;
    if (!before) return false; // it had to wake up first
    this.sum += Math.min(ms, 2 * before);
    this.count++;
    const both = Math.min(ms, before);
    this.now = this.now + (both - this.now) * Math.min(0.5, both / 170);
    if (this.now <= CRAWLS) return false;
    const { trial } = this;
    if (trial?.back && trial.part === 'pixels' && this.count >= ENOUGH && this.mean >= trial.before * HURTS) {
      // So it does make a difference, and nobody has to wait for a rest to be rid of it.
      this.judge(trial, this.mean);
      this.trial = undefined;
      this.begin();
      this.now = AIM;
      return true;
    }
    if (this.share <= least || this.waits('pixels')) return false;
    if (trial && (this.count < ENOUGH || trial.part !== 'pixels' || trial.back || this.mean > trial.before * HELPS)) return false; // that is judged at rest
    this.leave('pixels', this.now, least);
    this.now = AIM;
    return true;
  }

  /** It stands still: what comes next isn't the time of a picture. */
  stop() {
    this.last = 0;
  }

  /** Everything is at rest: weighs the last movement. True when something is different in the next. */
  weigh(least: number): boolean {
    this.stop();
    if (this.count < ENOUGH) return false;
    const cost = this.mean;
    const { trial } = this;
    const [share, out] = [this.share, [...this.out].join()];
    this.begin();
    for (const [part, n] of this.wait) this.wait.set(part, Math.max(0, n - 1));
    this.trial = undefined;
    if (trial) this.judge(trial, cost);
    this.fine = cost < FINE ? this.fine + 1 : 0;
    this.poor = cost > POOR ? this.poor + 1 : 0;
    this.recent = [...this.recent.slice(1 - RECENT), cost];
    const usual = this.recent.reduce((a, b) => a + b) / this.recent.length;
    if (!this.trial && cost > LATE) this.lessen(usual, least);
    if (!this.trial) this.restore(cost, usual);
    if (cost < FINE) this.spent = false;
    const other = share !== this.share || out !== [...this.out].join();
    if (other) this.recent = [];
    return other;
  }

  private judge({ part, before, from, back, vain }: Trial, cost: number) {
    if (back) {
      if (cost < Math.max(FINE, before * HURTS)) {
        this.patience.delete(`${part} back`);
        if (vain) this.rest(part);
        return;
      }
      // That was too much: as it was, and not so soon again.
      if (part === 'pixels') this.share = from;
      else this.out.add(part);
      return this.rest(`${part} back`);
    }
    if (cost < before * HELPS) return void this.patience.delete(part);
    if (part !== 'pixels') return this.out.delete(part), this.rest(part);
    // All of them again, and then it shows whether they were fewer for nothing.
    this.trial = { part, before: cost, from: this.share, back: true, vain: true };
    this.share = 1;
  }

  private lessen(cost: number, least: number) {
    const part = PARTS.find((p) => !this.waits(p) && (this.poor >= OFTEN || !missed(p)) && (p === 'pixels' ? this.share > least : !this.out.has(p) && this.has(p)));
    if (part) this.leave(part, cost, least);
    else if (this.poor >= OFTEN && this.share <= least && least < 1) this.spent = true;
  }

  private leave(part: Part, before: number, least: number) {
    this.trial = { part, before, from: this.share, back: false };
    if (part === 'pixels') this.share = Math.max(least, this.share * Math.sqrt(AIM / before));
    else this.out.add(part);
    this.begin();
  }

  /**
   * It goes well: a little more, for perhaps it was only busy with something else, or hot. And with fewer pixels and
   * still not every picture on time: all of them for once, to see whether that makes any difference.
   */
  private restore(cost: number, usual: number) {
    const fine = cost < FINE;
    if (this.share < 1) {
      if (this.waits('pixels back')) return;
      this.trial = { part: 'pixels', before: usual, from: this.share, back: true };
      this.share = fine ? Math.min(1, this.share * UP) : 1;
    } else if (fine && this.fine > 2) {
      const part = PARTS.findLast((p) => this.out.has(p) && !this.waits(`${p} back`));
      if (!part) return;
      this.trial = { part, before: usual, from: this.share, back: true };
      this.out.delete(part);
      this.fine = 0;
    }
  }

  private waits = (part: Try) => (this.wait.get(part) ?? 0) > 0;

  private rest(part: Try) {
    const long = this.patience.get(part) ?? (missed(part) ? LONGEST : FIRST);
    this.wait.set(part, long);
    this.patience.set(part, Math.min(part === 'pixels back' ? BLURRED : LONGEST, long * 2));
  }

  private get mean() {
    return this.sum / Math.max(1, this.count);
  }

  private begin() {
    this.sum = this.count = 0;
  }
}
