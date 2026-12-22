/** When are two titles the same book? The rules of backend metadata/matching.py, in short. */
import { fold } from '../data/library';

const ARTICLES = new Set(['a', 'an', 'the', 'de', 'het', 'een', 'die', 'n', 'der', 'das', 'le', 'la', 'les', 'un', 'une', 'el']);
const PARTICLES = new Set(['van', 'von', 'der', 'den', 'de', 'du', 'da', 'di', 'la', 'le', 'ten', 'ter']);

const words = (text: string) => fold(text.replace(/&/g, ' and ')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Remembers the answers: a shelf of new books is compared with the same titles and names over and over. */
function once<T>(work: (text: string) => T): (text: string) => T {
  const known = new Map<string, T>();
  return (text) => {
    let answer = known.get(text);
    if (answer === undefined) known.set(text, (answer = work(text)));
    return answer;
  };
}

let [row, next] = [new Uint16Array(256), new Uint16Array(256)];

/** 1 for equal, 0 for nothing in common: twice the shared letters over all letters. */
function alike(a: string, b: string): number {
  if (!a || !b) return 0;
  if (b.length >= row.length) [row, next] = [new Uint16Array(b.length * 2), new Uint16Array(b.length * 2)];
  row.fill(0, 0, b.length + 1);
  for (let i = 0; i < a.length; i++) {
    const letter = a.charCodeAt(i);
    for (let j = 1; j <= b.length; j++) next[j] = letter === b.charCodeAt(j - 1) ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    [row, next] = [next, row];
  }
  return (2 * row[b.length]) / (a.length + b.length);
}

/** A title as it is compared: its words in order, its words sorted (they may have been read in another order), and its letters sorted. */
interface Form {
  text: string;
  sorted: string;
  letters: string;
}

/** The most two titles can be alike: the letters both have, in whatever order. Much quicker to count than to compare them. */
function atMost({ letters: a }: Form, { letters: b }: Form): number {
  let both = 0;
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    const [x, y] = [a.charCodeAt(i), b.charCodeAt(j)];
    if (x === y) both++;
    if (x <= y) i++;
    if (y <= x) j++;
  }
  return (2 * both) / (a.length + b.length);
}

const close = (a: Form, b: Form, least: number) => (atMost(a, b) < least ? 0 : Math.max(alike(a.text, b.text), alike(a.sorted, b.sorted)));

