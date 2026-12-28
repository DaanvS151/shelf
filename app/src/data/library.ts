/** The whole library in memory, indexed for instant lookups and search. */
import MiniSearch, { type SearchOptions } from 'minisearch';
import { unlean } from '../lib/geometry';
import { isbnIn, theSeries } from '../lib/text';
import { volumeOf } from '../lib/written';
import { heldIn, runOf } from './types';
import type { Art, Author, Candidate, Compartment, Copy, Id, Item, Memory, Reading, ReadStatus, Room, Series, Snapshot, Unit, Volume, Wish, Work } from './types';

export interface Book {
  work: Work;
  authors: Author[];
  byline: string;
  copies: Copy[];
  /** Where the copies stand, in the same order as `copies` (undefined when not on a shelf). */
  places: (Item | undefined)[];
  /**
   * The picture of its front, the same on every screen: of our own copy, the one on a shelf first, or else that of the catalogue.
   * Only who looks at another copy sees that one's (`fronts`, in the same order as `copies`).
   */
  front?: string;
  fronts: (string | undefined)[];
  /** How far I am with it, and what I thought of it. */
  mine?: Reading;
}

/** Somebody with books on our shelves. */
export interface Writer {
  author: Author;
  books: Book[];
}

/** What says that a book is probably at home, though nobody has confirmed it: a spine that reads like it, or a book of ours that has it on its spine or inside it. */
export type Sign = { item: Item; copy?: undefined } | { copy: Copy; item?: undefined };

/** A series on our shelves: how many of its volumes are there, which probably are, and which aren't. */
export interface Stock {
  have: number;
  /** Side stories too; the others count only the numbered run. */
  probably: Map<Volume, Sign>;
  missing: Volume[];
}

/** `why` it was found, when its title and its writer don't show that. */
export type Hit =
  /** `holds`: the volume of a series that is probably in it. */
  | { kind: 'book'; book: Book; why?: string; holds?: { series: Series; volume: Volume } }
  /** Part of a series we collect, but not on the shelves. */
  | { kind: 'missing'; series: Series; volume: Volume }
  | { kind: 'wish'; wish: Wish }
  /** Something on a shelf that has not been identified, or an ornament with how many more of its kind stand there. */
  | { kind: 'unknown'; item: Item; more: number; why?: string };

/** `perhaps`: none of it is what was typed, it only comes close. `certain`: a volume that was asked for by its number. */
export interface Found {
  hits: Hit[];
  perhaps: boolean;
  certain?: boolean;
  /** The series that was typed, and nothing else. */
  series?: Series;
}

interface Doc {
  id: string;
  title: string;
  subtitle: string;
  authors: string;
  series: string;
  subjects: string;
  spine: string;
  /** What is known of our own: its language, who has it, and what was noted. */
  own: string;
}

export interface Place {
  shelf: Compartment;
  unit: Unit;
  room: Room;
}

const byId = <T extends { id: Id }>(list: T[]) => new Map(list.map((x) => [x.id, x]));

/** Letters that are no plain letter with an accent. */
const PLAIN: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };

/** Lower case, no accents, no punctuation: "Fiela se Kind", "’n vurk" and "L'Étranger" all match. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['’‘`´]/g, '')
    .toLowerCase()
    .replace(/[ßæœøłđðþı]/g, (letter) => PLAIN[letter]);

export const words = (text: string) => fold(text).replace(/&/g, ' and ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Small words people leave out, or put in, when they type a title from memory. */
const SMALL = new Set(['the', 'a', 'an', 'and', 'by', 'of', 'in', 'die', 'en', 'n', 'van', 'deur']);
/** "J. R. R. Tolkien" is typed as "jrr tolkien". */
export const initials = (name: string) => fold(name).replace(/[^\p{L} ]+/gu, ' ').match(/(?<=^| )\p{L}(?: +\p{L})+(?= |$)/gu)?.map((run) => run.replaceAll(' ', '')).join(' ') ?? '';
/** What somebody says around the words that count: "that book about a boy who has a dog". */
const CHAT = new Set([...SMALL, ...'about who whom whose that this those there their which what when where why how with without for from into on at to is are was were be been has have had do does did one some something somebody someone i my me we our you your he she it its him her his they them not no or but as if book books novel story read'.split(' ')]);
/** The part of a word that stays: "dogs" and "dog", "stories" and "story". */
const stem = (word: string) => word.replace(/(?<=\p{L}{3})ies$/u, 'y').replace(/(?<=\p{L}{3})(ing|ed|(?<=[sxz]|[cs]h)es|(?<![isu])s)$/u, '');
/** How a word sounds, more or less: "Dostojewski" and "Dostoevsky" are one, and so are "Pratchet" and "Pratchett". */
const sound = (word: string) =>
  word
    .replace(/ph/g, 'f')
    .replace(/c(?=[eiy])|z/g, 's')
    .replace(/(?<=\p{L})h|(?<=\p{L})e$/gu, '')
    .replace(/[cq]/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/[vw]/g, 'f')
    .replace(/[jy]/g, 'i')
    .replace(/(.)\1+/g, '$1')
    .replace(/(?<=[aeou])i(?=[aeou])/g, '');
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
/** 1984 is on the shelf as "Nineteen Eighty-Four". */
function spelled(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return `${TENS[Math.floor(n / 10) - 2]} ${n % 10 ? ONES[n % 10] : ''}`.trim();
  if (n % 1000 === 0 && n < 100_000) return `${spelled(n / 1000)} thousand`;
  return n > 1000 && n < 2000 ? `${spelled(Math.floor(n / 100))} ${spelled(n % 100)}` : String(n);
}

/** A title in numbers, in words. */
export const inWords = (title: string) => (/^\d{1,5}$/.test(title.trim()) ? spelled(Number(title)) : title);

/** The numbers in what somebody types, in words: "around the world in 80 days". */
export const spelt = (text: string) => text.replace(/(\d)[ ,.](?=\d{3}\b)/g, '$1').replace(/(?<![\p{L}\d])\d{1,5}(?![\p{L}\d])/gu, (n) => spelled(Number(n)));

