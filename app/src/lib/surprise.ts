/**
 * Two ways to be surprised by your own shelves: a wheel of spines that stops at one of them, and a blind date with a
 * wrapped book. What is written on the wrapping comes out of the text about the book, with every name in it blotted out.
 */
import { fold, words, type Book, type Library } from '../data/library';
import type { Copy, Item } from '../data/types';
import { sizeOf } from './geometry';
import { isForReading, KINDS, kindsOf } from './kinds';
import { firstWords } from './slips';
import { said } from './taste';
import { prose } from './text';

/* ------------------------------------------------------------------------ which books can be */

/** The copy to go and get: one that stands on a shelf, or else any with this title on it. */
export function copyOf(book: Book): { copy: Copy; item?: Item } | undefined {
  const own = book.copies.filter((c) => c.work === book.work.id); // not a volume that only has it inside
  const copy = own.find((c) => c.status === 'on_shelf' && book.places[book.copies.indexOf(c)]) ?? own[0];
  return copy && { copy, item: book.places[book.copies.indexOf(copy)] };
}

/** What the camera can point out: it stands where we saw it last. */
export function findable({ copy, item }: { copy: Copy; item?: Item }): boolean {
  return Boolean(item?.box && (copy.status === 'on_shelf' || copy.status === 'missing'));
}

const isHome = (book: Book) => {
  const it = copyOf(book);
  return Boolean(it?.item && it.copy.status === 'on_shelf');
};

const ENOUGH = 8; // books: with fewer to choose from, those that were read or are away can come too

/** The number of a series that nobody begins with. */
const isLater = (library: Library, { work }: Book) => (library.volumeOf(work.id)?.[1] ?? 1) > 1 || LATER.test(work.about ?? '');
const LATER = /\b(?:second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|final|next) (?:book|part|volume|novel|one) (?:of|in|about)\b|\b(?:is|as) (?:a|the) sequel\b|\bsequel to\b/i;
const STUDIED = /\b(?:textbook|reference book|dictionary|study guide|handbook|school ?book)\b/i;

/** Books to be surprised by: at home, not read yet and not halfway a series, as long as there are enough of those. */
export function surprises(library: Library, kind?: string): Book[] {
  const fits = (b: Book) => copyOf(b) && isForReading(b) && (!kind || kindsOf(b).includes(kind));
  const all = library.owned.filter(fits);
  const home = all.filter(isHome);
  const fresh = home.filter((b) => (!said(b) || b.mine?.status === 'want') && !isLater(library, b) && !STUDIED.test(b.work.about ?? ''));
  return [fresh, home, all].find((books) => books.length >= Math.min(ENOUGH, all.length)) ?? all;
}

/** Any of them that didn't come lately. The last one never comes twice in a row, unless it is the only one. */
export function draw(books: readonly Book[], before: readonly string[], random = Math.random): Book | undefined {
  const lately = new Set(before.slice(-Math.floor(books.length * 0.7)));
  const left = books.filter((b) => !lately.has(b.work.id) && b.work.id !== before.at(-1));
  const from = left.length ? left : books.filter((b) => b.work.id !== before.at(-1));
  return (from.length ? from : books)[Math.floor(random() * (from.length || books.length))];
}

/* --------------------------------------------------------------------------------- the wheel */

