/** Small bits of wording. */

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens > 10 && tens < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const LITTLE = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'to', 'for', 'at', 'by', 'die', 'en', 'van', 'vir', 'op', 'de', 'der', 'von']);

/** A name or title typed in a hurry, all in small letters or all in capitals. Anything else is as somebody meant it. */
export function tidied(typed: string): string {
  const text = typed.trim().replace(/\s+/g, ' ');
  const shouted = text === text.toUpperCase() && /\p{L}{4}/u.test(text);
  if (text !== text.toLowerCase() && !shouted) return text;
  return text
    .toLowerCase()
    .split(' ')
    .map((word, n) => (n && LITTLE.has(word) ? word : word.replace(/^(\P{L}*)(\p{L})/u, (_, before: string, first: string) => before + first.toUpperCase())))
    .join(' ');
}

/** Who borrows a book: "jan pieters" is a name, "my sister" is not. */
export const whoIs = (typed: string) => (/^(my|our|the|ons|die|mijn) /i.test(typed.trim()) ? typed.trim().replace(/^./, (first) => first.toLowerCase()) : tidied(typed));

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const dayYear = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** "today", "yesterday", "12 Dec", "3 Mar 2024" */
export function when(iso: string, now = new Date()): string {
  const date = new Date(iso.length === 10 ? `${iso}T12:00` : iso);
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return date.getFullYear() === now.getFullYear() ? day.format(date) : dayYear.format(date);
}

/** "8", "2.5": volume numbers without a trailing ".0" */
export const volumeNumber = (n: number) => String(Math.round(n * 10) / 10);

/** 0, 1.5 → "3 and 4", "1, 2 and 5", "1 to 4" for a run */
export function numbers(list: number[]): string {
  const sorted = [...list].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    if (j - i >= 2) runs.push(`${volumeNumber(sorted[i])} to ${volumeNumber(sorted[j])}`);
    else for (let k = i; k <= j; k++) runs.push(volumeNumber(sorted[k]));
    i = j + 1;
  }
  return runs.length < 2 ? (runs[0] ?? '') : `${runs.slice(0, -1).join(', ')} and ${runs.at(-1)}`;
}

const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];

/** The name they are listed by, and what stands before it: "Martin Luther " and "King Jr." */
export function surnameIn(name: string): [before: string, surname: string] {
  const surname = /\S+(?:,? (?:jr|sr|ii|iii|iv)\.?)?$/i.exec(name)?.[0] ?? '';
  return [name.slice(0, name.length - surname.length), surname];
}

/** The parts of a description from an open book database: footnotes and source links go, *titles* are in italics. */
export function prose(text: string): { text: string; italic: boolean }[] {
  return text
    .replace(/\r/g, '')
    .replace(/\n-{4,}[^]*$/, '') // what follows a line of dashes is about the entry, not the book
    .replace(/\(?\b(?:from|source):?\s*\[?https?:\S+/gi, '')
    .replace(/\[([^\]]+)\](?:\[\d+\]|\(https?:[^)]*\))/g, '$1')
    .replace(/\s?\[(?:\d+|[a-z])\]/g, '')
    .trim()
    .split(/\*{1,2}([^*\n]+)\*{1,2}/)
    .map((part, n) => ({ text: part.replaceAll('*', ''), italic: n % 2 === 1 }))
    .filter((part) => part.text);
}

/** "24 Aug 1936" and "1936-08-24" are both 1936; "620 BC" stays that. */
export const yearIn = (date?: string) => /\d{3,4}(?: ?BCE?)?/.exec(date ?? '')?.[0];

/** "middle section, fourth shelf from the top, left half" → "middle, 4th shelf, left half" */
export const brief = (shelf: string) =>
  shelf
    .replace(/ section(?!$)/, '')
    .replace(' shelf from the top', ' shelf')
    .replace(/\b[a-z]+\b/g, (word) => (NTH.includes(word) ? ordinal(NTH.indexOf(word) + 1) : word));

const SIDE = /^(?:(far left|far right|left|right|middle)|(\S+)) section(?: from the (left|right))?$/;
/** The names the app gives itself: a section, a shelf, or a part of one. */
const GIVEN = /\b(section|shelf|half|part)( from the (left|right|top))?$/;

/** The shelf first, as people say it: "right section, fifth shelf from the top, left half" → "5th shelf on the right, left half". */
export function shelfFirst(shelf: string): string {
  const [section, level = '', ...parts] = shelf.split(', ');
  const side = SIDE.exec(section);
  if (!side || !/ shelf\b/.test(level)) return brief(shelf);
  const where = side[2] ? `in the ${brief(side[2])} section from the ${side[3]}` : side[1] === 'middle' ? 'in the middle' : `on the ${side[1]}`;
  return [`${brief(level)} ${where}`, ...parts.map(brief)].join(', ');
}

/** The same in a sentence or on a button: "the 5th shelf on the right, left half". Any other name stays as it is. */
export const theShelf = (shelf: string) => (shelf && shelf.split(', ').every((part) => GIVEN.test(part)) ? `the ${shelfFirst(shelf)}` : shelf);

/** A room in a sentence: "the blue room", but "Maria's room". */
export const inTheRoom = (room: string) => (/^(the|my|our|\w+'s)\b/i.test(room) ? room : `the ${room.charAt(0).toLowerCase()}${room.slice(1)}`);

/** The ISBN that somebody typed, as the thirteen digits of a barcode; nothing when it is no such number. */
export function isbnIn(typed: string): string | undefined {
  const code = typed.replace(/^\s*isbn(-1[03])?[\s:]*/i, '').replace(/[\s-]/g, '').toUpperCase();
  const last = (twelve: string) => String((10 - ([...twelve].reduce((sum, d, n) => sum + Number(d) * (n % 2 ? 3 : 1), 0) % 10)) % 10);
  if (/^97[89]\d{10}$/.test(code)) return last(code.slice(0, 12)) === code[12] ? code : undefined;
  if (!/^\d{9}[\dX]$/.test(code)) return undefined;
  const sum = [...code].reduce((all, d, n) => all + (d === 'X' ? 10 : Number(d)) * (10 - n), 0);
  return sum % 11 ? undefined : `978${code.slice(0, 9)}${last(`978${code.slice(0, 9)}`)}`;
}

/** Who gave out the numbers that begin like this (backend metadata/isbn.py). */
const PUBLISHERS: [start: string, name: string][] = [
  ['9780624', 'Tafelberg'],
  ['97807981', 'Human & Rousseau'],
  ['978086486', 'David Philip'],
  ['97814152', 'Penguin Random House South Africa'],
  ['97814314', 'Jacana'],
  ['97814853', 'Protea Boekhuis'],
  ['97814859', 'Penguin Random House South Africa'],
  ['978186842', 'Jonathan Ball'],
  ['978186919', 'Protea Boekhuis'],
];
/** The South African publisher that a number belongs to, when that is one of the known ones. */
export const publisherOf = (isbn: string) => PUBLISHERS.find(([start]) => isbn.startsWith(start))?.[1];

/** The name of a series inside a line: "No. 4 of the Robert Langdon series", "Part of Discworld". */
export const theSeries = (name: string) => (/ (series|trilogy|sequence|books|novels)$/i.test(name) && !/^(the|a) /i.test(name) ? `the ${name}` : name);
