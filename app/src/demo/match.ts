/** When are two titles the same book? The rules of backend metadata/matching.py, in short. */
import { fold } from '../data/library';

const ARTICLES = new Set(['a', 'an', 'the', 'de', 'het', 'een', 'die', 'n', 'der', 'das', 'le', 'la', 'les', 'un', 'une', 'el']);
const PARTICLES = new Set(['van', 'von', 'der', 'den', 'de', 'du', 'da', 'di', 'la', 'le', 'ten', 'ter']);

const words = (text: string) => fold(text.replace(/&/g, ' and ')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** 1 for equal, 0 for nothing in common: twice the shared letters over all letters. */
export function alike(a: string, b: string): number {
  if (!a || !b) return 0;
  let row = new Uint16Array(b.length + 1);
  for (const x of a) {
    const next = new Uint16Array(b.length + 1);
    for (let j = 1; j <= b.length; j++) next[j] = x === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    row = next;
  }
  return (2 * row[b.length]) / (a.length + b.length);
}

const close = (a: string[], b: string[]) => Math.max(alike(a.join(' '), b.join(' ')), alike([...a].sort().join(' '), [...b].sort().join(' ')));

function forms(title: string): string[][] {
  const clean = (text: string) => {
    const all = words(text);
    return all.length > 1 && ARTICLES.has(all[0]) ? all.slice(1) : all;
  };
  const whole = title.replace(/,\s*(the|a|an|die|de|het|le|la)\s*$/i, '');
  return [clean(whole), clean(whole.split(/\s*(?::|;|\(|\[|\s[-–—]\s)\s*/)[0])].filter((f) => f.length);
}

export function sameTitle(asked: string, title: string, subtitle?: string): number {
  const ours = [...forms(title), ...(subtitle ? forms(`${title}: ${subtitle}`) : [])];
  const best = Math.max(0, ...forms(asked).flatMap((a) => ours.map((b) => close(a, b))));
  const numbers = (text: string) => (text.match(/\d+/g) ?? []).sort().join();
  const [a, b] = [numbers(asked), numbers(`${title} ${subtitle ?? ''}`)];
  return a && b && a !== b ? best / 2 : best; // volume 3 is not volume 4
}

export function sameName(a: string, b: string): number {
  const [x, y] = [a, b].map((name) => {
    const straight = name.includes(',') ? name.split(',').reverse().join(' ') : name;
    const all = words(straight.replace(/\./g, '. '));
    const core = all.filter((w) => !PARTICLES.has(w));
    return core.length ? core : all;
  });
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

/** Title and author together, 0 to 1. */
export function sameBook(asked: { title: string; authors: string[] }, title: string, authors: string[], subtitle?: string): number {
  const score = sameTitle(asked.title, title, subtitle);
  if (score < 0.75) return 0;
  const agreement = sameAuthors(asked.authors, authors);
  return agreement === undefined ? score * 0.96 : 0.65 * score + 0.35 * agreement;
}

const LOOSE = new Set(['series', 'trilogy', 'cycle', 'saga', 'chronicles', 'chronicle', 'sequence', 'novels', 'books', 'book', 'the', 'a', 'of']);
/** "The Wheel of Time series" and "Wheel of Time" are one series. */
export const seriesKey = (name: string) => words(name).filter((w) => !LOOSE.has(w)).join(' ');
