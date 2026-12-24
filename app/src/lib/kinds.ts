/**
 * The kinds of books somebody would name when you ask what they like, and how to see that a book is
 * one. The catalogues' own subjects are no use for that: there are hundreds, in five languages, and
 * "Brothers and sisters" is one of them. Which kinds are asked about depends on what stands on the shelves.
 */
import type { Book, Library } from '../data/library';

export interface Kind {
  key: string;
  name: string;
  /** Within a sentence, after "Likes". Two things have a comma between them. */
  say: string;
  /** What a catalogue calls it. */
  subject?: RegExp;
  /** What stands in the text about a book of that kind, for the many that have no subjects. Only words that give it away. */
  about?: RegExp;
  /** Told by something else than its words. */
  also?: (book: Book) => boolean;
  /** Only a story, or only a book that isn't one: "History" is also what catalogues say of a novel set in the past. */
  story?: boolean;
}

const OLD = 1930;
/** The last year in it: "24 Aug 1936". Before our era nothing counts as late. */
const year = (text = '') => (/bc/i.test(text) ? 0 : Number(/\d{3,4}(?=\D*$)/.exec(text)?.[0] ?? NaN));
/** Written before 1930, or by somebody who was dead soon after. An old book often has only the year of our printing. */
const isOld = ({ work, authors }: Book) => (work.year ?? Infinity) < OLD || authors.some((a) => year(a.died) < OLD + 5);

/** Up to so many pages it can be read in an evening or two. */
const SHORT = 200;
const isShort = ({ work: { pages } }: Book) => Boolean(pages && pages <= SHORT);

