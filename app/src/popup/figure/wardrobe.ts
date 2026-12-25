/** Everything there is to put on. */
import { OUTFITS } from './clothes';
import { COSTUMES } from './costumes';

export const WARDROBE = { ...OUTFITS, ...COSTUMES };
export type Worn = keyof typeof WARDROBE;