const clean = (text: string) => {
  const all = words(text);
  return all.length > 1 && ARTICLES.has(all[0]) ? all.slice(1) : all;
};
/** The title itself and what follows it: "The Two Towers: being the second part". A list of titles, "Emma; Persuasion", is one title. */
const halves = once((title) => title.replace(/,\s*(the|a|an|die|de|het|le|la)\s*$/i, '').split(/\s*(?::|\(|\[|\s[-–—]\s)\s*(.*)/s));

/** The whole title, and what comes before a subtitle. */
const forms = once((title): Form[] =>
  [clean(halves(title).join(' ')), clean(halves(title)[0])]
    .filter((f) => f.length)
    .map((f) => ({ text: f.join(' '), sorted: [...f].sort().join(' '), letters: [...f.join(' ')].sort().join('') })),
);

const COUNTED = [['i', 'one', 'first'], ['ii', 'two', 'second'], ['iii', 'three', 'third'], ['iv', 'four', 'fourth'], ['v', 'five', 'fifth'], ['vi', 'six', 'sixth'], ['vii', 'seven', 'seventh'], ['viii', 'eight', 'eighth'], ['ix', 'nine', 'ninth'], ['x', 'ten', 'tenth'], ['xi', 'eleven', 'eleventh'], ['xii', 'twelve', 'twelfth']];
/** In digits, or written out where a part is numbered: "Part Two", "Vol. II". */
const numbers = once((text) => {
  const parts = [...words(text).join(' ').matchAll(/\b(?:part|volume|vol|book|deel|boek) (\p{L}+)/gu)].flatMap(([, said]) => {
    const n = COUNTED.findIndex((names) => names.includes(said)) + 1;
    return n ? [String(n)] : [];
  });
  return new Set([...(text.match(/\d+/g) ?? []), ...parts]);
});
const isWithin = (a: Set<string>, b: Set<string>) => [...a].every((n) => b.has(n));

/** Volume 3 is not volume 4, and two titles that begin with the name of their series and go on in another way are two books. */
function clash(asked: string, title: string, subtitle = ''): boolean {
  const [a, b] = [numbers(asked), numbers(`${title} ${subtitle}`)];
  if (!isWithin(a, b) && !isWithin(b, a)) return true; // one may say more than the other
  const [one, other] = [asked, title].map((t) => clean(halves(t)[1] ?? '').join(' '));
  return Boolean(one && other) && alike(one, other) < 0.7;
}

/** How alike two titles are. What is less alike than `least` may come out as 0. */
export function sameTitle(asked: string, title: string, subtitle?: string, least = 0): number {
  const ours = [...forms(title), ...(subtitle ? forms(`${title}: ${subtitle}`) : [])];
  let best = 0;
  for (const a of forms(asked)) for (const b of ours) best = Math.max(best, close(a, b, Math.max(best, least)));
  return best && clash(asked, title, subtitle) ? best / 2 : best;
}

/** The words of a name, first name first. */
const nameParts = once((full) => {
  const name = full.replace(/,?\s+(jr|sr|ii|iii|iv)\.?\s*$/i, '');
  const straight = name.includes(',') ? name.split(',').reverse().join(' ') : name;
  const all = words(straight.replace(/\./g, '. '));
  const core = all.filter((w) => !PARTICLES.has(w));
  return core.length ? core : all;
});

export function sameName(a: string, b: string): number {
  const [x, y] = [nameParts(a), nameParts(b)];
  if (!x.length || !y.length) return 0;
  const last = alike(x.at(-1)!, y.at(-1)!);
  if (last < 0.8) return last / 2;
  const [first, second] = [x[0], y[0]];
  if (x.length < 2 || y.length < 2) return last * 0.92;
  const agree = first[0] === second[0] && (first.length === 1 || second.length === 1 || first === second || alike(first, second) > 0.6);
  return agree ? last : last * 0.4;
}

/** How well some names fit a book's authors; undefined when either side has none. */
export const sameAuthors = (asked: string[], authors: string[]): number | undefined =>
  asked.length && authors.length ? Math.max(...asked.flatMap((a) => authors.map((b) => sameName(a, b)))) : undefined;

const TITLE = 0.75; // less than this is another title

/** Title and author together, 0 to 1. */
export function sameBook(asked: { title: string; authors: string[] }, title: string, authors: string[], subtitle?: string): number {
  const score = sameTitle(asked.title, title, subtitle, TITLE);
  if (score < TITLE) return 0;
  const agreement = sameAuthors(asked.authors, authors);
  return agreement === undefined ? score * 0.96 : 0.65 * score + 0.35 * agreement;
}

/** The words on a spine that say something, without an ISBN. */
const spineWords = once((text) => new Set(words(text.replace(/\bISBN[\s\d.X-]*/gi, ' ')).filter((w) => /\d/.test(w) || (w.length > 2 && w !== 'and' && !ARTICLES.has(w)))));
const isOn = (spine: Set<string>, word: string) => spine.has(word) || (!/\d/.test(word) && [...spine].some((w) => alike(w, word) >= 0.8));

/** A title, and all the words on the spine it was read from. */
export interface Lettering {
  title: string;
  text: string;
}

/**
 * Is what was read the spine of a book of ours, whatever title was made of it? It is when what each
 * title has on its own spine is on the other one too. "Dune" may be "Dune Messiah", and volume 3 is
 * not volume 4. Of a spine in the very place where ours stood our title is enough, if it is a long one.
 */
export function sameSpine(read: Lettering, ours: Lettering, there = false): 'same' | 'maybe' | 'other' {
  const [now, then] = [spineWords(`${read.title} ${read.text}`), spineWords(ours.text)];
  const [x, y] = [now, then].map((s) => new Set([...s].filter((w) => /^\d{1,3}$/.test(w))));
  if (!isWithin(x, y) && !isWithin(y, x)) return 'other';
  const [title, name] = [[...spineWords(read.title)], [...spineWords(ours.title)].filter((w) => isOn(now, w) || isOn(then, w))];
  const [known, seen] = [title.filter((w) => isOn(then, w)).length, name.filter((w) => isOn(now, w)).length];
  if (!title.length || (!known && !seen)) return 'other';
  if (seen === name.length && (known === title.length || (there && seen > 2))) return 'same';
  return Math.max(known / title.length, seen / Math.max(1, name.length)) >= 0.5 ? 'maybe' : 'other';
}

const LOOSE = new Set(['series', 'trilogy', 'cycle', 'saga', 'chronicles', 'chronicle', 'sequence', 'novels', 'books', 'book', 'the', 'a', 'of']);
/** "The Wheel of Time series" and "Wheel of Time" are one series. */
export const seriesKey = (name: string) => words(name).filter((w) => !LOOSE.has(w)).join(' ');
