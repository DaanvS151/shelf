/**
 * The scenes of a book as a pop-up. Those of the books that were here when the preview was made travel with the page.
 * For any other book Claude is asked the same as on the server (backend ai/popups.py), and the account keeps the answer.
 */
import type { Library } from '../data/library';
import type { Id } from '../data/types';
import { missed } from '../lib/diary';
import { kindsOf } from '../lib/kinds';
import { recipeIn, type Recipe } from '../popup/recipe';
import { account, soon } from './changes';
import { claude, explain, inTime, Trouble } from './claude';
import { fill, type Prompts } from './librarian';

const LIST = 'lists/popups';
const PATIENCE = 80; // seconds
const ABOUT = 1500; // characters
const NAMES: Record<string, string> = { space: 'science fiction', past: 'historical novel', lives: 'true story' };

let shipped: Promise<Record<Id, Recipe>> | undefined;
const ready = () =>
  (shipped ??= fetch('./data/popups.json').then((r) => {
    if (!r.ok && r.status !== 404) throw new Error(`popups: ${r.status}`);
    return (r.ok ? r.json() : {}) as Record<Id, Recipe>; // it may be made without them
  }));

export async function scenesOf(id: Id, library: Library, prompts: Prompts, signal?: AbortSignal | null): Promise<Recipe> {
  const here = await ready().catch((error: unknown) => {
    shipped = undefined;
    missed('the pop-ups that came along', undefined)(error);
    return {} as Record<Id, Recipe>;
  });
  if (here[id]) return here[id];
  const mine = await soon(account().catch(() => undefined), 5000);
  const before = mine && (await soon(mine.read<Recipe>(`${LIST}/${id}`).catch(() => undefined), 5000));
  if (before?.openings?.length) return before;
  const recipe = await written(id, library, prompts, signal);
  if (recipe.openings.length) void mine?.write(`${LIST}/${id}`, recipe).catch(missed('keeping a pop-up', undefined));
  return recipe;
}

/** The question, with everything in it that can be cut from paper. */
export async function popupWords(id: Id, library: Library, prompts: Prompts): Promise<string> {
  const { WORDS } = await import('../popup');
  const { work, byline, ...book } = library.book(id)!;
  return fill(prompts.popup, {
    title: work.title,
    author: byline || 'an unknown writer',
    kinds: kindsOf({ work, byline, ...book }).map((key) => NAMES[key] ?? key).join(', ') || 'nothing',
    about: work.about?.slice(0, ABOUT) ?? 'nothing',
    places: Object.entries(WORDS.places).map(([name, when]) => `- ${name}: ${when}`).join('\n'),
    things: WORDS.things.join(', '),
    ...Object.fromEntries((['people', 'does', 'holds', 'looks'] as const).map((kind) => [kind, WORDS[kind].join(', ')])),
  });
}

async function written(id: Id, library: Library, prompts: Prompts, signal?: AbortSignal | null): Promise<Recipe> {
  if (!library.book(id) || !prompts.popup) return { openings: [] };
  try {
    const { PLACES } = await import('../popup');
    const words = await popupWords(id, library, prompts);
    const sample = await claude();
    return await inTime(PATIENCE, async (late) => {
      for (let n = 1; ; n++) {
        const { text } = await sample(words, { cache: false, signal: late, modelTier: 'default', ...(prompts.model && { model: prompts.model }) });
        const recipe = recipeIn(told(text), (name) => name in PLACES);
        if (recipe) return recipe;
        if (n === 2) throw new Trouble('garbled');
      }
    }, signal);
  } catch (error) {
    throw explain(error);
  }
}

/** The JSON in an answer, whatever stands around it. */
function told(text: string): unknown {
  try {
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    return undefined;
  }
}

export async function forget() {
  const mine = await account().catch(() => undefined);
  const found = await mine?.list(LIST).catch(() => undefined);
  await Promise.all(found?.docs.map(([id]) => mine!.remove(`${LIST}/${id}`)) ?? []).catch(missed('erasing the pop-ups', undefined));
}
