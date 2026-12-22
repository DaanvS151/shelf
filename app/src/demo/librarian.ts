/** The librarian in the preview: the same instructions and the same catalogue, answered by Claude. */
import type { LibrarianEvent, Named } from '../api';
import type { Library } from '../data/library';
import { heldIn, type Copy, type Id, type Item, type Volume } from '../data/types';
import { keep } from '../lib/keep';
import { personaOf } from '../lib/persona';
import { ornamentsOn } from '../lib/ornaments';
import { onScreen, withNumbers } from '../lib/subject';
import type { Exchange } from '../lib/talk';
import { sizeOf } from '../lib/geometry';
import { claude, explain, isStop, type SampleOptions, type Turn } from './claude';

/** Taken from the server's code when the preview is made, so both librarians are the same. */
export interface Prompts {
  instructions: string;
  manners: string;
  guestManners: string;
  /** Right beside each question: how to put a book on the wish list. */
  reminder: string;
  room: string;
  voice: string;
  screen: string;
  roomVoice: string;
  roomScreen: string;
  personas: Record<string, { called: string; character: string; own: string[]; guest: boolean }>;
  lens: string;
  reader: string;
  colours: Record<string, string>;
}

const LANGUAGES: Record<string, string> = { af: 'Afrikaans', nl: 'Dutch', fr: 'French', de: 'German', zu: 'Zulu' };
const READ: Record<string, string> = { read: 'they have read it', reading: 'they are reading it', abandoned: 'they gave up on it' };
const AWAY: Record<string, string> = { out: 'TAKEN OFF THE SHELF, SOMEWHERE IN THE HOUSE', lent: 'LENT OUT', missing: 'NOT SEEN AT THE LAST SCAN' };

const volume = (v: Volume) => (v.position ? `${v.position}. ${v.title}` : v.title);
const some = (list: string[], most = 40) => list.slice(0, most).join(', ') + (list.length > most ? ` and ${list.length - most} more` : '');

