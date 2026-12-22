/**
 * The preview's own server, inside the page. It answers the same questions as the real one
 * (backend api/), so the app around it is the real app. The books come from a copy of the library
 * made when the preview was published; reading and answering is done by Claude, on the account of
 * whoever is looking.
 */
import type { Device, Scan, SpineSheet } from '../api';
import { redraw, refresh } from '../data/store';
import type { Candidate, Id, Op, Point, Snapshot } from '../data/types';
import { applied, clear, difference, pictures, recall, remember, type Changes } from './changes';
import { claude, explain } from './claude';
import { load, sheet } from './image';
import { check, look } from './lens';
import { ask, type Prompts } from './librarian';
import { keepPicture, open, pictureData } from './packs';
import { build, Scans, type NewPlace } from './scan';
import { candidate, found, Refusal, Shelf, type Raw } from './shelf';

type Event = { kind: string; at: string; shelf?: string; unit?: string; by?: string; note?: string };

interface Extra {
  prompts: Prompts;
  history: Record<Id, Event[]>;
  scans: Scan[];
  sheets: Record<Id, SpineSheet>;
}

interface Server {
  shelf: Shelf;
  scans: Scans;
  extra: Extra;
  events: Record<Id, Event[]>;
  log: Changes['log'];
}

const packs = new Map<string, Promise<void>>();
const pack = (name: string) => {
  const known = packs.get(name);
  if (known) return known;
  const work = open(`./data/${name}.bin`).catch(() => void packs.delete(name));
  packs.set(name, work);
  return work;
};

const read = async <T>(name: string): Promise<T> => {
  const response = await fetch(`./data/${name}.json`);
  if (!response.ok) throw new Error(`The preview is incomplete (${name})`);
  return (await response.json()) as T;
};

let starting: Promise<Server> | undefined;
const server = () => (starting ??= start());

async function start(): Promise<Server> {
  const [base, extra] = await Promise.all([read<Snapshot>('library'), read<Extra>('extra'), pack('covers')]);
  let quiet = true;
  const save = () => {
    if (quiet) return;
    remember({ saved: new Date().toISOString(), lists: difference(base, shelf.data), scans: made, log: self.log });
  };
  const shelf: Shelf = new Shelf(base, () => save());
  let made: Scan[] = [];
  const show = (changes: Changes) => {
    quiet = true;
    made = changes.scans;
    self.log = changes.log;
    shelf.set(applied(base, changes.lists));
    self.scans = scans();
    quiet = false;
  };
  const scans = () =>
    new Scans(shelf, extra.prompts.reader, savePicture, [...made, ...extra.scans], (all) => {
      made = all.filter((s) => !extra.scans.some((e) => e.id === s.id));
      save();
      void refresh();
    });
  const self: Server = { shelf, extra, scans: scans(), events: {}, log: [] };
  for (const [name, picture] of await pictures.all()) keepPicture(name, picture);
  const before = await recall((newer) => {
    show(newer);
    void refresh();
  });
  if (before) show(before);
  quiet = false;
  void (async () => {
    await Promise.all(['spines', 'photos'].map((name) => pack(name).then(redraw)));
    await pack('sheets'); // for the 3D rooms, which also ask for it themselves
  })();
  return self;
}

const savePicture = (picture: Blob): string => {
  const name = `preview/${crypto.randomUUID()}`;
  keepPicture(name, picture);
  pictures.add(name, picture);
  return name;
};

// ------------------------------------------------------------------------------- answers

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

const NO_SERVER = 'This preview has no server at home to connect to yet. In the real app this works.';

export async function handle(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await answer(path, init);
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    return json({ detail: explain(error).message }, error instanceof Refusal ? 409 : 400);
  }
}

