/**
 * The books in an answer that aren't in the house, for the "Wish list" button under it. The librarian marks
 * them itself; when it forgot to, they are found by the way people name a book: "Piranesi by Susanna Clarke",
 * the next one of a series we collect, or what was asked to go on the list.
 */
import type { Named } from '../api';
import { sortable, type Library } from '../data/library';
import { heldIn, type Id } from '../data/types';
import type { Exchange } from './talk';
import { tidied } from './text';

const MOST = 4; // an answer that names more of them is a list, not a suggestion

const small = 'of|the|and|a|an|in|on|to|for|at|by|from|with|die|en|van|se|der|von';
const WORD = String.raw`(?:(?:Mr|Mrs|Dr|St|No)\.|\p{Lu}[\p{L}\p{N}'’-]*)`;
/** "A Wizard of Earthsea", or anything in quotes. */
const TITLE = String.raw`(?:["“*_]{1,2}([^"”*_\n]{2,80})["”*_]{1,2}|((?:${WORD}|\p{N}+)(?:[ :&-]{1,2}(?:(?:${small}) ){0,2}(?:${WORD}|\p{N}+)){0,9}))`;
const PART = String.raw`(?:(?:\p{Lu}\. ?)+|\p{Lu}[\p{L}'’-]+)`;
const NAME = String.raw`(${PART}(?:(?: |(?<=\. ))(?:(?:de|du|van|von|der|la|le) )*${PART}){1,4})`;
const WRITTEN = new RegExp(String.raw`(?<![\p{L}\p{N}])${TITLE},? (?:by|deur) ${NAME}`, 'gu');
const ABSENT = new RegExp(String.raw`(?:[Dd]o not|[Dd]on['’]t|[Dd]oes not|[Dd]oesn['’]t|[Hh]aven['’]t|[Hh]ave not) (?:have|own|got) ${TITLE}(?=[.,;:!?]|$)`, 'gu');
const PUT = new RegExp(String.raw`(?<![\p{L}])(?:[Pp]ut|[Aa]dd|[Ww]rite|[Nn]ote|[Gg]et|[Bb]uy)(?: down)? ${TITLE}`, 'gu');
/** Words that start a sentence before the title. */
const LEAD = /^(?:(?:Get|Try|Read|Buy|Take|Put|Add|Start|Then|Yes|No|Not|And|But|Or|So|For|With|Perhaps|Maybe|Also|Down) )+(?=\P{Ll})/u;

