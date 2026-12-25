/**
 * Which book a number in an answer is about. Now and then it is the wrong one: when the words right
 * before it are the whole title of another book in the house, it is that book. In every other case
 * the number counts.
 */
import type { Library } from '../data/library';
import type { Id } from '../data/types';

const bare = (text: string) => text.replace(/[*_]+/g, '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[\s"')\],;:.]+$/, '');
const LETTER = /[\p{L}\p{N}]/u;

/** `text`: what was said since the last number; `asked`: the question, with the title of what it is about. */
export function bookMeant(library: Library, marked: Id, text: string, asked = ''): Id {
  const own = bare(library.works.get(marked)?.title ?? '');
  const words = bare(text);
  if (!own || !words || words.includes(own) || bare(asked).includes(own)) return marked;
  let found: { id: Id; title: string } | undefined;
  let twice = false;
  for (const { work } of library.owned) {
    const title = bare(work.title);
    if (!title || !words.endsWith(title) || LETTER.test(words.at(-title.length - 1) ?? '')) continue;
    if (title.length === found?.title.length) twice = true;
    else if (title.length > (found?.title.length ?? 0)) [found, twice] = [{ id: work.id, title }, false];
  }
  return found && !twice ? found.id : marked;
}

/** Without anything that looks like a mark: in the book club only whoever answers first writes them, and nobody should read or hear one. */
export const withoutMarks = (text: string) =>
  text.replace(/\s*(?:\[\s*(?:[+!*–—−-]|[bosm]\d|(?:remember|memory|noted?|forget|onthou|vergeet|wish)\b)(?:[^[\]\n]|\[[^[\]\n]*\])*(?:\]|$)|\(\s*[bosm]\d+\s*\))/gi, '');

/** A book that isn't here, with the mark a librarian writes after it. */
export const withMark = (title: string, author?: string) => `${title} [+${[title, author].filter(Boolean).join(' | ')}]`;

/** The books in an answer without a single number: every whole title of two words or more, as it is written. */
export function booksIn(library: Library, text: string): Id[] {
  const titles = new Map<string, Id | undefined>(); // none where two books have the same title
  for (const { work } of library.owned) titles.set(bare(work.title), titles.has(bare(work.title)) ? undefined : work.id);
  let words = bare(text);
  const found: [at: number, id: Id][] = [];
  for (const [title, id] of [...titles].sort(([a], [b]) => b.length - a.length)) {
    const at = title.includes(' ') ? words.indexOf(title) : -1;
    if (at < 0 || LETTER.test(words[at - 1] ?? '') || LETTER.test(words[at + title.length] ?? '')) continue;
    words = words.replaceAll(title, '\0'.repeat(title.length)); // a shorter title inside it is not meant
    if (id) found.push([at, id]);
  }
  return found.sort(([a], [b]) => a - b).map(([, id]) => id);
}
