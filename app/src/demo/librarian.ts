/** The librarian in the preview: the same instructions and the same catalogue, answered by Claude. */
import type { LibrarianEvent, Loan, Named } from '../api';
import { fold, sortable, within, type Library } from '../data/library';
import { heldIn, type Copy, type Id, type Item, type Volume } from '../data/types';
import { keep } from '../lib/keep';
import { personaOf } from '../lib/persona';
import { ornamentsOn } from '../lib/ornaments';
import { onScreen, withNumbers } from '../lib/subject';
import { inOne } from '../lib/turns';
import { heardIn, type Exchange } from '../lib/talk';
import { sizeOf } from '../lib/geometry';
import { claude, explain, isStop, type SampleOptions, type Turn } from './claude';

interface Told {
  called: string;
  character: string;
  own: string[];
  /** Where they come from and how they live. */
  life?: string;
  guest: boolean;
  /** How they do that in a room, and what they look at and where a copy of them goes wrong. */
  agrees: string;
  differs: string;
  manner: string;
  lines: string[];
  /** What they call the others and make of them. */
  calls: Record<string, string>;
  regards: Record<string, string>;
}

/** Taken from the server's code when the preview is made, so both librarians are the same. */
export interface Prompts {
  /** Who plays the librarians, by name. */
  model?: string;
  instructions: string;
  manners: string;
  guestManners: string;
  /** Right beside each question: how to put a book on the wish list. */
  reminder: string;
  room: string;
  /** Talks from other evenings, and what stands above them. */
  overheard: string[];
  overheardBefore: string;
  voice: string;
  screen: string;
  roomVoice: string;
  roomScreen: string;
  personas: Record<string, Told>;
  between: { moves: Record<string, string>; agreeing: string[]; neither: string[]; answers: string; ways: string[]; heard: string; lines: number; short: string; round: string; vote: string; knows: string; noOpinion: string };
  lens: string;
  reader: string;
  colours: Record<string, string>;
}

const LANGUAGES: Record<string, string> = { af: 'Afrikaans', nl: 'Dutch', fr: 'French', de: 'German', zu: 'Zulu' };
const READ: Record<string, string> = { read: 'they have read it', reading: 'they are reading it', abandoned: 'they gave up on it' };
const AWAY: Record<string, string> = { out: 'TAKEN OFF THE SHELF, SOMEWHERE IN THE HOUSE', lent: 'LENT OUT', missing: 'NOT SEEN AT THE LAST SCAN' };

/** Its number in this talk, a new one if it has none yet. */
function numberOf(numbers: Map<Id, number>, key: Id): number {
  if (!numbers.has(key)) numbers.set(key, numbers.size + 1);
  return numbers.get(key)!;
}