/** The spines that go by: whole shelves as they stand, and at the end the shelf of the book itself. */
export function rowTo(library: Library, book: Book, before: number, after: number, random = Math.random): { row: Item[]; at: number } | undefined {
  const goal = copyOf(book)?.item;
  if (!goal) return undefined;
  const isSpine = (i: Item) => i.kind === 'book' && !i.front && Boolean(i.image || i.art) && sizeOf(i)[0] < sizeOf(i)[1] * 0.42; // not one that shows its cover
  const upright = (shelf: string) => library.itemsOn(shelf).filter(isSpine);
  const standing = library.itemsOn(goal.shelf).filter((i) => i.id === goal.id || isSpine(i));
  const place = standing.findIndex((i) => i.id === goal.id);
  const shelves = [...library.shelves.keys()].filter((id) => id !== goal.shelf && upright(id).length);
  const first = Math.floor(random() * shelves.length);
  const others = [...shelves.slice(first), ...shelves.slice(0, first)].flatMap(upright);
  const pool = others.length ? others : standing.filter((i) => i.id !== goal.id);
  if (!pool.length) return { row: [goal], at: 0 };
  // Not more neighbours in front than half of the way: other shelves have to go by too.
  const near = standing.slice(Math.max(0, place - Math.floor(before / 2)), place);
  const lead = Array.from({ length: before - near.length }, (_, n) => pool[n % pool.length]);
  const behind = standing.slice(place + 1, place + 1 + after);
  const tail = Array.from({ length: after - behind.length }, (_, n) => pool[(lead.length + n) % pool.length]);
  return { row: [...lead, ...near, goal, ...behind, ...tail], at: before };
}

const SPEEDS_UP = 0.1;
/** How far the wheel is, from 0 to 1, at each of so many even steps of time: it starts quickly and takes long to stop. */
export function glide(steps: number): number[] {
  const speed = (t: number) => (t < SPEEDS_UP ? t / SPEEDS_UP : ((1 - t) / (1 - SPEEDS_UP)) ** 2.3);
  const FINE = 20;
  const way = [0];
  for (let n = 0; n < steps; n++) {
    let sum = 0;
    for (let i = 0; i < FINE; i++) sum += speed((n + (i + 0.5) / FINE) / steps);
    way.push(way[n] + sum);
  }
  return way.map((w) => w / way[steps]);
}

/** When each of these places, from 0 to 1, is reached: from 0 to 1 as well. */
export function reached(places: number[], way: number[]): number[] {
  let n = 1;
  return places.map((place) => {
    while (n < way.length - 1 && way[n] < place) n++;
    return (n - 1 + (place - way[n - 1]) / (way[n] - way[n - 1] || 1)) / (way.length - 1);
  });
}

/* ----------------------------------------------------------------------------------- the clues */

/** A piece of a clue. Without text there was a name, and it is blotted out: `long` says how wide, from 1 to 3. */
export type Bit = { text: string } | { long: number };

const list = (text: string) => new Set(text.split(/\s+/).filter(Boolean));