/** Words with which the reader of a photo tells what a spine looks like: "small line above", "white square logo". */
const LOOKS = /\b(lines?|letters?|words?|titles?|authors?|script|logo|emblem|sign|picture|painting|figures?|people|block|label|mark|print|handwriting|glass|sky|armour|shape|discs?|marks|ring|name|white|foot|measured|hidden|legible|shadow|reddish|yellow|orange|green|ornament|medallion|globe|panel|pipe|balloon|pistol|cross|rings)\b/;
/** What is printed on a spine, part by part, without what was only told about it. */
export const lettering = (text = '') =>
  text
    .split(/[|;/]/)
    .map((part) => part.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').trim())
    .filter((part) => !(/^[^\p{L}]*\p{Ll}/u.test(part) && LOOKS.test(part)))
    .map((part) => part.replace(/ (in|on|at) (italics|white|black|red|yellow|small|square|orange|the foot)\b.*$/, '').replace(/ (white|black)$/, '').replace(/(-like)?\s*\blogo\b.*$/, '').replace(/\s+/g, ' ').trim())
    .filter((part) => /\p{L}/u.test(part));

/** What a series is called besides its name. */
const RUN = new Set(['series', 'trilogy', 'saga', 'cycle', 'sequence', 'chronicles', 'chronicle', 'book', 'books', 'novel', 'novels', 'reeks']);
const NTH = String.raw`(?:(?:book|volume|vol|part|number|no|nr|boek|deel|nommer)\b\.?\s*)?#?(\d{1,3}(?:\.\d)?)`;
/** "Wheel of Time 6", "wheel of time, book 6", "witcher #3". */
const NAME_NTH = new RegExp(String.raw`^(.*\p{L}.*?)[\s,:-]+${NTH}$`, 'iu');
/** "Book 6 of the Wheel of Time". */
const NTH_OF_NAME = new RegExp(String.raw`^${NTH}\s+(?:of|in|van|uit)\s+(.*\p{L}.*)$`, 'iu');

/** "Lent to Marie": whoever has it stands with the book. */
const LENT_TO = /^(?:lent|loaned|borrowed) (?:to|by) (.+)$/i;

/** A language in English and in itself, for whoever types "Dutch", "Nederlands" or "Nederlandse". */
const languageIn = (code: string, said: string) => {
  try {
    return new Intl.DisplayNames(said, { type: 'language', fallback: 'none' }).of(code) ?? '';
  } catch {
    return '';
  }
};
/** What the books in this language are called: "Afrikaans". A dictionary can be "en/af". */
const languages = (copies: Copy[]) => [...new Set(copies.flatMap((c) => c.language?.split(/[^a-z-]+/i).filter(Boolean) ?? []))].map((code) => ({ name: languageIn(code, 'en'), own: languageIn(code, code) })).filter((l) => l.name);

/** The words of a title that matter: "The Hound, and Other Stories" is "hound". */
const telling = (title: string) =>
  words(inWords(title).replace(/,?\s+(and|&) other (novels|stories|tales|plays|poems|works|writings|essays)\s*$/i, ''))
    .filter((w) => !SMALL.has(w))
    .join(' ');
const inAnyOrder = (line: string) => line.split(' ').sort().join(' ');
/** On the spine of somebody's collected work. */
const COLLECTED = new Set([...ONES, ...'collected complete selected works novels stories plays poems treasury world masterpieces classics versamelde werke romans verhale'.split(' ')]);
/** Also when one of them gives only the surname, or the name they are known by. */
const sameWriter = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  return y.includes(x.at(-1)!) || x.includes(y.at(-1)!);
};
/** Whether these can be the writers of one book. When nobody says who wrote it, they can. */
const agree = (a: string[], b: string[]) => !a.length || !b.length || a.some((x) => b.some((y) => sameWriter(x, y)));
/** "Collected Works", "Three Plays": anybody's. */
const isAnybodys = (line: string) => line.split(' ').every((w) => COLLECTED.has(w)) && line.split(' ').some((w) => !ONES.includes(w));

/** Only the name of the writer could be read. */
const isWriter = (line: string, authors: string[]) => authors.some((a) => telling(a) === line);
/** "Jane Austen: Four Novels": who wrote it, and that it is a volume of their work. */
const isCollected = (title: string, names: string[]) => names.some((name) => onlyBy(telling(title), words(name))) && telling(title).split(' ').some((w) => COLLECTED.has(w));
const onlyBy = (line: string, name: string[]) => line.split(' ').includes(name.at(-1)!) && line.split(' ').every((w) => name.includes(w) || w.length < 3 || COLLECTED.has(w));
/** Whether this title is a part of what a spine says. A short one can be a part of anything. */
const isPart = (title: string, line: string) => title.length > 7 && ` ${line} `.includes(` ${title} `);
/** What stands apart on a spine: "FOUNDATION | Isaac Asimov", or "Asimov: Foundation". */
const blocks = (label: string) => label.split(/[|,;:/()[\]]| [-–—] /).map(telling).filter(Boolean);
/** "A Crown of Swords (The Wheel of Time, Book 7)": what comes after the title. */
const TAIL = /\s*[([][^)\]]*[)\]]$/;
/** Whether this title is a block of its own there, or a few in a row, with at most a word of these names in it. */
function isBlock(title: string, on: string[], names: Set<string>): boolean {
  const nameless = (line: string) => line.split(' ').filter((w) => !names.has(w)).join(' ');
  const [wanted, rest] = [nameless(title), on.map(nameless).filter(Boolean)];
  return rest.some((_, from) => rest.slice(from).some((_, n) => rest.slice(from, from + n + 1).join(' ') === wanted));
}

/** What a spine says: in the words that count, those in order of the alphabet, and block by block; and who may have written it. */
interface Line {
  line: string;
  sorted: string;
  on: string[];
  by: string[];
}

/** What was measured can hold a bit of the cover next to the spine; that part goes. */
function spineOnly({ box, flat, lean = 0, size }: Item, { share }: Art): Pick<Item, 'box' | 'size'> {
  if (!box || !share) return { box, size };
  const [x0, y0, x1, y1] = box;
  const [from, to] = share;
  // Turned upright, the bottom of a lying book is on the left.
  if (flat) return { box: [x0, y1 - to * (y1 - y0), x1, y1 - from * (y1 - y0)], size: size && [size[0] * (to - from), size[1]] };
  const [wide, high] = size ?? (lean ? unlean(box, lean) : [x1 - x0, y1 - y0]);
  const [sin, cos] = [Math.sin((lean * Math.PI) / 180), Math.cos((lean * Math.PI) / 180)];
  const w = wide * (to - from);
  const aside = wide * ((from + to) / 2 - 0.5);
  const [x, y] = [(x0 + x1) / 2 + aside * cos, (y0 + y1) / 2 + aside * sin];
  const [halfWide, halfHigh] = [(w * cos + high * Math.abs(sin)) / 2, (high * cos + w * Math.abs(sin)) / 2];
  return { box: [x - halfWide, y - halfHigh, x + halfWide, y + halfHigh], size: size && [w, high] };
}

const isUnread = (item: Item) => item.kind === 'book' && !item.copy;
/** The titles inside the volume that a spine probably is. */
export const within = (item: Item) => (item.question?.candidate?.contents ?? []).filter((title) => typeof title === 'string');

/** Whether we ask about it by ourselves. */
export const isAsked = (item: Item) => Boolean(item.question && !(item.far && !item.copy));