/** Only what stands out: most books are neither thin nor thick. In words, because what stands in the catalogue is said aloud. */
const THICK: [number, string][] = [[12, 'very thin'], [20, 'thin'], [42, ''], [55, 'thick']];
const thickness = (mm: number) => (THICK.find(([most]) => mm < most) ?? [0, 'very thick'])[1];
const spoken = (day: string) => new Date(`${day.slice(0, 10)}T12:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const volume = (v: Volume) => (v.position ? `${v.position}. ${v.title}` : v.title);
const some = (list: string[], most = 40) => list.slice(0, most).join(', ') + (list.length > most ? ` and ${list.length - most} more` : '');

/** The whole library as one text, shelf by shelf (backend services/library_view.py). An ornament has its number under "item:<id>", and so has a spine nobody has confirmed. */
export function catalogue(library: Library, numbers: Map<Id, number>, colours: Record<string, string> = {}): string {
  const { data } = library;
  const entry = (copy: Copy, item?: Item) => {
    const book = library.book(copy.work)!;
    const state = data.states.find((s) => s.user === data.me && s.work === copy.work);
    const series = library.seriesWith(copy.work)[0];
    const at = series?.volumes.find((v) => v.work === copy.work);
    const thick = item && (item.size || (item.box && Math.abs(item.lean ?? 0) <= 6)) ? thickness(sizeOf(item)[0]) : '';
    return [
      `b${numberOf(numbers, copy.work)} ${book.work.title}`,
      book.authors.slice(0, 2).map((a) => a.name).join(', '),
      book.work.year,
      copy.language && copy.language !== 'en' && `in ${LANGUAGES[copy.language] ?? copy.language}`,
      series && `${series.name} ${at?.position ?? ''}`.trim(),
      copy.contents && `contains ${copy.contents.filter((w) => w !== copy.work).flatMap((w) => library.works.get(w)?.title ?? []).join(', ')}`,
      [thick, item?.colour && colours[item.colour]].filter(Boolean).join(', '),
      item?.where.spot,
      copy.loan ? `LENT TO ${copy.loan.to} SINCE ${spoken(copy.loan.since)}` : AWAY[copy.status],
      READ[state?.status ?? ''],
      state?.rating && `they gave it ${state.rating} of 5`,
    ]
      .filter(Boolean)
      .join(' · ');
  };
  const things = (shelf: Id) =>
    ornamentsOn(library, shelf).map(({ item, name, what, many }) => {
      const more = [what, many > 1 && `${many} of them`].filter(Boolean).join(', ');
      return `o${numberOf(numbers, `item:${item.id}`)} ${name}${more && ` (${more})`}`;
    });
  const lines: string[] = [];
  let unread = 0;
  for (const unit of data.units) {
    const crowded = data.units.filter((u) => u.room === unit.room).length > 1;
    for (const shelf of unit.compartments) {
      const items = library.itemsOn(shelf.id);
      const known = items.filter((i) => i.copy);
      const more = items.filter((i) => i.kind === 'book' && !i.copy).length;
      const books = known.map((i) => entry(library.copies.get(i.copy!)!, i));
      const here = things(shelf.id);
      if (!known.length && !more && !here.length) continue;
      unread += more;
      const place = [library.rooms.get(unit.room)?.name, crowded && unit.name, shelf.name].filter(Boolean).join(', ');
      lines.push(`\n## ${place}${more ? ` (and ${more} not read yet)` : ''}`, ...books, ...(here.length ? [`Ornaments here, not books: ${here.join('; ')}`] : []));
    }
  }
  const loose = data.copies.filter((c) => !library.placeOf(c));
  if (loose.length) lines.push('\n## Not on a shelf', ...loose.map((c) => entry(c)));
  const wishes = data.wishlist.map((w) => [w.title, w.authors?.[0], w.note].filter(Boolean).join(' · '));
  lines.push('\n## On the wish list, not in the house', ...(wishes.length ? wishes : ['Nothing.']));
  const gaps = data.series.flatMap((s) => {
    const main = s.volumes.filter((v) => !v.extra);
    const [have, missing] = [main.filter(heldIn), main.filter((v) => !heldIn(v))];
    return have.length && missing.length ? `${s.name}: have ${some(have.map(volume))}; missing ${some(missing.map(volume))}` : [];
  });
  if (gaps.length) lines.push('\n## Series with books missing', ...gaps);
  const head = `${library.owned.length} titles read so far${unread ? `; ${unread} more books stand on the shelves whose spines nobody has read yet, so a book that isn't listed may still be here` : ''}`;
  return `${head}.\n${lines.join('\n')}`;
}

const HALF_READ =
  "What could be read on spines that aren't in the catalogue, by shelf, each with a number with an s. When they ask about a book or a writer that one of these fits, also one that is inside such a volume, say it is probably here and on which shelf, and that it hasn't been confirmed yet, and write the number of the spine right after its name: Persuasion [s31].";
