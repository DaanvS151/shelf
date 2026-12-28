/**
 * The preview's own server, inside the page. It answers the same questions as the real one
 * (backend api/), so the app around it is the real app. The books come from a copy of the library
 * made when the preview was published; reading and answering is done by Claude, on the account of
 * whoever is looking.
 */
import type { Device, Scan, SpineSheet, Verdict } from '../api';
import type { Library } from '../data/library';
import { deviceName } from '../lib/device';
import { askedFor, broke, missed, note as writeDown } from '../lib/diary';
import { forgetPerson } from '../lib/keep';
import { dress } from '../lib/look';
import { refresh } from '../data/store';
import { fromSquare, sizeOf } from '../lib/geometry';
import type { Candidate, Id, Matrix, Op, Point, Snapshot, Unit } from '../data/types';
import { answered, applied, ask as askAccount, clear, difference, hurry, pictures, recall, remember, turn, undoing, type Changes, type Event } from './changes';
import { choices, written } from './choices';
import { covered } from './covers';
import { canSearch, claude, explain, isClaudes, listed, Trouble } from './claude';
import { bothWays, load, sheet } from './image';
import { check } from '../lib/have';
import { publisherOf } from '../lib/text';
import { look, smaller } from './lens';
import * as looks from './looks';
import * as popups from './popup';
import { inTheClub, type ClubAsked } from './club';
import { theirTaste } from './taste';
import { ask, type Prompts } from './librarian';
import { again, arrived, ask as askFor, askAhead, full, keepPicture, lists, open, pictureData, stock } from './packs';
import { build, Scans, type NewPlace, type OpenScan, type PastScan } from './scan';
import { joined } from './newer';
import { candidate, found, Refusal, Shelf, type Raw } from './shelf';

interface Extra {
  prompts: Prompts;
  history: Record<Id, Event[]>;
  scans: Scan[];
  sheets: Record<Id, SpineSheet>;
  /** In which pack the full pictures are. */
  apart?: Record<string, number>;
  /** In how many packs all pictures are in the size of a list. In an older copy they are in one. */
  lists?: number;
}

/** The library and what was changed in it: enough for the first screen, and to keep what is done there. */
interface Front {
  /** The library as it was published. */
  base: Snapshot;
  shelf: Shelf;
  events: Record<Id, Event[]>;
  log: Changes['log'];
  /** The rooms as they were drawn here. They aren't kept: another visit draws them again. */
  views: Map<Id, NonNullable<Unit['view']>>;
  /** Keep it as it is now. */
  write: () => void;
  /** With the rest, which comes after the library. */
  whole: Promise<Server>;
}
interface Server extends Front {
  scans: Scans;
  extra: Extra;
}

/** All pictures in the size of a list; what has come so far is shown. */
let list: Promise<void> | undefined;
const small = ({ extra }: Server) => (list ??= lists(extra.lists ? Array.from({ length: extra.lists }, (_, n) => `small-${n}`) : ['small'], () => void renew()).then(renew));

const read = <T>(name: string): Promise<T> =>
  again(async () => {
    const response = await askFor(`./data/${name}.json`);
    if (!response.ok) throw new Error(`The preview is incomplete (${name})`);
    return (await response.json()) as T;
  });

/** Show the library again. The second time is for when the app was already asking for the one before. */
const renew = () => refresh().then(refresh);

let starting: Promise<Front> | undefined;
const front = () =>
  (starting ??= start().catch((error: unknown) => {
    starting = undefined; // the next question tries again
    throw error;
  }));
const server = async () => (await front()).whole;

const LATE = 3000; // ms from the beginning, after which the first screen no longer waits for the account

