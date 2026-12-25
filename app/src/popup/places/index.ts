import type { Place } from './common';
import { INSIDE } from './inside';
import { NATURE } from './nature';

export type { Place } from './common';
export const PLACES: Record<string, Place> = { ...NATURE, ...INSIDE };