/** What could be read of the spines that nobody has confirmed: enough to say that a book is probably here (backend ai/librarian.py). */
export function halfRead(library: Library, numbers: Map<Id, number>): string {
  const lines = library.data.units.flatMap((unit) =>
    unit.compartments.flatMap((shelf) => {
      const spines = library.itemsOn(shelf.id).flatMap((i) => {
        const title = i.label ?? i.question?.candidate?.title;
        if (i.kind !== 'book' || i.copy || !(title ?? i.text)) return [];
        const inside = within(i);
        return [`s${numberOf(numbers, `item:${i.id}`)}`, title, i.text && `(also on it: ${i.text})`, inside.length && `(in it: ${inside.join(', ')})`].filter(Boolean).join(' ');
      });
      const place = [library.rooms.get(unit.room)?.name, unit.name, shelf.name].filter(Boolean).join(', ');
      return spines.length ? `${place}: ${spines.join('; ')}` : [];
    }),
  );
  return lines.length ? `# Spines nobody has confirmed yet\n\n${HALF_READ}\n\n${lines.join('\n')}` : '';
}

/** Those of them whose title, or a title inside them, is in this question: between hundreds of others they are easily overlooked (backend ai/librarian.py). */
export function perhapsHere(library: Library, numbers: Map<Id, number>, text: string): string {
  const bare = (title: string) => plain(sortable(title.replace(/\s*[([][^)\]]*[)\]]$/, '')));
  const asked = plain(fold(text));
  const found = library.unread.flatMap((i) => {
    const title = [i.label, i.question?.candidate?.title, ...within(i)].find((t) => t && bare(t).length > 5 && asked.includes(bare(t)));
    return title ? [`${title} [s${numberOf(numbers, `item:${i.id}`)}]`] : [];
  });
  return found.length ? `(On a spine nobody has confirmed, so probably here: ${found.slice(0, 4).join('; ')}.)` : '';
}

