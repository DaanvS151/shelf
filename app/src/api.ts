/** Everything the app asks the server. */
import type { Candidate, Id, Op, Point, Question, ReadStatus, Snapshot } from './data/types';
import { dataAt, pictureUrl } from './demo/packs';
import { askedFor, broke, clock, heardOf, note, troubleOf, type Line } from './lib/diary';
import type { Recipe } from './popup/recipe';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** The server can't be reached. */
export class Offline extends Error {
  constructor() {
    super("Can't reach the library right now");
  }
}

export type EntryType =
  | 'new'
  | 'found'
  | 'moved_in'
  | 'moved_within'
  | 'not_seen'
  | 'corrected'
  | 'to_review'
  | 'needs_photo'
  /** Not a book after all: somebody said so. */
  | 'prop';

/** One line of a scan report. */
export interface ScanEntry {
  type: EntryType;
  compartment?: Id;
  copy?: Id;
  title?: string;
  /** The item on the shelf, for books that are not settled. */
  placement?: Id;
  /** The shelf it came from. */
  from?: Id;
  /** A second copy of a book we already had. */
  again?: boolean;
  /** Our copy that stood in this very place, when the question is whether this is still that one. */
  stood?: Id;
}

/** One thing in a photo of a shelf: where it is, as parts of the photo's size, and what it was read as. */
export interface Outline {
  quad: Point[];
  title?: string | null;
  state: 'sure' | 'unsure' | 'unread' | 'object';
}

export interface Capture {
  id: Id;
  status: 'queued' | 'reading' | 'done' | 'failed';
  error?: string | null;
  image: string;
  width: number;
  height: number;
  unit?: Id | null;
  shelf?: Id | null;
  quality?: { verdict: 'ok' | 'warn' | 'retake'; reasons: string[] } | null;
  /** Recognised where on the bookcase this was taken. */
  placed: boolean;
  found?: number | null;
  spines?: Outline[] | null;
  /** Books that somebody holds or has put down: which they are, and whether we have them. Empty when it can't be read. */
  loose?: Verdict[] | null;
  /** Somebody chose `shelf`, but as far as we know most of these books stand on this one. */
  elsewhere?: Id | null;
  /** Its scan is over and nothing came of this photo. Somebody can still say what it shows. */
  left?: boolean | null;
  /** The model at home isn't on, or in the preview there is no connection. The photo is read as soon as there is. */
  waiting?: boolean | null;
  /** The scan was stopped before this photo was read. */
  stopped?: boolean | null;
  /** In the answer to `placePhoto`: the scan it is in now. */
  scan?: Id;
}

export interface Scan {
  id: Id;
  status: 'open' | 'processing' | 'done' | 'undone' | 'failed';
  started: string;
  finished?: string | null;
  photos: number;
  /** Of the books on the photos: what became of them, and `far` those in a wide photo that were too far away to tell. Of the `new` ones `again` are second copies. */
  counts: Partial<Record<EntryType | 'unchanged' | 'far' | 'again', number>>;
  shelves: Id[];
  overview: boolean;
  /** Photos that couldn't be used. */
  lost: number;
  /** Why it couldn't be finished. */
  error?: string | null;
  /** False when it is too late to undo it. */
  undoable?: boolean;
  /** How many books are on the photos, a book on two of them counted once. Known once it is finished. */
  books?: number | null;
  /** What somebody should know about the photos: that one shows a whole bookcase, say. */
  note?: string | null;
  captures?: Capture[];
  entries?: ScanEntry[];
}

/** One book the lens saw, and what that means for this library. */
export interface Verdict {
  title: string;
  /** The title it has on our shelves, when that is another one: The Golden Compass is our Northern Lights. */
  as?: string;
  authors: string[];
  confidence: number;
  /** have: on our shelves; inside: in a collected edition we have; missing: a gap in a series we collect. */
  verdict: 'have' | 'inside' | 'wished' | 'missing' | 'new';
  work?: Id;
  copies?: Id[];
  /** Where it is in the photo, 0 to 1000. */
  box?: [x0: number, y0: number, x1: number, y1: number];
  year?: number;
  coverUrl?: string;
  /** The colour it has in the photo. */
  colour?: string;
  /** The catalogue record; goes back unchanged to add or wish for the book. */
  book?: Record<string, unknown>;
  series?: {
    id?: Id;
    name: string;
    number?: number | null;
    position?: string | null;
    have: (number | null)[];
    missing?: (number | null)[];
    of?: number;
  };
}

