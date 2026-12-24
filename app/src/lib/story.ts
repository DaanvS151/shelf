/**
 * The story so far: "Where was I?" is a question like any other, asked of the same librarian. Only for this one the
 * librarian tells what happens in a book, up to where they are and no further (backend ai/librarian.py, STORY).
 */
import type { Book } from '../data/library';
import { isForReading, isStory } from './kinds';
import type { Exchange } from './talk';

export const WHERE_WAS_I = 'Where was I?';

const ASKED = /\bwhere was i(?=\s*[?.!,]|$| in\b| with\b| again\b)|\bstory so far\b|\bhappened so far\b|\bwaar was ek\b|\btot (?:dusver|nou toe|hier) gebeur/i;

/** Whether this asks for the story. The librarian may have asked first where they are: then the answer to that does too. */
export function asksForStory(all: Pick<Exchange, 'heard' | 'about' | 'said'>[]): boolean {
  const [last, now] = [all.at(-2), all.at(-1)];
  if (!now) return false;
  if (ASKED.test(now.heard)) return true;
  const goesOn = last && last.about === now.about && /\?\s*$/.test(last.said.at(-1)?.text ?? '');
  return Boolean(goesOn) && asksForStory(all.slice(0, -1));
}

/** Whether how far they are is worth knowing: they are reading it, and it tells a story. */
export const isUnderway = (book: Book) => book.mine?.status === 'reading' && isStory(book) && isForReading(book);

/** Whether they can ask where they were: once it is known how far they are. */
export const canCatchUp = (book: Book) => isUnderway(book) && Boolean(book.mine!.reached);

/** On the outside of the slip that keeps such a talk in the book: whoever pulls it out may not have come so far. */
export const storyTitle = (reached?: string) => `The story so far${reached ? `, up to: ${reached}` : ''}`;