export class Library {
  readonly rooms: Map<Id, Room>;
  readonly units: Map<Id, Unit>;
  readonly works: Map<Id, Work>;
  readonly authors: Map<Id, Author>;
  readonly copies: Map<Id, Copy>;
  readonly items: Map<Id, Item>;
  readonly series: Map<Id, Series>;
  readonly shelves = new Map<Id, Place>();
  private readonly copiesOf = new Map<Id, Copy[]>();
  private readonly itemOf = new Map<Id, Item>();
  private readonly onShelf = new Map<Id, Item[]>();
  private readonly seriesOf = new Map<Id, Series[]>();
  private readonly worksBy = new Map<Id, Work[]>();
  private readonly books = new Map<Id, Book>();
  private sorted?: Book[];
  private index?: MiniSearch<Doc>;

  constructor(readonly data: Snapshot) {
    this.rooms = byId(data.rooms);
    this.units = byId(data.units);
    this.works = byId(data.works);
    this.authors = byId(data.authors);
    this.copies = byId(data.copies);
    const items = data.items.map((i) => {
      const art = i.copy && this.copies.get(i.copy)?.art;
      // It has a spine to show, so it stands that way, even when more of its cover was in the photo.
      return art ? { ...i, art, ...spineOnly(i, art), front: undefined, colour: art.colour ?? i.colour } : i;
    });
    this.items = byId(items);
    this.series = byId(data.series);
    for (const unit of data.units) {
      for (const shelf of unit.compartments) {
        this.shelves.set(shelf.id, { shelf, unit, room: this.rooms.get(unit.room)! });
      }
    }
    for (const copy of data.copies) {
      for (const work of new Set([copy.work, ...(copy.contents ?? [])])) push(this.copiesOf, work, copy);
    }
    for (const item of items) {
      if (item.copy) this.itemOf.set(item.copy, item);
      push(this.onShelf, item.shelf, item);
    }
    for (const series of data.series) {
      for (const work of new Set(series.volumes.flatMap((v) => heldIn(v) ?? []))) push(this.seriesOf, work, series);
    }
    for (const work of data.works) {
      if (!this.copiesOf.has(work.id)) continue;
      for (const author of work.authors ?? []) push(this.worksBy, author, work);
    }
  }

  // ------------------------------------------------------------------ lookups

  /** Fronts of several books at once: a binding of a set, which doesn't say which book it is. */
  private get plain(): Set<string> {
    if (!this.bindings) {
      const of = new Map<string, Id>();
      this.bindings = new Set();
      for (const { front, work } of this.copies.values()) {
        if (!front) continue;
        if (of.has(front) && of.get(front) !== work) this.bindings.add(front);
        else of.set(front, work);
      }
    }
    return this.bindings;
  }

  book(workId: Id): Book | undefined {
    const known = this.books.get(workId);
    if (known) return known;
    const work = this.works.get(workId);
    if (!work) return undefined;
    const authors = (work.authors ?? []).flatMap((id) => this.authors.get(id) ?? []);
    const copies = this.copiesOf.get(workId) ?? [];
    const places = copies.map((c) => this.itemOf.get(c.id));
    const fronts = copies.map((c) => (c.front && !this.plain.has(c.front) ? c.front : undefined));
    const book: Book = {
      work,
      authors,
      byline: names(authors.map((a) => a.name)),
      copies,
      places,
      fronts,
      // The page of a book opens with the first copy that is on a shelf, so that is the one the lists show.
      front: fronts.find((front, n) => front && places[n]) ?? fronts.find(Boolean) ?? work.cover,
      mine: this.reading(workId),
    };
    this.books.set(workId, book);
    return book;
  }

  /** Every book we have, by title. Sorted once: screens ask for it with every letter somebody types. */
  get owned(): readonly Book[] {
    this.sorted ??= sortBy([...this.copiesOf.keys()].flatMap((id) => this.book(id) ?? []), (b) => sortable(b.work.title));
    return this.sorted;
  }

  /** Everybody whose books we have, by surname; and the books nobody put a name to. */
  get writers(): { known: Writer[]; nameless: Book[] } {
    const known = [...this.worksBy.keys()].flatMap((id) => {
      const author = this.authors.get(id);
      return author ? [{ author, books: this.booksBy(id) }] : [];
    });
    return { known: sortBy(known, (w) => surnameFirst(w.author.name)), nameless: this.owned.filter((b) => !b.authors.length) };
  }

  placeOf(copy: Copy): Item | undefined {
    return this.itemOf.get(copy.id);
  }

  itemsOn(shelf: Id): Item[] {
    return this.onShelf.get(shelf) ?? [];
  }

  bookOf(item: Item): Book | undefined {
    const copy = item.copy && this.copies.get(item.copy);
    return copy ? this.book(copy.work) : undefined;
  }

  titleOf(item: Item): string {
    return this.bookOf(item)?.work.title ?? item.label ?? item.question?.candidate?.title ?? (item.kind === 'prop' ? 'Ornament' : 'Not recognised yet');
  }

  /** The shelf where the rest of a series stands, or most of it, and which volumes those are. */
  besides(series: Id): { shelf: Id; volumes: Volume[] } | undefined {
    const there = new Map<Id, Volume[]>();
    for (const volume of this.series.get(series)?.volumes ?? []) {
      const held = heldIn(volume);
      const shelf = held && this.book(held)?.places.find(Boolean)?.shelf;
      if (shelf) there.set(shelf, [...(there.get(shelf) ?? []), volume]);
    }
    const [most] = [...there].sort((a, b) => b[1].length - a[1].length);
    return most && { shelf: most[0], volumes: most[1] };
  }

  seriesWith(workId: Id): Series[] {
    return this.seriesOf.get(workId) ?? [];
  }

  /** Its first series, and which volume it is. */
  volumeOf(workId: Id): [Series, number] | undefined {
    for (const series of this.seriesWith(workId)) {
      const number = series.volumes.find((v) => heldIn(v) === workId)?.number;
      if (number != null) return [series, number];
    }
    return undefined;
  }

  booksBy(authorId: Id): Book[] {
    return (this.worksBy.get(authorId) ?? []).flatMap((w) => this.book(w.id) ?? []);
  }

  reading(workId: Id, user = this.data.me): Reading | undefined {
    return this.data.states.find((s) => s.work === workId && s.user === user);
  }

  // ------------------------------------------------------------- what needs doing

  /** Books the checker has a question about, in walking order. What it made of a spine in a photo from afar can wait: that is for the round with `unread`. */
  get questions(): Item[] {
    return this.data.items.filter(isAsked);
  }

  /** Books without a name so far, also when there is a suggestion: wherever the app counts them, it is these. */
  get unread(): Item[] {
    return this.data.items.filter(isUnread);
  }

  /** Nothing on this shelf was seen from close by or named by a person, and there are no ornaments: all of it is a guess from a distance. */
  isGuess(shelf: Id): boolean {
    return this.itemsOn(shelf).every((i) => i.kind === 'book' && i.far && (!i.copy || (this.copies.get(i.copy)?.sure ?? 1) < 1));
  }

