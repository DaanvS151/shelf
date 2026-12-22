/**
 * Scanning shelves in the preview: the photos of a scan are read two at a time, compared with what
 * stood there (settle.ts), and an unfinished scan is kept so it can go on after a reload. The server
 * does this with more care (backend services/scans.py); the outcome has the same shape, so the
 * screens can't tell the difference.
 */
import type { Capture, Outline, Scan } from '../api';
import type { Box, Compartment, Id, Point, Snapshot, Unit } from '../data/types';
import { bounds, corners, fromSquare, project, unlean } from '../lib/geometry';
import { ordinal } from '../lib/text';
import { asText, breather, cut, fromText, load, partOf, straighten } from './image';
import { pictureData } from './packs';
import { readPhoto, type SavePicture, type Seen } from './reading';
import { settle, takeBack, type View } from './settle';
import { Refusal, Shelf } from './shelf';

/** An unfinished scan as it is kept. A photo is small there, and text; once it has been read it isn't needed any more. */
export interface OpenScan extends Pick<Session, 'id' | 'status' | 'started' | 'overview' | 'error'> {
  shots: (Capture & { exact?: boolean; seen?: Seen[]; photo?: string })[];
}

interface Shot extends Capture {
  /** As long as it hasn't been read. */
  photo?: Blob;
  /** The same photo as it is kept. */
  small?: string;
  /** The photo is exactly the front of the shelf. */
  exact?: boolean;
  seen?: Seen[];
  /** Breaks off the reading. */
  stop?: AbortController;
}

interface Session extends Omit<Scan, 'captures' | 'photos' | 'undoable'> {
  shots: Shot[];
  /** The library before and after this scan, to be able to undo it. */
  change?: [before: Snapshot, after: Snapshot];
}

const DAY = 24 * 3600 * 1000;
const LOST = 'This photo got lost. Take it again';

const newestFirst = (a: { started: string }, b: { started: string }) => b.started.localeCompare(a.started);
const isUnfinished = ({ status }: Session) => status === 'open' || status === 'processing' || status === 'failed';
const said = (error: unknown) => (error as Error).message.replace(/\.$/, '');

const shown = ({ photo: _p, small: _s, exact: _e, seen, stop: _t, ...capture }: Shot): Capture => ({ ...capture, spines: seen?.map((s) => outline(s, capture)) });

/** Where something is in the photo, for the screen that shows what was read. */
function outline({ box, lean, book, object, confidence, text }: Seen, { width, height }: { width: number; height: number }): Outline {
  const px = box.map((v, n) => (v / 1000) * (n % 2 ? height : width)) as Box;
  const [w, h] = lean ? unlean(px, lean) : [px[2] - px[0], px[3] - px[1]];
  const a = (lean * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (u: number, v: number): Point => [((px[0] + px[2]) / 2 + u * w * c - v * h * s) / width, ((px[1] + px[3]) / 2 + u * w * s + v * h * c) / height];
  const quad = [at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5)];
  return { quad, title: book?.title ?? object ?? text?.slice(0, 60), state: object ? 'object' : !book ? 'unread' : confidence >= 0.8 ? 'sure' : 'unsure' };
}
const card = ({ shots, change, entries: _e, ...scan }: Session): Scan => ({ ...scan, photos: shots.length, undoable: scan.status === 'done' ? Boolean(change) : undefined });
/** An unread photo takes a hundred times the room of what is read from it, so it isn't kept for longer than a day. */
const forLater = ({ id, status, started, overview, error, shots }: Session): OpenScan => ({
  id, status, started, overview, error,
  shots: shots.map((s) => ({ ...shown(s), spines: undefined, exact: s.exact, seen: s.seen, photo: Date.now() - Date.parse(started) < DAY ? s.small : undefined })),
});

export class Scans {
  /** The scans of this visit, and the unfinished ones from before. */
  private readonly mine = new Map<Id, Session>();

  constructor(
    private readonly shelf: Shelf,
    private readonly instructions: string,
    private readonly save: SavePicture,
    /** Scans from before: made at home, or earlier in this preview. */
    private past: Scan[],
    private readonly kept: (past: Scan[], open: OpenScan[]) => void,
  ) {}

  list = (): Scan[] => [...[...this.mine.values()].filter((s) => s.shots.length).map(card), ...this.past.filter((s) => !this.mine.has(s.id))].sort(newestFirst);

  get(id: Id): Scan {
    const session = this.mine.get(id);
    if (session) return { ...card(session), entries: session.entries, captures: session.shots.map(shown) };
    const past = this.past.find((s) => s.id === id);
    if (!past) throw new Refusal("That scan doesn't exist");
    // Of a scan from an earlier visit the photos may not be here any more.
    return { ...past, captures: past.captures?.filter((c) => pictureData(c.image)), undoable: false };
  }

