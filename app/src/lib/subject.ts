/**
 * What somebody has in front of them. It goes along with every question, so "did you like this?" is
 * about the book that is open, and nobody has to say its title.
 *
 * A subject is written as "book:<id>", "series:<id>", "author:<id>", "shelf:<id>", "unit:<id>" or
 * "item:<id>". What is told about it names a book of ours as "Dune [book:<id>]"; the librarian gets
 * the number that book has in the catalogue instead.
 */
import type { Verdict } from '../api';
import type { Book, Library } from '../data/library';
import { heldIn, runOf, type Copy, type Id } from '../data/types';
import { keep } from './keep';
import { whatIs } from '../twin/decor/kinds';
import { brief, capital } from './text';
import type { Route } from './router';

export interface Subject {
  key: string;
  title: string;
  /** Under the title, in small letters. */
  line?: string;
  book?: Book;
  /** What people ask about it, without saying its name. */
  questions: string[];
  /** For the librarian: what it is, in one line… */
  is: string;
  /** …and what there is to know about it. */
  more: string[];
}

const KINDS: Record<string, string> = { book: 'book', series: 'series', author: 'author', shelf: 'shelf', unit: 'unit', item: 'item' };

/** What a screen is about. */
export function subjectOn({ name, params, query }: Route): string | undefined {
  if (name === 'ask' || name === 'librarians') return query.get('about') ?? undefined;
  if (name === 'explore') return query.has('item') ? `item:${query.get('item')}` : undefined;
  return KINDS[name] && params.id && `${KINDS[name]}:${params.id}`;
}