async function answer(path: string, init: RequestInit): Promise<Response> {
  const url = new URL(path, 'http://shelf');
  const [, , what, id, part, sub, last] = url.pathname.split('/');
  const method = init.method ?? 'GET';
  const self = await server();
  const { shelf, scans, extra } = self;
  const { library } = shelf;
  const form = init.body instanceof FormData ? init.body : undefined;
  const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Raw) : {};
  const file = (name: string) => (form?.get(name) instanceof Blob ? (form.get(name) as Blob) : undefined);
  const word = (name: string) => (typeof form?.get(name) === 'string' ? (form.get(name) as string) : undefined);
  const me = library.data.people.find((p) => p.id === library.data.me)?.name;
  const note = (copy: Id, kind: string, extra: Partial<Event> = {}) => {
    const item = shelf.library.data.items.find((i) => i.copy === copy);
    (self.events[copy] ??= []).unshift({ kind, at: new Date().toISOString(), by: me, shelf: item?.where.shelf, unit: item?.where.unit, ...extra });
  };
  const decided = (what: unknown) => void self.log.push({ at: new Date().toISOString(), path: url.pathname, body: what });

  switch (`${method} ${what}`) {
    case 'GET snapshot': {
      const etag = `"${library.data.generated}-${library.data.revision}"`;
      if (new Headers(init.headers).get('If-None-Match') === etag) return new Response(null, { status: 304 });
      return json(library.data, 200, { etag });
    }
    case 'POST ops': {
      const results = (body.ops as Op[]).map((op) => {
        try {
          const result: Raw = { id: op.id, ...shelf.op(op) };
          decided(op);
          const event = EVENTS[op.kind];
          if ('copy' in op && event) note(op.copy, event, op.kind === 'lend' ? { note: op.to } : {});
          if (op.kind === 'add_book') note(String(result.copy), 'placed');
          return result;
        } catch (error) {
          return { id: op.id, ok: false, error: (error as Error).message };
        }
      });
      return json({ results });
    }
    case 'POST leave':
      await clear();
      location.reload();
      return new Promise(() => undefined);
    case 'GET devices':
      return json([{ id: 'this', name: 'This phone', person: me ?? 'You', kind: 'device', since: library.data.generated, this: true }] satisfies Device[]);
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
      return json(await newPlace(self, JSON.parse(word('place') ?? '{}') as NewPlace, file('photo'), word('corners')));
    case 'DELETE units': {
      const gone = new Set(library.units.get(id)?.compartments.map((c) => c.id));
      shelf.set({ units: library.data.units.filter((u) => u.id !== id), items: library.data.items.filter((i) => !gone.has(i.shelf)) });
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
      else return json(await hint(self, id, String(body.text ?? '')));
      decided(body);
      return json({});
    }
    case 'POST lens': {
      const isbn = word('isbn');
      if (isbn) {
        const copy = library.data.copies.find((c) => c.isbn === isbn);
        const book = copy && library.book(copy.work);
        if (book) return json({ books: [check({ title: book.work.title, authors: book.authors.map((a) => a.name), series: [] }, library)], seconds: 0 });
        const [first] = await search(new URLSearchParams({ isbn }));
        return json({ books: first ? [check(found(first.raw), library)] : [], seconds: 0 });
      }
      const started = performance.now();
      return json({ books: await look(file('photo')!, library, extra.prompts.lens, init.signal), seconds: (performance.now() - started) / 1000 });
    }
    case 'POST ask':
      return new Response(ask({ text: word('text') ?? '', conversation: word('conversation') ?? '', photo: file('photo'), voice: word('voice') === 'true', persona: word('persona') }, library, extra.prompts, init.signal));
    case 'GET scans':
      return json(id ? scans.get(id) : scans.list());
    case 'POST scans':
      if (!id) return json(scans.start());
      if (part === 'finish') return json(scans.finish(id));
      if (part === 'undo') return json((scans.undo(id), {}));
      if (last === 'shelf') return json(scans.place(id, sub, body.shelf as Id));
      return json(await scans.add(id, file('photo')!, word('shelf')));
    case 'DELETE scans':
      scans.drop(id, sub);
      return json({});
    default:
      throw new Refusal(NO_SERVER);
  }
}

/** What the real server writes in a book's history for each change (backend db/models.py EventKind). */
const EVENTS: Partial<Record<Op['kind'], string>> = { take_out: 'marked_out', lend: 'lent', put_back: 'returned', move: 'moved', remove: 'removed', restore: 'undone' };

// --------------------------------------------------------------------- questions for Claude

const BOOKS = `Answer with JSON only: {"books":[{"title":"","subtitle":"","authors":[""],"year":1965,
"series":"","volume":"","language":"en","about":"one or two plain sentences"}]}. "year" is the year of
first publication. Leave out what you don't know for certain. No match: {"books":[]}.`;

async function books(question: string, images?: Blob[]): Promise<Candidate[]> {
  const sample = await claude();
  const { books: list } = await sample.json<{ books?: Raw[] }>(`${question}\n\n${BOOKS}`, { images, modelTier: 'default', cache: !images });
  return (list ?? []).filter((b) => typeof b.title === 'string' && b.title).map((b) => candidate(found({ ...b, series: b.series || undefined, volume: b.volume || undefined })));
}

const search = (q: URLSearchParams) =>
  books(
    `Someone is looking for a published book to add to their home library. Title: ${q.get('title') ?? '(not given)'}. Author: ${q.get('author') ?? '(not given)'}. ISBN: ${q.get('isbn') ?? '(not given)'}.\n` +
      'List the real books this can be, the most likely first, at most five. Never make one up. An ISBN alone only counts if you really know which book has it.',
  );

async function hint({ shelf }: Server, id: Id, text: string) {
  const item = shelf.library.items.get(id);
  if (!item) throw new Refusal('That item is no longer there; a newer scan replaced it');
  const picture = item.image && pictureData(item.image);
  const before = item.question?.candidate;
  const [best, ...others] = await books(
    `The picture shows the spine of one book on a shelf at home.${before ? ` It was taken for "${before.title}"${before.authors?.length ? ` by ${before.authors.join(', ')}` : ''}, which may be wrong.` : ''}\n` +
      `The owner says about it: "${text}"\nWhich book is it? The owner is right about their own book. The most likely first, at most three.`,
    picture ? [picture] : undefined,
  );
  if (!best) return {};
  const question = { candidate: best, options: others, confidence: 0.8, why: `From what you said: "${text}"` };
  shelf.ask(id, question);
  return { title: best.title, question };
}

// ------------------------------------------------------------------------------- places

const sheets = new Map<string, Promise<SpineSheet>>();

/** The spines of a bookcase on one sheet: the one that came along, or a new one after changes. */
async function spines({ shelf, extra }: Server, unitId: Id): Promise<SpineSheet> {
  const unit = shelf.library.units.get(unitId);
  const shown = (unit?.compartments ?? []).flatMap((c) => shelf.library.itemsOn(c.id)).filter((i) => i.image && i.box);
  const ready = extra.sheets[unitId];
  if (ready && shown.every((i) => i.id in ready.at && !i.image!.startsWith('preview/'))) {
    await pack('sheets');
    return ready;
  }
  if (!shown.length) return { image: '', width: 1, height: 1, at: {} };
  const recipe = JSON.stringify([unitId, ...shown.map((i) => i.image)]);
  const known = sheets.get(recipe);
  if (known) return known;
  const work = (async () => {
    await pack('spines');
    const parts = shown.flatMap((i) => {
      const picture = pictureData(i.image!);
      return picture ? [{ id: i.id, picture, longest: Math.max(i.box![2] - i.box![0], i.box![3] - i.box![1]) }] : [];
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