  has = (id: Id) => this.mine.has(id) || this.past.some((s) => s.id === id);

  /** The scan at this address. One that a reload took away before it had a photo begins again. */
  at(id: Id): Scan {
    if (!this.has(id)) this.begin(false, id);
    return this.get(id);
  }

  /** A new scan, or the one that isn't finished yet. */
  start(): Scan {
    const open = [...this.mine.values()].filter((s) => s.status === 'open').sort(newestFirst)[0];
    return this.get((open ?? this.begin(false)).id);
  }

  private begin(overview: boolean, id: Id = crypto.randomUUID()): Session {
    const session: Session = { id, status: overview ? 'processing' : 'open', started: new Date().toISOString(), counts: {}, shelves: [], overview, lost: 0, shots: [] };
    this.mine.set(session.id, session);
    return session;
  }

  /** What is kept for the next visit. */
  private keep() {
    const mine = [...this.mine.values()].sort(newestFirst);
    const past = [...mine.filter((s) => !isUnfinished(s)).map((s) => this.get(s.id)), ...this.past.filter((s) => !this.mine.has(s.id))];
    this.kept(past.sort(newestFirst).slice(0, 20), mine.filter((s) => isUnfinished(s) && s.shots.length).slice(0, 5).map(forLater));
  }

  /** Takes over what was kept earlier, or arrives late from the account. What is going on here goes on. */
  recall(past: Scan[], open: OpenScan[]) {
    this.past = past;
    for (const scan of open) {
      if (this.mine.get(scan.id)?.shots.length || past.some((s) => s.id === scan.id)) continue;
      const session: Session = { ...scan, counts: {}, shelves: [], lost: 0, shots: scan.shots.map((shot) => this.revive(shot)) };
      this.mine.set(scan.id, session);
      if (session.status === 'processing') void this.conclude(session);
    }
    this.next();
  }

  private revive({ photo: small, ...shot }: OpenScan['shots'][number]): Shot {
    const photo = small ? fromText(small) : undefined;
    const image = photo && !pictureData(shot.image) ? this.save(photo) : shot.image;
    if (shot.seen || shot.status === 'failed') return { ...shot, image, photo, small };
    return { ...shot, image, photo, small, ...(photo ? { status: 'queued' } : { status: 'failed', error: LOST }) };
  }

  // ------------------------------------------------------------------------------- photos

  /** A scan that can still be changed. */
  private going(id: Id): Session {
    const session = this.mine.get(id);
    if (session?.status !== 'open' && session?.status !== 'failed') throw new Refusal('That scan has been finished');
    return session;
  }

  async add(id: Id, photo: Blob, shelf?: Id): Promise<Capture> {
    return shown(await this.take(this.going(id), photo, shelf));
  }

  private async take(session: Session, photo: Blob, shelf?: Id, exact = false): Promise<Shot> {
    const image = await load(photo);
    const { width, height } = image;
    const whole: Box = [0, 0, width, height];
    const shot: Shot = {
      id: crypto.randomUUID(), status: 'queued', width, height, placed: false, exact, photo,
      image: this.save(await cut(image, whole, 1400)),
      small: await asText(await cut(image, whole, 1280, 0.5)),
      quality: Math.min(width, height) < 700 ? { verdict: 'warn', reasons: ['This photo is small, so some titles may be hard to read'] } : undefined,
    };
    image.close();
    if (shelf) this.put(shot, shelf);
    session.shots.push(shot);
    this.next();
    this.keep();
    return shot;
  }

  private put = (shot: Shot, shelf: Id) => Object.assign(shot, { shelf, unit: this.shelf.library.shelves.get(shelf)?.unit.id, placed: true });

  /** Says which shelf a photo shows. One that couldn't be read is read again. */
  place(id: Id, capture: Id, shelf?: Id): Capture {
    const shot = this.going(id).shots.find((s) => s.id === capture);
    if (!shot) throw new Refusal('That photo is gone');
    if (shelf) this.put(shot, shelf);
    if (shot.status === 'failed') this.again(shot);
    this.keep();
    return shown(shot);
  }

  drop(id: Id, capture: Id) {
    const session = this.going(id);
    session.shots.find((s) => s.id === capture)?.stop?.abort();
    session.shots = session.shots.filter((s) => s.id !== capture);
    this.next();
    this.keep();
  }