  /** What the librarians know about me, the oldest first. */
  get memories(): readonly Memory[] {
    return this.data.memories ?? [];
  }

  /** What I am in the middle of. */
  get underway(): Book[] {
    return this.markedAs('reading');
  }

  /** What I want to read next. */
  get wanted(): Book[] {
    return this.markedAs('want');
  }

  private markedAs(status: ReadStatus): Book[] {
    return this.data.states.filter((s) => s.user === this.data.me && s.status === status).flatMap((s) => (this.copiesOf.has(s.work) ? (this.book(s.work) ?? []) : []));
  }

  get lent(): { copy: Copy; book: Book }[] {
    return this.data.copies
      .filter((c) => c.status === 'lent')
      .flatMap((copy) => {
        const book = this.book(copy.work);
        return book ? [{ copy, book }] : [];
      });
  }

  /** Copies that aren't where they belong, or belong nowhere yet: those first, then lent, then taken out. */
  get aside(): Copy[] {
    const order = (c: Copy) => (c.status === 'on_shelf' ? 0 : c.status === 'lent' ? 1 : 2);
    return this.data.copies
      .filter((c) => (c.status === 'on_shelf' ? !this.itemOf.has(c.id) : c.status !== 'missing') && this.works.has(c.work))
      .sort((a, b) => order(a) - order(b));
  }

  private readonly stocks = new Map<Series, Stock>();
  /** What we have of a series and what we lack. Wherever the app says that a volume is missing, it is by this. */
  stock(series: Series): Stock {
    const known = this.stocks.get(series);
    if (known) return known;
    const run = runOf(series);
    const probably = new Map<Volume, Sign>();
    for (const volume of series.volumes) {
      const sign = heldIn(volume) ? undefined : this.probably(volume.title, this.writersOf(series, volume));
      if (sign) probably.set(volume, sign);
    }
    const stock = { have: run.filter(heldIn).length, probably, missing: run.filter((v) => !heldIn(v) && !probably.has(v)) };
    this.stocks.set(series, stock);
    return stock;
  }

  private lacking?: ({ series: Series } & Stock)[];
  /** Series we have part of, the nearly complete ones first. */
  get gaps(): ({ series: Series } & Stock)[] {
    return (this.lacking ??= this.data.series
      .filter((s) => s.volumes.some((v) => !v.extra))
      .map((series) => ({ series, ...this.stock(series) }))
      .filter((s) => s.have > 0 && s.missing.length > 0)
      .sort((a, b) => score(b) - score(a)));
  }

  /** The unread spines, and those of our books line by line, in the words that tell one title from another. */
  private lettering?: { people: Set<string>; unread: { item: Item; lines: Line[] }[]; saying: Map<string, { item: Item; lines: Line[] }[]>; ours: { copy: Copy; names: string[]; lines: Set<string>; all: Set<string> }[] };
  private get spines() {
    if (this.lettering) return this.lettering;
    const unread = this.data.items
      .filter(isUnread)
      .map((item) => {
        const maybe = item.question?.candidate;
        return { item, lines: [{ title: item.label }, { title: item.label?.replace(TAIL, '') }, { title: item.text && [item.label, item.text].filter(Boolean).join(' | ') }, { title: maybe?.title, by: maybe?.authors }, ...within(item).map((title) => ({ title, by: maybe?.authors }))].flatMap(({ title, by = [] }) => (title ? [{ line: telling(title), sorted: inAnyOrder(telling(title)), on: blocks(title), by }] : [])) };
      });
    const saying = new Map<string, typeof unread>();
    for (const spine of unread) for (const word of new Set(spine.lines.flatMap(({ line, on }) => [line, ...on]).flatMap((l) => l.split(' ')))) push(saying, word, spine);
    return (this.lettering = {
      people: new Set(this.data.authors.map((a) => telling(a.name))),
      unread,
      saying,
      ours: this.data.copies.map((copy) => {
        const { work, authors } = this.book(copy.work)!;
        const names = authors.map((a) => a.name);
        const known = new Set([...names, ...this.seriesWith(work.id).map((s) => s.name), copy.set ?? ''].map(telling)); // printed on it, but not what it is called
        const inside = this.titlesIn(copy);
        const printed = isCollected(work.title, names) ? (copy.text ?? '').split(/[|,;/]/) : (copy.text ?? '').split('|'); // a volume may have its titles on one line
        const lines = new Set([work.title, ...work.title.split(/ \/ |; /), work.subtitle, ...printed, ...inside].flatMap((t) => (t && !known.has(telling(t)) ? [telling(t)] : [])));
        return { copy, names, lines, all: new Set([...lines].flatMap((l) => l.split(' '))) };
      }),
    });
  }

  /** A spine on our own shelves that reads like this title, though nobody has confirmed it yet. */
  reads(title: string, authors: string[] = []): Item | undefined {
    const wanted = telling(title);
    if (isWriter(wanted, authors)) return this.spines.unread.find(({ item }) => item.label && isCollected(item.label, authors))?.item;
    // Only a name: then it may be a book by them as well as one about them.
    if (wanted.length < 4 || this.spines.people.has(wanted)) return undefined;
    const [surnames, names] = [authors.map((a) => words(a).at(-1)), new Set(authors.flatMap(words))];
    const theirs = (line: string, by: string[]) => line.split(' ').some((w) => surnames.includes(w)) || (by.length > 0 && agree(authors, by));
    // When there is more on it than the title, or anybody can have written that, its writer has to be there too.
    const [sorted, anybodys] = [inAnyOrder(wanted), isAnybodys(wanted)];
    const same = ({ line, sorted: also, on, by }: Line) => agree(authors, by) && ((also === sorted && !anybodys) || ((authors.length ? theirs(line, by) : !anybodys) && isBlock(wanted, on, names)));
    // Only a spine with its rarest word on it can be the one.
    const { unread, saying } = this.spines;
    const some = wanted.split(' ').filter((w) => !names.has(w)).map((w) => saying.get(w) ?? []);
    const least = some.length ? some.reduce((few, those) => (those.length < few.length ? those : few)) : unread;
    return least.find(({ lines }) => lines.some(same))?.item;
  }

  /** The volume missing from one of our series that this spine seems to be. */
  volumeOn(item: Item): Candidate | undefined {
    return this.volumesOn.get(item.id);
  }

  private seeming?: Map<Id, Candidate>;
  private get volumesOn(): Map<Id, Candidate> {
    if (this.seeming) return this.seeming;
    this.seeming = new Map();
    for (const series of this.data.series) {
      const { have, probably } = this.stock(series);
      if (!have) continue;
      for (const [volume, { item }] of probably) {
        if (item && !volume.extra && !this.seeming.has(item.id)) this.seeming.set(item.id, this.asBook(series, volume));
      }
    }
    return this.seeming;
  }