async function start(): Promise<Front> {
  // Asked first, so that they are mostly there before the first screen.
  void choices()
    .then(() => {
      dress(true);
      return starting && renew();
    })
    .catch(missed('the choices with the account'));
  askAccount();
  const patience = new Promise((over) => setTimeout(over, LATE));
  // The first screen begins with one of these pictures, so they are there before it. Without them it does with less.
  const views = open('./data/views.bin').catch(missed('the pictures of the rooms'));
  const base = await read<Snapshot>('library');
  const more = read<Extra>('extra'); // only now, or it would take its share of the line from the library
  // It was published by one of them and is opened by others too. Whoever this is hasn't said so yet.
  base.people = base.people.map((p) => (p.id === base.me ? { ...p, name: '' } : p));
  await views;
  // The first pictures for the lists come while the phone draws the first screen. An older copy hasn't got them, and then nothing is lost.
  for (const n of [0, 1]) askAhead(`./data/small-${n}.bin`);
  let quiet = true;
  let made: PastScan[] = [];
  let unfinished: OpenScan[] = [];
  let scans: Scans | undefined;
  const write = () => {
    if (!quiet) remember({ saved: new Date().toISOString(), base: base.generated, lists: difference(base, shelf.data), scans: made, open: unfinished, log: self.log, events: self.events });
  };
  const shelf: Shelf = new Shelf(base, write);
  const rest = async (): Promise<Server> => {
    const extra = await more;
    stock(extra.apart);
    scans = new Scans(shelf, extra.prompts.reader, savePicture, extra.scans, (past, open) => {
      made = past.filter((s) => !extra.scans.some((e) => e.id === s.id));
      unfinished = open;
      hang(shelf, scans!);
      write();
      if (!quiet) void renew();
    }, { turn, undoing });
    const all = Object.assign(self, { extra, scans }) as Server;
    const { data } = shelf;
    quietly(goOn);
    if (shelf.data !== data) void renew();
    void (async () => {
      await small(all);
      for (const { image } of Object.values(extra.sheets)) await full(image); // for the 3D rooms, which also ask for it themselves
    })();
    return all;
  };
  /** What it does is no change by somebody, so it isn't kept. */
  const quietly = (work: () => void) => {
    quiet = true;
    work();
    quiet = false;
  };
  /** The scans that were kept, once there is what reads them. */
  const goOn = () => {
    if (!scans) return;
    scans.recall([...made, ...self.extra!.scans], unfinished);
    hang(shelf, scans);
  };
  const show = (changes: Changes) =>
    quietly(() => {
      self.log = changes.log;
      self.events = changes.events ?? {};
      shelf.set(applied(base, changes.lists));
      shelf.tidy();
      [made, unfinished] = [changes.scans, changes.open ?? []];
      goOn();
    });
  const own = (all: Changes): Changes => {
    const changes = all.base === base.generated ? all : joined(all, base);
    const other = new Shelf(applied(base, changes.lists));
    other.tidy();
    return { ...changes, base: base.generated, lists: difference(base, other.data) };
  };
  const self: Omit<Front, 'whole'> & { extra?: Extra } = { base, shelf, events: {}, log: [], views: new Map(), write };
  for (const [name, picture] of await pictures.all()) keepPicture(name, picture);
  const before = await recall({ show: (changes) => (show(changes), void renew()), own, pictures: () => void renew() }, Promise.all([more, patience]));
  if (before) show(before);
  quiet = false;
  for (const event of ['visibilitychange', 'pagehide', 'online']) window.addEventListener(event, hurry);
  return Object.assign(self, { whole: rest() });
}

/**
 * The library with only the pictures that are here. A picture that was made in the preview and got
 * lost gives way to the one the book had at home, and one that is still on its way is left out:
 * then the screens draw the book with its title.
 */
function visible({ base, shelf, views, log }: Front): Snapshot {
  const { data } = shelf;
  if (view?.of === data && view.arrived === arrived) return view.data;
  const home = new Map(base.items.flatMap((i) => [[i.id, i.image], [i.copy, i.image]]));
  const here = (...names: (string | undefined)[]) => names.find((name) => name && pictureData(name));
  const removals = log.flatMap(({ at, body }) => ((body as Partial<Op> | undefined)?.kind === 'remove' ? [{ copy: (body as { copy: Id }).copy, at }] : []));
  view = {
    of: data,
    arrived,
    data: {
      ...data,
      removed: shelf.removed(removals).map((r) => ({ ...r, cover: here(r.cover) })),
      works: data.works.map((w) => (w.cover && !here(w.cover) ? { ...w, cover: undefined } : w)),
      copies: data.copies.map((c) => ({ ...c, spine: here(c.spine, home.get(c.id)), front: here(c.front), art: c.art && here(c.art.spine) ? c.art : undefined })),
      items: data.items.map((i) => ({ ...i, image: here(i.image, home.get(i.copy ?? i.id)), cut: here(i.cut) })),
      units: data.units.map((u) => ({
        ...u,
        photo: u.photo?.image.startsWith('preview/') && !here(u.photo.image) ? undefined : u.photo,
        view: Object.fromEntries(Object.entries({ ...u.view, ...views.get(u.id) }).filter(([, { image }]) => here(image))),
      })),
    },
  };
  return view.data;
}
let view: { of: Snapshot; arrived: number; data: Snapshot } | undefined;