  private again(shot: Shot) {
    Object.assign(shot, shot.photo ? { status: 'queued', error: undefined } : { error: LOST });
    this.next();
  }

  /** Two at a time: enough to keep up with someone walking along the shelves. */
  private next() {
    const shots = [...this.mine.values()].flatMap((s) => s.shots);
    const free = 2 - shots.filter((s) => s.status === 'reading').length;
    for (const shot of shots.filter((s) => s.status === 'queued').slice(0, Math.max(0, free))) void this.read(shot);
  }

  private async read(shot: Shot) {
    shot.status = 'reading';
    shot.stop = new AbortController();
    try {
      const seen = await readPhoto(shot.photo!, this.instructions, this.save, shot.stop);
      if (!shot.shelf) await this.recognise(shot, seen);
      Object.assign(shot, { status: 'done', seen, found: seen.filter((s) => !s.object).length, photo: undefined, small: undefined });
    } catch (error) {
      Object.assign(shot, { status: 'failed', error: said(error) });
    }
    this.next();
    this.keep();
  }

  /** Which shelf is this? The one where most of these books stood. */
  private async recognise(shot: Shot, seen: Seen[]) {
    const votes = new Map<Id, number>();
    const breathe = breather();
    for (const { book } of seen) {
      const { library } = this.shelf;
      const copies = (book && library.book(this.shelf.known(book)?.id ?? '')?.copies) ?? [];
      const shelves = new Set(copies.flatMap((copy) => library.placeOf(copy)?.shelf ?? []));
      for (const shelf of shelves) votes.set(shelf, (votes.get(shelf) ?? 0) + 1 / shelves.size);
      await breathe();
    }
    const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
    if (!shot.shelf && first?.[1] >= 2 && first[1] >= (second?.[1] ?? 0) * 1.6) this.put(shot, first[0]);
  }

  // ------------------------------------------------------------------------------ results

  /** Compares what was read, once everything is. After that went wrong it can be tried again. */
  finish(id: Id): Scan {
    const session = this.mine.get(id);
    if (session?.status === 'open' || session?.status === 'failed') {
      if (session.status === 'failed') for (const shot of session.shots) if (shot.status === 'failed') this.again(shot);
      Object.assign(session, { status: 'processing', error: undefined });
      void this.conclude(session);
      this.keep();
    }
    return this.get(id);
  }

  private async conclude(session: Session) {
    try {
      while (session.shots.some((s) => s.status === 'queued' || s.status === 'reading')) await new Promise((next) => setTimeout(next, 300));
      const views = session.shots.flatMap(({ shelf, seen, width, height, exact }): View[] =>
        shelf && seen && this.shelf.library.shelves.has(shelf) && this.isOf(shelf, seen) ? [{ shelf, seen, width, height, exact }] : [],
      );
      session.lost = session.shots.length - views.length;
      if (!views.length) {
        const read = session.shots.filter((s) => s.status === 'done');
        if (read.length && read.every((s) => !s.found)) throw new Refusal(read.length > 1 ? 'I see no books in these photos' : 'I see no books in this photo');
        throw new Refusal(read.length ? 'I can’t tell which shelf this is' : (session.shots.find((s) => s.error)?.error ?? 'The photos couldn’t be read'));
      }
      const { before, after, report } = await this.compare(views, session.overview);
      this.shelf.set(after);
      Object.assign(session, report, { status: 'done', finished: new Date().toISOString(), change: [before, this.shelf.data] });
    } catch (error) {
      Object.assign(session, { status: 'failed', error: error instanceof Refusal ? error.message : 'Something went wrong while comparing' });
    }
    this.keep();
  }

  /** A photo without a single book is not of a shelf full of them, whatever else is in it. */
  private isOf = (shelf: Id, seen: Seen[]) => seen.some((s) => !s.object) || (seen.length > 0 && !this.shelf.library.itemsOn(shelf).some((i) => i.kind === 'book'));

  /** What the scan makes of the library, worked out next to it. When something else changes meanwhile it starts again. */
  private async compare(views: View[], overview: boolean) {
    for (;;) {
      const before = this.shelf.data;
      const draft = new Shelf(before);
      const report = await settle(draft, views, overview, this.scannedBefore);
      if (this.shelf.data === before) return { before, after: draft.data, report };
    }
  }

  /** Has this shelf been photographed from close by? */
  private scannedBefore = (shelf: Id) => this.list().some((s) => s.status === 'done' && !s.overview && s.shelves.includes(shelf));

