import { ABROAD } from './abroad';
import type { Place } from './common';
import { INSIDE } from './inside';
import { NATURE } from './nature';
import { OTHER } from './other';
import { ROOMS } from './rooms';
import { TOWN } from './town';

export type { Place } from './common';
export const PLACES: Record<string, Place> = { ...NATURE, ...INSIDE, ...TOWN, ...OTHER, ...ROOMS, ...ABROAD };