/** What somebody looked up: with the lens, with the photo or the barcode it was read from, or by typing it. */
export interface LookedUp {
  id: Id;
  at: string;
  isbn?: string | null;
  /** The picture. */
  photo?: string | null;
  books: Verdict[];
}

/** A book by its name alone. */
export interface Named {
  title: string;
  author?: string;
  /** The librarian puts it on the wish list, because they asked for that. */
  put?: true;
  /** Or takes it off. */
  off?: true;
}

/** A book of ours that they told they lent `to` somebody, or without that one that has come back. */
export interface Loan {
  book: Id;
  to?: string;
}

/** What they say they did with a book. */
export type Done = 'loved' | Exclude<ReadStatus, 'unread'>;
export interface Mark {
  book: Id;
  as: Done;
}

export interface Found {
  notes: string;
  pages: Page[];
}
export interface Page {
  url: string;
  title?: string;
}

export type LibrarianEvent =
  | { text: string }
  | { doing: string }
  /** What the web said, in notes for whoever else is there, and the pages it stood on. */
  | { found: Found }
  /** The book just named in the text. */
  | { book: Id }
  /** The ornament just named. */
  | { thing: Id }
  /** A book just named that isn't in the house. */
  | { wish: Named }
  /** What they told about a loan. It is noted when they tap it. */
  | { loan: Loan }
  /** What they say they did with a book of ours. This and the next two are saved once the answer is complete (lib/noting.ts). */
  | { mark: Mark }
  /** What they told about themselves. */
  | { remember: string }
  /** What is no longer true: the memory it is, or its words. */
  | { forget: string }
  | { books: Id[]; done: true }
  | { error: string };

/** All spines of a bookcase on one sheet, and where each item is on it. */
export interface SpineSheet {
  image: string;
  width: number;
  height: number;
  at: Record<Id, [x: number, y: number, w: number, h: number]>;
}

export interface Device {
  id: Id;
  name: string;
  person: string;
  kind: 'device' | 'api' | string;
  since: string;
  seen?: string | null;
  this: boolean;
}

const PREVIEW = import.meta.env.MODE === 'demo';
const LOG = '/api/log';

/** How long to wait for an answer. Without a limit a weak connection leaves the screen waiting forever. */
const patience = (path: string, body: unknown) =>
  // What comes in piece by piece may take as long as it likes: for speech lib/incoming.ts watches that it goes on.
  /^\/api\/(?:ask|voice\/speak)/.test(path) ? undefined : AbortSignal.timeout(body instanceof FormData ? 120_000 + Math.round(weight(body) / 125) : path.endsWith('/popup') ? 200_000 : path === '/api/taste' ? 90_000 : 30_000);
/** How many bytes the files in it are. A photo of a whole bookcase can be 38 million, and some phones send a megabit in a second. */
const weight = (body: FormData) => [...body.values()].reduce((sum, v) => sum + (v instanceof Blob ? v.size : 0), 0);

/** Seconds before an answer is slow. A photo, and what a model makes of it, may take longer. */
const slow = (path: string, body: unknown) => (body instanceof FormData || /^\/api\/(?:club|items|taste|voice|works)/.test(path) ? 60 : 10);

/** What went wrong with an answer goes in the log (lib/diary.ts). In the preview its own server does that, which knows more. */
async function call(path: string, init: RequestInit = {}): Promise<Response> {
  if (PREVIEW || path === LOG) return ask(path, init).catch((error: unknown) => Promise.reject(heardOf(error)));
  const took = clock();
  const what = askedFor(path);
  try {
    const response = await ask(path, init);
    const seconds = took();
    if (seconds > slow(path, init.body)) note('answer', { what, why: 'slow', seconds });
    return response;
  } catch (error) {
    const signedOut = error instanceof HttpError && error.status === 401;
    if (!init.signal?.aborted && !signedOut) note('answer', { what, ...(error instanceof Offline ? { why: navigator.onLine ? 'nobody there' : 'offline' } : troubleOf(error)), seconds: took() });
    throw heardOf(error);
  }
}

