import { describe, expect, it } from 'vitest';
import { PERSONAS } from '../../../lib/persona';
import chirps from '../chirps.json';
import { balance, Chatter, occasionOf, type Lines, type Occasion } from './chatter';
import { square } from './games';
import { PLAYS } from './levels';
import { Match } from './match';

const lines = chirps as Lines;
const EVERY: Occasion[] = ['hello', 'resume', 'takes', 'takesBig', 'loses', 'losesBig', 'checks', 'checked', 'castles', 'crowned', 'crowns', 'ahead', 'behind', 'slow', 'back', 'won', 'lost', 'draw', 'leave', 'asideGood', 'asideBad', 'asideEnd', 'shelf'];
const match = (moves: string) => new Match(moves);
/** The last of these moves, for whoever has Black. */
const last = (moves: string) => {
  const all = moves.split(' ');
  const game = match(all.slice(0, -1).join(' '));
  const [from, to] = [square(all.at(-1)!.slice(0, 2)), square(all.at(-1)!.slice(2))];
  const step = game.go(from, to);
  return { step, game, ...occasionOf(step, game) };
};

describe('what is said over a game', () => {
  it('everybody has something for every occasion, short enough for a bubble', () => {
    for (const { key } of PERSONAS) {
      expect(PLAYS[key], key).toBeTruthy();
      for (const is of EVERY) {
        expect(lines[key]?.[is]?.length, `${key} ${is}`).toBeGreaterThan(0);
        for (const text of lines[key]![is]!) {
          expect(text.length, text).toBeLessThan(150);
          expect(text).not.toMatch(/—|;/);
          if (text.includes('{')) expect(text).toMatch(/\{piece\}/);
        }
      }
    }
  });

  it('goes with the move', () => {
    expect(last('e2e4').is).toBeUndefined();
    expect(last('e2e4 d7d5 e4d5')).toMatchObject({ is: 'loses', piece: 'pawn' });
    expect(last('e2e4 d7d5 e4d5 d8d5')).toMatchObject({ is: 'takes', piece: 'pawn' });
    expect(last('e2e4 d7d5 e4d5 d8d5 b1c3 a7a6 c3d5')).toMatchObject({ is: 'losesBig', piece: 'queen' });
    expect(last('f2f3 e7e5 g2g4 d8h4').is).toBe('won');
    expect(balance(match('e2e4 d7d5 e4d5 d8d5 b1c3 a7a6 c3d5'))).toBe(-9);
  });

  it('says nothing about a move with nothing in it, and nothing small interrupts what is being read', () => {
    let now = 0;
    const chatter = new Chatter({ x: { takes: ['the {piece}'], won: ['mine'] } }, () => 0, () => now);
    const { step, game } = last('e2e4');
    expect(chatter.after('x', step, game)).toBeUndefined();
    expect(chatter.say('x', 'takes', 'knight')).toBe('the knight');
    expect(chatter.say('x', 'takes', 'knight')).toBeUndefined();
    expect(chatter.say('x', 'won')).toBe('mine');
    now += 5000;
    expect(chatter.say('x', 'takes', 'rook')).toBe('the rook');
    expect(chatter.say('nobody', 'won')).toBeUndefined();
  });
});
