/**
 * The story so far: "Where was I?" and "What happened before this one?" are questions like any other, asked of the
 * same librarian. Only for these the librarian tells what happens in a book, up to where they are and no further
 * (backend ai/librarian.py, STORY).
 */
import type { Book, Library } from '../data/library';
import { heldIn } from '../data/types';
import { isForReading, isStory } from './kinds';
import type { Exchange } from './talk';

/** Up to where they are in this book, or everything before this volume. */
export type Story = 'here' | 'before';

const HERE = 'Where was I?';
const BEFORE = 'What happened before this one?';

const ASKED: [Story, RegExp][] = [
  ['before', /\bhappen(?:ed|s) (?:before (?:this|it)\b|in the (?:previous|earlier|last|other|first) (?:\w+ )?(?:books?|volumes?|parts?|ones?)\b|in the (?:books?|volumes?|parts?|ones?) before)|\bin die vorige (?:boeke?|dele?) gebeur/i],
  ['here', /\bwhere was i(?=\s*[?.!,]|$| in\b| with\b| again\b)|\bstory so far\b|\bhappened so far\b|\bwaar was ek\b|\btot (?:dusver|nou toe|hier) gebeur/i],
];
const asked = (text: string) => ASKED.find(([, how]) => how.test(text))?.[0];

/** Whether this asks for the story. The librarian may have asked first where they are: then the answer to that does too. */
export function storyIn(all: Pick<Exchange, 'heard' | 'about' | 'said'>[]): Story | undefined {
  const [last, now] = [all.at(-2), all.at(-1)];
  if (!now) return undefined;
  const goesOn = last && last.about === now.about && /\?\s*$/.test(last.said.at(-1)?.text ?? '');
  return asked(now.heard) ?? (goesOn ? storyIn(all.slice(0, -1)) : undefined);
}

/** Whether how far they are is worth knowing: they are reading it, and it tells a story. */
export const isUnderway = (book: Book) => book.mine?.status === 'reading' && isStory(book) && isForReading(book);

/** Whether other volumes come before it. A volume that begins with the first one has nothing before it. */
const isLater = (library: Library, { work }: Book) =>
  library.seriesWith(work.id).some(({ volumes }) => {
    const numbers = volumes.flatMap((v) => (heldIn(v) === work.id && !v.extra && v.number !== undefined ? [v.number] : []));
    return numbers.length > 0 && Math.min(...numbers) > 1;
  });

/** What they can ask about the story of this book, as things are now. */
export function storyQuestions(library: Library, book: Book): string[] {
  const { mine } = book;
  if (!isStory(book) || !isForReading(book) || (mine?.status && !['unread', 'want', 'reading'].includes(mine.status))) return [];
  return [...(mine?.status === 'reading' && mine.reached ? [HERE] : []), ...(isLater(library, book) ? [BEFORE] : [])];
}

/** On the outside of the slip that keeps such a talk in the book: whoever pulls it out may not have come so far. */
export const storyTitle = (story: Story, reached?: string) => (story === 'before' ? 'What happened before this one' : `The story so far${reached ? `, up to: ${reached}` : ''}`);