/** Names that give nobody away: where and when it is, and what everybody knows. In small letters, without accents. */
const KNOWN = list(`
  africa african africans america american americans angola antarctica arabia arabian arctic argentina asia asian athens atlantic australia australian australians austria austrian
  alps amazon americas arab arabs balkans baltic bavaria bombay broadway brittany brooklyn burgundy calcutta caribbean danube delhi earth galilee harlem himalayas madrid mars melbourne moon nile normandy provence rhine saigon sun thames tuscany venus versailles
  baltimore barcelona belgian belgium berlin boer boers boston brazil britain british burma burmese byzantine cairo california canada canadian cape chicago chile china chinese christian christianity christians christmas cockney copenhagen cuba cuban
  czech danish denmark dublin durban dutch easter edinburgh edwardian egypt egyptian england english englishman englishwoman ethiopia europe european europeans finland finnish florence florida france frankfurt french frenchman
  german germans germany ghana greece greek greeks hebrew hindu hollywood holland hong hungarian hungary iceland india indian indians indies indonesia iran iranian iraq ireland irish irishman israel israeli istanbul italian italians italy
  jamaica japan japanese jerusalem jew jewish jews jacobite johannesburg judaism kabul kalahari karoo kenya kong korea korean latin lebanon lisbon london manhattan massachusetts mediterranean mexican mexico midlands milan minnesota mississippi moscow mozambique munich muslim muslims
  namibia naples natal nazi nazis netherlands nigeria nigerian norse norway norwegian oregon oslo oxford cambridge pacific pakistan palestine paris parisian persian peru petersburg poland polish portugal portuguese prague pretoria roman romans rome russia russian russians
  sahara samoa scandinavian scot scots scotland scottish siberia sicily singapore somalia soviet spain spaniard spanish stockholm sudan sweden swedish swiss switzerland sydney syria texas thailand tibet tibetan tokyo turkey turkish uganda ukraine venice vienna vietnam vietnamese virginia wales washington welsh yorkshire zambia zimbabwe zulu xhosa afrikaans afrikaner afrikaners victorian elizabethan georgian gothic buddhist venezuela wisconsin carolina connecticut cornwall devon kent sussex essex nottinghamshire hampshire dorset
  january february march july august september october november december monday tuesday wednesday thursday friday saturday sunday
  i god bible bc bce ad ce ii iii iv tv uk usa us eu fbi cia sas bbc un dna mi5 mi6 internet ok ptsd
`);
/** Names of more than one word that give nobody away. "New" alone is part of anything. */
const KNOWN_TOGETHER = /\b(?:New (?:York|Zealand|Orleans|England|Mexico|Testament)|Old Testament|South(?:ern)? (?:African?s?|America|Pacific)|Latin American?|North(?:ern)? (?:Africa|America|Ireland|Sea)|West(?:ern)? (?:Africa|Australia|Cape|Indies)|East(?:ern)? (?:Africa|Europe|Cape|Indies|Germany)|Middle (?:East|Ages)|Far East|Middle-?eastern|Los Angeles|San Francisco|Hong Kong|St\.? Petersburg|United (?:States|Kingdom)|Soviet Union|Cape Town|Cold War|(?:First|Second) World War|World Wars?(?: (?:One|Two|II?))?|(?:American |English |Spanish )?Civil War|(?:Anglo-)?Boer War|Napoleonic Wars?|French Revolution|Russian Revolution|Industrial Revolution|Great (?:Depression|War)|Wild West|Scotland Yard|Easter Island|(?:Indian|Atlantic|Pacific|Arctic) Ocean|(?<=\b(?:[Ii]n|[Oo]n|[Oo]f|[Ss]ince|[Uu]ntil|[Bb]y|[Ff]rom|[Ee]arly|[Ll]ate|\d+) )(?:April|May|June)|Black Death|Ice Age|Bronze Age|Stone Age|Iron Age|Anglo-Boer)\b/g;
/** Whoever has this name keeps it, only what comes after it goes: "Captain", "Mrs". */
const RANKS = list('mr mrs ms miss dr doctor sir lord lady king queen prince princess captain colonel major general sergeant lieutenant commander inspector detective professor father brother sister aunt uncle count countess duke duchess baron earl emperor empress judge president saint reverend bishop abbess pope tsar sheriff constable mademoiselle madame monsieur');
/** What a sentence often begins with, for a library too small to show it by itself. */
const COMMON = list(`the a an and but or so yet then this that these those he she it they we you his her its their our my your in on at by to of for from with without after before when while as if until since during through though although because once now here there what who why how where which whose
  one two three four five six seven eight nine ten twelve twenty thirty forty fifty hundreds thousands some many most more all both each every everyone everybody everything nobody nothing no not only just even still again also another other others several few half first second third last next later meanwhile however instead together alone soon suddenly years months days weeks
  set told short long old young new little big great small stories poems essays letters people men women children life love death war time history part based inspired written forced driven haunted torn trapped growing living working travelling set woman man girl boy mother father family friends something someone somebody anything like unlike between among against across around over under behind beyond inside outside near far`);

/** Too small to say anything, also in a title. */
const SMALL = list('the a an and by of in on at to or for from with is it be we i my me he she his her you your die het en n van deur se vir na op no not do as into out up what who how when where');
/** They say what sort of book it is, not which. */
const SORT = list('novel novels story stories tale tales book books collected complete selected works plays poems essays letters short other great introduction guide history life man men woman women one two three new old time years day');
/** Between two parts of one name. */
const JOINS = list('of the van de der den du von la le el y');

