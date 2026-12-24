/**
 * What a phone does without, so that pictures come in time while something moves.
 *
 * A phone can be slow for want of a faster graphics chip, and then fewer pixels help. Or its processor holds it
 * back, as when its battery is spared, and then fewer pixels only blur. Nothing tells which it is. So each thing
 * is left out as a trial: what doesn't make pictures clearly quicker in the next movement comes back, and is left
 * alone for a while; each time in vain that while is twice as long.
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

/** What can be left out, in this order. `floor`: it mirrors only in every second picture; `shine`: it doesn't at all. */
const PARTS = ['pixels', 'floor', 'shine', 'air'] as const;
export type Part = (typeof PARTS)[number];
const missed = (part: Part) => part === 'shine' || part === 'air';

interface Trial {
  part: Part;
  before: number; // ms a picture
  from: number; // the share of the pixels then
  back: boolean; // it is given back and not left out
}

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
  private readonly wait = new Map<Part, number>();
  private readonly patience = new Map<Part, number>();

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
    if (this.now <= CRAWLS || this.share <= least || this.waits('pixels')) return false;
    const { trial } = this;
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
    if (!this.trial && cost > LATE) this.lessen(cost, least);
    else if (!this.trial && cost < FINE) this.restore(cost);
    if (cost < FINE) this.spent = false;
    return share !== this.share || out !== [...this.out].join();
  }

  private judge({ part, before, from, back }: Trial, cost: number) {
    if (back) {
      if (cost < Math.max(FINE, before * HURTS)) return;
      // That was too much: as it was, and not so soon again.
      if (part === 'pixels') this.share = from;
      else this.out.add(part);
      return this.rest(part);
    }
    if (cost < before * HELPS) return void this.patience.delete(part);
    this.rest(part);
    if (part !== 'pixels') return void this.out.delete(part);
    this.share = 1;
    // Were there fewer pixels already? Then perhaps for nothing too.
    if (from < 1) this.trial = { part, before: cost, from, back: true };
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

  /** It goes well: a little more, for perhaps it was only busy with something else, or hot. */
  private restore(cost: number) {
    if (this.share < 1) {
      if (this.waits('pixels')) return;
      this.trial = { part: 'pixels', before: cost, from: this.share, back: true };
      this.share = Math.min(1, this.share * UP);
    } else if (this.fine > 2) {
      const part = PARTS.findLast((p) => this.out.has(p) && !this.waits(p));
      if (!part) return;
      this.trial = { part, before: cost, from: this.share, back: true };
      this.out.delete(part);
      this.fine = 0;
    }
  }

  private waits = (part: Part) => (this.wait.get(part) ?? 0) > 0;

  private rest(part: Part) {
    const long = this.patience.get(part) ?? (missed(part) ? LONGEST : FIRST);
    this.wait.set(part, long);
    this.patience.set(part, Math.min(LONGEST, long * 2));
  }

  private get mean() {
    return this.sum / Math.max(1, this.count);
  }

  private begin() {
    this.sum = this.count = 0;
  }
}