  /** What number comes after the one on this book, when it is a volume of the set with this name. */
  volumeAfter(item: Item | undefined, set: string): number | undefined {
    const copy = this.copies.get(item?.copy ?? '');
    const number = Number(copy?.volume);
    return number && copy?.set && sortable(copy.set) === sortable(set) ? number + 1 : undefined;
  }

  /** A volume of a series we collect, as something to choose. */
  asBook(series: Series, volume: Volume): Candidate {
    const { title, year, position, number } = volume;
    const authors = this.writersOf(series, volume);
    return { title, authors, year, raw: { source: 'catalog', title, authors, publish_year: year, series: [{ name: series.name, position: position ?? number?.toString() }] } };
  }

  /** An unread spine with this title on it, which may be somebody else's book. */
  mentions(title: string): Item | undefined {
    const wanted = telling(title);
    return isAnybodys(wanted) ? undefined : this.spines.unread.find(({ item, lines }) => item.label && (isPart(wanted, lines[0].line) || isBlock(wanted, lines[0].on, new Set())))?.item;
  }

  /** A book of ours that has this title on its spine or inside it, though we call it something else. */
  resembles(title: string, authors: string[]): Copy | undefined {
    const wanted = telling(title);
    const each = wanted.split(' ');
    if (wanted.length < 4) return undefined;
    if (isWriter(wanted, authors)) return this.spines.ours.find(({ copy, names }) => agree(authors, names) && isCollected(this.works.get(copy.work)!.title, names))?.copy;
    return this.spines.ours.find(
      ({ names, lines, all }) => (lines.has(wanted) || (each.length > 2 && each.every((w) => all.has(w)))) && agree(authors, names),
    )?.copy;
  }

  /** The one rule for what is probably at home; without a sign it isn't there, as far as we know. A book somebody named says more than a spine nobody confirmed. */
  probably(title: string, authors: string[] = []): Sign | undefined {
    const copy = this.titled(title, authors)?.copies[0] ?? this.resembles(title, authors);
    if (copy) return { copy };
    const item = this.reads(title, authors);
    return item && { item };
  }

  /** An unread spine that gives away no more than who wrote it, or that it is a volume of their work. */
  signedBy(authors: string[]): Item | undefined {
    return this.spines.unread.find(({ lines }) => authors.some((name) => lines.some(({ line }) => onlyBy(line, words(name)))))?.item;
  }

  private byTitle?: Map<string, Book[]>;
  /** The book of ours that is called this. */
  titled(title: string, authors: string[]): Book | undefined {
    if (!this.byTitle) {
      this.byTitle = new Map();
      for (const book of this.owned) push(this.byTitle, sortable(book.work.title), book);
    }
    return this.byTitle.get(sortable(title))?.find((b) => agree(authors, b.authors.map((a) => a.name)));
  }

  /** Whether a book that is called this is on the wish list. */
  wishes(title: string, authors: string[]): boolean {
    return this.data.wishlist.some((w) => sortable(w.title) === sortable(title) && agree(authors, w.authors ?? []));
  }

  /** Who writes a series: whoever wrote all of what we have of it, so not the one who finished it. For one volume the list may say who did. */
  writersOf(series: Series, volume?: Volume): string[] {
    if (volume?.authors) return volume.authors;
    const each = series.volumes.map((v) => this.book(heldIn(v) ?? '')?.authors.map((a) => a.name) ?? []).filter((by) => by.length);
    const all = [...new Set(each.flat())];
    const shared = all.filter((name) => each.every((by) => by.includes(name)));
    return shared.length ? shared : all;
  }

  // ------------------------------------------------------------------- search

  /** Makes the index that searching needs, so that the first letter doesn't have to wait for it. */
  prepare() {
    this.index ??= this.buildIndex();
  }

  search(query: string, limit = 60): Hit[] {
    return this.look(query, limit).hits;
  }

  /** The same, and if that is nothing, what those words may be about. */
  find(query: string, limit = 60): Found {
    const found = this.look(query, limit);
    return found.hits.length ? found : { hits: this.about(query), perhaps: true };
  }

  /** The series or the book that these are the first letters of: "lotr". */
  private shortFor(typed: string): string | undefined {
    if (typed.length < 3) return undefined;
    const is = (name: string) => [words(name), words(name).filter((w) => !SMALL.has(w)), words(sortable(name))].some((all) => all.length > 2 && all.map((w) => w[0]).join('') === typed);
    return this.data.series.find((s) => is(s.name) && this.stock(s).have > 0)?.name ?? this.owned.find((b) => is(b.work.title))?.work.title;
  }

  /** The series or the writer in "narnia 9" or "pratchett 5", when there is no such number. */
  private withoutNumber(text: string): string | undefined {
    const name = NAME_NTH.exec(text)?.[1];
    return name && (this.called(name).length || this.writers.known.some((w) => words(w.author.name).at(-1) === words(name).at(-1))) ? name : undefined;
  }

  /** The series that go by this name, or by part of it. `whole`: that is all of its name. */
  private called(name: string, begun = false): { series: Series; whole: boolean }[] {
    const bare = (text: string) => words(text).filter((w) => !SMALL.has(w) && !RUN.has(w));
    const typed = bare(name);
    if (!typed.length) return [];
    const either = this.mended(typed);
    return this.data.series.flatMap((series) => {
      const those = bare(series.name);
      const all = either.every((some, n) => some.some((w) => those.some((one) => one === w || (begun && n === either.length - 1 && one.startsWith(w)))));
      return all && this.stock(series).have > 0 ? [{ series, whole: those.length === either.length }] : [];
    });
  }

  /** The volumes that somebody names by their number in the series. */
  private numbered(text: string): Hit[] {
    const [after, before] = [NAME_NTH.exec(text), NTH_OF_NAME.exec(text)];
    const [name, number] = after ? [after[1], Number(after[2])] : before ? [before[2], Number(before[1])] : [];
    if (!name) return [];
    const like = this.called(name).flatMap(({ series, whole }) => {
      const volume = series.volumes.find((v) => v.number === number);
      return volume ? [{ whole, hit: this.volumeHit(series, volume) }] : [];
    });
    const whole = like.filter((l) => l.whole);
    return (whole.length ? whole : like).map((l) => l.hit);
  }

  /** The series that is meant by what was typed, when it can be no other. */
  private seriesTyped(text: string, hits: Hit[]): Series | undefined {
    const like = this.called(text, true).filter(({ series }) => series.volumes.some((v) => !v.extra));
    const inFull = new Set(this.called(text).map(({ series }) => series));
    const whole = like.find((l) => l.whole && inFull.has(l.series))?.series;
    if (whole || like.length !== 1) return whole;
    const [{ series }] = like;
    const size = (line: string) => words(line).filter((w) => !SMALL.has(w) && !RUN.has(w)).length;
    // Half a word can begin anything: "king" isn't the Kingkiller Chronicle.
    if (inFull.has(series) && size(text) * 2 > size(series.name)) return series;
    const isOfIt = (hit: Hit) => (hit.kind === 'missing' ? hit.series === series : hit.kind === 'book' && (this.seriesWith(hit.book.work.id).includes(series) || hit.holds?.series === series));
    return hits.length > 1 && hits.every((hit) => hit.kind === 'unknown' || isOfIt(hit)) ? series : undefined;
  }

