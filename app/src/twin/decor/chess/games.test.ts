import { describe, expect, it } from 'vitest';
import { GAMES, MEN, movesOf, square, type Square } from './games';

/** Where every game ends, as another chess program (python-chess) has it: from a8 to h1. */
const ENDS = [
  '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5',
  'rnbB1b1r/ppk2ppp/2p5/4q3/4n3/8/PPP2PPP/2KR1BNR',
  'r1bk3r/p2pBpNp/n4n2/1p1NP2P/6P1/3P4/P1P1K3/q5b1',
  'rn1q1bnr/ppp1kB1p/3p2p1/3NN3/4P3/8/PPPP1PPP/R1BbK2R',
  'rn3r2/pbppq1p1/1p2pN2/8/3P2NP/6P1/PPPKBP1R/R5k1',
  '2k1r2r/ppp3pp/2n5/3B1b2/5P2/b1P1BQ2/P2N1P1P/2KR3R',
];
const LETTER = { king: 'K', queen: 'Q', bishop: 'B', knight: 'N', rook: 'R', pawn: 'P' };

type Board = Map<Square, number>;
const start = (): Board => new Map(MEN.map((man, n) => [man.from, n]));
const [file, rank] = [(s: Square) => s % 8, (s: Square) => s >> 3];

/** Whether the piece on this square may go there, as far as its own way of moving goes. */
function reaches(board: Board, from: Square, to: Square): boolean {
  const { kind, white } = MEN[board.get(from)!];
  const [dx, dy] = [file(to) - file(from), rank(to) - rank(from)];
  const [wide, high] = [Math.abs(dx), Math.abs(dy)];
  const other = board.has(to) ? MEN[board.get(to)!].white : undefined;
  if (from === to || other === white) return false;
  const free = () => {
    const step = Math.sign(dx) + 8 * Math.sign(dy);
    for (let s = from + step; s !== to; s += step) if (board.has(s)) return false;
    return true;
  };
  switch (kind) {
    case 'pawn': {
      const on = white ? 1 : -1;
      if (dx) return wide === 1 && dy === on && other !== undefined;
      return other === undefined && (dy === on || (dy === 2 * on && rank(from) === (white ? 1 : 6))) && free();
    }
    case 'knight': return wide * high === 2;
    case 'king': return Math.max(wide, high) === 1;
    case 'bishop': return wide === high && free();
    case 'rook': return !(dx && dy) && free();
    case 'queen': return (wide === high || !(dx && dy)) && free();
  }
}

function inCheck(board: Board, white: boolean): boolean {
  const king = [...board].find(([, n]) => MEN[n].kind === 'king' && MEN[n].white === white)![0];
  return [...board].some(([s, n]) => MEN[n].white !== white && reaches(board, s, king));
}

const after = (board: Board, from: Square, to: Square): Board => {
  const next = new Map(board);
  next.delete(from);
  return next.set(to, board.get(from)!);
};
const allowed = (board: Board, from: Square, to: Square) => reaches(board, from, to) && !inCheck(after(board, from, to), MEN[board.get(from)!].white);

const drawn = (board: Board) =>
  [7, 6, 5, 4, 3, 2, 1, 0]
    .map((y) => [0, 1, 2, 3, 4, 5, 6, 7].map((x) => {
      const n = board.get(y * 8 + x);
      return n === undefined ? '.' : MEN[n].white ? LETTER[MEN[n].kind] : LETTER[MEN[n].kind].toLowerCase();
    }).join('').replace(/\.+/g, (gap) => String(gap.length)))
    .join('/');

describe('the famous games', () => {
  it('knows where they end', () => expect(ENDS).toHaveLength(GAMES.length));

  it.each(GAMES.map((game, n) => ({ ...game, end: ENDS[n] })))('$who: every move is allowed, and the last one is mate', (game) => {
    let board = start();
    const moves = movesOf(game);
    const ways = game.moves.split(' ');
    const score = game.score.split(' ');
    expect(score).toHaveLength(ways.length);
    expect(moves.filter((move) => move.bright)).toHaveLength(1);
    moves.forEach((move, n) => {
      const from = square(ways[n].slice(0, 2));
      const white = n % 2 === 0;
      const said = `move ${n + 1}, ${score[n]}`;
      expect(board.get(from), said).toBe(move.man);
      expect(MEN[move.man].white, said).toBe(white);
      expect(board.get(move.to), said).toBe(move.taken);
      const { kind } = MEN[move.man];
      if (move.rook) {
        const step = Math.sign(move.to - from);
        const corner = step > 0 ? move.to + 1 : move.to - 2;
        expect(board.get(corner), said).toBe(move.rook.man);
        expect([MEN[move.rook.man].kind, move.rook.to], said).toEqual(['rook', from + step]);
        for (let s = from + step; s !== corner; s += step) expect(board.has(s), said).toBe(false);
        for (const s of [from, from + step, move.to]) expect(inCheck(after(board, from, s), white), said).toBe(false);
        expect(score[n]).toMatch(step > 0 ? /^O-O\b(?!-)/ : /^O-O-O/);
        board = after(after(board, from, move.to), corner, move.rook.to);
      } else {
        expect(allowed(board, from, move.to), said).toBe(true);
        // what is written down is what is played, and says no more and no less than is needed
        const [, letter, which, takes, to] = /^([KQBNR]?)([a-h]?)(x?)([a-h][1-8])[+#]?!*$/.exec(score[n])!;
        expect(LETTER[kind], said).toBe(letter || 'P');
        expect(Boolean(takes), said).toBe(move.taken !== undefined);
        expect(square(to), said).toBe(move.to);
        const others = [...board].filter(([s, m]) => s !== from && MEN[m].kind === kind && MEN[m].white === white && allowed(board, s, move.to));
        if (kind !== 'pawn') expect(Boolean(which), said).toBe(others.length > 0);
        if (which) expect(which, said).toBe(ways[n][0]);
        if (kind === 'pawn') expect(rank(move.to) % 7, said).not.toBe(0); // nobody becomes a queen
        board = after(board, from, move.to);
      }
      expect(inCheck(board, !white), said).toBe(move.check);
      expect(/#/.test(score[n]), said).toBe(n === moves.length - 1);
    });
    const beaten = moves.length % 2 === 0;
    const replies = [...board].filter(([, n]) => MEN[n].white === beaten).flatMap(([from]) => Array.from({ length: 64 }, (_, to) => allowed(board, from, to)));
    expect(inCheck(board, beaten)).toBe(true);
    expect(replies).not.toContain(true);
    expect(drawn(board)).toBe(game.end);
  });

  it('writes the moves down as a player would', () => {
    const morphy = movesOf(GAMES[0]);
    expect(morphy[0].text).toBe('1. e4');
    expect(morphy[23].text).toBe('12. O-O-O Rd8');
    expect(morphy.at(-1)!.text).toBe('17. Rd8');
  });
});
