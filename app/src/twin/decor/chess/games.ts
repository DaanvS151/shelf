/** Famous short games, and what every piece does in them. All of them end in mate. */
import type { Kind } from './pieces';

export interface Game {
  /** Who, where and when. */
  who: string;
  /** From square to square. */
  moves: string;
  /** The same moves as they are written down, with '!' at the one that everybody remembers. */
  score: string;
}

export const GAMES: Game[] = [
  {
    who: 'Paul Morphy, Paris 1858',
    moves: 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8',
    score: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+!! Nxb8 Rd8#',
  },
  {
    who: 'Richard Réti, Vienna 1910',
    moves: 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 g8f6 d1d3 e7e5 d4e5 d8a5 c1d2 a5e5 e1c1 f6e4 d3d8 e8d8 d2g5 d8c7 g5d8',
    score: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+!! Kxd8 Bg5+ Kc7 Bd8#',
  },
  {
    who: 'Adolf Anderssen, London 1851',
    moves: 'e2e4 e7e5 f2f4 e5f4 f1c4 d8h4 e1f1 b7b5 c4b5 g8f6 g1f3 h4h6 d2d3 f6h5 f3h4 h6g5 h4f5 c7c6 g2g4 h5f6 h1g1 c6b5 h2h4 g5g6 h4h5 g6g5 d1f3 f6g8 c1f4 g5f6 b1c3 f8c5 c3d5 f6b2 f4d6 c5g1 e4e5 b2a1 f1e2 b8a6 f5g7 e8d8 f3f6 g8f6 d6e7',
    score: 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+!! Nxf6 Be7#',
  },
  {
    who: 'Sire de Légal, Paris, about 1750',
    moves: 'e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 g7g6 f3e5 g4d1 c4f7 e8e7 c3d5',
    score: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5! Bxd1 Bxf7+ Ke7 Nd5#',
  },
  {
    who: 'Edward Lasker, London 1912',
    moves: 'd2d4 f7f5 g1f3 e7e6 b1c3 g8f6 c1g5 f8e7 g5f6 e7f6 e2e4 f5e4 c3e4 b7b6 f3e5 e8g8 f1d3 c8b7 d1h5 d8e7 h5h7 g8h7 e4f6 h7h6 e5g4 h6g5 h2h4 g5f4 g2g3 f4f3 d3e2 f3g2 h1h2 g2g1 e1d2',
    score: 'd4 f5 Nf3 e6 Nc3 Nf6 Bg5 Be7 Bxf6 Bxf6 e4 fxe4 Nxe4 b6 Ne5 O-O Bd3 Bb7 Qh5 Qe7 Qxh7+!! Kxh7 Nxf6+ Kh6 Neg4+ Kg5 h4+ Kf4 g3+ Kf3 Be2+ Kg2 Rh2+ Kg1 Kd2#',
  },
  {
    who: 'Samuel Boden, London, about 1853',
    moves: 'e2e4 e7e5 g1f3 d7d6 c2c3 f7f5 f1c4 g8f6 d2d4 f5e4 d4e5 e4f3 e5f6 d8f6 g2f3 b8c6 f3f4 c8d7 c1e3 e8c8 b1d2 d8e8 d1f3 d7f5 e1c1 d6d5 c4d5 f6c3 b2c3 f8a3',
    score: 'e4 e5 Nf3 d6 c3 f5 Bc4 Nf6 d4 fxe4 dxe5 exf3 exf6 Qxf6 gxf3 Nc6 f4 Bd7 Be3 O-O-O Nd2 Re8 Qf3 Bf5 O-O-O d5 Bxd5 Qxc3+!! bxc3 Ba3#',
  },
];

/** 0 is a1, 7 is h1, 63 is h8. */
export type Square = number;
export const square = (name: string): Square => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8;

/** The 32 pieces where a game begins: White from a1, then its pawns, then Black from a8 and its pawns. */
const ROW: Kind[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
export const MEN: { kind: Kind; white: boolean; from: Square }[] = [true, false].flatMap((white) => [
  ...ROW.map((kind, n) => ({ kind, white, from: white ? n : 56 + n })),
  ...ROW.map((_, n) => ({ kind: 'pawn' as const, white, from: white ? 8 + n : 48 + n })),
]);

/** One move: who goes where, who is taken, and which rook comes along when the king castles. */
export interface Move {
  man: number;
  to: Square;
  taken?: number;
  rook?: { man: number; to: Square };
  check: boolean;
  /** The one that everybody remembers. */
  bright: boolean;
  /** As a player would write it down: "12. O-O-O Rd8". */
  text: string;
}

export function movesOf(game: Game): Move[] {
  const on = new Map(MEN.map((man, n) => [man.from, n]));
  const score = game.score.split(' ');
  return game.moves.split(' ').map((way, n) => {
    const [from, to] = [square(way.slice(0, 2)), square(way.slice(2))];
    const man = on.get(from)!;
    const move: Move = { man, to, taken: on.get(to), check: /[+#]/.test(score[n]), bright: score[n].includes('!'), text: `${(n >> 1) + 1}. ${score[n - (n % 2)]}${n % 2 ? ` ${score[n]}` : ''}`.replaceAll('#', '') };
    on.delete(from);
    on.set(to, man);
    if (MEN[man].kind === 'king' && Math.abs(to - from) === 2) {
      const [corner, beside] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];
      move.rook = { man: on.get(corner)!, to: beside };
      on.delete(corner);
      on.set(beside, move.rook.man);
    }
    return move;
  });
}

/** What there is to say when it is over. */
export const lastWords = (game: Game): string => `${movesOf(game).at(-1)!.text}, mate`;