  /** What goes by these words, in its title, its writer or its series, or in what else is known about it. */
  look(query: string, limit = 60): Found {
    const text = query.trim();
    if (!text) return { hits: [], perhaps: false };
    const isbn = isbnIn(text);
    if (isbn) {
      const works = new Set(this.data.copies.filter((c) => isbnIn(c.isbn ?? '') === isbn).map((c) => c.work));
      return { hits: [...works].flatMap((id) => this.book(id) ?? []).map((book) => ({ kind: 'book', book })), perhaps: false };
    }
    this.index ??= this.buildIndex();
    const index = this.index;
    const volumes = this.numbered(text);
    if (volumes.length) return { hits: volumes, perhaps: false, certain: true };
    const typed = words(text);
    /** Each word, or one of the others it may stand for; the last perhaps by half. */
    const look = (terms: string[][], how: SearchOptions = {}) =>
      index.search(
        { combineWith: 'AND', queries: terms.map((queries, i) => ({ combineWith: 'OR', queries, prefix: i === terms.length - 1, ...how })) },
        { boost: { title: 4, authors: 3, series: 2, subtitle: 1, spine: 0.6, subjects: 0.5, own: 0.3 }, boostDocument: (id) => ({ b: 1, w: 0.7, s: 0.5, i: 0.4 })[String(id)[0]] ?? 1 },
      );
    // What was typed…
    let terms = typed.map((w) => [w]);
    const named = ['title', 'authors', 'series']; // of all the other words about a book there is always one that comes close
    // One or two letters stand on many a spine.
    const where = typed.join('').length < 3 ? { fields: named } : {};
    let found = look(terms, where);
    // …and only if that is nothing, what was meant by it, and what comes close to that.
    if (!found.length) found = look((terms = this.mended(typed)), where);
    const other = found.length ? undefined : (LENT_TO.exec(text)?.[1] ?? (typed.length === 1 ? this.shortFor(typed[0]) : this.withoutNumber(text)));
    if (other) return this.look(other, limit);
    if (!found.length) found = look(terms, { fields: named, fuzzy: (term) => (term.length > 4 ? 0.2 : false) });
    const main = words(text.replace(/(\d)[ ,.](?=\d{3}\b)/g, '$1')).filter((w) => !SMALL.has(w)).flatMap((w) => (/^\d+$/.test(w) ? spelled(Number(w)).split(' ') : [w]));
    if (!found.length && main.length) {
      found = look((terms = this.mended(main)), {
        fields: named,
        prefix: (term) => term.length > 2,
        fuzzy: (term) => (term.length > 7 ? 2 : term.length > 3 || (term.length > 2 && main.length > 1) ? 1 : false),
      });
    }
    // Half a topic is no reason beside a name that has the word: "mort" is Mort, and not whatever is about mortality.
    const only = (r: (typeof found)[number], field: string) => Object.values(r.match).every((fields) => fields.every((one) => one === field));
    if (found.some((r) => Object.values(r.match).some((fields) => fields.some((field) => named.includes(field)))))
      found = found.filter((r) => !only(r, 'subjects') || Object.keys(r.match).every((term) => terms.some((either) => either.includes(term))));
    const has = (word: string) => found.some((r) => r.terms.some((t) => t.startsWith(word)));
    const meant = terms.map((either) => either.find(has) ?? either[0]);
    const hits = this.asSets(this.inTurn(found.flatMap((r) => this.hit(String(r.id)) ?? []), meant.join(' ')))
      .slice(0, limit)
      .map((hit) => this.explained(hit, meant.filter((w) => !SMALL.has(w))));
    const perhaps = !meant.every(has);
    return { hits, perhaps, series: this.seriesTyped(text, hits) };
  }

  /** What there is to read about each book, to look for words that are in no title. Made when somebody first needs it. */
  private bindings?: Set<string>;
  private read?: { book: Book; name: string; all: string }[];

  /** Books with most of these words in what is known about them, the rarest words first. */
  private about(query: string, limit = 6): Hit[] {
    const asked = [...new Set(words(query).filter((w) => !CHAT.has(w)).map(stem))];
    if (!asked.length) return [];
    this.read ??= this.owned.map((book) => {
      const { title, subtitle, about, subjects = [] } = book.work;
      const name = line([title, book.byline].join(' '));
      return { book, name, all: name + line([subtitle, ...subjects, about].join(' ')) };
    });
    const all = this.read.map((one) => ({ ...one, there: asked.filter((word) => says(one.all, word) || (word.length > 3 && one.name.includes(word))) })); // "bird" is in "mockingbird"
    const rare = new Map(asked.map((word) => [word, Math.log(all.length / all.filter(({ there }) => there.includes(word)).length)]));
    const score = (some: string[]) => some.reduce((sum, word) => sum + rare.get(word)!, 0);
    const named = ({ name, there }: (typeof all)[number]) => there.filter((word) => name.includes(word));
    return all
      // Common words stand in many a book, also together; then it is better to say that there is nothing.
      .filter(({ there }) => there.length >= (asked.length * 2) / 3 && score(there) > 0.75 * Math.min(asked.length, 2) * Math.log(all.length))
      .sort((a, b) => b.there.length - a.there.length || score([...b.there, ...named(b)]) - score([...a.there, ...named(a)]))
      .slice(0, limit)
      .map(({ book, there }) => ({ kind: 'book', book, why: passage(book.work, there) }));
  }

  /** The works that are in a volume. */
  private titlesIn(copy: Copy): string[] {
    return (copy.contents ?? []).flatMap((id) => this.works.get(id)?.title ?? []);
  }

