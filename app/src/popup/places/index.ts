import type { Place } from './common';
import { NATURE } from './nature';
import { TOWN } from './town';

export type { Place } from './common';
export const PLACES: Record<string, Place> = { ...NATURE, ...TOWN };
