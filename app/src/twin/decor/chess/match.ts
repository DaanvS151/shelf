/**
 * A game against the board: the person has White, the engine Black. The rules and the engine are js-chess-engine
 * (MIT, Josef Jadrny); here is who of the thirty-two men goes where, how a move is written, and when it is a draw.
 */
import { getFen, move, moves, status, type BoardConfig } from 'js-chess-engine';
import { MEN, type Move, type Square } from './games';
import type { Kind } from './pieces';

export type End = 'won' | 'lost' | 'stalemate' | 'draw';
/** A move of the match, and what became of it. */
export interface Step extends Move {
  /** The pawn got across and is a queen from now on. */
  crowned?: boolean;
  end?: End;
}

const name = (at: Square) => `${'ABCDEFGH'[at % 8]}${(at >> 3) + 1}`;
const at = (name: string): Square => name.charCodeAt(0) - 65 + (Number(name[1]) - 1) * 8;
const LETTER: Record<Kind, string> = { king: 'K', queen: 'Q', rook: 'R', bishop: 'B', knight: 'N', pawn: '' };

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export class Match {
  private board: BoardConfig = status(START);
  private can: Record<string, string[]> = {};
  private past: string[] = [];
  private score: string[] = [];
  /** How often each position was there. */
  private seen = new Map<string, number>();
  /** Which man stands on a square. */
  on = new Map<Square, number>();
  kinds: Kind[] = [];
  /** In the order in which they left the board. */
  taken: number[] = [];
  end?: End;

  /** @param played the moves so far, as `toString` gives them */
  constructor(played = '') {
    this.begin(played.split(' ').filter(Boolean));
  }

  private begin(played: string[]) {
    this.on = new Map(MEN.map((man, n) => [man.from, n]));
    this.kinds = MEN.map((man) => man.kind);
    this.can = moves(START);
    [this.past, this.score, this.taken, this.end] = [[], [], [], undefined];
    this.fen = START;
    this.board = status(START);
    this.seen = new Map([[key(START), 1]]);
    for (const one of played) {
      const [from, to] = [at(one.slice(0, 2).toUpperCase()), at(one.slice(2).toUpperCase())];
      if (!this.from(from).includes(to)) break; // it was kept by another version: as far as it makes sense
      this.go(from, to);
    }
  }

  fen = START;
  get white(): boolean {
    return this.past.length % 2 === 0;
  }
  get begun(): boolean {
    return this.past.length > 0;
  }
  get check(): boolean {
    return this.begun && this.board.check;
  }
  toString(): string {
    return this.past.join(' ');
  }

  /** Where whoever stands here may go. */
  from(square: Square): Square[] {
    return this.end ? [] : (this.can[name(square)] ?? []).map(at);
  }

  /** The last move, from where to where. */
  get last(): [Square, Square] | undefined {
    const last = this.past.at(-1)?.toUpperCase();
    return last ? [at(last.slice(0, 2)), at(last.slice(2))] : undefined;
  }

  go(from: Square, to: Square): Step {
    const man = this.on.get(from)!;
    const [{ white }, kind] = [MEN[man], this.kinds[man]];
    const passing = kind === 'pawn' && from % 8 !== to % 8 && !this.on.has(to); // en passant: the one beside it goes
    const victim = passing ? to + (white ? -8 : 8) : to;
    const taken = this.on.get(victim);
    const crowned = kind === 'pawn' && (to >> 3 === 7 || to >> 3 === 0);
    const castles = kind === 'king' && Math.abs(to - from) === 2;
    let text = castles ? (to > from ? 'O-O' : 'O-O-O') : `${LETTER[kind]}${this.apart(from, to, man)}${taken === undefined ? '' : 'x'}${name(to).toLowerCase()}${crowned ? '=Q' : ''}`;

    this.board = status(move(this.fen, name(from), name(to))); // only `status` says that it is mate
    this.fen = getFen(this.board);
    this.on.delete(from);
    if (taken !== undefined) {
      this.on.delete(victim);
      this.taken.push(taken);
    }
    this.on.set(to, man);
    if (crowned) this.kinds[man] = 'queen';
    let rook: Step['rook'];
    if (castles) {
      const [corner, beside] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];
      rook = { man: this.on.get(corner)!, to: beside };
      this.on.delete(corner);
      this.on.set(beside, rook.man);
    }
    const { check, checkMate, staleMate, halfMove } = this.board;
    text += checkMate ? '#' : check ? '+' : '';
    this.past.push(`${name(from)}${name(to)}`.toLowerCase());
    this.score.push(text);
    const times = (this.seen.get(key(this.fen)) ?? 0) + 1;
    this.seen.set(key(this.fen), times);
    if (checkMate) this.end = white ? 'won' : 'lost';
    else if (staleMate) this.end = 'stalemate';
    else if (times > 2 || halfMove >= 100 || this.bare()) this.end = 'draw';
    this.can = this.end ? {} : moves(this.fen);
    return { man, to, taken, rook, check, bright: false, text: this.told(), crowned: crowned || undefined, end: this.end };
  }

  /** Takes back the last move of the person, and the answer to it. */
  back() {
    this.begin(this.past.slice(0, this.white ? -2 : -1));
  }

  /** The last move as a player writes it, with the one it answers: "3. Bb5 a6". */
  told(): string {
    const n = this.score.length - 1;
    return n < 0 ? '' : `${(n >> 1) + 1}. ${n % 2 ? `${this.score[n - 1]} ` : ''}${this.score[n]}`;
  }

  /** All of it: "1. e4 e5 2. Nf3". */
  get written(): string {
    return this.score.map((text, n) => (n % 2 ? text : `${(n >> 1) + 1}. ${text}`)).join(' ');
  }

  /** What tells it from another of its kind that could go there too. */
  private apart(from: Square, to: Square, man: number): string {
    const kind = this.kinds[man];
    if (kind === 'pawn') return this.on.has(to) || from % 8 !== to % 8 ? name(from)[0].toLowerCase() : '';
    const others = [...this.on].filter(([square, other]) => square !== from && MEN[other].white === MEN[man].white && this.kinds[other] === kind && this.from(square).includes(to));
    if (!others.length || kind === 'king') return '';
    const [file, rank] = [name(from)[0].toLowerCase(), name(from)[1]];
    if (others.every(([square]) => square % 8 !== from % 8)) return file;
    return others.every(([square]) => square >> 3 !== from >> 3) ? rank : file + rank;
  }

  /** Too little is left on the board to mate with. */
  private bare(): boolean {
    const left = [...this.on.values()].map((man) => this.kinds[man]).filter((kind) => kind !== 'king');
    return !left.length || (left.length === 1 && (left[0] === 'bishop' || left[0] === 'knight'));
  }
}

/** Two positions are the same when the men, the turn and the rights are. */
const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
