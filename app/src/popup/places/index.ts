import type { Place } from './common';
import { INSIDE } from './inside';
import { NATURE } from './nature';
import { OTHER } from './other';

export type { Place } from './common';
export const PLACES: Record<string, Place> = { ...NATURE, ...INSIDE, ...OTHER };
