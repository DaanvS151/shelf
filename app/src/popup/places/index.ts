import type { Place } from './common';
import { NATURE } from './nature';
import { OTHER } from './other';

export type { Place } from './common';
export const PLACES: Record<string, Place> = { ...NATURE, ...OTHER };