const named = (book: Book) => `${book.work.title} [book:${book.work.id}]${book.authors.length ? ` by ${book.authors.map((a) => a.name).join(' and ')}` : ''}`;
const list = (books: Book[], most: number) => books.slice(0, most).map(named).join('; ') + (books.length > most ? `; and ${books.length - most} more` : '');
const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most)}…` : text);
const READ: Record<string, string> = { read: 'They have read it.', reading: 'They are reading it now.', abandoned: 'They gave up on it.', unread: "They haven't read it yet." };

function whereIs(library: Library, copy: Copy): string {
  const item = library.placeOf(copy);
  const place = item ? [item.where.room, item.where.unit, item.where.shelf, item.where.spot].filter(Boolean).join(', ') : '';
  if (copy.status === 'lent') return `Lent${copy.loan ? ` to ${copy.loan.to} since ${copy.loan.since}` : ' out'}.${place ? ` Its place is ${place}.` : ''}`;
  if (copy.status === 'out') return `Taken off the shelf, somewhere in the house.${place ? ` Its place is ${place}.` : ''}`;
  if (copy.status === 'missing') return `Not seen at the last scan.${place ? ` It stood in ${place}.` : ''}`;
  return place ? `It stands in: ${place}.` : "Nobody knows where it stands.";
}

function aboutBook(library: Library, key: string, book: Book): Subject {
  const { work, authors, copies } = book;
  const state = library.reading(work.id);
  const series = library.seriesWith(work.id).map((s) => {
    const main = s.volumes.filter((v) => !v.extra);
    const at = s.volumes.find((v) => v.work === work.id);
    const missing = main.filter((v) => !heldIn(v)).map((v) => v.title);
    return `Series: ${s.name}${at?.position ? `, number ${at.position}` : ''}. ${main.length - missing.length} of ${main.length} are here${missing.length ? `; missing: ${missing.slice(0, 8).join(', ')}` : ''}.`;
  });
  const inside = copies.filter((c) => c.work !== work.id).map((c) => `It is in a collection: ${library.works.get(c.work)?.title}.`);
  const contents = copies.flatMap((c) => (c.work === work.id ? (c.contents ?? []) : [])).flatMap((id) => (id !== work.id && library.works.get(id)?.title) || []);
  const first = state?.status === 'reading' ? 'Is it worth finishing?' : state?.status === 'read' ? 'Did you like it too?' : 'Would I like it?';
  return {
    key, book, title: work.title, line: book.byline,
    questions: ['What do you make of it?', first, 'What should I read after this?'],
    is: `the book ${named(book)}`,
    more: [
      work.year ? `First published in ${work.year}.` : '',
      ...(copies.length ? copies.slice(0, 4).map((c) => whereIs(library, c)) : ["They don't have it."]),
      ...inside,
      contents.length ? `In it: ${contents.slice(0, 40).join(', ')}.` : '',
      ...series,
      READ[state?.status ?? ''] ?? '',
      state?.rating ? `They gave it ${state.rating} of 5.` : '',
      state?.notes ? `Their own notes: ${cut(state.notes, 600)}` : '',
      ...copies.flatMap((c) => (c.notes ? `Note with their copy: ${cut(c.notes, 300)}` : [])),
      work.about ? `What it is about: ${cut(work.about, 1500)}` : '',
      ...authors.slice(0, 2).flatMap((a) => (a.bio ? `${a.name}: ${cut(a.bio, 500)}` : [])),
    ].filter(Boolean),
  };
}

export function subject(library: Library, key?: string): Subject | undefined {
  const [kind, id = ''] = key?.split(':') ?? [];
  if (!key) return undefined;
  if (kind === 'book') {
    const book = library.book(id);
    return book && aboutBook(library, key, book);
  }
  if (kind === 'item') {
    const item = library.items.get(id);
    if (!item) return undefined;
    const book = library.bookOf(item);
    if (book) return aboutBook(library, `book:${book.work.id}`, book);
    const place = [item.where.room, item.where.unit, item.where.shelf, item.where.spot].filter(Boolean).join(', ');
    if (item.kind === 'prop') {
      const title = item.label ?? 'Ornament';
      const what = whatIs(item) ?? 'nobody has said what it is';
      return { key, title, line: item.where.room, questions: ['What do you make of it?', 'Which book goes with it?'], is: `an ornament on their shelves, not a book: ${title}${what === title ? '' : ` (${what})`}`, more: [`It stands in: ${place}.`] };
    }
    const guess = item.question?.candidate?.title;
    return {
      key, title: item.label ?? 'A spine nobody has read yet', line: item.where.room, questions: ['What could this be?'],
      is: `a book on their shelves that isn't identified yet${item.label ? `; on its spine it says "${item.label}"` : ''}`,
      more: [`It stands in: ${place}.`, guess ? `It may be ${guess}${item.question?.candidate?.authors?.length ? ` by ${item.question.candidate.authors.join(' and ')}` : ''}, but nobody has confirmed that.` : ''].filter(Boolean),
    };
  }
  if (kind === 'series') {
    const series = library.series.get(id);
    if (!series) return undefined;
    const run = runOf(series);
    const missing = run.filter((v) => !heldIn(v));
    const volume = (v: (typeof run)[number]) => {
      const held = heldIn(v);
      return `${v.position ? `${v.position}. ` : ''}${v.title}${held ? ` [book:${held}]` : ', NOT HERE'}${library.reading(held ?? '')?.status === 'read' ? ', read' : ''}`;
    };
    return {
      key, title: series.name, line: missing.length ? `${run.length - missing.length} of ${run.length} on your shelves` : `All ${run.length} on your shelves`,
      questions: ['Where do I start?', ...(missing.length ? ['Which one should I look for next?'] : []), 'Is it worth reading to the end?'],
      is: `the series ${series.name}`,
      more: [`Its volumes: ${run.slice(0, 80).map(volume).join('; ')}.`],
    };
  }
  if (kind === 'author') {
    const author = library.authors.get(id);
    if (!author) return undefined;
    const books = library.booksBy(id);
    return {
      key, title: author.name, line: `${books.length} on your shelves`,
      questions: ['Which one should I read first?', 'What makes them worth reading?', 'Who writes like this?'],
      is: `the page of the author ${author.name}`,
      more: [[author.born && `Born ${author.born}.`, author.died && `Died ${author.died}.`].filter(Boolean).join(' '), books.length ? `On their shelves: ${list(books, 40)}.` : '', author.bio ? cut(author.bio, 900) : ''].filter(Boolean),
    };
  }
  if (kind === 'shelf') {
    const place = library.shelves.get(id);
    if (!place) return undefined;
    const items = library.itemsOn(id);
    const books = items.flatMap((i) => library.bookOf(i) ?? []);
    const unread = items.filter((i) => i.kind === 'book' && !i.copy).length;
    const things = items.flatMap((i) => {
      const what = i.kind === 'prop' ? whatIs(i) : undefined;
      return what ? [what === i.label || !i.label ? what : `${i.label} (${what})`] : [];
    });
    return {
      key, title: capital(brief(place.shelf.name) || place.unit.name), line: place.room.name,
      questions: ['What would you take from here?', 'What have I been overlooking here?', 'What do these say about us?'],
      is: `one shelf: ${place.room.name}, ${place.unit.name}, ${place.shelf.name}`,
      more: [books.length ? `On it, from the left: ${list(books, 80)}.` : 'No book on it has been identified yet.', unread ? `${unread} more on it ${unread === 1 ? "isn't" : "aren't"} identified yet.` : '', things.length ? `Also there: ${[...new Set(things)].join(', ')}.` : ''].filter(Boolean),
    };
  }
  if (kind === 'unit') {
    const unit = library.units.get(id);
    if (!unit) return undefined;
    const room = library.rooms.get(unit.room)?.name;
    return { key, title: unit.name, line: room, questions: ['What would you take from here?', 'What have I been overlooking here?'], is: `the whole bookcase "${unit.name}" in ${room}`, more: ['Its shelves and books are in the catalogue under that place.'] };
  }
  return undefined;
}

