import { ai } from 'js-chess-engine';
import type { Level } from './levels';
import type { Square } from './games';

/** How far it looks ahead, and by how many hundredths of a pawn a move may be worse than the best, so that no two games are alike. */
const HOW: Record<Level, { level: number; randomness: number }> = {
  Easy: { level: 1, randomness: 60 },
  Medium: { level: 3, randomness: 25 },
  Hard: { level: 4, randomness: 8 },
};

export interface Question {
  fen: string;
  level: Level;
}

export function think({ fen, level }: Question): [Square, Square] {
  const [[from, to]] = Object.entries(ai(fen, { ...HOW[level], play: false }).move);
  const square = (name: string) => name.toUpperCase().charCodeAt(0) - 65 + (Number(name[1]) - 1) * 8;
  return [square(from), square(to)];
}