  /** With why it was found: the volume it is in, or what else there is about it with the words that were typed. */
  private explained(hit: Hit, typed: string[]): Hit {
    const has = (text: string, word: string) => words(text).some((w) => w.startsWith(word));
    const left = (...shown: string[]) => typed.filter((word) => !shown.some((text) => has(text, word)));
    const reason = (missed: string[], ways: [say: (text: string) => string, texts: string[]][]) => {
      for (const [say, texts] of missed.length ? ways : []) {
        const text = texts.find((t) => missed.every((word) => has(t, word)));
        if (text) return say(text.trim());
      }
      return undefined;
    };
    const inside = (text: string) => `With ${text} in it`;
    const printed = (text: string) => `On the spine: ${text.replace(/[?\s]*\?{2}[?\s]*/g, ' … ').trim()}`;
    if (hit.kind === 'book') {
      const { work, byline, copies } = hit.book;
      if (hit.holds) return hit;
      const volume = volumeOf(this, hit.book);
      if (volume) return { ...hit, why: `In ${volume.work.title}` };
      const series = this.seriesWith(work.id);
      const why = reason(left(work.title, byline, initials(byline)), [
        [inside, [...copies.flatMap((c) => this.titlesIn(c)), ...series.flatMap((s) => s.volumes.flatMap((v) => (v.inside === work.id ? v.title : [])))]],
        [(name) => `Part of ${theSeries(name)}`, series.map((s) => s.name)],
        [(text) => text, work.subtitle ? [work.subtitle] : []],
        [(name) => `Lent to ${name}`, copies.flatMap((c) => (c.status === 'lent' && c.loan ? [c.loan.to] : []))],
        [(text) => `Your note: ${passage({ about: text }, typed.map(stem)) ?? text}`, [hit.book.mine?.notes ?? '', ...copies.map((c) => c.notes ?? '')]],
        [(name) => `In ${name.split(' ')[0]}`, languages(copies).map((l) => `${l.name} ${l.own} ${l.own}e`)],
        [(subject) => `About: ${subject}`, work.subjects ?? []],
        [printed, copies.flatMap((c) => [c.set ?? '', c.publisher ?? '', ...lettering(c.text)])],
      ]);
      return why ? { ...hit, why } : hit;
    }
    if (hit.kind !== 'unknown') return hit;
    const { text = '', question, is, kind } = hit.item;
    const label = this.titleOf(hit.item);
    if (kind === 'prop') return { ...hit, why: reason(left(label), [[(what) => what, [is ?? '']]]) };
    const writers = question?.candidate?.authors ?? [];
    const parts = text.split(/[|,;]/).flatMap(lettering);
    const titles = telling(label).split(' ').some((w) => COLLECTED.has(w) && !ONES.includes(w)) ? parts.filter((p) => !this.spines.people.has(telling(p))) : [];
    return { ...hit, why: reason(left(label, ...writers), [[inside, [...within(hit.item), ...titles]], [printed, parts]]) };
  }

  /**
   * A title that begins with what was typed, with or without its writer, comes first, whatever it is; then what is ours, what may be, and
   * what isn't here. Within that it is the best find. The volumes of a series go by number, ours and the missing.
   */
  private inTurn(hits: Hit[], typed: string): Hit[] {
    const plain = (text: string) => words(text).join(' ');
    const rank = (hit: Hit) => {
      const [name, by] =
        hit.kind === 'book' ? [hit.book.work.title, hit.book.authors.map((a) => a.name)]
        : hit.kind === 'missing' ? [hit.volume.title, this.writersOf(hit.series, hit.volume)]
        : hit.kind === 'wish' ? [hit.wish.title, hit.wish.authors]
        : [this.titleOf(hit.item), hit.item.question?.candidate?.authors];
      const title = this.spines.people.has(telling(name)) ? '' : plain(sortable(name)); // with only its writer on it, a spine has no title
      const writers = new Set((by ?? []).flatMap((one) => words(`${one} ${initials(one)}`)));
      const without = words(typed).filter((w) => !writers.has(w)).join(' ');
      const begins = Math.min(...[typed, without].filter(Boolean).map((text) => {
        const bare = plain(sortable(text));
        return title === bare ? 0 : title && (title.startsWith(bare) || plain(name).startsWith(plain(text))) ? 1 : 2;
      }));
      // The companions of a series begin with its name, and that is no reason to come before what stands here.
      const aside = hit.kind === 'missing' && hit.volume.extra && begins === 1;
      const kind = hit.kind === 'book' ? 0 : hit.kind === 'unknown' ? 1 : hit.kind === 'wish' ? 2 : hit.volume.extra ? 4 : 3;
      return 10 * (aside ? 2 : begins) + kind;
    };
    const volume = (hit: Hit): [Series, number] | undefined => {
      if (hit.kind === 'book') return this.volumeOf(hit.book.work.id);
      return hit.kind === 'missing' ? [hit.series, hit.volume.number ?? 1e6] : undefined;
    };
    // A series stands where its best find would.
    const starts = new Map<string, number>();
    const all = hits.map((hit, n) => {
      const [series, number] = volume(hit) ?? [undefined, 0];
      const place = rank(hit);
      const key = `${place} ${series?.id}`;
      if (series && !starts.has(key)) starts.set(key, n);
      return { hit, n, number, place, run: series ? starts.get(key)! : n };
    });
    return all.sort((a, b) => a.place - b.place || a.run - b.run || a.number - b.number || a.n - b.n).map(({ hit }) => hit);
  }

  /** The pawns of a chess set are one find, not sixteen; and a missing volume of two series is one book. */
  private asSets(hits: Hit[]): Hit[] {
    const sets = new Map<string, Hit & { kind: 'unknown' }>();
    const missing = new Set<string>();
    const seen = new Set<Item>();
    const books = new Set<Book>();
    const holding = new Set(hits.flatMap((hit) => (hit.kind === 'book' && hit.holds ? [hit.book] : [])));
    return hits.filter((hit) => {
      if (hit.kind === 'book') return (hit.holds || !holding.has(hit.book)) && !books.has(hit.book) && books.add(hit.book);
      if (hit.kind === 'missing') {
        const name = sortable(hit.volume.title);
        // A book that has just been added is here before anyone has told its series.
        const writers = this.writersOf(hit.series, hit.volume);
        if (hits.some((h) => h.kind === 'book' && sortable(h.book.work.title) === name && h.book.authors.some((a) => writers.includes(a.name)))) return false;
        return !missing.has(name) && missing.add(name);
      }
      if (hit.kind !== 'unknown') return true;
      if (seen.has(hit.item)) return false;
      seen.add(hit.item);
      if (hit.item.kind !== 'prop') return true;
      const kind = `${hit.item.shelf} ${words(hit.item.label ?? '')[0]}`;
      const first = sets.get(kind);
      if (first) first.more++;
      else sets.set(kind, hit);
      return !first;
    });
  }

  /** A volume of a series, wherever it is: ours, probably at home, or not here. */
  private volumeHit(series: Series, volume: Volume): Hit {
    const held = this.book(heldIn(volume) ?? '');
    const number = volume.number === undefined ? '' : ` ${volume.number}`;
    if (held) return { kind: 'book', book: held, why: volume.work ? `Number${number} of ${theSeries(series.name)}` : `Number${number} of ${theSeries(series.name)} is in it: ${volume.title}` };
    const { item, copy } = this.stock(series).probably.get(volume) ?? {};
    if (item) return { kind: 'unknown', item, more: 0 };
    if (copy) return { kind: 'book', book: this.book(copy.work)!, why: `Probably with ${volume.title} in it`, holds: { series, volume } };
    return { kind: 'missing', series, volume };
  }

