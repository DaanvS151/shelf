/** A round of questions, and the way back through what was done with them. */
import type { Id } from '../data/types';

export interface Step {
  id: Id;
  /** It was left for later. */
  later?: true;
  undo: () => void;
}

/** The questions still to come. What is answered goes, and so does what is left for later: that is for another round. */
export const inLine = <T extends { id: Id }>(round: T[], steps: Pick<Step, 'id'>[]): T[] => round.filter((i) => !steps.some((s) => s.id === i.id));