// ------------------------------------------------------------------------- just looked at

interface Step {
  key: string;
  at: number;
}

const RECENT = 45 * 60_000;
const MOST = 5;
let steps: Step[] | undefined;

function trail(): Step[] {
  try {
    steps ??= JSON.parse(keep.get('looked') ?? '[]') as Step[];
  } catch {
    steps = [];
  }
  return steps.filter((s) => Date.now() - s.at < RECENT);
}

/** Somebody looks at this now. */
export function lookedAt(key?: string) {
  if (!key) return;
  steps = [{ key, at: Date.now() }, ...trail().filter((s) => s.key !== key)].slice(0, MOST);
  keep.set('looked', JSON.stringify(steps));
}

// ----------------------------------------------------------------------- for the librarian

/** What the lens made of a photo. */
export function seenThroughLens(library: Library, books: Verdict[], marked?: number): string {
  const one = (v: Verdict) => {
    const ours = v.work && library.book(v.work);
    const have = { have: 'they have it', inside: 'they have it in a collection', wished: 'on their wish list, not in the house', missing: `not in the house; it would fill a gap in ${v.series?.name ?? 'a series'}`, new: 'not in the house' }[v.verdict];
    return `${ours ? named(ours) : `${v.title}${v.authors.length ? ` by ${v.authors.join(' and ')}` : ''}`} (${have})`;
  };
  const chosen = marked === undefined ? undefined : books[marked];
  if (books.length === 1) return `In the photo is the book ${one(books[0])}.`;
  return [chosen && `In the photo they have tapped the book ${one(chosen)}.`, books.length > 1 && `In the photo: ${books.slice(0, 40).map(one).join('; ')}.`].filter(Boolean).join('\n');
}

/**
 * All of it as text: the first line says what is in front of them, and is all that is kept of it
 * later in a conversation. `extra` is what this screen alone knows.
 */
export function onScreen(library: Library, key?: string, extra?: string): string {
  const now = subject(library, key);
  const before = trail()
    .flatMap((s) => subject(library, s.key) ?? [])
    .filter((s, n, all) => s.key !== now?.key && all.findIndex((o) => o.key === s.key) === n)
    .map((s) => s.is);
  return [
    extra,
    now && `On their screen: ${now.is}.`,
    ...(now?.more ?? []),
    before.length > 0 && `${now || extra ? 'Before this' : 'A moment ago'} they looked at, the latest first: ${before.join('; ')}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** With the numbers of the catalogue instead of ids. */
export const withNumbers = (text: string, numbers: Map<Id, number>) =>
  text.replace(/ \[book:([^\]]+)\]/g, (_, id: string) => (numbers.has(id) ? ` [b${numbers.get(id)}]` : ''));