  private hit(key: string): Hit | undefined {
    const [kind, id, n] = key.split(':');
    if (kind === 'b') {
      const book = this.book(id);
      return book && { kind: 'book', book };
    }
    if (kind === 's') {
      const series = this.series.get(id);
      const volume = series?.volumes[Number(n)];
      return volume && this.volumeHit(series!, volume);
    }
    if (kind === 'w') {
      const wish = this.data.wishlist.find((w) => w.id === id);
      return wish && { kind: 'wish', wish };
    }
    const item = this.items.get(id);
    return item && { kind: 'unknown', item, more: 0 };
  }

  private readonly known = new Set<string>();
  private sounds?: Map<string, string[]>;
  /** Slips nobody notices while typing: "theif" for "thief", "mocking bird" for "mockingbird", "davinci" for "da vinci". And names as they are spelled elsewhere. */
  private mended(typed: string[]): string[][] {
    const out: string[][] = [];
    for (const word of typed) {
      const joined = (out.at(-1)?.[0] ?? '') + word;
      const swapped = Array.from(word.slice(1), (_, i) => word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2)).find((w) => this.known.has(w));
      if (out.length && this.known.has(joined)) out[out.length - 1] = [joined];
      else if (this.known.has(word)) out.push([word]);
      else if (swapped) out.push([swapped]);
      else {
        const like = this.alike(word);
        const cut = like.length ? undefined : Array.from(word.slice(3), (_, i) => [word.slice(0, i + 2), word.slice(i + 2)]).find((two) => two.every((half) => half.length > 1 && this.known.has(half)));
        if (cut) out.push(...cut.map((half) => [half]));
        else out.push([word, ...like]);
      }
    }
    return out;
  }

  /** The words here that sound like this one, or begin like it. */
  private alike(word: string): string[] {
    if (word.length < 4 || /\d/.test(word)) return [];
    if (!this.sounds) {
      this.sounds = new Map();
      for (const one of this.known) push(this.sounds, sound(one), one);
    }
    const said = sound(word);
    return this.sounds.get(said) ?? (said.length > 3 ? [...this.sounds].flatMap(([other, those]) => (other.startsWith(said) ? those : [])) : []);
  }

  private buildIndex(): MiniSearch<Doc> {
    const index = new MiniSearch<Doc>({
      fields: ['title', 'subtitle', 'authors', 'series', 'subjects', 'spine', 'own'],
      tokenize: words,
      processTerm: (term) => (this.known.add(term), term),
      searchOptions: { processTerm: (term) => term },
    });
    const blank = { subtitle: '', authors: '', series: '', subjects: '', spine: '', own: '' };
    const docs: Doc[] = [];
    for (const id of this.copiesOf.keys()) {
      const book = this.book(id);
      if (!book) continue;
      docs.push({
        id: `b:${id}`,
        title: book.work.title,
        subtitle: book.work.subtitle ?? '',
        authors: book.authors.map((a) => `${a.name} ${initials(a.name)}`).join(' '),
        series: this.seriesWith(id).map((s) => [s.name, ...s.volumes.filter((v) => v.inside === id).map((v) => v.title)].join(' ')).join(' '),
        subjects: (book.work.subjects ?? []).join(' '),
        // What is printed on a volume is about the volume, not about each work inside it.
        spine: book.copies.flatMap((c) => (c.work === id ? [...lettering(c.text), c.publisher, c.set, ...this.titlesIn(c)] : [])).filter(Boolean).join(' '),
        own: [...languages(book.copies).map((l) => `${l.name} ${l.own} ${l.own}e`), book.mine?.notes, ...book.copies.flatMap((c) => [c.notes, c.status === 'lent' && c.loan?.to])].filter(Boolean).join(' '),
      });
    }
    for (const series of this.data.series) {
      series.volumes.forEach((volume, n) => {
        const by = this.writersOf(series, volume).map((name) => `${name} ${initials(name)}`).join(' ');
        // The side stories and collected editions of a series are found by their own name only.
        if (!heldIn(volume)) docs.push({ ...blank, id: `s:${series.id}:${n}`, title: volume.title, ...(!volume.extra && { series: series.name, authors: by }) });
      });
    }
    for (const wish of this.data.wishlist) {
      docs.push({ ...blank, id: `w:${wish.id}`, title: wish.title, authors: (wish.authors ?? []).map((name) => `${name} ${initials(name)}`).join(' ') });
    }
    for (const item of this.data.items) {
      const maybe = item.question?.candidate;
      const title = item.label ?? maybe?.title;
      if (!item.copy && title) docs.push({ ...blank, id: `i:${item.id}`, title, spine: [...(item.text ?? '').split(/[|,;]/).flatMap(lettering), item.is, ...(maybe?.authors ?? []), maybe?.title, ...within(item)].filter(Boolean).join(' ') });
    }
    index.addAll(docs);
    return index;
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** A text in the words that stay, to look for one of them. */
const line = (text: string) => ` ${words(text).map(stem).join(' ')} `;
const says = (text: string, word: string) => text.includes(word.length > 3 ? ` ${word}` : ` ${word} `);

const LONG = 12; // words: two lines on a phone
/** The bit about a book where most of these words stand together. */
function passage({ about = '', subjects = [] }: Pick<Work, 'about' | 'subjects'>, asked: string[]): string | undefined {
  const text = about.trim().split(/\s+/);
  const here = text.map((word) => asked.filter((w) => says(line(word), w)));
  const near = (from: number) => new Set(here.slice(from, from + LONG - 3).flat()).size;
  const best = here.reduce((most, _, n) => (near(n) > near(most) ? n : most), 0);
  if (!near(best)) {
    const subject = subjects.find((one) => asked.some((w) => says(line(one), w)));
    return subject && `About: ${subject}`;
  }
  const from = Math.max(0, Math.min(here.findIndex((w, n) => n >= best && w.length) - 3, text.length - LONG));
  return `${from ? '… ' : ''}${text.slice(from, from + LONG).join(' ')}${from + LONG < text.length ? ' …' : ''}`;
}

const collator = new Intl.Collator('en');

/** A sorted copy; every key is worked out once. */
export function sortBy<T>(list: readonly T[], key: (x: T) => string): T[] {
  return list
    .map((x) => ({ x, key: key(x) }))
    .sort((a, b) => collator.compare(a.key, b.key))
    .map(({ x }) => x);
}

const score = (s: { have: number; missing: Volume[] }) => s.have / (s.have + s.missing.length) + Math.min(s.have, 5) / 10;

/** "The Hobbit" sorts under H, "Die Uile" under U. */
export const sortable = (title: string) => fold(title).replace(/^(the|a|an|die|het|de|n) /, '');

/** "J. R. R. Tolkien" sorts under T; "Martin Luther King Jr." under K. */
export const surnameFirst = (name: string) => {
  const parts = fold(name).replace(/,? (jr|sr|ii|iii|iv)\.?$/, '').split(' ');
  return `${parts.at(-1)} ${parts.slice(0, -1).join(' ')}`;
};

export function names(list: string[]): string {
  if (list.length <= 2) return list.join(' & ');
  return `${list[0]} and ${list.length - 1} others`;
}
