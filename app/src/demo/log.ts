/**
 * The log of problems (lib/diary.ts) in the preview: a document with the account, beside the choices, so that whoever
 * maintains this page can read there what went wrong. Without an account it lasts as long as the page.
 */
import { keepIn, type Kept } from '../lib/diary';
import { account } from './changes';
import { known } from './choices';

const PLACE = 'log';

export async function keepWithAccount(): Promise<void> {
  await known; // one of the choices is whether there is a log
  const mine = await account();
  if (mine) await keepIn({ read: () => mine.read<Kept>(PLACE), write: (log) => mine.write(PLACE, log) });
}
