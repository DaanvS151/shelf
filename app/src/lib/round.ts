/** A round of questions, and the way back through what was done with them. */
import type { Id } from '../data/types';

export interface Step {
  id: Id;
  /** It was only put off. */
  later?: true;
  undo: () => void;
}

/** The questions still to answer: what was put off comes last, the longest ago first. */
export function inLine<T extends { id: Id }>(round: T[], steps: Pick<Step, 'id' | 'later'>[]): T[] {
  const left = round.filter((i) => !steps.some((s) => s.id === i.id && !s.later));
  const putOff = (i: T) => steps.findLastIndex((s) => s.id === i.id);
  return left.map((i) => ({ i, at: putOff(i) })).sort((a, b) => a.at - b.at).map(({ i }) => i);
}
