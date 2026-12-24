/** Words somebody types in the search that name a list of books and not a book: "lent out", "wish list", "crime". */
import { words, type Library } from '../data/library';
import type { Reading } from '../data/types';
import { kindsOf, KINDS, type Kind } from './kinds';
import { plural } from './text';

export interface List {
  name: string;
  line: string;
  to: string;
}

const count = (n: number) => (n ? plural(n, 'book') : 'Nothing at the moment');
const withThis = (library: Library, is: (reading: Reading) => boolean) => library.owned.filter((b) => b.mine && is(b.mine)).length;

/** What each list may be called, and where it is. */
const LISTS: [called: RegExp, name: string, to: string, (library: Library) => number][] = [
  [/^(lent|lent out|loans?|on loan|borrowed|off the shel(f|ves)|taken out)$/, 'Off the shelves', '/lent', (l) => l.aside.length],
  [/^(wish|wishes|wish ?list|wanted)$/, 'Wish list', '/wishes', (l) => l.data.wishlist.length],
  [/^(reading|(books )?(im|i am|you are) reading|reading now)$/, 'Reading', '/books?show=reading', (l) => withThis(l, (r) => r.status === 'reading')],
  [/^(want to read|to read|unread)$/, 'Want to read', '/books?show=want', (l) => withThis(l, (r) => r.status === 'want')],
  [/^(read|have read|books ive read|finished)$/, 'Read', '/books?show=read', (l) => withThis(l, (r) => r.status === 'read')],
  [/^((my |with )?notes?)$/, 'With notes', '/books?show=notes', (l) => withThis(l, (r) => Boolean(r.notes))],
];

/** Other words for a kind. */
const ALSO: Record<string, string> = { crime: 'detectives mysteries whodunit krimi', space: 'scifi sf', plays: 'poetry theatre drama gedigte', love: 'romances', funny: 'humour comedies', children: 'kids kinderboeke', lives: 'biographies autobiographies memoirs', food: 'cookery recipes kookboeke' };
const ANY = new Set(['book', 'books', 'story', 'stories', 'novel', 'novels', 'and', 'old', 'true', 'the', 'some', 'n', 's']);

export function listsFor(text: string, library: Library): List[] {
  const typed = words(text);
  const said = typed.join(' ');
  const lists = LISTS.filter(([called]) => called.test(said)).map(([, name, to, of]) => ({ name, to, line: count(of(library)) }));
  const telling = typed.filter((w) => !ANY.has(w));
  if (telling.join('').length < 4) return telling.join('') === 'sf' ? kinds(library, ['sf']) : lists;
  return [...lists, ...kinds(library, telling)];
}

/** The words that give a kind away. */
export const calledBy = ({ key, name, say }: Kind) => words(`${name} ${say} ${ALSO[key] ?? ''}`).filter((w) => !ANY.has(w));

/** Each word that was typed begins one in the name of the kind. */
function kinds(library: Library, typed: string[]): List[] {
  return KINDS.flatMap((kind) => {
    const { key, name } = kind;
    const called = calledBy(kind);
    if (!typed.every((w) => called.some((one) => one.startsWith(w)))) return [];
    const n = library.owned.filter((b) => kindsOf(b).includes(key)).length;
    return n ? [{ name, line: count(n), to: `/books?kind=${key}` }] : [];
  });
}