/** What says something of the book as a book, or of another one, and not of what happens in it. */
const BOOKISH = /\b(?:published|edition|translat\w+|pen ?name|pseudonym|sequel|prequel|trilogy|quartet|series|volumes?|follows on|bestsell\w+|best-sell\w+|prize\w*|award\w*|adapted|film(?:ed)?|movie|musical|tv|critics?|reviewers?|authors?|novelist|writer’?'?s|playwright|masterpiece|classics?|debut|chapters?|titles?|readers?|illustrat\w+|paperback|isbn|alphabetical|collection (?:of|contains)|contains|includes|introduction|notes|wrote|shortened|retold|in one|reference|this (?:book|novel|edition|volume|story|text|collection|play|work)|the (?:book|novel|play|story|work|text|poem) (?:is|was|has|tells|follows|shocked|explores)|also known as|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|final|next) (?:book|part|novel|one|volume|of)|(?:books?|novels?|stories|plays|poems|essays|tales) (?:by|from)|english version|written (?:by|in)|he wrote|she wrote|it was written)\b|\b(?:short stories|\d+ stories)\b/i;
/** Somebody or something was named in the sentence before. */
/** Not on the label of a present. */
const GRIM = /\b(?:rap(?:e|es|ed|ist)|incest|suicides?|abus(?:e|es|ed|ive)|molest\w*|paedophil\w*|pedophil\w*)\b/i;
const DANGLES = /^(?:no|from (?:his|her|their)|by [a-z]+ing|he|she|it|they|his|her|its|their|him|them|this|that|these|those|but|and|or|so|yet|then|there|here|both|neither|either|worse|worst|now|still|also|again|instead|however|meanwhile|suddenly|later|soon|together|the (?:other|others|two|three|same|result|English|latter|former)|another|others|only|even|one of them|one day|each|which|years? later|after(?:wards)?|at (?:home|first|last)|because|for|with (?:his|her|this|that|these|the help)|in (?:between|it|this|the end|them)|some|most|many|all|like|as|until|too)\b/i;

/** What a sentence further on begins with when it can be read by itself. */
const STANDS = /^(?:an?|when|what|why|how|who|if|imagine|two|three|four|five|six|seven|(?:in|on|at|during) (?:the )?(?:\p{Lu}|\d|an? |[a-z]+(?:th|st|nd)[- ]century))\b/iu;
/** Of somebody or something that has to have been named. */
const POINTS = /\b(?:he|she|they|him|his|her|hers|them|their|there|it|its|this|these|those|such|other|others|also|the same)\b/i;

/** The same, of a sentence that does name somebody. */
const NEEDS = /\b(?:it|this|these|him|them|their|too|also|there)\b|\bher(?= (?:and|or|in|to|but|for|with|from|at|on|away|back)\b|[.,;])|\bthe (?:two|three|four|five|others?)\b/i;
/** After a word that was taken for a name, but was none: "Denied a formal education". */
const NONAME = /^ (?:an?|the|in|to|of|by|with|from|at|on|for|that|about|as|his|her|my|their|its|this|are|were|have|do|rule|live)\b/;

const SENTENCE = /(?<=[^.!?…]{2}[.!?…]|[.!?…]{3})\s+(?=[\p{Lu}\d])/u;
/** A point that ends no sentence. */
const SHORT = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|Capt|Col|Gen|Lt|Sgt|Rev|vs|No|ca|c|\p{Lu})\.$/u;

export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const part of text.replace(/\s+/g, ' ').trim().split(SENTENCE)) {
    if (out.length && SHORT.test(out.at(-1)!)) out[out.length - 1] += ` ${part}`;
    else if (part) out.push(part);
  }
  return out;
}

/** The part of a word that stays when it is bent. */
const root = (word: string) => word.replace(/(?:ies|es|s|ed|ing|y|e)$/, '');
const isLike = (a: string, b: string) => {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 3) return false;
  if (Math.min(a.length, b.length) < 4) return a === `${b}s` || b === `${a}s`;
  if (root(a) === root(b)) return true;
  let same = 0;
  while (same < a.length && a[same] === b[same]) same++;
  return same >= 6 || (same >= 5 && same >= Math.min(a.length, b.length) - 1);
};

