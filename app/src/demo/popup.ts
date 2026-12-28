/**
 * The scenes of a book as a pop-up. They travel with the page: each of them was drawn, read and looked up before it went along
 * (tools/popups). Nothing is made up on the spot here, because nobody would have checked it. The server at home can still
 * have one written (backend ai/popups.py).
 */
import type { Id } from '../data/types';
import type { Recipe } from '../popup/recipe';
import { account, soon } from './changes';
import { missed } from '../lib/diary';

const LIST = 'lists/popups'; // what Claude wrote here before that, in the account

let shipped: Promise<Record<Id, Recipe>> | undefined;
const ready = () =>
  (shipped ??= fetch('./data/popups.json').then((r) => {
    if (!r.ok && r.status !== 404) throw new Error(`popups: ${r.status}`);
    return (r.ok ? r.json() : {}) as Record<Id, Recipe>; // it may be made without them
  }));

/** Without openings when there is none of this book. It fails only when they couldn't be fetched. */
export async function scenesOf(id: Id): Promise<Recipe> {
  const here = await ready().catch((error: unknown) => {
    shipped = undefined; // another time it may work
    throw error;
  });
  if (here[id]) return here[id];
  const mine = await soon(account().catch(() => undefined), 5000);
  const before = mine && (await soon(mine.read<Recipe>(`${LIST}/${id}`).catch(() => undefined), 5000));
  return before?.openings?.length ? before : { openings: [] };
}

/** Which books have some. */
export async function all(): Promise<Id[]> {
  const here = await ready().catch((error: unknown) => {
    shipped = undefined;
    throw error;
  });
  return Object.keys(here).filter((id) => here[id].openings.length);
}

export async function forget() {
  const mine = await account().catch(() => undefined);
  const found = await mine?.list(LIST).catch(() => undefined);
  await Promise.all(found?.docs.map(([id]) => mine!.remove(`${LIST}/${id}`)) ?? []).catch(missed('erasing the pop-ups', undefined));
}
