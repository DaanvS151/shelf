import { describe, expect, it } from 'vitest';
import { moves, move } from 'js-chess-engine';
import { GAMES, MEN, movesOf, square } from './games';
import { LEVELS } from './levels';
import { Match } from './match';
import { think } from './think';

const play = (match: Match, line: string) => line.split(' ').map((one) => {
  const [from, to] = [square(one.slice(0, 2)), square(one.slice(2))];
  expect(match.from(from), one).toContain(to);
  return match.go(from, to);
});

/** How many ways there are to play on from here, so many moves deep. */
const ways = (fen: string | ReturnType<typeof move>, deep: number): number =>
  Object.entries(moves(fen)).reduce((sum, [from, all]) => sum + all.reduce((n, to) => n + (deep > 1 ? ways(move(fen, from, to), deep - 1) : 1), 0), 0);

describe('a match', () => {
  it('knows the rules: as many ways to play on as there are', () => {
    expect(ways('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 3)).toBe(8902);
    expect(ways('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 2)).toBe(2039);
    expect(ways('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 3)).toBe(2812);
  });

  it.each(GAMES)('moves the men of $who as they were moved', (game) => {
    const match = new Match();
    const steps = play(match, game.moves);
    const known = movesOf(game);
    steps.forEach((step, n) => {
      expect([step.man, step.to, step.taken, step.rook, step.check]).toEqual([known[n].man, known[n].to, known[n].taken, known[n].rook, known[n].check]);
      expect(step.text.replaceAll(/[#]/g, '')).toBe(known[n].text.replaceAll('!', ''));
    });
    expect(steps.at(-1)!.end).toBe(known.length % 2 ? 'won' : 'lost');
    expect(match.from(square('a2'))).toEqual([]);
  });

  it('takes in passing, and crowns a pawn that got across', () => {
    const match = new Match();
    const steps = play(match, 'e2e4 a7a6 e4e5 d7d5 e5d6 a6a5 d6c7 a5a4 c7b8');
    const pawn = MEN.findIndex((m) => m.from === square('d7'));
    expect(steps[4]).toMatchObject({ taken: pawn, text: '3. exd6' });
    expect(match.on.has(square('d5'))).toBe(false);
    expect(steps[8]).toMatchObject({ crowned: true, text: '5. cxb8=Q' });
    expect(match.kinds[steps[8].man]).toBe('queen');
    expect(match.taken).toHaveLength(3);
    // As it was kept, it comes back.
    const again = new Match(`${match}`);
    expect([[...again.on], again.kinds, again.taken, again.fen]).toEqual([[...match.on], match.kinds, match.taken, match.fen]);
  });

  it('is a draw the third time, with two bare kings, and in stalemate', () => {
    const rounds = new Match();
    expect(play(rounds, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8').map((s) => s.end)).toEqual([...Array(7).fill(undefined), 'draw']);
    const stale = new Match();
    // Sam Loyd's shortest stalemate
    expect(play(stale, 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6').at(-1)!.end).toBe('stalemate');
  });

  it('takes back a move and its answer, or a move without one', () => {
    const match = new Match();
    play(match, 'e2e4 e7e5 g1f3 b8c6');
    match.back();
    expect(`${match}`).toBe('e2e4 e7e5');
    play(match, 'f1c4');
    match.back();
    expect([`${match}`, match.white]).toEqual(['e2e4 e7e5', true]);
  });

  it('stops where what was kept makes no sense', () => {
    expect(`${new Match('e2e4 e7e5 e1e5 a7a6')}`).toBe('e2e4 e7e5');
    expect(`${new Match('nonsense')}`).toBe('');
  });

  it('names the one that goes when two could', () => {
    const match = new Match();
    expect(play(match, 'g1f3 a7a6 d2d3 a6a5 b1d2 a5a4 d2c4 a4a3 f3d2').at(-1)!.text).toBe('5. Nfd2');
  });
});

describe('the engine', () => {
  it.each(['Medium', 'Hard'] as const)('%s finds a mate in one', (level) => {
    const match = new Match('f2f3 e7e5 g2g4');
    match.go(...think({ fen: match.fen, level }));
    expect(match.end).toBe('lost');
  });

  it.each(LEVELS)('%s always plays a move that is allowed', (level) => {
    const other = new Match('e2e4');
    for (let n = 0; n < 8 && !other.end; n++) {
      const [from, to] = think({ fen: other.fen, level });
      expect(other.from(from)).toContain(to);
      other.go(from, to);
    }
  });
});