const savePicture = (picture: Blob): string => {
  const name = `preview/${crypto.randomUUID()}`;
  keepPicture(name, picture);
  pictures.add(name, picture);
  return name;
};

// ------------------------------------------------------------------------------- answers

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/** The library as it is, by its number and by how many of its pictures are here. */
const markOf = ({ shelf: { data } }: Front) => `"${data.generated}-${data.revision}-${arrived}"`;
/** It stays inside the page, so it isn't written out as text to be read again: with every few pictures that arrive, that would take longer than showing them. */
const snapshotOf = (self: Front): Response => {
  const data = visible(self);
  return Object.assign(new Response(null, { headers: { etag: markOf(self) } }), { json: async () => data });
};

const FIRST = new Set(['GET snapshot', 'POST ops', 'POST items']);
const NO_SERVER = 'This preview has no server at home to connect to yet. In the real app this works.';

export async function handle(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await answer(path, init);
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    // What Claude has trouble with is written down where it is asked (claude.ts).
    if (error instanceof Refusal) writeDown('answer', { what: askedFor(path), why: 'refused' });
    else if (!(error instanceof Trouble) && !isClaudes(error)) broke(error, askedFor(path));
    return json({ detail: explain(error).message }, error instanceof Refusal ? 409 : 400);
  }
}

