/** What a librarian makes of your taste, in the preview: the same question as the server asks (backend ai/taste.py), answered by Claude. */
import type { Library } from '../data/library';
import { claude, explain, inTime } from './claude';
import { read } from './club';
import { fill, member, type Prompts } from './librarian';

/** Of a long list some from everywhere in it, and not only the first letters of the alphabet. */
const spread = (titles: string[], most: number) => titles.filter((_, n) => n % Math.ceil(titles.length / most) === 0);

/** Everything they said about their books, one line for every kind of answer. */
export function marksIn({ data }: Library, { marks }: Prompts['taste']): string {
  const mine = new Map(data.states.filter((s) => s.user === data.me).map((s) => [s.work, s]));
  const writers = new Map(data.authors.map((a) => [a.id, a.name]));
  const told = new Map<string, string[]>(marks.map(([key]) => [key, []]));
  for (const work of data.works) {
    let { status, rating }: { status?: string; rating?: number } = mine.get(work.id) ?? {};
    if (rating === 5 && (!status || status === 'read' || status === 'unread')) [status, rating] = ['loved', undefined];
    else if (rating && (!status || status === 'unread')) status = 'read';
    const by = work.authors?.length ? ` by ${writers.get(work.authors[0])}` : '';
    told.get(status ?? '')?.push(`${work.title}${by}${rating ? ` (${rating} of 5 stars)` : ''}`);
  }
  return marks.flatMap(([key, name, most]) => (told.get(key)!.length ? [`${name}: ${spread(told.get(key)!, most).join('; ')}.`] : [])).join('\n');
}

export const knownIn = ({ memories }: Library) => memories.map((m) => `- ${m.text}`).join('\n');

export function tasteWords(prompts: Prompts, who: string, library: Library): string {
  const { question, nothing } = prompts.taste;
  const teller = who in prompts.personas ? who : 'nell';
  const turn = library.data.states.filter((s) => s.user === library.data.me).length;
  return fill(question, { who: member(prompts, teller, turn), marks: marksIn(library, prompts.taste) || nothing, known: knownIn(library) || nothing });
}

const PATIENCE = 90; // seconds, as with the server (api.ts)

export async function theirTaste(who: string, library: Library, prompts: Prompts, signal?: AbortSignal | null) {
  try {
    const sample = await claude();
    const { text } = await inTime(PATIENCE, (mine) => sample(tasteWords(prompts, who, library), { cache: false, signal: mine, modelTier: 'default', ...(prompts.model && { model: prompts.model }) }), signal);
    return read(text);
  } catch (error) {
    throw explain(error);
  }
}