/** In the order they are asked about. When a house has more kinds than fit, those at the end wait: they are what people say least. */
export const KINDS: Kind[] = [
  { key: 'fantasy', name: 'Fantasy', say: 'fantasy', subject: /fantas[yt]|magic|wizard|dragon|\belves|fairies|imaginary (places|wars)|\(imaginary place/i, about: /\bfantasy\b|wizard|dragons?\b|sorcer|\bdwar(f|ves)\b/i, story: true },
  { key: 'space', name: 'Science fiction', say: 'science fiction', subject: /science fiction|dystop|space (opera|flight)|time travel|hugo award|totalitarian/i, about: /science fiction|dystop|\bplanets?\b|big brother/i, story: true },
  { key: 'crime', name: 'Crime', say: 'crime stories', subject: /detective|crime|criminals|murder|mystery|serial kill/i, about: /detective|\bpoirot\b|miss marple|sherlock|whodunn?it/i, story: true },
  { key: 'thriller', name: 'Thrillers', say: 'thrillers', subject: /thriller|suspense|\bspy\b|spies|espionage|intelligence officer|assassin|terroris/i, about: /thriller|\bspy\b|secret agent|conspiracy/i, story: true },
  { key: 'love', name: 'Love stories', say: 'love stories', subject: /romance|love stor|courtship|man-woman|mate selection|adultery|fiction, love/i, about: /love story|falls? in love|love affair/i, story: true },
  { key: 'classic', name: 'Old classics', say: 'old classics', also: isOld, story: true },
  { key: 'modern', name: 'Modern novels', say: 'modern novels', story: true, also: (book) => Boolean(book.work.year) && !isOld(book) && isTold(book) },
  { key: 'past', name: 'Historical novels', say: 'historical novels', subject: /historical fiction|fiction, historical|history.*fiction/i, about: /historical novel|set in the (1\d|middle ages)|\bin the \w+teenth century/i, story: true },
  { key: 'funny', name: 'Funny books', say: 'funny books', subject: /humou?r|comic|satire|\bwit and/i, about: /\b(funny|hilarious|comic|satire|satirical|humou?r)\b/i },
  { key: 'lives', name: 'True stories', say: 'true stories', subject: /biograph|memoir|diaries|true crime/i, about: /\b(auto)?biography|memoirs?\b|true story|his own life|her own life/i },
  { key: 'history', name: 'History', say: 'history', subject: /\bhistory\b|world war|civiliz|archaeolog|archeolog/i, about: /\bhistory of\b/i, story: false },
  { key: 'children', name: 'Children’s books', say: 'children’s books', subject: /juvenile|child(ren)?['’]?s? (stories|fiction|literature|and youth)|young adult|babies/i, about: /for (young readers|children)|children['’]s (book|story|classic)/i },
  { key: 'plays', name: 'Plays and poems', say: 'plays, poems', subject: /\bplays\b|tragedies|comedies|theat(er|re)|stage history|poetry|poems|epic poe/i, about: /shakespeare['’]s|\bplaywright|\b(a|this|his|her|three|four|five) (\w+ )?plays? (by|about|in|of)\b|\bpoems?\b|poetry/i, also: ({ work: { subjects = [] } }) => subjects.includes('Drama') && !subjects.some((s) => /fiction/i.test(s)) },
  { key: 'afrikaans', name: 'Afrikaans books', say: 'Afrikaans books', subject: /afrikaans/i, also: ({ copies }) => copies.some((c) => c.language === 'af') },
  { key: 'horror', name: 'Horror', say: 'horror', subject: /horror|ghost|vampire|monsters|supernatural|occult/i, about: /\bhorror\b|\bghosts?\b|vampire/i, story: true },
  { key: 'travel', name: 'Travel', say: 'travel books', subject: /travel|description and/i, about: /\btravels? (through|across|around|book)/i, story: false },
  { key: 'science', name: 'Science and ideas', say: 'books about science and ideas', subject: /science|physics|biology|evolution|psycholog|econom|philosoph|anthropolog|statistic|medicine/i, story: false },
  { key: 'food', name: 'Cookbooks', say: 'cookbooks', subject: /cook(ing|ery|book)|recipes|food/i, about: /recipes|cookbook|kookboek/i, story: false },
  { key: 'family', name: 'Family stories', say: 'family stories', subject: /famil(y|ies)|(fathers|mothers|parents) and|sisters|orphans|married people|domestic fiction/i, story: true },
  { key: 'adventure', name: 'Adventure', say: 'adventure stories', subject: /adventure|pirate|treasure|survival|shipwreck|voyages/i, about: /adventure|pirates?\b|shipwreck|treasure/i, story: true },
  { key: 'short', name: 'Short books', say: 'short books', also: isShort },
];

/** A modern novel is what somebody calls a story of our time that has no better name. */
const BETTER = new Set(['fantasy', 'space', 'crime', 'thriller', 'horror', 'children', 'plays']);

const TRUE = /non-?fiction|biograph|memoir|cook|recipes|econom|psycholog|anthropolog|dictionar|textbook|problems, exercises|handbook|criticism|reference/i;
const TOLD = /fiction|novel|\bstor(y|ies)|fantas|drama|plays|tales|roman|poe(m|try)|imaginary/i;
/** What only says that it isn't a story, in the text about it. */
const FACTS = /\b(cookbook|recipes|dictionary|textbook|handbook|introduction to|encyclopa?edia|history of|biography|autobiography|memoirs?|guide to|essays)\b/i;

/** Somebody says that it is a story. */
const isTold = ({ work: { subjects = [], about = '' } }: Book) => TOLD.test(subjects.join('\n').replace(/non-?fiction/gi, '')) || /\bnovel|\bstor(y|ies) (about|of)|\btells? the story|\bfable/i.test(about);

/** Whether it is one: also when nobody says so, as long as nothing speaks against it. */
function isStory({ work: { subjects = [], about = '', title, subtitle = '' } }: Book): boolean {
  const said = subjects.join('\n');
  if (TOLD.test(said.replace(/non-?fiction/gi, ''))) return true;
  return !TRUE.test(said) && !FACTS.test([title, subtitle, about].join('\n'));
}

const found = new WeakMap<object, string[]>();
/** The kinds a book is, by their key. What somebody checked goes before what its words say. */
export function kindsOf(book: Book): string[] {
  const known = found.get(book.work);
  if (known) return known;
  const checked = book.work.kinds;
  if (checked) {
    const kinds = KINDS.filter(({ key }) => checked.includes(key) || (key === 'short' && isShort(book))).map((k) => k.key);
    found.set(book.work, kinds);
    return kinds;
  }
  const { subjects = [], about = '', subtitle = '' } = book.work;
  const said = subjects.join('\n');
  const told = [book.work.title, subtitle, about].join('\n');
  const story = isStory(book);
  const all = KINDS.filter((k) => (k.story === undefined || k.story === story) && (k.subject?.test(said) || k.about?.test(told) || k.also?.(book))).map((k) => k.key);
  const kinds = all.some((key) => BETTER.has(key)) ? all.filter((key) => key !== 'modern') : all;
  found.set(book.work, kinds);
  return kinds;
}

/** Looked up in, not read: nobody has an opinion on a dictionary, and nobody has "read" a cookbook. The memoirs of a cook are another matter. */
const LOOKED_UP = /dictionary|thesaurus|woordeboek|encyclopa?edia|ensiklopedie|textbook|handbook|\blaw$/i;
export function isForReading(book: Book): boolean {
  const kinds = kindsOf(book);
  return !LOOKED_UP.test(book.work.title) && (!kinds.includes('food') || kinds.includes('lives'));
}

const MOST = 14;
const FEW = 3; // books: with fewer it isn't a kind they have

/** The kinds that stand on these shelves. */
export function kindsHere(library: Library): Kind[] {
  const count = new Map<string, number>();
  for (const book of library.owned) for (const key of kindsOf(book)) count.set(key, (count.get(key) ?? 0) + 1);
  return KINDS.filter(({ key }) => count.get(key)! >= FEW).slice(0, MOST);
}

/** "fantasy, plays and poems": how the kinds are named within a sentence. */
export function sayKinds(kinds: Kind[], last: 'and' | 'or'): string {
  const said = kinds.flatMap((k) => k.say.split(', '));
  return said.length < 2 ? said.join('') : `${said.slice(0, -1).join(', ')} ${last} ${said.at(-1)}`;
}