const NUMBERS = String.raw`([bos]\d+(?:\s*[,;&]\s*[bos]?\d+)*)`;
const PLUS = String.raw`(?:[+!]\s*[+!]?|wish(?:\s?list)?\s*[:|])`;
const LENT = String.raw`[\[(]\s*${NUMBERS}\s*[,:|]?\s*(lent|lend|loaned|back|returned)\b(?:\s+out\b)?(?:\s+to\b)?\s*[:|]?\s*([^\])\n]*?)\s*[\])]`;
const MARK = new RegExp(String.raw`\s*(?:\[\s*${NUMBERS}\s*\]|\(\s*${NUMBERS}\s*\)|${LENT}|\[\s*${NUMBERS}\b[^\]\n]*\]|\[\s*(?:${PLUS}|[-–—−])([^\]\n]+)\]|\(\s*${PLUS}([^)\n]+)\)|\[([^\]\n|]+\|[^\]\n|]+)\])`, 'i');
/** What may still become a mark waits for the rest. */
const OPEN = /\s*(?:\[[^\]\n]{0,200}|\(\s*(?:(?:[+!]|[bos]\d|wish)[^)\n]{0,200}|[bos]|w|wi|wis)?)?$/i;
/** "[!Stoner | John Williams]": this one they want on the list now. */
const PUT = /^\s*[[(]\s*\+?\s*!/;
/** "[-Stoner | John Williams]": and this one off it. */
const OFF = /^\s*\[\s*[-–—−]/;

/** The book in "Stoner | John Williams", also when it says "Stoner by John Williams", "Stoner - John Williams", or has quotes. */
function wished(mark: string): Named | undefined {
  const [title, author = ''] = (mark.includes('|') ? mark : mark.replace(/,?\s+by\s+|\s+[-–—]\s+/i, '|')).split('|').map((part) => part.replace(/^(?:'(?!n\s)|[\s"“”*_+,:])+|[\s"'“”*_+,:]+$/gi, '')); // not the ' of "'n Huis vir Nadia"
  const by = author.replace(/^by\s+/i, '');
  return title ? { title, ...(by && { author: by }) } : undefined;
}

/**
 * Takes the marks out of an answer as it streams: "Dune [b12]." becomes "Dune." and the book, "[o5]" is an
 * ornament and "[s7]" a spine nobody has confirmed. "[+Stoner | John Williams]" is a book that isn't here; with
 * ! for + it goes on the wish list at once, and with - it goes off it. "[b12 lent to Maria]" and "[b12 back]" are a
 * loan they told about. Those are too useful to lose over a missing plus or the wrong brackets. The server reads the
 * same marks (ai/librarian.py; both are tested with backend/tests/ai/loan_marks.json).
 */
export class Citations {
  private held = '';
  constructor(private readonly works: Map<number, Id>) {}

  *feed(text: string, last = false): Generator<{ text: string } | { book: Id } | { thing: Id } | { wish: Named } | { loan: Loan }> {
    this.held += text;
    for (;;) {
      const mark = MARK.exec(this.held);
      if (!mark) break;
      if (mark.index) yield { text: this.held.slice(0, mark.index) };
      this.held = this.held.slice(mark.index + mark[0].length);
      const [, square, round, lent, how, name, more, plus, plusRound, bare] = mark;
      const back = /^(back|returned)$/i.test(how ?? '');
      const to = back ? undefined : name;
      for (const n of (square ?? round ?? lent ?? more ?? '').match(/\d+/g) ?? []) {
        const known = this.works.get(Number(n));
        if (!known) continue;
        if (known.startsWith('item:')) yield { thing: known.slice(5) };
        else yield back || to ? { loan: { book: known, ...(to && { to }) } } : { book: known };
      }
      const wish = wished(plus ?? plusRound ?? bare ?? '');
      if (wish) yield { wish: { ...wish, ...(PUT.test(mark[0]) && { put: true }), ...(OFF.test(mark[0]) && { off: true }) } };
    }
    const end = last ? this.held.length : OPEN.exec(this.held)!.index;
    if (end) yield { text: this.held.slice(0, end) };
    this.held = this.held.slice(end);
  }
}

/** Who was there when it was said, as in `Asked.persona`. */
type Before = Turn & { people: string };

interface Talk {
  turns: Before[];
  numbers: Map<Id, number>;
  /** What was in front of them at the last question; told once. */
  screen?: string;
}

const talks = new Map<string, Talk>();

/** What was said before this page was loaded again, as the app kept it (lib/talk.ts). */
function before(conversation: string, persona: string, library: Library): Before[] {
  const kept = ['talk', 'room', 'lens'].map((name) => JSON.parse(keep.get(name) ?? '{}') as { id?: string; past?: Exchange[] });
  return (kept.find(({ id }) => id === conversation)?.past ?? [])
    .filter((exchange) => heardIn(exchange) && exchange.said.length)
    .flatMap((exchange) => {
      const { said, about } = exchange;
      const heard = heardIn(exchange);
      const who = said.map((turn) => turn.who);
      const people = who.every((key) => persona.split(',').includes(key)) ? persona : who.join(',');
      return [
      { people, role: 'user', content: about ? question(onScreen(library, about).split('\n', 1)[0], heard) : heard },
      { people, role: 'assistant', content: said.length > 1 ? inOne(said) : said[0].text },
      ];
    });
}

/**
 * Somebody who joins halfway never said what was said before, so it is told to them instead of being
 * put in their mouth: that way they keep their own voice, and know who "her" is.
 */
export function joining(turns: Before[], persona: string): Turn[] {
  const from = turns.findLastIndex((t) => t.people !== persona) + 1;
  const own = turns.slice(from).map(({ role, content }) => ({ role, content }));
  if (!from) return own;
  const lines = turns.slice(0, from).map(({ role, content, people }) => (role === 'user' ? `They: ${content}` : people.includes(',') ? content : `${personaOf(people).called}: ${content}`));
  const now = persona.split(',').map((key) => personaOf(key).called);
  own[0] = { ...own[0], content: `(Before this, others were talking with them. What was said, for you to know and not to repeat:\n\n${lines.join('\n\n')}\n\nFrom here on ${now.length > 1 ? `${now.join(', ')} answer` : `only ${now[0]} answers`}.)\n\n${own[0].content}` };
  return own;
}

/** A question, after what was in front of them when they asked it. The server says it the same way (api/assistant.py). */
const question = (screen: string, text: string) => (screen ? `(${screen})\n\n${text}` : text);

export interface Asked {
  text: string;
  conversation: string;
  photos?: Blob[];
  voice?: boolean;
  persona?: string;
  /** What they have in front of them (lib/subject.ts). */
  screen?: string;
  /** Who of them answers whom, and how (lib/cue.ts). */
  cue?: string;
}

/** What is known about one book, beyond its line in the catalogue. */
function details(library: Library, work: Id) {
  const found = library.book(work);
  if (!found) return undefined;
  const state = library.data.states.find((s) => s.user === library.data.me && s.work === found.work.id);
  return {
    title: found.work.title,
    about: found.work.about?.slice(0, 1800),
    subjects: found.work.subjects,
    authors: found.authors.map((a) => ({ name: a.name, born: a.born, died: a.died, bio: a.bio?.slice(0, 900) })),
    editions: found.copies.map((c) => ({ publisher: c.publisher, set: c.set, isbn: c.isbn, notes: c.notes })),
    reader: state && { status: state.status, rating: state.rating, notes: state.notes },
  };
}

const plain = (text: string) => ` ${text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const CLOSER = 3; // books looked into for one question

/** Without tools, what may be needed goes along: the books they name now, then those just talked about. */
export function closer(library: Library, numbers: Map<Id, number>, said: string[]): string {
  const found = new Set<Id>();
  for (const text of [...said].reverse()) {
    const marks = [...text.matchAll(/\bb(\d+)\b/g)].map((m) => Number(m[1]));
    const words = plain(text);
    for (const [work, n] of numbers) {
      const title = plain(library.works.get(work)?.title ?? '');
      if (marks.includes(n) || (title.length > 5 && words.includes(title))) found.add(work);
    }
    if (found.size >= CLOSER) break;
  }
  const known = [...found].slice(0, CLOSER).map((work) => `b${numbers.get(work)}: ${JSON.stringify(details(library, work))}`);
  return known.length ? `# More about the books you are talking of\n\n${known.join('\n\n')}` : '';
}

function tools(library: Library, numbers: Map<Id, number>) {
  const workOf = (book: unknown) => {
    const n = Number(String(book).replace(/\D/g, ''));
    return [...numbers].find(([, number]) => number === n)?.[0];
  };
  return [
    {
      name: 'book_details',
      description: "The synopsis, the author, the edition and the reader's own notes for a book in the house. Only needed when you don't know the book well enough yourself, or when they ask about the edition or their own notes.",
      inputSchema: { type: 'object', properties: { book: { type: 'string', description: 'Its number in the catalogue, such as "b12"' } }, required: ['book'] },
      execute: ({ book }: { book: string }) => details(library, workOf(book) ?? '') ?? 'There is no book with that number.',
    },
  ];
}

const from = <T>(list: T[], first: number) => [...list.slice(first % list.length), ...list.slice(0, first % list.length)];
const NOTES = 3; // about their own book, with one question
const TALKS = 4; // from other evenings

/** Who answers: one librarian, or a room of them (backend ai/personas.py, `briefing`). */
export function briefing(prompts: Prompts, persona = '', turn = 0): string {
  const asked = [...new Set(persona.split(','))].flatMap((key) => prompts.personas[key] ?? []);
  const there = asked.length ? asked : [prompts.personas.nell];
  const told = (p: Told) =>
    [
      p.character,
      p.life,
      p.manner,
      p.own.length && `On your mind about your own book:\n${from(p.own, turn).slice(0, NOTES).map((note) => `- ${note}`).join('\n')}`,
    ]
      .filter(Boolean)
      .join('\n\n');
  const manners = there.some((p) => p.guest) ? prompts.guestManners : prompts.manners;
  if (there.length === 1) return `${manners}\n\n${told(there[0])}`;
  const people = from(there, turn);
  const room = fill(prompts.room, { example: people.at(-1)!.called, other: people[0].called, names: people.map((p) => p.called).join(', ') });
  const said = prompts.overheard.filter((talk) => people.some((p) => new RegExp(`\\n${p.called}(?: to |:)`).test(talk)));
  const overheard = said.length ? [fill(prompts.overheardBefore, { talks: from(said, turn).slice(0, TALKS).join('\n\n') })] : [];
  return [manners, room, ...people.map((p) => `## ${p.called}\n${told(p)}`), ...overheard].join('\n\n');
}

const fill = (text: string, words: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, name: string) => words[name]);

/** A cue as words (backend ai/regards.py, `between_us`): how this round goes, a vote, or what they make of somebody. */
export function betweenUs({ personas, between }: Prompts, cue = '', persona = ''): string {
  const here = persona.split(',');
  const called = (key: string) => personas[key].called;
  const parts = cue.split(',').map((part) => [...part.split(':'), '', '', '']).filter(([who]) => here.includes(who));
  const regard = (who: string, to: string, named = true) => {
    const calls = named && personas[who].calls[to];
    return `${called(who)} on ${called(to)}: ${personas[who].regards[to] ?? between.noOpinion}${calls ? ` If a name falls, it is "${calls}".` : ''}`;
  };
  const votes = parts.filter(([, how]) => how === 'votes');
  if (votes.length) return fill(between.vote, { names: votes.map(([who]) => called(who)).join(', ') });
  const known = parts.filter(([, how, to]) => how === 'knows' && to in personas).map(([who, , to]) => `- ${regard(who, to)}`);
  const about = known.length ? fill(between.knows, { lines: known.join('\n') }) : '';
  if (here.length < 2 || !parts.length) return about;
  const [[first, starts]] = parts;
  const spokeTo = new Map<string, string>();
  const chance = [...cue].reduce((sum, c) => sum + c.codePointAt(0)!, 0);
  const turns = parts.flatMap(([who, how, to, size]) => {
    if (!(how in between.moves) || !here.includes(to)) return [];
    const move = fill(between.moves[how], { who: called(who), to: called(to), third: called(spokeTo.get(to) ?? first) });
    spokeTo.set(who, to);
    if (how === 'past') return [`- ${called(who)}${size === 'short' ? between.short : ''}: ${move}`];
    const way = between.neither.includes(how) ? '' : between.agreeing.includes(how) ? ` Agrees ${personas[who].agrees}` : ` Disagrees ${personas[who].differs}`;
    return [`- ${called(who)} to ${called(to)}${size === 'short' ? between.short : ''}: ${move}${way} (${regard(who, to, false)})`];
  });
  if (!spokeTo.has(first) || !(starts in between.moves)) {
    const way = between.ways[chance % between.ways.length];
    turns.unshift(`- ${fill(between.answers, { who: called(first), way: fill(way, { who: called(first) }) })}`);
  }
  const heard = (who: string) => {
    const { lines } = personas[who];
    return lines.length ? fill(between.heard, { who: called(who), lines: from(lines, chance).slice(0, between.lines).join(' / ') }) : '';
  };
  turns.push(...new Set([first, ...spokeTo.keys()].map((who) => `${personas[who].manner} ${heard(who)}`)));
  return [about, fill(between.round, { first: called(first), turns: turns.join('\n') })].filter(Boolean).join('\n\n');
}

const encode = new TextEncoder();

/** The answer as the server would stream it: one event per line. */
export function ask(asked: Asked, library: Library, prompts: Prompts, signal?: AbortSignal | null): ReadableStream<Uint8Array> {
  const people = asked.persona || 'nell';
  const talk = talks.get(asked.conversation) ?? { turns: before(asked.conversation, people, library), numbers: new Map<Id, number>() };
  talks.set(asked.conversation, talk);
  const me = library.data.people.find((p) => p.id === library.data.me);
  const length = asked.persona?.includes(',') ? [prompts.roomVoice, prompts.roomScreen] : [prompts.voice, prompts.screen];
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const setting = [
    prompts.instructions,
    `# The catalogue\n\n${catalogue(library, talk.numbers, prompts.colours)}`,
    halfRead(library, talk.numbers),
    `# Who you are\n\n${briefing(prompts, asked.persona, talk.turns.length + encode.encode(asked.text).reduce((sum, byte) => sum + byte, 0))}`,
    `${me && !/^(me|you|the owner|owner)$/i.test(me.name) ? `You're talking to ${me.name}; use the name rarely. ` : ''}Today is ${today}, and it is ${new Date().toTimeString().slice(0, 5)}. ${length[asked.voice ? 0 : 1]}`,
  ].filter(Boolean).join('\n\n');
  const screen = withNumbers(asked.screen ?? '', talk.numbers);
  const said = question(screen === talk.screen ? screen.split('\n', 1)[0] : screen, asked.text);
  const turns = joining([...talk.turns.slice(-16).map((t) => ({ ...t, content: withNumbers(t.content, talk.numbers) })), { role: 'user', content: said, people }], people);
  // It counts most right beside the question, and only for this one.
  const last = turns[turns.length - 1];
  const between = [perhapsHere(library, talk.numbers, asked.text), prompts.reminder, betweenUs(prompts, asked.cue, asked.persona)].filter(Boolean).map((text) => `${text}\n\n`);
  last.content = `${last.content.slice(0, last.content.length - asked.text.length)}${between.join('')}${asked.text}`;
  const ready = (more: string): Turn[] => [
    { role: 'user', content: `${[setting, more].filter(Boolean).join('\n\n')}\n\nEverything above is your briefing. Reply only with "Ready." now; from the next message on you are talking with the family.` },
    { role: 'assistant', content: 'Ready.' },
  ];

  return new ReadableStream({
    async start(controller) {
      const tell = (event: LibrarianEvent) => controller.enqueue(encode.encode(`${JSON.stringify(event)}\n`));
      const books: Id[] = [];
      const words = new Citations(new Map([...talk.numbers].map(([work, n]) => [n, work])));
      const pass = (text: string, last = false) => {
        for (const part of words.feed(text, last)) {
          const book = 'loan' in part ? part.loan.book : 'book' in part ? part.book : undefined;
          if (book && !books.includes(book)) books.push(book);
          tell(part);
        }
      };
      let heard = '';
      const remember = () => {
        talk.screen = screen;
        talk.turns.push({ people, role: 'user', content: asked.photos?.length ? `${said}\n(They held up a photo.)` : said }, { people, role: 'assistant', content: heard });
      };
      const answer = async () => {
        const sample = await claude();
        const able = (await sample.limits?.().catch(() => undefined))?.tools;
        // Without tools it can't look inside a book, so what it may need goes along.
        const more = able ? '' : closer(library, talk.numbers, [...talk.turns.slice(-2).map((t) => t.content), said]);
        const options: SampleOptions & { tools?: unknown } = {
          cache: false,
          signal: signal ?? undefined,
          modelTier: 'default',
          ...(prompts.model && { model: prompts.model }),
          tools: able && tools(library, talk.numbers),
          onText: ({ text }) => {
            if (/^Thinking(\.{3}|…)?$/.test(text) || !text.startsWith(heard)) return; // no answer yet
            pass(text.slice(heard.length));
            heard = text;
          },
        };
        if (asked.photos?.length) options.images = asked.photos;
        const { text } = await sample([...ready(more), ...turns], options);
        if (text.startsWith(heard)) pass(text.slice(heard.length));
        heard = text;
      };
      try {
        await answer();
        pass('', true);
        remember();
        tell({ books, done: true });
      } catch (error) {
        if (!isStop(error) && !signal?.aborted) tell({ error: explain(error).message });
        else if (heard) remember(); // half an answer was still said
      }
      controller.close();
    },
  });
}