  undo(id: Id) {
    const session = this.mine.get(id);
    if (!session?.change) throw new Refusal('This scan can’t be undone any more');
    const newer = this.list().some((s) => s.id !== id && s.status === 'done' && s.finished! > session.finished! && s.shelves.some((x) => session.shelves.includes(x)));
    if (newer) throw new Refusal('A newer scan covers the same shelves. Undo that one first.');
    takeBack(this.shelf, ...session.change);
    Object.assign(session, { status: 'undone', change: undefined });
    this.keep();
  }

  // -------------------------------------------------------------------------------- places

  /** Reads a new place from one wide photo: every shelf is straightened and read on its own. */
  async overview(unit: Unit, photo: ImageBitmap): Promise<Id> {
    const session = this.begin(true);
    try {
      for (const { id, polygon } of unit.compartments.slice(0, 12)) {
        const [x0, y0, x1, y1] = bounds(polygon);
        const [a, b] = corners([x0, y0, x1, y1]).map((p) => project(unit.photo!.fromFace, p));
        const width = Math.min(1600, Math.max(700, Math.hypot(b[0] - a[0], b[1] - a[1])));
        await this.take(session, await straighten(photo, partOf(unit.photo!.fromFace, [x0, y0, x1, y1]), width, (width * (y1 - y0)) / (x1 - x0)), id, true);
      }
    } catch {
      // The bookcase is there. The shelves that are missing now can be photographed from close by.
    }
    void this.conclude(session);
    return session.id;
  }
}

const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];

function across(n: number, count: number, what: string): string {
  if (count === 1) return '';
  if (count <= 3) return `${(count === 2 ? ['left', 'right'] : ['left', 'middle', 'right'])[n]} ${what}`;
  if (n === 0 || n === count - 1) return `far ${n ? 'right' : 'left'} ${what}`;
  return n <= count - 1 - n ? `${NTH[n + 1]} ${what} from the left` : `${NTH[count - n]} ${what} from the right`;
}

const down = (n: number, count: number) => (count === 1 ? '' : n === 0 ? 'top shelf' : n === count - 1 ? 'bottom shelf' : `${NTH[n + 1] ?? ordinal(n + 1)} shelf from the top`);

export interface NewPlace {
  name: string;
  room: string;
  rows: number[];
  boards?: number[];
  width_mm?: number;
}

/** A bookcase from its shelves, its size and, with a photo, its four corners (backend services/house.py). */
export function build(place: NewPlace, label: string, room: Id, photo?: { image: string; width: number; height: number; corners: Point[] }): Unit {
  const rows = place.rows;
  let width = place.width_mm;
  let height = 330 * rows.length;
  const pixels = photo?.corners.map(([x, y]) => [x * photo.width, y * photo.height] as Point);
  if (pixels) {
    const side = (a: number, b: number) => Math.hypot(pixels[a][0] - pixels[b][0], pixels[a][1] - pixels[b][1]);
    const aspect = (side(0, 1) + side(2, 3)) / (side(1, 2) + side(3, 0));
    if (width) height = width / aspect;
    else width = height * aspect;
  }
  width ??= 800;
  const board = 18;
  const shares = [0, ...(place.boards ?? rows.slice(1).map((_, n) => (n + 1) / rows.length)), 1];
  const middles = shares.map((s) => board / 2 + s * (height - board));
  const compartments: Compartment[] = rows.flatMap((sections, r) => {
    const [y0, y1] = [middles[r] + board / 2, middles[r + 1] - board / 2];
    const wide = (width - board * (sections + 1)) / sections;
    return Array.from({ length: sections }, (_, s) => {
      const x0 = board + s * (wide + board);
      return {
        id: crypto.randomUUID(),
        label: `${label}-${r + 1}${sections > 1 ? `-${s + 1}` : ''}`,
        name: [across(s, sections, 'section'), down(r, rows.length)].filter(Boolean).join(', '),
        polygon: [[x0, y0], [x0 + wide, y0], [x0 + wide, y1], [x0, y1]] as Point[],
      };
    });
  });
  const unit: Unit = {
    id: crypto.randomUUID(),
    room,
    label,
    name: place.name,
    kind: photo ? 'bookcase' : 'simple',
    width: Math.round(width),
    height: Math.round(height),
    depth: 280,
    outline: [[0, 0], [width, 0], [width, height], [0, height]],
    appearance: { style: 'painted-white', measured: place.width_mm ? 'tape' : '' },
    compartments,
  };
  if (photo && pixels) {
    const fromFace = fromSquare(pixels).map(([a, b, c]) => [a / width, b / height, c]) as NonNullable<Unit['photo']>['fromFace'];
    unit.photo = { image: photo.image, width: photo.width, height: photo.height, fromFace };
  }
  return unit;
}