const ASKS_LIST = /\bwish ?-?list\b|\bwens ?lys|\bverlang/i;
const ASKS_BUY = /\b(buy|get|don['’]?t have|shop|koop|winkel)\b/i;
const THIS = /^(it|that|this|them|these|those|one|both|that one|this one|the (next|first|last|other) one|dit|daardie.*|hierdie.*)$/i;

/** What a series we collect still misses. */
const absent = new WeakMap<Library, Named[]>();
function missing(library: Library): Named[] {
  let all = absent.get(library);
  if (!all) {
    all = library.data.series.flatMap((s) => {
      const author = library.book(s.volumes.flatMap((v) => heldIn(v) ?? [])[0] ?? '')?.authors[0]?.name;
      return s.volumes.filter((v) => !heldIn(v)).map((v) => ({ title: v.title, ...(author && { author }) }));
    });
    absent.set(library, all);
  }
  return all;
}

/** Whether this title stands in the text as a title: a single common word at the start of a sentence doesn't count. */
function stands(text: string, title: string): number {
  const at = text.search(new RegExp(String.raw`(?<![\p{L}\p{N}])${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\p{L}\p{N}])`, 'u'));
  if (at < 0 || title.length < 4 || /\b(?:the|a|an|my|your|his|her|our|their)\s$/i.test(text.slice(0, at))) return -1; // "the Night Watch" are people
  return title.includes(' ') || /[^.!?\s"“]\s*["“]?$/.test(text.slice(0, at)) ? at : -1;
}

const shut = (text: string) => text.replace(/[.,;:!?\s]+$/, '').replace(/['’]s$/, '').trim();

export function named(library: Library, { heard, photo, said }: Pick<Exchange, 'heard' | 'photo' | 'said'>): Named[] {
  const text = said.map((s) => s.text).join('\n');
  const found: (Named & { at: number })[] = [];
  const add = (at: number, written: string, author?: string) => {
    const title = shut(written.replace(LEAD, ''));
    if (title.length > 1) found.push({ at, title, ...(author && { author: shut(author) }) });
  };
  for (const m of text.matchAll(WRITTEN)) add(m.index, m[1] ?? m[2], m[3]);
  const wanting = ASKS_LIST.test(heard) || ASKS_BUY.test(heard);
  if (photo || wanting) for (const m of text.matchAll(ABSENT)) add(m.index, m[1] ?? m[2]);
  if (wanting) for (const m of text.matchAll(PUT)) add(m.index, m[1] ?? m[2]);
  for (const volume of missing(library)) {
    const at = stands(text, volume.title);
    if (at >= 0) add(at, volume.title, volume.author);
  }
  if (!found.length && ASKS_LIST.test(heard)) {
    const wanted = /\b(?:put|add|set|sit|get)\s+(?:down\s+)?["“']?(.+?)["”']?\s+(?:on|to|onto|op)\s+(?:my|our|the|die|my|ons)\b/i.exec(heard)?.[1];
    if (wanted && !THIS.test(wanted)) add(0, tidied(wanted));
  }
  const people = new Set(library.data.authors.map((a) => sortable(a.name)));
  const seen = new Set<string>();
  return found
    .sort((a, b) => a.at - b.at || b.title.length - a.title.length)
    .filter(({ title }, _, all) => {
      const key = sortable(title);
      const part = all.some((o) => o.title !== title && sortable(o.title).includes(key) && o.title.length > title.length);
      return !part && !people.has(key) && !seen.has(key) && seen.add(key);
    })
    .slice(0, MOST)
    .map(({ at: _, ...book }) => book);
}

export const ours = (library: Library, { title, author }: Named) =>
  library.owned.some((b) => sortable(b.work.title) === sortable(title)) || Boolean(library.resembles(title, author ? [author] : []));

/** Whether a spine that nobody has confirmed yet is probably this book. A subtitle is seldom written the same way twice. */
function maybeHere(library: Library, title: string): boolean {
  const words = (text: string) => new Set(sortable(text).match(/[\p{L}\p{N}]{3,}/gu)?.filter((w) => !['the', 'and', 'for'].includes(w)));
  const mine = words(title);
  return library.data.items.some((item) => {
    if (item.kind !== 'book' || item.copy) return false;
    const read = words(item.question?.candidate?.title ?? item.label ?? '');
    return [...mine].filter((w) => read.has(w)).length > 0.6 * Math.max(mine.size, read.size);
  });
}

/** For each turn of an answer, the books to offer. `before`: what was said just before it, for "put that one on my list"; `more`: it is still being written. */
export function wishesIn(library: Library, exchange: Exchange, before?: Exchange, more = false): Named[][] {
  const { said, heard } = exchange;
  const marked = said.map((turn) => (turn.wishes ?? []).filter((w) => !ours(library, w)));
  if (more || marked.some((m) => m.length)) return marked;
  let found = named(library, exchange).filter((w) => !ours(library, w) && !maybeHere(library, w.title));
  if (!found.length && before && ASKS_LIST.test(heard)) found = wishesIn(library, before).flat().slice(-1);
  const at = Math.max(0, said.findIndex((turn) => found.some(({ title }) => turn.text.includes(title))));
  return said.map((_, n) => (n === at ? found : []));
}

/** Titles on the list already. */
export const wished = (library: Library, title: string): Id | undefined => library.data.wishlist.find((w) => sortable(w.title) === sortable(title))?.id;