async function ask(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    // The preview on claude.ai brings its own server along, inside the page.
    if (PREVIEW) response = await (await import('./demo/server')).handle(path, init);
    else {
      const ends = [init.signal, patience(path, init.body)].filter((s) => s != null);
      response = await fetch(path, { credentials: 'same-origin', ...init, signal: ends.length > 1 ? AbortSignal.any(ends) : ends[0] });
    }
  } catch (error) {
    if (PREVIEW) broke(error, 'the library'); // its server is a part of the app that has to be fetched too
    throw new Offline();
  }
  if (response.ok || response.status === 304) return response;
  // A proxy answering for a server that is down is "offline" to the person too.
  if (response.status === 502 || response.status === 503 || response.status === 504) throw new Offline();
  let detail = `Something went wrong (${response.status})`;
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === 'string') detail = body.detail;
  } catch {
    /* not JSON */
  }
  throw new HttpError(response.status, detail);
}

/** Seconds before the first word of a librarian is slow. */
const SLOW_WORD = 25;

/** Scans that are being read, since when, and photos of them that failed. */
const underway = new Map<Id, () => number>();
const failed = new Set<Id>();
/** How a scan went is in the log as well. */
function followed(scan: Scan): Scan {
  const { id, status, captures = [] } = scan;
  if (status === 'processing' && !underway.has(id)) underway.set(id, clock());
  const lost = captures.filter((c) => c.status === 'failed' && !c.stopped);
  const stopped = captures.filter((c) => c.stopped).length;
  const took = underway.get(id);
  // The preview reads them itself, and knows why (demo/reading.ts).
  if (!PREVIEW && (took || status === 'open')) for (const { id } of lost) if (!failed.has(id)) failed.add(id), note('photo', { why: 'not read', what: 'a scan' });
  if (took && status !== 'open' && status !== 'processing') {
    underway.delete(id);
    ended.add(id);
    note('scan', { how: status, photos: scan.photos, books: scan.books ?? undefined, failed: Math.max(lost.length, scan.lost - stopped), stopped: stopped || undefined, seconds: took() });
  }
  return scan;
}
/** One that is stopped while they still take photos, or that is over at once, was never seen being read. */
const ended = new Set<Id>();
function stopped(scan: Scan): Scan {
  const { id, status } = scan;
  if (!underway.has(id) && !ended.has(id) && (status === 'done' || status === 'undone')) note('scan', { how: status, photos: scan.photos, books: scan.books ?? undefined, stopped: scan.captures?.filter((c) => c.stopped).length || undefined });
  ended.add(id);
  return followed(scan);
}

const json = async <T>(path: string, init?: RequestInit) => (await call(path, init)).json() as Promise<T>;
const post = <T>(path: string, body?: unknown) =>
  json<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
const remove = (path: string) => json<unknown>(path, { method: 'DELETE' });

function form(fields: Record<string, string | Blob | Blob[] | undefined>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields).flatMap(([name, all]) => [all ?? []].flat().map((one) => [name, one] as const))) {
    if (value instanceof Blob) data.append(name, value, value instanceof File ? value.name : name === 'audio' ? 'speech.webm' : 'photo.jpg');
    else data.append(name, value);
  }
  return data;
}
const send = <T>(path: string, fields: Record<string, string | Blob | undefined>, signal?: AbortSignal) =>
  json<T>(path, { method: 'POST', body: form(fields), signal });

