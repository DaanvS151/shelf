/**
 * What whoever has Black says over the game, and whoever looks on: when, and which of their lines.
 * The lines themselves are in ../chirps.json, written beforehand: a model would answer when the move is long forgotten.
 */
import { MEN } from './games';
import type { Match, Step } from './match';
import type { Kind } from './pieces';

export type Occasion =
  | 'hello' | 'resume' | 'quiet' | 'takes' | 'takesBig' | 'loses' | 'losesBig' | 'checks' | 'checked' | 'castles' | 'crowned' | 'crowns'
  | 'ahead' | 'behind' | 'slow' | 'back' | 'won' | 'lost' | 'draw' | 'leave' | 'asideGood' | 'asideBad' | 'asideEnd' | 'shelf';
export type Lines = Record<string, Partial<Record<Occasion, string[]>>>;

/** What matters more is said over what matters less; and how often it is worth a word. */
const HOW: Record<Occasion, { weight: number; often: number }> = {
  hello: { weight: 5, often: 1 },
  resume: { weight: 5, often: 1 },
  won: { weight: 9, often: 1 },
  lost: { weight: 9, often: 1 },
  draw: { weight: 9, often: 1 },
  leave: { weight: 9, often: 1 },
  back: { weight: 6, often: 0.7 },
  crowned: { weight: 7, often: 1 },
  crowns: { weight: 7, often: 1 },
  losesBig: { weight: 7, often: 1 },
  takesBig: { weight: 7, often: 1 },
  checked: { weight: 5, often: 0.8 },
  checks: { weight: 5, often: 0.8 },
  castles: { weight: 3, often: 0.7 },
  loses: { weight: 4, often: 0.65 },
  takes: { weight: 4, often: 0.65 },
  ahead: { weight: 3, often: 1 },
  behind: { weight: 3, often: 1 },
  slow: { weight: 2, often: 1 },
  quiet: { weight: 1, often: 0.3 },
  asideGood: { weight: 3, often: 0.45 },
  asideBad: { weight: 3, often: 0.45 },
  asideEnd: { weight: 9, often: 1 },
  shelf: { weight: 1, often: 1 },
};
const WORTH: Record<Kind, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
/** Nobody is interrupted for less, in milliseconds. */
const HEARD = 3200;

/** What a move is an occasion for, for whoever has Black. */
export function occasionOf(step: Step, match: Match): { is: Occasion; piece?: Kind } {
  const theirs = MEN[step.man].white;
  const piece = step.taken === undefined ? undefined : match.kinds[step.taken];
  const big = piece === 'queen' || piece === 'rook';
  if (step.end) return { is: step.end === 'won' ? 'lost' : step.end === 'lost' ? 'won' : 'draw' };
  if (step.crowned) return { is: theirs ? 'crowned' : 'crowns' };
  if (big) return { is: theirs ? 'losesBig' : 'takesBig', piece };
  if (step.check) return { is: theirs ? 'checked' : 'checks' };
  if (piece) return { is: theirs ? 'loses' : 'takes', piece };
  if (step.rook && theirs) return { is: 'castles' };
  return { is: 'quiet' };
}

/** By how many pawns Black is ahead. */
export const balance = (match: Match) => [...match.on.values()].reduce((sum, man) => sum + (MEN[man].white ? -1 : 1) * WORTH[match.kinds[man]], 0);

export class Chatter {
  private until = 0;
  private weight = 0;
  private stood: 'ahead' | 'behind' | undefined;
  private lastQuiet = false;
  private readonly said = new Map<string, number[]>();

  constructor(private readonly lines: Lines, private readonly random: () => number = Math.random, private readonly now: () => number = () => performance.now()) {}

  /** Another game, or another opponent: nobody is ahead yet. */
  begin() {
    [this.until, this.weight, this.stood, this.lastQuiet] = [0, 0, undefined, false];
  }

  /** What there is to say about a move; often nothing. */
  after(who: string, step: Step, match: Match): string | undefined {
    const { is, piece } = occasionOf(step, match);
    if (is !== 'quiet') {
      this.lastQuiet = false;
      return this.say(who, is, piece);
    }
    // Somebody who gets well ahead says so once, on a move with nothing else in it.
    const by = balance(match);
    const stands = by >= 5 ? 'ahead' : by <= -5 ? 'behind' : undefined;
    if (stands && stands !== this.stood) {
      const line = this.say(who, stands);
      if (line) this.stood = stands;
      return line;
    }
    if (this.lastQuiet) return void (this.lastQuiet = false);
    const line = this.say(who, 'quiet');
    this.lastQuiet = Boolean(line);
    return line;
  }

  say(who: string, is: Occasion, piece?: Kind): string | undefined {
    const { weight, often } = HOW[is];
    if (this.now() < this.until && weight <= this.weight) return undefined;
    if (often < 1 && this.random() > often) return undefined;
    const line = this.pick(who, is, piece);
    if (line) [this.until, this.weight] = [this.now() + HEARD, weight];
    return line;
  }

  /** One they haven't used, until all have been. */
  private pick(who: string, is: Occasion, piece?: Kind): string | undefined {
    const all = this.lines[who]?.[is] ?? [];
    if (!all.length) return undefined;
    const key = `${who} ${is}`;
    let left = this.said.get(key) ?? [];
    if (!left.length) left = all.map((_, n) => n);
    const [n] = left.splice(Math.floor(this.random() * left.length), 1);
    this.said.set(key, left);
    return all[n].replaceAll('{piece}', piece ?? 'piece');
  }
}
