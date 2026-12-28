import { ABROAD } from './abroad';
import { CELLARS } from './cellars';
import type { Place } from './common';
import { FURTHER } from './further';
import { INSIDE } from './inside';
import { MORE } from './more';
import { NATURE } from './nature';
import { OTHER } from './other';
import { ROOMS } from './rooms';
import { SQUARES } from './squares';
import { TALES } from './tales';
import { TOWN } from './town';
import { WORLDS } from './worlds';

export type { Place } from './common';
export const PLACES: Record<string, Place> = { ...NATURE, ...INSIDE, ...TOWN, ...OTHER, ...ROOMS, ...ABROAD, ...MORE, ...FURTHER, ...TALES, ...WORLDS, ...CELLARS, ...SQUARES };