export const api = {
  async snapshot(etag?: string): Promise<{ etag: string; snapshot: Snapshot } | null> {
    const response = await call('/api/snapshot', { headers: etag ? { 'If-None-Match': etag } : {} });
    if (response.status === 304) return null;
    return { etag: response.headers.get('etag') ?? '', snapshot: (await response.json()) as Snapshot };
  },
  ops: async (ops: Op[]) => (await post<{ results: Record<string, unknown>[] }>('/api/ops', { ops })).results,

  join: (link: string, device: string) => post<{ name: string; library: string }>('/api/join', { link, device }),
  leave: () => post('/api/leave'),
  devices: () => json<Device[]>('/api/devices'),
  removeDevice: (id: Id) => remove(`/api/devices/${id}`),
  link: (who: { person?: Id; new_person?: string }) => post<{ url: string; qr: string }>('/api/links', who),
  token: (name: string) => post<{ token: string; url: string }>('/api/tokens', { name }),
  about: () => json<{ version: string; voice: boolean; hearing: boolean; models: Record<string, string> }>('/api/about'),

  catalogue: (q: { title?: string; author?: string; isbn?: string }) =>
    json<Candidate[]>(`/api/catalogue?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][])}`),
  history: (copy: Id) =>
    json<{ kind: string; at: string; shelf?: string; unit?: string; by?: string; note?: string }[]>(`/api/history/${copy}`),

  spines: (unit: Id) => json<SpineSheet>(`/api/units/${unit}/spines`),

  scans: () => json<Scan[]>('/api/scans'),
  startScan: () => post<Scan>('/api/scans'),
  scan: async (id: Id) => followed(await json<Scan>(`/api/scans/${id}`)),
  addPhoto: (scan: Id, photo: Blob, shelf?: Id) => send<Capture>(`/api/scans/${scan}/photos`, { photo, shelf }),
  /** Says what a photo shows: this shelf, or a book in somebody's `hand`. One that couldn't be read is read again. */
  placePhoto: (scan: Id, capture: Id, shelf?: Id | null, hand?: boolean) => post<Capture>(`/api/scans/${scan}/photos/${capture}/shelf`, { shelf, hand }),
  dropPhoto: (scan: Id, capture: Id) => remove(`/api/scans/${scan}/photos/${capture}`),
  finishScan: (id: Id) => post<Scan>(`/api/scans/${id}/finish`),
  /** Stops it, wherever it is. What was read is kept and put in its place, or all of it is thrown away. */
  stopScan: async (id: Id, keep: boolean) => stopped(await post<Scan>(`/api/scans/${id}/stop`, { keep })),
  undoScan: (id: Id) => post(`/api/scans/${id}/undo`),

  /** Looks once more at the spines on this shelf that have no name. It answers at once; what it finds comes with the library. */
  lookAgain: (shelf: Id) => post(`/api/shelves/${shelf}/look-again`),
  accept: (item: Id, book?: Record<string, unknown>) => post<{ copy: Id }>(`/api/items/${item}/accept`, { book }),
  notABook: (item: Id, label?: string) => post(`/api/items/${item}/not-a-book`, { label }),
  skip: (item: Id) => post(`/api/items/${item}/skip`),
  hint: (item: Id, text: string) => post<{ copy?: Id; title?: string; prop?: string; question?: Question }>(`/api/items/${item}/hint`, { text }),

  addPlace: (place: object, photo?: Blob, corners?: [number, number][]) =>
    send<{ unit: Id; scan: Id | null }>('/api/units', {
      place: JSON.stringify(place),
      photo,
      corners: corners && JSON.stringify(corners),
    }),
  /** A better photo of a bookcase we have. Without a `scan` it wasn't found in there: then send it again with its corners. */
  wholePhoto: (unit: Id, photo: Blob, corners?: Point[]) =>
    send<{ scan: Id | null; corners?: boolean }>(`/api/units/${unit}/photo`, { photo, corners: corners && JSON.stringify(corners) }),
  removePlace: (unit: Id) => remove(`/api/units/${unit}`),
  /** How a bookcase looks in its room now, for the first screen; `of` says what stands on it. */
  keepView: (unit: Id, time: 'day' | 'evening', photo: Blob, of: string) => json(`/api/units/${unit}/view/${time}`, { method: 'PUT', body: form({ photo, of }) }),

  lens: (what: { photo?: Blob; isbn?: string; /** A barcode nobody knew, of the book whose front is in this photo. */ number?: string; wanted?: Id }, signal?: AbortSignal) =>
    send<{ books: Verdict[]; seconds: number }>('/api/lens', what, signal),

  /** What this person looked up, the latest first. */
  looks: () => json<LookedUp[]>('/api/looks'),
  /** One they typed. What the lens saw is kept by itself. */
  keepLook: (book: Verdict, isbn?: string) => post<object>('/api/looks', { book, isbn }),
  /** The photo of one, as large as it was kept. */
  lookPhoto: async ({ id, photo }: LookedUp) => (PREVIEW ? (await call(`/api/looks/${id}/photo`)).blob() : bytes(picture(photo!))),
  dropLook: (id: Id) => remove(`/api/looks/${id}`),
  dropLooks: () => remove('/api/looks'),

  /** Lines of the log of problems, for whoever repairs the app. */
  log: (lines: Line[]) => post(LOG, { lines }),
  /** This phone's lines are gone there too. */
  clearLog: () => remove(LOG),

  hear: (audio: Blob) => send<{ text: string }>('/api/voice/hear', { audio }),
  /** The sound comes in while it is made. */
  speak: (text: string, persona?: string, signal?: AbortSignal) => call('/api/voice/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, persona }), signal }),

  /** One of the book club makes up their mind, answers another, or votes; or what a talk has left (lib/club.ts). Or two of them take you past the shelves (lib/tour.ts). */
  club: (asked: { what: 'mind' | 'reply' | 'vote' | 'after' | 'plan' | 'stop'; who?: string; others?: string; book?: string; about?: string; talk?: string; last?: string; remark?: string; thought?: string; since?: string; screen?: string; house?: boolean; everybody?: boolean; floor?: 'quiet' | 'much' | 'round'; books?: string }, signal?: AbortSignal) =>
    json<Record<string, unknown>>('/api/club', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(asked), signal }),

  /** The scenes that stand up out of a book (popup/recipe.ts). The first time they may still have to be written. */
  /** The books that have some. */
  popups: () => json<Id[]>('/api/popups'),
  popup: (work: Id) => json<Recipe>(`/api/works/${work}/popup`),
  /** What one of the librarians makes of everything you marked, and what they would like to remember (lib/taste.ts). */
  taste: (who: string) => json<{ say?: unknown; remember?: unknown }>('/api/taste', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ who }) }),

  /** The librarian's answer as it is being written. */
  async *ask(
    question: { text: string; conversation: string; photo?: Blob[]; voice?: boolean; persona?: string; clock?: string; /** What they have in front of them. */ screen?: string; /** In the book club: who sit with them, what this one made of the book, and what happened between them before. */ others?: string; thought?: string; since?: string; /** What was said before, for a server that doesn't know. */ before?: string },
    signal?: AbortSignal,
  ): AsyncGenerator<LibrarianEvent> {
    const response = await call('/api/ask', {
      method: 'POST',
      signal,
      body: form({ ...question, voice: String(question.voice ?? false) }),
    });
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    const took = clock();
    let late = !PREVIEW;
    let rest = '';
    for (;;) {
      const { value, done } = await reader.read().catch((error: unknown) => {
        if (!PREVIEW && !signal?.aborted) note('answer', { what: 'ask', why: 'connection', seconds: took() });
        throw error;
      });
      if (late && value) {
        late = false;
        if (took() > SLOW_WORD) note('answer', { what: 'ask', why: 'slow', seconds: took() });
      }
      rest += value ?? '';
      const lines = rest.split('\n');
      rest = lines.pop() ?? '';
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line) as LibrarianEvent;
        if (!PREVIEW && 'error' in event) note('answer', { what: 'ask', why: 'something else', seconds: took() });
        yield event;
      }
      if (done) return;
    }
  },
};

/** A stored picture, scaled to about `width` screen pixels. */
export function picture(key: string, width?: number): string {
  if (PREVIEW) return pictureUrl(key);
  if (!width) return `/media/${key}`;
  const wanted = Math.ceil(width * Math.min(3, window.devicePixelRatio || 1));
  const size = [96, 200, 400, 800, 1600].find((w) => w >= wanted) ?? 1600;
  return `/media/${key}?w=${size}`;
}

/** What is behind an address, for the 3D view to work with. */
export async function bytes(url: string, signal?: AbortSignal): Promise<Blob> {
  const here = PREVIEW ? await dataAt(url) : undefined;
  if (here) return here;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.blob();
}
