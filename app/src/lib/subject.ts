/**
 * What somebody has in front of them. It goes along with every question, so "did you like this?" is
 * about the book that is open, and nobody has to say its title.
 *
 * A subject is written as "book:<id>", "series:<id>", "author:<id>", "shelf:<id>", "unit:<id>" or
 * "item:<id>". What is told about it names a book of ours as "Dune [book:<id>]"; the librarian gets
 * the number that book has in the catalogue instead. An ornament is "Owl [item:<id>]", and a spine that
 * nobody has confirmed "TIDES [spine:<id>]".
 */
import { within, type Book, type Library } from '../data/library';
import { heldIn, runOf, type Copy, type Id, type Item } from '../data/types';
import { goingWith, inHand } from './carried';
import { keep, onForgetPerson } from './keep';
import { withMark } from './marked';
import { firstOf, ornamentsOn } from './ornaments';
import { whatIs } from '../twin/decor/kinds';
import { brief, capital } from './text';
import type { Route } from './router';

export interface Subject {
  key: string;
  title: string;
  /** Under the title, in small letters. */
  line?: string;
  book?: Book;
  /** The photo it is about, and what goes along with a question of it. */
  photo?: { url: string; blob: Blob };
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

export const named = (book: Book) => `${book.work.title} [book:${book.work.id}]${book.authors.length ? ` by ${book.authors.map((a) => a.name).join(' and ')}` : ''}`;
const list = (books: Book[], most: number) => books.slice(0, most).map(named).join('; ') + (books.length > most ? `; and ${books.length - most} more` : '');
const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most)}…` : text);
const READ: Record<string, string> = { read: 'They have read it.', reading: 'They are reading it now.', abandoned: 'They gave up on it.', want: 'They want to read it.', not_for_me: "It wasn't for them.", unread: "They haven't read it yet." };

const copyOf = (library: Library, { copies }: Book) => copies.filter((c) => c.status === 'on_shelf').flatMap((c) => library.placeOf(c) ?? [])[0] as Item | undefined;

function whereIs(library: Library, copy: Copy): string {
  const item = library.placeOf(copy);
  const place = item ? [item.where.room, item.where.unit, item.where.shelf, item.where.spot].filter(Boolean).join(', ') : '';
  if (copy.status === 'lent') return `Lent${copy.loan ? ` to ${copy.loan.to} since ${copy.loan.since}` : ' out'}.${place ? ` Its place is ${place}.` : ''}`;
  if (copy.status === 'out') return `Taken off the shelf, somewhere in the house.${place ? ` Its place is ${place}.` : ''}`;
  if (copy.status === 'missing') return `Not seen at the last scan.${place ? ` It stood in ${place}.` : ''}`;
  return place ? `It stands in: ${place}.` : "Nobody knows where it stands.";
}

/** What it is called when nobody has confirmed what it is. */
const probably = (item: Item) => {
  const { title = item.label, authors } = item.question?.candidate ?? {};
  return title && `probably ${title} [spine:${item.id}]${authors?.length ? ` by ${authors.join(' and ')}` : ''} (read on the spine, not confirmed yet)`;
};

/** The nearest book with a title on both sides of it, and what stands in between; and what lies on it and under it. */
function beside(library: Library, item?: Item): string {
  if (!item?.box) return '';
  const [x0, y0, x1, y1] = item.box;
  const others = library.itemsOn(item.shelf).flatMap((other) => (other.id !== item.id && other.box ? [{ other, box: other.box }] : []));
  const shared = (a0: number, a1: number, b0: number, b1: number) => (Math.min(a1, b1) - Math.max(a0, b0)) / Math.max(1, Math.min(a1 - a0, b1 - b0));
  const piled = others.filter(({ box }) => shared(x0, x1, box[0], box[2]) > 0.6 && shared(y0, y1, box[1], box[3]) < 0.4);
  const level = others.filter(({ box }) => shared(x0, x1, box[0], box[2]) <= 0.6 && shared(y0, y1, box[1], box[3]) > 0.3);
  const tell = (row: Item[]) => {
    const between: string[] = [];
    for (const one of row.slice(0, 5)) {
      const book = library.bookOf(one);
      const title = book ? named(book) : one.kind === 'book' && probably(one);
      if (title) return `${title}${between.length ? `, with ${between.join(' and ')} in between` : ''}`;
      between.push(one.kind === 'prop' ? `an ornament, ${one.label ?? 'without a name'} [item:${firstOf(library, one).id}],` : "a book that isn't recognised yet");
    }
    return between.join(' and ').replace(/,$/, '');
  };
  const middle = ({ box }: { box: number[] }, from: number) => (box[from] + box[from + 2]) / 2;
  const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const sides: [where: string, from: number, towards: number, all: typeof others][] = [
    ['on its left', 0, -1, level],
    ['on its right', 0, 1, level],
    ['on top of it', 1, -1, piled],
    ['under it', 1, 1, piled],
  ];
  const told = sides.flatMap(([where, from, towards, all]) => {
    const own = from ? y : x;
    const row = all.filter((o) => (middle(o, from) - own) * towards > 0).sort((a, b) => (middle(a, from) - middle(b, from)) * towards);
    return row.length ? [`${where} ${tell(row.map((o) => o.other))}`] : [];
  });
  return told.length ? `Beside it: ${told.join('; ')}.` : '';
}

function aboutBook(library: Library, key: string, book: Book, item = copyOf(library, book)): Subject {
  const { work, authors, copies } = book;
  const state = library.reading(work.id);
  const series = library.seriesWith(work.id).map((s) => {
    const main = s.volumes.filter((v) => !v.extra);
    const at = s.volumes.find((v) => v.work === work.id);
    const { probably, missing: absent } = library.stock(s);
    const missing = absent.map((v) => withMark(v.title, library.writersOf(s, v)[0]));
    const perhaps = main.filter((v) => probably.has(v)).map((v) => v.title);
    return `Series: ${s.name}${at?.position ? `, number ${at.position}` : ''}. ${main.filter(heldIn).length} of ${main.length} are here${perhaps.length ? `; probably here too, not confirmed: ${perhaps.join(', ')}` : ''}${missing.length ? `; missing: ${missing.slice(0, 8).join(', ')}` : ''}.`;
  });
  const inside = copies.filter((c) => c.work !== work.id).map((c) => `It is in a collection: ${library.works.get(c.work)?.title}.`);
  const contents = copies.flatMap((c) => (c.work === work.id ? (c.contents ?? []) : [])).flatMap((id) => (id !== work.id && library.works.get(id)?.title) || []);
  const first = state?.status === 'reading' ? 'Is it worth finishing?' : state?.status === 'read' ? 'What did you make of the ending?' : 'Would I like it?';
  return {
    key, book, title: work.title, line: book.byline,
    questions: ['What do you think of it?', first, 'What should I read after this?'],
    is: `the book ${named(book)}`,
    more: [
      work.year ? `First published in ${work.year}.` : '',
      ...(copies.length ? copies.slice(0, 4).map((c) => whereIs(library, c)) : ["They don't have it."]),
      beside(library, item),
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
  if (kind === 'here') return inHand(key);
  if (kind === 'book') {
    const book = library.book(id);
    return book && aboutBook(library, key, book);
  }
  if (kind === 'item') {
    const item = library.items.get(id);
    if (!item) return undefined;
    const book = library.bookOf(item);
    if (book) return aboutBook(library, `book:${book.work.id}`, book, item);
    const place = [item.where.room, item.where.unit, item.where.shelf, item.where.spot].filter(Boolean).join(', ');
    if (item.kind === 'prop') {
      const title = item.label ?? 'Ornament';
      const what = whatIs(item) ?? 'nobody has said what it is';
      return { key, title, line: item.where.room, questions: ['What do you think of it?', 'Which book goes with it?'], is: `an ornament on their shelves, not a book: ${title}${what === title ? '' : ` (${what})`} [item:${firstOf(library, item).id}]`, more: [`It stands in: ${place}.`, beside(library, item)].filter(Boolean) };
    }
    const guess = item.question?.candidate?.title;
    const title = item.label ?? guess;
    const inside = within(item);
    return {
      key, title: title ?? 'Not recognised yet', line: item.where.room, questions: title ? ['What is it about?', 'Would I like it?', 'Is that really what it is?'] : ['What could this be?'],
      is: `a book on their shelves that isn't identified yet [spine:${id}]${item.label ? `; on its spine it says "${[item.label, item.text].filter(Boolean).join(', ')}"` : ''}`,
      more: [`It stands in: ${place}.`, guess ? `It may be ${guess}${item.question?.candidate?.authors?.length ? ` by ${item.question.candidate.authors.join(' and ')}` : ''}, but nobody has confirmed that.` : '', inside.length ? `In it would be: ${inside.join(', ')}.` : '', beside(library, item)].filter(Boolean),
    };
  }
  if (kind === 'series') {
    const series = library.series.get(id);
    if (!series) return undefined;
    const run = runOf(series);
    const { have, probably, missing } = library.stock(series);
    const volume = (v: (typeof run)[number]) => {
      const held = heldIn(v);
      return `${v.position ? `${v.position}. ` : ''}${held || probably.has(v) ? v.title : withMark(v.title, library.writersOf(series, v)[0])}${held ? ` [book:${held}]` : probably.has(v) ? ', PROBABLY HERE, not confirmed' : ', NOT HERE'}${library.reading(held ?? '')?.status === 'read' ? ', read' : ''}`;
    };
    return {
      key, title: series.name, line: have < run.length ? `${have} of ${run.length} on your shelves` : `All ${run.length} on your shelves`,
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
      questions: ['Which one should I read first?', 'What makes these worth reading?', 'Who else writes like this?'],
      is: `the page of the author ${author.name}`,
      more: [[author.born && `Born ${author.born}.`, author.died && `Died ${author.died}.`].filter(Boolean).join(' '), books.length ? `On their shelves: ${list(books, 40)}.` : '', author.bio ? cut(author.bio, 900) : ''].filter(Boolean),
    };
  }
  if (kind === 'shelf') {
    const place = library.shelves.get(id);
    if (!place) return undefined;
    const items = library.itemsOn(id);
    const books = items.flatMap((i) => library.bookOf(i) ?? []);
    const guessed = items.flatMap((i) => (i.kind === 'book' && !i.copy && probably(i)) || []);
    const unread = items.filter((i) => i.kind === 'book' && !i.copy).length - guessed.length;
    const things = items.flatMap((i) => {
      const what = i.kind === 'prop' ? whatIs(i) : undefined;
      return what ? [what === i.label || !i.label ? what : `${i.label} (${what})`] : [];
    });
    return {
      key, title: capital(brief(place.shelf.name) || place.unit.name), line: place.room.name,
      questions: ['Which book would you take from here?', 'Which book here have I forgotten about?', 'What do these books say about us?'],
      is: `one shelf: ${place.room.name}, ${place.unit.name}, ${place.shelf.name}`,
      more: [books.length ? `On it, from the left: ${list(books, 80)}.` : 'No book on it has been identified yet.', guessed.length ? `Also on it: ${guessed.slice(0, 40).join('; ')}.` : '', unread ? `${unread} more on it ${unread === 1 ? "isn't" : "aren't"} identified yet.` : '', things.length ? `Also there: ${[...new Set(things)].join(', ')}.` : ''].filter(Boolean),
    };
  }
  if (kind === 'unit') {
    const unit = library.units.get(id);
    if (!unit) return undefined;
    const room = library.rooms.get(unit.room)?.name;
    const things = unit.compartments.flatMap((shelf) => ornamentsOn(library, shelf.id).map(({ item, name, what }) => `${name}${what ? ` (${what})` : ''} [item:${item.id}], ${shelf.name}`));
    return { key, title: unit.name, line: room, questions: ['Which book would you take from here?', 'Which book here have I forgotten about?'], is: `the whole bookcase "${unit.name}" in ${room}`, more: ['Its shelves and books are in the catalogue under that place.', things.length ? `Between the books on it, in full view: ${things.slice(0, 40).join('; ')}.` : ''].filter(Boolean) };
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
onForgetPerson(() => void (steps = undefined));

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

/** "This one", "is it any good", "tell me about it": they point at a book without its title. */
const POINTS = /\b(?:this|that) (?:one|book|story|novel)\b|\b(?:this|it)[\s?.!]*$|\b(?:about|of|like|liked|read|start|finish|enjoy|buy|lend) (?:this|it)\b|\bis (?:this|it) (?:any|about|good|worth|sad|funny|scary|long|hard|for|as|too|like)\b/i;
export const pointsAtBook = (question: string) => POINTS.test(question);

/** The book they looked at last, if that was after `since`. */
export const lastBook = (library: Library, since = 0): Book | undefined =>
  trail().filter((s) => s.at > since).flatMap((s) => subject(library, s.key)?.book ?? [])[0];

/** The books they looked at just now, the last one first. */
export const lastBooks = (library: Library): Book[] => trail().flatMap((s) => (s.key.startsWith('book:') && library.book(s.key.slice(5))) || []);

// ----------------------------------------------------------------------- for the librarian

/** What there is to know from the history of this person (lib/looks.ts), which needs far more than this does. */
let history: ((library: Library) => string | undefined) | undefined;
export const tellHistory = (told: typeof history) => void (history = told);

/**
 * All of it as text: the first line says what is in front of them, and is all that is kept of it
 * later in a conversation. `extra` is what this screen alone knows.
 */
export function onScreen(library: Library, key?: string, extra?: string): string {
  const now = subject(library, key);
  extra ??= goingWith(key);
  const before = trail()
    .flatMap((s) => subject(library, s.key) ?? [])
    .filter((s, n, all) => s.key !== now?.key && all.findIndex((o) => o.key === s.key) === n)
    .map((s) => s.is);
  return [
    extra,
    now && `On their screen: ${now.is}.`,
    ...(now?.more ?? []),
    before.length > 0 && `${now || extra ? 'Before this' : 'A moment ago'} they looked at, the latest first: ${before.join('; ')}.`,
    history?.(library),
  ]
    .filter(Boolean)
    .join('\n');
}

/** With the numbers of the catalogue instead of ids. */
export const withNumbers = (text: string, numbers: Map<Id, number>) =>
  text.replace(/ \[(book|item|spine):([^\]]+)\]/g, (_, kind: string, id: string) => {
    const number = numbers.get(kind === 'book' ? id : `item:${id}`);
    return number ? ` [${kind === 'item' ? 'o' : kind[0]}${number}]` : '';
  });