async function answer(path: string, init: RequestInit): Promise<Response> {
  const url = new URL(path, 'http://shelf');
  const [, , what, id, part, sub, last] = url.pathname.split('/');
  const method = init.method ?? 'GET';
  const known = new Headers(init.headers).get('If-None-Match');
  const question = `${method} ${what}`;
  // What is seen and done on the first screen doesn't wait for the rest, and does without `scans` and `extra`.
  const self = (await (FIRST.has(question) ? front() : server())) as Server;
  const { shelf, scans, extra } = self;
  const { library } = shelf;
  const form = init.body instanceof FormData ? init.body : undefined;
  const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Raw) : {};
  const file = (name: string) => (form?.get(name) instanceof Blob ? (form.get(name) as Blob) : undefined);
  const word = (name: string) => (typeof form?.get(name) === 'string' ? (form.get(name) as string) : undefined);
  const me = library.data.people.find((p) => p.id === library.data.me)?.name || undefined;
  const now = new Date().toISOString();
  const note = (copy: Id, kind: string, extra: Partial<Event> = {}) => {
    const item = shelf.library.data.items.find((i) => i.copy === copy);
    const event = { kind, at: now, by: me, shelf: item?.where.shelf, unit: item?.where.unit, ...extra };
    self.events = { ...self.events, [copy]: [event, ...(self.events[copy] ?? [])] };
    self.write();
  };
  const decided = (what: unknown, at = now, answer?: Raw) => {
    self.log = [...self.log, { at, path: url.pathname, body: what, answer }];
    self.write();
  };

  switch (question) {
    case 'GET snapshot': {
      return known === markOf(self) ? new Response(null, { status: 304 }) : snapshotOf(self);
    }
    case 'POST ops': {
      const results = (body.ops as Op[]).map((op) => {
        try {
          // The app sends a change again when it isn't sure of the answer, and another tab may have sent it already.
          const done = self.log.find(({ body }) => (body as Partial<Op> | undefined)?.id === op.id);
          if (done) return { id: op.id, ok: true, ...done.answer };
          const { ok, ...made } = shelf.op(op);
          const result: Raw = { id: op.id, ok, ...made };
          // What was forgotten may not stay in the account by way of the log.
          decided(op.kind === 'remember' ? { ...op, text: undefined } : op, op.at, Object.keys(made).length ? made : undefined);
          const event = EVENTS[op.kind];
          if ('copy' in op && event) note(op.copy, event, { at: op.at, ...(op.kind === 'lend' && { note: op.to }) });
          if (op.kind === 'add_book') note(String(result.copy), 'placed', { at: op.at });
          return result;
        } catch (error) {
          return { id: op.id, ok: false, error: (error as Error).message };
        }
      });
      return json({ results });
    }
    case 'POST leave':
      await clear();
      forgetPerson();
      await written().catch(() => {
        throw new Error('Your changes are gone, but I couldn’t erase your talks with the librarians yet. Check your connection and try again.');
      });
      await looks.forget();
      await popups.forget();
      location.reload();
      return new Promise(() => undefined);
    case 'GET devices':
      return json([{ id: 'this', name: deviceName(), person: me ?? '', kind: 'device', since: library.data.generated, this: true }] satisfies Device[]);
    case 'DELETE devices':
    case 'POST links':
    case 'POST tokens':
    case 'POST voice':
      throw new Refusal(NO_SERVER);
    case 'GET about':
      return json({ version: 'preview', voice: false, models: { reader: 'Claude, on your own account', librarian: 'Claude, on your own account' } });
    case 'GET history':
      return json([...(self.events[id] ?? []), ...(extra.history[id] ?? [])]);
    case 'GET catalogue':
      return json(await search(url.searchParams));
    case 'GET units':
      return json(await spines(self, id));
    case 'POST units':
      if (part === 'photo') return json(await betterPhoto(self, id, file('photo')!, word('corners')));
      return json(await newPlace(self, JSON.parse(word('place') ?? '{}') as NewPlace, file('photo'), word('corners')));
    case 'PUT units': {
      const image = `view/${crypto.randomUUID()}`;
      keepPicture(image, file('photo')!);
      self.views.set(id, { ...self.views.get(id), [sub]: { image, of: word('of')! } });
      return json({});
    }
    case 'DELETE units': {
      // Its books stay in the library, without a place. A room goes with its last place.
      const gone = new Set(library.units.get(id)?.compartments.map((c) => c.id));
      const { rooms, units, items } = shelf.data;
      const rest = units.filter((u) => u.id !== id);
      shelf.set({ units: rest, rooms: rooms.filter((r) => rest.some((u) => u.room === r.id)), items: items.filter((i) => !gone.has(i.shelf)) });
      scans.leave(id);
      return json({});
    }
    case 'POST items': {
      if (part === 'accept') {
        const done = shelf.accept(id, body.book as Raw | undefined);
        decided({ book: body.book });
        note(done.copy, 'placed');
        return json(done);
      }
      if (part === 'not-a-book') shelf.notABook(id, body.label as string | undefined);
      else if (part === 'skip') shelf.skip(id);
      else return json(await hint(await server(), id, String(body.text ?? '')));
      decided(body);
      return json({});
    }
    case 'POST lens': {
      const started = performance.now();
      const isbn = word('isbn');
      const photo = file('photo');
      const read = photo && (() => look(photo, library, extra.prompts.lens, init.signal, word('wanted') as Id | undefined));
      const number = word('number');
      const seen = isbn ? await barcode(isbn, library, photo, read) : ((await read?.()) ?? []);
      const books = word('wanted') ? seen : await covered(seen, library, isbn ? undefined : photo); // a barcode is on the back
      // Looking for a book of ours on a shelf is no question about a book. The answer counts, also when it can't be kept.
      if (books.length && !word('wanted')) await looks.keep(books, isbn ?? (books.length === 1 ? number : undefined), photo).catch(missed('keeping what was looked up'));
      return json({ books, seconds: (performance.now() - started) / 1000 });
    }
    case 'GET looks':
      return part === 'photo' ? new Response(await looks.photoOf(id)) : json(await looks.told());
    case 'POST looks':
      await looks.keep([body.book as Verdict], body.isbn as string | undefined);
      return json({});
    case 'DELETE looks':
      await looks.forget(id);
      return json({});
    case 'POST ask':
      return new Response(ask({ text: word('text') ?? '', conversation: word('conversation') ?? '', photos: form?.getAll('photo').filter((v) => v instanceof Blob), voice: word('voice') === 'true', persona: word('persona'), screen: word('screen'), others: word('others'), thought: word('thought'), since: word('since'), before: word('before') }, library, extra.prompts, init.signal));
    case 'POST club':
      return json(await inTheClub(body as unknown as ClubAsked, library, extra.prompts, init.signal));
    case 'GET popups':
      return json(await popups.all());
    case 'GET works':
      return json(await popups.scenesOf(id));
    case 'POST taste':
      return json(await theirTaste(String(body.who ?? ''), library, extra.prompts, init.signal));
    case 'GET scans':
      if (!id) return json(scans.list());
      if (!scans.has(id)) await answered();
      return json(scans.at(id));
    case 'POST scans':
      if (!id) return json(scans.start());
      if (part === 'finish') return json(scans.finish(id));
      if (part === 'stop') {
        if (!scans.has(id)) await answered();
        return json(await scans.stop(id, body.keep === true));
      }
      if (part === 'undo') return json((await scans.undo(id), {}));
      if (last === 'shelf') return json(scans.place(id, sub, (body.shelf as Id | null) ?? undefined, body.hand === true));
      // A photo that goes on after a reload may be of a scan that wasn't kept, or that the account knows.
      if (!scans.has(id)) await answered();
      scans.at(id);
      return json(await scans.add(id, file('photo')!, word('shelf')));
    case 'DELETE scans':
      scans.drop(id, sub);
      return json({});
    default:
      throw new Refusal(NO_SERVER);
  }
}