/** The whole library as one text, shelf by shelf (backend services/library_view.py). An ornament has its number under "item:<id>". */
export function catalogue(library: Library, numbers: Map<Id, number>, colours: Record<string, string>): string {
  const { data } = library;
  const entry = (copy: Copy, item?: Item) => {
    const book = library.book(copy.work)!;
    if (!numbers.has(copy.work)) numbers.set(copy.work, numbers.size + 1);
    const state = data.states.find((s) => s.user === data.me && s.work === copy.work);
    const series = library.seriesWith(copy.work)[0];
    const at = series?.volumes.find((v) => v.work === copy.work);
    const thick = item && (item.box || item.size) && Math.abs(item.lean ?? 0) <= 6 ? `${Math.round(sizeOf(item)[0])} mm thick` : '';
    return [
      `b${numbers.get(copy.work)} ${book.work.title}`,
      book.authors.slice(0, 2).map((a) => a.name).join(', '),
      book.work.year,
      copy.language && copy.language !== 'en' && `in ${LANGUAGES[copy.language] ?? copy.language}`,
      series && `${series.name} ${at?.position ?? ''}`.trim(),
      copy.contents && `contains ${copy.contents.filter((w) => w !== copy.work).flatMap((w) => library.works.get(w)?.title ?? []).join(', ')}`,
      [thick, item?.colour && colours[item.colour]].filter(Boolean).join(', '),
      item?.where.spot,
      copy.loan ? `LENT TO ${copy.loan.to} SINCE ${copy.loan.since}` : AWAY[copy.status],
      READ[state?.status ?? ''],
      state?.rating && `they gave it ${state.rating} of 5`,
    ]
      .filter(Boolean)
      .join(' · ');
  };
  const things = (shelf: Id) =>
    ornamentsOn(library, shelf).map(({ item, name, what, many }) => {
      const key = `item:${item.id}`;
      if (!numbers.has(key)) numbers.set(key, numbers.size + 1);
      const more = [what, many > 1 && `${many} of them`].filter(Boolean).join(', ');
      return `o${numbers.get(key)} ${name}${more && ` (${more})`}`;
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
  if (data.wishlist.length) lines.push('\n## On the wish list, not in the house', ...data.wishlist.map((w) => [w.title, w.authors?.[0], w.note].filter(Boolean).join(' · ')));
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
  "What could be read on spines that aren't in the catalogue, by shelf. They have no number. When they ask about a book or a writer that one of these fits, say it is probably here and on which shelf, and that it hasn't been confirmed yet.";
/** What could be read of the spines that nobody has confirmed: enough to say that a book is probably here (backend ai/librarian.py). */
export function halfRead(library: Library): string {
  const lines = library.data.units.flatMap((unit) =>
    unit.compartments.flatMap((shelf) => {
      const spines = library.itemsOn(shelf.id).flatMap((i) => (i.kind === 'book' && !i.copy && ([i.label, i.text && `(also on it: ${i.text})`].filter(Boolean).join(' ') || i.question?.candidate?.title)) || []);
      const place = [library.rooms.get(unit.room)?.name, unit.name, shelf.name].filter(Boolean).join(', ');
      return spines.length ? `${place}: ${spines.join('; ')}` : [];
    }),
  );
  return lines.length ? `# Spines nobody has confirmed yet\n\n${HALF_READ}\n\n${lines.join('\n')}` : '';
}

const NUMBERS = String.raw`([bo]\d+(?:\s*[,;&]\s*[bo]?\d+)*)`;
const PLUS = String.raw`(?:[+!]\s*[+!]?|wish(?:\s?list)?\s*[:|])`;
const MARK = new RegExp(String.raw`\s*(?:\[\s*${NUMBERS}\s*\]|\(\s*${NUMBERS}\s*\)|\[\s*${PLUS}([^\]\n]+)\]|\(\s*${PLUS}([^)\n]+)\)|\[([^\]\n|]+\|[^\]\n|]+)\])`, 'i');
/** What may still become a mark waits for the rest. */
const OPEN = /\s*(?:\[[^\]\n]{0,200}|\(\s*(?:(?:[+!]|[bo]\d|wish)[^)\n]{0,200}|[bo]|w|wi|wis)?)?$/i;
/** "[!Stoner | John Williams]": this one they want on the list now. */
const PUT = /^\s*[[(]\s*\+?\s*!/;

/** The book in "Stoner | John Williams", also when it says "Stoner by John Williams", "Stoner - John Williams", or has quotes. */
function wished(mark: string): Named | undefined {
  const [title, author = ''] = (mark.includes('|') ? mark : mark.replace(/,?\s+by\s+|\s+[-–—]\s+/i, '|')).split('|').map((part) => part.replace(/^[\s"'“”*_+,:]+|[\s"'“”*_+,:]+$/g, ''));
  const by = author.replace(/^by\s+/i, '');
  return title ? { title, ...(by && { author: by }) } : undefined;
}

/**
 * Takes the marks out of an answer as it streams: "Dune [b12]." becomes "Dune." and the book, "[o5]" is an
 * ornament. "[+Stoner | John Williams]" is a book that isn't here, and with ! for + it goes on the wish list
 * at once; those are too useful to lose over a missing plus or the wrong brackets. The server reads the same marks (ai/librarian.py).
 */
export class Citations {
  private held = '';
  constructor(private readonly works: Map<number, Id>) {}

  *feed(text: string, last = false): Generator<{ text: string } | { book: Id } | { thing: Id } | { wish: Named }> {
    this.held += text;
    for (;;) {
      const mark = MARK.exec(this.held);
      if (!mark) break;
      if (mark.index) yield { text: this.held.slice(0, mark.index) };
      this.held = this.held.slice(mark.index + mark[0].length);
      const [, square, round, plus, plusRound, bare] = mark;
      for (const n of (square ?? round ?? '').match(/\d+/g) ?? []) {
        const known = this.works.get(Number(n));
        if (known) yield known.startsWith('item:') ? { thing: known.slice(5) } : { book: known };
      }
      const wish = wished(plus ?? plusRound ?? bare ?? '');
      if (wish) yield { wish: PUT.test(mark[0]) ? { ...wish, put: true } : wish };
    }
    const end = last ? this.held.length : OPEN.exec(this.held)!.index;
    if (end) yield { text: this.held.slice(0, end) };
    this.held = this.held.slice(end);
  }
}

/** Who was there when it was said, as in `Asked.persona`. */
type Told = Turn & { people: string };

interface Talk {
  turns: Told[];
  numbers: Map<Id, number>;
  /** What was in front of them at the last question; told once. */
  screen?: string;
}

const talks = new Map<string, Talk>();

/** What was said before this page was loaded again, as the app kept it (lib/talk.ts). */
function before(conversation: string, persona: string, library: Library): Told[] {
  const kept = JSON.parse(keep.get('talk') ?? '{}') as { id?: string; past?: Exchange[] };
  if (kept.id !== conversation) return [];
  return (kept.past ?? [])
    .filter(({ heard, said }) => heard && said.length)
    .flatMap(({ heard, said, about }) => {
      const who = said.map((turn) => turn.who);
      const people = who.every((key) => persona.split(',').includes(key)) ? persona : who.join(',');
      return [
      { people, role: 'user', content: about ? question(onScreen(library, about).split('\n', 1)[0], heard) : heard },
      { people, role: 'assistant', content: said.length > 1 ? said.map((turn) => `${personaOf(turn.who).called}: ${turn.text}`).join('\n') : said[0].text },
      ];
    });
}

/**
 * Somebody who joins halfway never said what was said before, so it is told to them instead of being
 * put in their mouth: that way they keep their own voice, and know who "her" is.
 */
export function joining(turns: Told[], persona: string): Turn[] {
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
  photo?: Blob;
  voice?: boolean;
  persona?: string;
  /** What they have in front of them (lib/subject.ts). */
  screen?: string;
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

/** Who answers: one librarian, or a room of them (backend ai/personas.py, `briefing`). */
export function briefing(prompts: Prompts, persona = '', turn = 0): string {
  const asked = [...new Set(persona.split(','))].flatMap((key) => prompts.personas[key] ?? []);
  const there = asked.length ? asked : [prompts.personas.nell];
  const told = (p: (typeof there)[number]) =>
    p.own.length ? `${p.character}\n\nOn your mind about your own book:\n${from(p.own, turn).slice(0, NOTES).map((note) => `- ${note}`).join('\n')}` : p.character;
  const manners = there.some((p) => p.guest) ? prompts.guestManners : prompts.manners;
  if (there.length === 1) return `${manners}\n\n${told(there[0])}`;
  const people = from(there, turn);
  const room = prompts.room.replace('{example}', people.at(-1)!.called).replace('{names}', people.map((p) => p.called).join(', '));
  return [manners, room, ...people.map((p) => `## ${p.called}\n${told(p)}`)].join('\n\n');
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
    halfRead(library),
    `# Who you are\n\n${briefing(prompts, asked.persona, talk.turns.length + encode.encode(asked.text).reduce((sum, byte) => sum + byte, 0))}`,
    `${me && !/^(me|you|the owner|owner)$/i.test(me.name) ? `You're talking to ${me.name}; use the name rarely. ` : ''}Today is ${today}, and it is ${new Date().toTimeString().slice(0, 5)}. ${length[asked.voice ? 0 : 1]}`,
  ].filter(Boolean).join('\n\n');
  const screen = withNumbers(asked.screen ?? '', talk.numbers);
  const said = question(screen === talk.screen ? screen.split('\n', 1)[0] : screen, asked.text);
  const turns = joining([...talk.turns.slice(-16).map((t) => ({ ...t, content: withNumbers(t.content, talk.numbers) })), { role: 'user', content: said, people }], people);
  // It counts most right beside the question, and only for this one.
  const last = turns[turns.length - 1];
  if (prompts.reminder) last.content = `${last.content.slice(0, last.content.length - asked.text.length)}${prompts.reminder}\n\n${asked.text}`;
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
          if ('book' in part && !books.includes(part.book)) books.push(part.book);
          tell(part);
        }
      };
      let heard = '';
      const remember = () => {
        talk.screen = screen;
        talk.turns.push({ people, role: 'user', content: asked.photo ? `${said}\n(They held up a photo.)` : said }, { people, role: 'assistant', content: heard });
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
          tools: able && tools(library, talk.numbers),
          onText: ({ text }) => {
            if (/^Thinking(\.{3}|…)?$/.test(text) || !text.startsWith(heard)) return; // no answer yet
            pass(text.slice(heard.length));
            heard = text;
          },
        };
        if (asked.photo) options.images = [asked.photo];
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