const lower = new WeakMap<object, Set<string>>();
/** Every word that stands somewhere without a capital: at the beginning of a sentence such a word is no name. */
function common(library: Library): Set<string> {
  let known = lower.get(library.data.works);
  if (!known) {
    known = new Set(COMMON);
    for (const { about } of library.data.works) for (const [word] of about?.matchAll(/(?<![\p{L}’'-])\p{Ll}[\p{L}]+/gu) ?? []) known.add(fold(word));
    lower.set(library.data.works, known);
  }
  return known;
}

const WORD = /\d+\p{L}+|\p{L}[\p{L}\p{M}\d]*(?:\.(?=\p{Lu}\.)\p{Lu})*(?:[’'-]\p{L}[\p{L}\p{M}\d]*)*|\d[\d,.]*\d|\d/gu;
const isCapital = (word: string) => /^\d*\p{Lu}/u.test(word) || /^[’'`]?\p{L}[’']\p{Lu}/u.test(word) || /[-’']\p{Lu}/u.test(word);
const POSSESSIVE = /[’']s$|(?<=s)[’']$/;

/** Everything that would tell which book it is. */
export interface Secret {
  title: string;
  /** The words of the title that say something. */
  telling: string[];
  /** Parts of names: of who wrote it, and of everybody in it. */
  names: Set<string>;
  writers: Set<string>;
}

export function secretOf({ work, authors }: Pick<Book, 'work' | 'authors'>, usual: Set<string> = COMMON): Secret {
  const text = plain(work.about);
  const all = words(work.title);
  const telling = all.filter((w) => !SMALL.has(w) && !SORT.has(w));
  const writers = new Set(authors.flatMap((a) => words(a.name)).filter((w) => w.length > 1 && !JOINS.has(w)));
  const names = new Set(writers);
  // A name often has a sentence in which it doesn't come first, and that is where it shows.
  for (const sentence of sentences(text)) {
    for (const { 0: word, index } of sentence.replace(KNOWN_TOGETHER, (m) => m.toLowerCase()).matchAll(WORD)) {
      const bare = fold(word.replace(POSSESSIVE, ''));
      if (index > 1 && isCapital(word) && !KNOWN.has(bare) && !RANKS.has(bare) && !SMALL.has(bare) && !/[:“"‘(—–]\s*$/.test(sentence.slice(0, index))) names.add(bare);
      else if (index <= 1 && isCapital(word) && !KNOWN.has(bare) && !RANKS.has(bare) && !words(word).every((w) => usual.has(w) || KNOWN.has(w))) names.add(bare);
    }
  }
  return { title: all.join(' '), telling: telling.length ? telling : all.filter((w) => w.length > 2 && !SMALL.has(w)), names, writers };
}

const plain = (about = '') =>
  prose(about)
    .map((part) => part.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

interface Hidden {
  bits: Bit[];
  /** How many names went. */
  gone: number;
  /** How many words of the title went that are no names. */
  close: number;
  /** Letters that are left to read. */
  left: number;
  /** One of them is the name of whoever wrote it. */
  writer: boolean;
}

/** A sentence with everything blotted out that tells which book it is. */
export function hide(sentence: string, secret: Secret, usual: Set<string> = COMMON): Hidden {
  const together: [number, number][] = [...sentence.matchAll(KNOWN_TOGETHER)].map((m) => [m.index, m.index + m[0].length]);
  let close = 0;
  let writer = false;
  const found: { from: number; to: number; out: boolean; joins: boolean }[] = [];
  for (const { 0: whole, index } of sentence.matchAll(WORD)) {
    const word = whole.replace(POSSESSIVE, '');
    const bare = fold(word);
    const parts = words(word);
    const isTitle = parts.some((p) => secret.telling.some((t) => isLike(p, t)));
    const known = KNOWN.has(bare) || parts.every((p) => KNOWN.has(p) || usual.has(p)) || together.some(([from, to]) => index >= from && index < to);
    const starts = index <= 1 || /[:“"‘]\s*$/.test(sentence.slice(0, index));
    const isName =
      isCapital(word) &&
      !together.some(([from, to]) => index >= from && index < to) &&
      !KNOWN.has(bare) &&
      !RANKS.has(bare) &&
      (parts.some((p) => secret.names.has(p) || secret.names.has(bare)) || (starts ? !usual.has(bare) && !known : !parts.every((p) => KNOWN.has(p))));
    if (isTitle && !isName) close++;
    if (isName && parts.some((p) => secret.writers.has(p))) writer = true;
    found.push({ from: index, to: index + word.length, out: isTitle || isName, joins: JOINS.has(bare) });
  }
  // A rank is a word like any other, until it is part of the title.
  const spans: [number, number][] = [];
  for (let n = 0; n < found.length; n++) {
    if (!found[n].out) continue;
    let last = n;
    for (;;) {
      let next = last + 1;
      while (next < found.length && found[next].joins && next - last < 3) next++;
      const between = next < found.length ? sentence.slice(found[last].to, found[next].from) : '';
      // Beside each other, or with "of the" between them. A comma or an "s" means that it is another.
      if (next < found.length && found[next].out && /^(?:[ .-]+|\.?(?: \p{L}+)+ )$/u.test(between)) last = next;
      else break;
    }
    spans.push([found[n].from, found[last].to]);
    n = last;
  }
  const bits: Bit[] = [];
  let at = 0;
  for (const [from, to] of spans) {
    if (from > at) bits.push({ text: sentence.slice(at, from) });
    bits.push({ long: to - from < 6 ? 1 : to - from < 13 ? 2 : 3 });
    at = to;
    // The point of "J. K. R." goes with it.
    if (sentence[at] === '.' && at < sentence.length - 1 && /\p{L}$/u.test(sentence.slice(0, at)) && SHORT.test(` ${sentence.slice(from, at + 1).split(' ').at(-1)}`)) at++;
  }
  if (at < sentence.length) bits.push({ text: sentence.slice(at) });
  const left = bits.reduce((sum, bit) => sum + ('text' in bit ? bit.text.replace(/[^\p{L}\d]/gu, '').length : 0), 0);
  return { bits, gone: spans.length, close, left, writer };
}

const LEAST = 48; // letters: less says nothing
const MOST = 172; // characters: more doesn't fit on the tag

/** What it is about, without saying which book it is. Nothing when that can't be done. */
export function clueOf(library: Library, book: Book): { about: Bit[]; told: string } | undefined {
  const text = plain(book.work.about);
  if (!text) return undefined;
  const usual = common(library);
  const secret = secretOf(book, usual);
  const own = kindsOf(book).some((key) => key === 'lives' || key === 'travel'); // whoever wrote it is in it
  const all = sentences(text).map((sentence) => {
    const whole = words(sentence).join(' ');
    const { bits, gone, close, left, writer } = hide(sentence, secret, usual);
    const bad =
      !/[.!?…]$/.test(sentence) ||
      /["“”‘*_[\]<>]|\.{4}|. \. |\bhttps?:|(?<![\p{L}])['’](?=\p{L})/u.test(sentence) ||
      BOOKISH.test(sentence) ||
      GRIM.test(sentence) ||
      (secret.title.length > 3 && ` ${whole} `.includes(` ${secret.title} `)) ||
      (writer && (!own || /\bby\b/.test(sentence))) ||
      bits.some((bit, i) => 'text' in bit && i > 0 && i < bits.length - 1 && !/\p{L}{2}/u.test(bit.text)) || // names in a row
      /^, (?:it|he|she|they|there)\b/.test(sentence.slice(/^\p{L}+/u.exec(sentence)?.[0].length)) ||
      gone > 2 ||
      close > 1 ||
      left < gone * 22 ||
      sentence.length > MOST;
    return { sentence, bits, gone, close, left, bad };
  });
  let best: { score: number; bits: Bit[]; told: string } | undefined;
  all.forEach((one, n) => {
    if (one.bad || DANGLES.test(one.sentence)) return;
    const named = 'long' in one.bits[0];
    if (named && one.bits[1] && 'text' in one.bits[1] && NONAME.test(one.bits[1].text)) return;
    if (n && (NEEDS.test(one.sentence) || (!named && (!STANDS.test(one.sentence) || (!/^an? /i.test(one.sentence) && POINTS.test(one.sentence)))))) return;
    // The next sentence comes along when both fit: together they say more.
    for (const both of [false, true]) {
      const next = all[n + 1];
      if (both && (!next || next.bad || one.sentence.length + next.sentence.length > MOST)) continue;
      const [gone, close, left] = both ? [one.gone + next.gone, one.close + next.close, one.left + next.left] : [one.gone, one.close, one.left];
      if (left < LEAST || gone > 2 || close > 1) continue;
      const score = Math.min(left, 120) / 60 - gone * 0.45 - close * 1.2 - n * 0.35;
      if (!best || score > best.score) best = both ? { score, bits: [...one.bits, { text: ' ' }, ...next.bits], told: `${one.sentence} ${next.sentence}` } : { score, bits: one.bits, told: one.sentence };
    }
  });
  if (!best) return undefined;
  const about = best.bits.reduce<Bit[]>((out, bit) => {
    const last = out.at(-1);
    if (last && 'text' in last && 'text' in bit) out[out.length - 1] = { text: last.text + bit.text };
    else out.push(bit);
    return out;
  }, []);
  return { about, told: best.told };
}

/** The clue in words, for whoever has it read aloud and for the tests. */
export const aloud = (bits: Bit[], blank = 'someone or somewhere') => bits.map((bit) => ('text' in bit ? bit.text : blank)).join('');

/** One of its kind, the one that tells most first. */
const ONE_OF: [key: string, name: string][] = [
  ['plays', 'Plays or poems'], ['children', 'A children’s book'], ['crime', 'A crime story'], ['horror', 'A horror story'], ['fantasy', 'A fantasy story'], ['space', 'Science fiction'],
  ['thriller', 'A thriller'], ['funny', 'A funny book'], ['lives', 'A true story'], ['travel', 'A travel book'], ['history', 'A history book'], ['science', 'Science and ideas'],
  ['love', 'A love story'], ['past', 'A historical novel'], ['adventure', 'An adventure'], ['family', 'A family story'], ['classic', 'An old classic'], ['modern', 'A modern novel'],
];

/** "A crime story in Afrikaans". Nothing when nobody knows. */
export function sortOf(book: Book): string {
  const kinds = kindsOf(book);
  const { about = '', title } = book.work;
  const isPlay = /\b(?:plays?|tragedy|comedy|drama|staged?)\b/i.test(about);
  const isVerse = /\bpoe(?:ms?|ts?|try)\b|\bverses?\b/i.test(title + about);
  const onStage = kinds.includes('plays') && isPlay !== isVerse && (isPlay ? 'A play' : 'Poetry');
  const name = onStage || (ONE_OF.find(([key]) => kinds.includes(key))?.[1] ?? KINDS.find((k) => kinds.includes(k.key) && k.key !== 'short' && k.key !== 'afrikaans')?.name);
  const afrikaans = kinds.includes('afrikaans');
  return name ? name + (afrikaans ? ' in Afrikaans' : '') : afrikaans ? 'A book in Afrikaans' : '';
}

/** "From the 1930s". A year long after the death of whoever wrote it is that of a later printing. */
export function eraOf({ work: { year }, authors }: Pick<Book, 'work' | 'authors'>, now = new Date().getFullYear()): string | undefined {
  if (!year || year > now + 1) return undefined;
  const died = Math.max(...authors.map((a) => (a.died && !/bc/i.test(a.died) ? Number(/\d{3,4}(?=\D*$)/.exec(a.died)?.[0] ?? NaN) : a.died ? 0 : NaN)));
  if (died + 5 < year) return undefined;
  if (year < 1500) return 'Hundreds of years old';
  const ten = Math.floor(year / 10) * 10;
  return ten % 100 || ten === 2000 ? `From the ${ten}s` : `From about ${ten}`; // "the 1900s" would be a hundred years
}

const PER_MM = 13; // pages: when nobody counted them, the spine says how many there are, more or less

/** How long it takes, in words. */
export function lengthOf(book: Book): string | undefined {
  const item = copyOf(book)?.item;
  const pages = book.work.pages ?? (item && (item.box || item.size) ? sizeOf(item)[0] * PER_MM : 0);
  if (!pages) return undefined;
  if (pages <= 130) return 'Read in an evening';
  if (pages <= 230) return 'Read in a weekend';
  if (pages <= 380) return 'Read in a week';
  if (pages <= 600) return 'A long one';
  return 'A very long one';
}

/** How thick the parcel is, from 0 to 1. */
export function thicknessOf(book: Book): number {
  const item = copyOf(book)?.item;
  const mm = item && (item.box || item.size) ? sizeOf(item)[0] : (book.work.pages ?? 350) / PER_MM;
  return Math.min(1, Math.max(0, (mm - 8) / 47));
}

export interface Parcel {
  book: Book;
  sort: string;
  /** "From the 1930s", "Read in a weekend" */
  facts: string[];
  about: Bit[];
  /** The same with every name in it, for when it has been opened. */
  told: string;
}

/** A book with its wrapping on. Nothing when its text would give it away. */
export function wrap(library: Library, book: Book): Parcel | undefined {
  if ((copyOf(book)?.copy.contents?.length ?? 0) > 1 || /; | \/ /.test(book.work.title)) return undefined; // several in one volume: which of them would it be about?
  const clue = clueOf(library, book);
  if (!clue) return undefined;
  const sort = sortOf(book);
  const facts = [eraOf(book), lengthOf(book)].flatMap((fact) => fact ?? []);
  return sort || !facts.length ? { book, sort: sort || 'A book', facts, ...clue } : { book, sort: facts[0], facts: facts.slice(1), ...clue };
}

/** The next parcels, each another book and not one that was here lately. */
export function parcels(library: Library, many: number, before: readonly string[], random = Math.random): Parcel[] {
  const out: Parcel[] = [];
  let left = surprises(library);
  const lately = [...before];
  const again: Parcel[] = [];
  while (left.length && out.length < many) {
    const book = draw(left, [], random)!;
    left = left.filter((b) => b !== book);
    const parcel = wrap(library, book);
    if (!parcel) continue;
    if (lately.includes(book.work.id)) again.push(parcel);
    else out.push(parcel);
  }
  // They have seen them all: the ones from longest ago come round.
  again.sort((a, b) => lately.lastIndexOf(a.book.work.id) - lately.lastIndexOf(b.book.work.id));
  return [...out, ...again].slice(0, many);
}

/** What it is about, once it may be known: one or two sentences. */
export function blurb(book: Book, most = 170): string {
  const text = plain(book.work.about);
  if (!text) return '';
  const all = sentences(text);
  if (all[0].length + 1 + (all[1]?.length ?? most) <= most) return `${all[0]} ${all[1]}`;
  // A whole sentence reads better than half of the first one, when it can be read by itself.
  const alone = (sentence: string, n: number) => !n || !(DANGLES.test(sentence) || NEEDS.test(sentence) || BOOKISH.test(sentence));
  const fits = all.slice(0, 4).find((sentence, n) => sentence.length <= most && sentence.length > 40 && /[.!?…]["”’)]*$/.test(sentence) && alone(sentence, n));
  return fits ?? firstWords(text, most);
}