/** The book with this number, and then the photo it was read from: the cover next to it says as much. */
async function barcode(isbn: string, library: Library, photo?: Blob, read?: () => Promise<Verdict[]>): Promise<Verdict[]> {
  const copy = library.data.copies.find((c) => c.isbn === isbn);
  const book = copy && library.book(copy.work);
  if (book) return [check({ title: book.work.title, authors: book.authors.map((a) => a.name), series: [] }, library)];
  const before = await looks.behind(isbn);
  if (before) return [{ ...check(found({ title: before.title, authors: before.authors, ...before.book, isbn }), library), coverUrl: before.coverUrl }];
  let trouble: unknown;
  const [first] = await numbered(isbn, photo).catch((error: unknown) => ((trouble = error), []));
  if (first) return [check(found({ ...first.raw, isbn }), library)];
  // With the web the photo was read too. Without it, or when that went wrong, it still can be.
  if (read && (trouble || !(await canLookUp()))) return read();
  if (trouble) throw trouble;
  return [];
}

/** What the real server writes in a book's history for each change (backend db/models.py EventKind). */
const EVENTS: Partial<Record<Op['kind'], string>> = { take_out: 'marked_out', lend: 'lent', put_back: 'returned', move: 'moved', remove: 'removed', restore: 'undone' };

// --------------------------------------------------------------------- questions for Claude

const BOOKS = `Answer with JSON only: {"books":[{"title":"","subtitle":"","authors":[""],"year":1965,
"series":"","volume":"","language":"en","about":"one or two plain sentences"}]}. "year" is the year of
first publication. Leave out what you don't know for certain. No match: {"books":[]}.`;

async function books(question: string, { images, web }: { images?: Blob[]; web?: boolean } = {}): Promise<Candidate[]> {
  const sample = await claude();
  const answer = await sample.json(`${question}\n\n${BOOKS}`, { images, modelTier: 'default', cache: !images && !web, ...(web && { webSearch: true }) });
  return listed(answer, 'books').filter((b) => typeof b.title === 'string' && b.title).map((b) => candidate(found({ ...b, series: b.series || undefined, volume: b.volume || undefined })));
}

const canLookUp = async () => canSearch(await claude());

