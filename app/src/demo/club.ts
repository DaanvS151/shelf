/** The book club in the preview: the same questions as the server asks them (backend ai/club.py), answered by Claude. */
import type { Library } from '../data/library';
import { claude, explain, Trouble } from './claude';
import { aboutThem, asPerson, calledOf, fill, member, namesOf, regard, type Prompts } from './librarian';

export interface ClubAsked {
  what: 'mind' | 'reply' | 'vote' | 'after' | 'plan' | 'stop';
  who?: string;
  others?: string;
  book?: string;
  about?: string;
  talk?: string;
  last?: string;
  remark?: string;
  thought?: string;
  since?: string;
  screen?: string;
  house?: boolean;
  everybody?: boolean;
  /** They have hardly said a word lately, or a good deal more than the others; or they take somebody past the shelves. */
  floor?: 'quiet' | 'much' | 'round';
  /** What stands on those shelves, a numbered line each. */
  books?: string;
}

const SAMPLE = 90; // titles of the house

/** "Dune by Frank Herbert", spread over the house; others with another `chance`. */
function someTitles({ owned }: Library, chance: number): string {
  const step = Math.max(1, Math.floor(owned.length / SAMPLE));
  return owned
    .filter((_, n) => n % step === chance % step)
    .slice(0, SAMPLE)
    .map(({ work, authors }) => `${work.title}${authors[0] ? ` by ${authors[0].name}` : ''}`)
    .join('; ');
}

export function clubWords(prompts: Prompts, asked: ClubAsked, library?: Library): string {
  const { club } = prompts;
  const part = (text: string, name: string, value?: string) => (value ? fill(text, { [name]: value }) : '');
  const talk = asked.talk ?? '';
  if (asked.what === 'after') return fill(club.after, { since: part(club.known, 'since', asked.since), book: asked.book ? `, about ${asked.book}` : '', talk });
  const who = asked.who ?? 'nell';
  const them = part(club.them ?? '', 'them', library && aboutThem(library));
  if (asked.what === 'plan') {
    const [other] = (asked.others ?? '').split(',');
    const [first, second] = [who, other].map((key) => asPerson(prompts, key, talk.length));
    const regards = `- ${regard(prompts, who, other)}\n- ${regard(prompts, other, who)}`;
    return fill(club.plan ?? '', { one: calledOf(prompts, who), two: calledOf(prompts, other), first, second, regards, books: asked.books ?? '', them });
  }
  const themselves = member(prompts, who, talk.length);
  if (asked.what === 'mind') return fill(club.mind, { who: themselves, book: asked.book ?? '', about: asked.about ? ` What the family's catalogue says of it: ${asked.about}` : '' });
  const others = (asked.others ?? '').split(',').filter((key) => key !== who && key in prompts.personas);
  const { lines } = prompts.personas[who];
  const voice = lines.length && fill(prompts.heard, { who: calledOf(prompts, who), lines: [0, 1, 2].slice(0, lines.length).map((n) => lines[(talk.length + n) % lines.length]).join(' / ') });
  return fill(asked.what === 'vote' ? club.vote : asked.what === 'stop' ? (club.stop ?? '') : club.reply, {
    who: voice ? `${themselves}\n\n${voice}` : themselves,
    others: namesOf(prompts, others),
    thought: part(club.thought, 'thought', asked.thought),
    screen: part(club.screen, 'screen', asked.screen),
    house: part(club.house, 'house', asked.house && library ? someTitles(library, talk.length) : ''),
    them,
    talk: asked.what === 'stop' && !talk ? (club.walk ?? '') : talk,
    book: asked.book ?? '',
    regards: others.map((other) => `- ${regard(prompts, who, other)}`).join('\n'),
    since: part(club.since, 'since', asked.since),
    last: asked.last ?? '',
    remark: asked.remark ?? '',
    everybody: asked.everybody ? club.everybody : fill((asked.floor && club[asked.floor]) ?? '', { book: asked.book ?? '' }),
  });
}

/** The answer is JSON, perhaps with something around it. */
export function read(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Record<string, unknown>;
  } catch {
    throw new Trouble('');
  }
}

export async function inTheClub(asked: ClubAsked, library: Library, prompts: Prompts, signal?: AbortSignal | null) {
  try {
    const sample = await claude();
    const { text } = await sample(clubWords(prompts, asked, library), { cache: false, signal: signal ?? undefined, modelTier: 'default', ...(prompts.model && { model: prompts.model }) });
    return read(text);
  } catch (error) {
    throw explain(error);
  }
}