/**
 * Which book has this ISBN. School books and small publishers are in no free catalogue, but some shop has
 * them on its page. A search for the bare number often finds nothing, with a word from the book beside it
 * more often, so the photo goes along. When the title can be read there, nobody has to search.
 */
async function numbered(isbn: string, photo?: Blob): Promise<Candidate[]> {
  if (!(await canLookUp())) return books(`Which book has ISBN ${isbn}? Only answer if you really know which book has this number; never make one up.`);
  const image = photo && (await smaller(photo).catch(() => undefined));
  return books(
    `Which book has ISBN ${isbn}? ` +
      (image
        ? 'The photo shows the book with that barcode. If its own title can be read there, on the back, the spine or in the text about it, that is the answer and you search for nothing. The name of a series or publisher is not a title, and neither are other books that are advertised.\n' +
          `Otherwise search the web for the number together with the name you can read, such as "${publisherOf(isbn) ?? 'Penguin'} ${isbn}", and then for "${isbn} book". Put nothing else from the photo in a search.\n`
        : `Search the web for "${[isbn, publisherOf(isbn) ?? 'book'].join(' ')}", and then for the number alone.\n`) +
      'Leave out quotation marks. Shops, publishers and libraries have the number on the page of the book, or in its address. Give the one book that they show with exactly this number, with its full title (and the grade, level or volume), without a shop’s own additions such as "(Paperback)". Where pages differ, take what most of them say. Another book of the same series with another number is not the one. If no page shows this number after four searches, there is no match.',
    { images: image && [image], web: true },
  );
}

async function search(q: URLSearchParams) {
  const isbn = q.get('isbn');
  if (isbn) return numbered(isbn);
  const question =
    `Someone is looking for a published book to add to their home library. Title: ${q.get('title') ?? '(not given)'}. Author: ${q.get('author') ?? '(not given)'}.\n` +
    'List the real books this can be, the most likely first, at most five. Never make one up.';
  const known = await books(question);
  return known.length || !(await canLookUp()) ? known : books(`${question} Search the web for it.`, { web: true });
}

async function hint(self: Server, id: Id, text: string) {
  const { shelf } = self;
  const item = shelf.library.items.get(id);
  if (!item) throw new Refusal('That item is no longer there. A newer scan replaced it');
  const { image } = visible(self).items.find((i) => i.id === id)!;
  if (image) await full(image);
  const picture = image && pictureData(image);
  const before = item.question?.candidate;
  const [best, ...others] = await books(
    `The picture shows the spine of one book on a shelf at home, twice: once turned each way.${before ? ` It was taken for "${before.title}"${before.authors?.length ? ` by ${before.authors.join(', ')}` : ''}, which may be wrong.` : ''}\n` +
      `The owner says about it: "${text}"\nWhich book is it? The owner is right about their own book. The most likely first, at most three.`,
    { images: picture ? [await bothWays(picture)] : undefined },
  );
  if (!best) return {};
  const question = { candidate: best, options: others, confidence: 0.8, why: `From what you said: "${text}"` };
  shelf.ask(id, question);
  return { title: best.title, question };
}

// ------------------------------------------------------------------------------- places

const sheets = new Map<string, Promise<SpineSheet>>();

/** The spines of a bookcase on one sheet: the one that came along, or a new one after changes. */
async function spines(self: Server, unitId: Id): Promise<SpineSheet> {
  const { shelf, extra } = self;
  const shelves = new Set(shelf.library.units.get(unitId)?.compartments.map((c) => c.id));
  const drawn = (data: Snapshot) => {
    const looks = new Map(data.copies.map((c) => [c.id, c.art?.spine]));
    return data.items.flatMap((i) => {
      const image = looks.get(i.copy ?? '') ?? i.image;
      return shelves.has(i.shelf) && image && i.box ? [{ id: i.id, image, longest: Math.max(...sizeOf(i)) }] : [];
    });
  };
  const ready = extra.sheets[unitId];
  if (ready && drawn(shelf.data).every((i) => i.id in ready.at && !i.image.startsWith('preview/'))) {
    await full(ready.image);
    return ready;
  }
  await small(self);
  const shown = drawn(visible(self));
  if (!shown.length) return { image: '', width: 1, height: 1, at: {} };
  const recipe = JSON.stringify([unitId, ...shown.map((i) => i.image)]);
  const known = sheets.get(recipe);
  if (known) return known;
  const work = (async () => {
    const parts = shown.flatMap((i) => {
      const picture = pictureData(i.image);
      return picture ? [{ id: i.id, picture, longest: i.longest }] : [];
    });
    const { picture, ...rest } = await sheet(parts);
    const image = `sheet/${crypto.randomUUID()}`;
    keepPicture(image, picture);
    return { image, ...rest };
  })();
  sheets.set(recipe, work);
  return work;
}

async function newPlace({ shelf, scans }: Server, place: NewPlace, photo?: Blob, corners?: string) {
  const { data } = shelf;
  let room = data.rooms.find((r) => r.name === place.room);
  if (!room) {
    room = { id: crypto.randomUUID(), name: place.room };
    shelf.set({ rooms: [...data.rooms, room] });
  }
  const taken = new Set(data.units.map((u) => u.label));
  const label = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((l) => !taken.has(l)) ?? `Z${data.units.length}`;
  if (!photo || !corners) {
    const unit = build(place, label, room.id);
    shelf.set({ units: [...data.units, unit] });
    return { unit: unit.id, scan: null };
  }
  const image = await load(photo);
  const unit = build(place, label, room.id, { image: savePicture(photo), width: image.width, height: image.height, corners: JSON.parse(corners) as Point[] });
  shelf.set({ units: [...data.units, unit] });
  const scan = await scans.overview(unit, image);
  image.close();
  return { unit: unit.id, scan };
}

/**
 * A better photo of a bookcase that is here. Nothing in this page can find the bookcase in it, so
 * somebody marks the corners. Only the shelves that are all guesswork are read: on the others this
 * photo would take away what is known better.
 */
async function betterPhoto({ shelf, scans }: Server, id: Id, photo: Blob, corners?: string) {
  const unit = shelf.library.units.get(id);
  if (!unit) throw new Refusal("That bookcase doesn't exist");
  if (!corners) return { scan: null, corners: true };
  const image = await load(photo);
  const { width, height } = image;
  const onto = fromSquare((JSON.parse(corners) as Point[]).map(([x, y]) => [x * width, y * height]));
  const fromFace = scaled(onto, 1 / unit.width, 1 / unit.height);
  const compartments = unit.compartments.filter((c) => shelf.library.isGuess(c.id));
  const scan = await scans.overview({ ...unit, compartments, photo: { image: '', width, height, fromFace } }, image);
  image.close();
  const other = { image: savePicture(photo), width, height, fromFace: onto };
  shelf.set({ units: shelf.data.units.map((u) => (u.id === id ? { ...u, better: { scan, other } } : u)) });
  return { scan };
}

/** With the photo of a scan that isn't over, or the one from before it. That lies on a front of 1 by 1: somebody may measure the bookcase meanwhile. */
type Photographed = Unit & { better?: { scan: Id; shown?: boolean; other?: Unit['photo'] } };
const scaled = (m: Matrix, x: number, y: number) => m.map(([a, b, c]) => [a * x, b * y, c]) as Matrix;

/** A better photo takes the place of the one before once its books are in the library, and gives it back when they are taken out again. */
function hang(shelf: Shelf, scans: Scans) {
  const units = shelf.data.units.map((unit: Photographed) => {
    const { better, photo, width, height } = unit;
    if (!better || !scans.has(better.scan)) return unit;
    const shown = scans.get(better.scan).status === 'done';
    const { scan, other } = better;
    if (shown === Boolean(better.shown) || (shown && !pictureData(other!.image))) return unit; // a photo that got lost would leave none
    return { ...unit, photo: other && { ...other, fromFace: scaled(other.fromFace, 1 / width, 1 / height) }, better: { scan, shown, other: photo && { ...photo, fromFace: scaled(photo.fromFace, width, height) } } };
  });
  if (units.some((u, n) => u !== shelf.data.units[n])) shelf.set({ units });
}
