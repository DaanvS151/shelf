/**
 * Reading shelves in the preview, and comparing them with what stood there. The server does this
 * with more care (backend pipeline/ and services/scans.py); the outcome has the same shape, so
 * the screens can't tell the difference.
 */
import type { Capture, EntryType, Scan, ScanEntry } from '../api';
import type { Box, Compartment, Copy, Id, Item, Point, Unit } from '../data/types';
import { bounds, fromSquare, project, unlean } from '../lib/geometry';
import { ordinal } from '../lib/text';
import { claude, explain } from './claude';
import { colourOf, cut, load, partOf, straighten, views } from './image';
import { sameBook } from './match';
import { candidate, found, type Found, type Raw, type Shelf } from './shelf';

const FORMAT = `
The first picture is the whole photo. Any others are closer views of its parts, to help you read
small lettering; they show the same items again.

Answer with JSON only, one entry per item in reading order:
{"items":[{"kind":"book","text":"every word you can read","title":"","authors":[""],"series":"",
"volume":"","year":1965,"language":"en","confidence":0.0,"flat":false,"lean":0,"box":[0,0,0,0]}]}
"kind" is "book" or "object" (then "title" says what it is). "flat" is true for a book that lies
on its side. "lean" is how many degrees it leans to the right, negative to the left. "box" is
[left, top, right, bottom] in thousandths of the whole photo's width and height. Leave "title"
empty when you can't read it. Give "year" and "series" only when you are certain.`;

/** One thing on a shelf as read from a photo. */
interface Seen {
  book?: Found;
  /** What it is, when it isn't a book. */
  object?: string;
  text?: string;
  confidence: number;
  box: Box;
  flat: boolean;
  lean: number;
  image: string;
  colour?: string;
}

interface Shot extends Capture {
  photo: Blob;
  seen?: Seen[];
  /** The photo is exactly the front of the shelf, so places in it are places on the shelf. */
  exact?: boolean;
}

interface Session extends Omit<Scan, 'captures' | 'photos'> {
  shots: Shot[];
  before?: Shelf['data'];
}

type SavePicture = (picture: Blob) => string;

export class Scans {
  private readonly open = new Map<Id, Session>();
  private busy = 0;
  private readonly waiting: (() => Promise<void>)[] = [];

  constructor(
    private readonly shelf: Shelf,
    private readonly instructions: string,
    private readonly save: SavePicture,
    /** Scans from before: made at home, or earlier in this preview. */
    private past: Scan[],
    private readonly kept: (scans: Scan[]) => void,
  ) {}

  list = (): Scan[] => [...[...this.open.values()].map(this.show), ...this.past].sort((a, b) => b.started.localeCompare(a.started));

  get(id: Id): Scan {
    const session = this.open.get(id);
    if (session) return { ...this.show(session), entries: session.entries, captures: session.shots.map(({ photo: _p, seen: _s, exact: _e, ...capture }) => capture) };
    const past = this.past.find((s) => s.id === id);
    if (!past) throw new Error("That scan doesn't exist");
    return past;
  }

  private show = ({ shots, before: _b, entries: _e, ...scan }: Session): Scan => ({ ...scan, photos: shots.length });

  start(overview = false): Scan {
    const session: Session = { id: crypto.randomUUID(), status: 'open', started: new Date().toISOString(), counts: {}, shelves: [], overview, lost: 0, shots: [] };
    this.open.set(session.id, session);
    return this.get(session.id);
  }

  private session(id: Id): Session {
    const session = this.open.get(id);
    if (!session) throw new Error('That scan has been finished');
    return session;
  }

  // ------------------------------------------------------------------------------- photos

  async add(id: Id, photo: Blob, shelf?: Id, exact = false): Promise<Capture> {
    const session = this.session(id);
    const image = await load(photo);
    const shot: Shot = {
      id: crypto.randomUUID(),
      status: 'queued',
      image: this.save(await cut(image, [0, 0, image.width, image.height], 1400)),
      width: image.width,
      height: image.height,
      shelf,
      unit: shelf && this.shelf.library.shelves.get(shelf)?.unit.id,
      placed: Boolean(shelf),
      photo,
      exact,
    };
    if (Math.min(image.width, image.height) < 700) shot.quality = { verdict: 'warn', reasons: ['This photo is small, so some titles may be hard to read'] };
    image.close();
    session.shots.push(shot);
    this.queue(() => this.read(shot));
    return this.get(id).captures!.at(-1)!;
  }

  place(id: Id, capture: Id, shelf: Id): Capture {
    const shot = this.session(id).shots.find((s) => s.id === capture);
    if (!shot) throw new Error('That photo is gone');
    Object.assign(shot, { shelf, unit: this.shelf.library.shelves.get(shelf)?.unit.id, placed: true });
    return shot;
  }

  drop(id: Id, capture: Id) {
    const session = this.session(id);
    session.shots = session.shots.filter((s) => s.id !== capture);
  }

  /** Two at a time: enough to keep up with someone walking along the shelves. */
  private queue(work: () => Promise<void>) {
    this.waiting.push(work);
    const next = async () => {
      if (this.busy >= 2) return;
      const job = this.waiting.shift();
      if (!job) return;
      this.busy++;
      await job();
      this.busy--;
      void next();
    };
    void next();
  }

  private async read(shot: Shot) {
    shot.status = 'reading';
    try {
      const image = await load(shot.photo);
      const sample = await claude();
      const most = (await sample.limits()).images?.maxCount ?? 1;
      const { items } = await sample.json<{ items?: Raw[] }>(`${this.instructions}\n${FORMAT}`, { images: await views(image, Math.min(4, most)), modelTier: 'default', cache: false });
      const seen: Seen[] = [];
      for (const raw of items ?? []) {
        const box = (raw.box as number[] | undefined)?.map((v) => Math.min(1000, Math.max(0, Number(v))));
        if (box?.length !== 4 || !(box[2] - box[0] > 2) || !(box[3] - box[1] > 2)) continue;
        const flat = Boolean(raw.flat);
        const lean = flat ? 0 : Math.max(-45, Math.min(45, Number(raw.lean) || 0));
        const picture = await this.spine(image, box as Box, lean);
        const object = raw.kind === 'object';
        const title = typeof raw.title === 'string' ? raw.title.trim() : '';
        seen.push({
          book: !object && title ? found({ ...raw, series: raw.series || undefined, volume: raw.volume || undefined }) : undefined,
          object: object ? title || 'object' : undefined,
          text: typeof raw.text === 'string' ? raw.text.slice(0, 300) : undefined,
          confidence: Math.min(1, Math.max(0, Number(raw.confidence) || 0)),
          box: box as Box,
          flat,
          lean,
          image: this.save(picture),
          colour: await colourOf(picture),
        });
      }
      image.close();
      shot.seen = seen;
      shot.found = seen.filter((s) => !s.object).length;
      if (!shot.shelf) {
        const shelf = this.recognise(seen);
        if (shelf) Object.assign(shot, { shelf, unit: this.shelf.library.shelves.get(shelf)?.unit.id, placed: true });
      }
      shot.status = 'done';
    } catch (error) {
      Object.assign(shot, { status: 'failed', error: explain(error).message.replace(/\.$/, '') });
    }
  }

  private spine(image: ImageBitmap, [x0, y0, x1, y1]: Box, lean: number): Promise<Blob> {
    const [kx, ky] = [image.width / 1000, image.height / 1000];
    const px: Box = [x0 * kx, y0 * ky, x1 * kx, y1 * ky];
    if (Math.abs(lean) < 5) return cut(image, px, 900);
    const [w, h] = unlean(px, lean);
    const a = (lean * Math.PI) / 180;
    const [cx, cy] = [(px[0] + px[2]) / 2, (px[1] + px[3]) / 2];
    const corner = ([u, v]: Point): Point => [cx + (u - 0.5) * w * Math.cos(a) - (v - 0.5) * h * Math.sin(a), cy + (u - 0.5) * w * Math.sin(a) + (v - 0.5) * h * Math.cos(a)];
    const k = Math.min(1, 900 / h);
    return straighten(image, corner, w * k, h * k);
  }

  /** Which shelf is this? The one where most of these books stood. */
  private recognise(seen: Seen[]): Id | undefined {
    const votes = new Map<Id, number>();
    for (const { book } of seen) {
      if (!book) continue;
      const shelves = new Set(this.copiesLike(book).flatMap(({ copy }) => this.shelf.library.placeOf(copy)?.shelf ?? []));
      for (const shelf of shelves) votes.set(shelf, (votes.get(shelf) ?? 0) + 1 / shelves.size);
    }
    const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
    return first && first[1] >= 2 && first[1] >= (second?.[1] ?? 0) * 1.6 ? first[0] : undefined;
  }

  private copiesLike(book: Found): { copy: Copy; score: number }[] {
    const { library } = this.shelf;
    return library.data.copies.flatMap((copy) => {
      const known = library.book(copy.work)!;
      const score = sameBook(book, known.work.title, known.authors.map((a) => a.name), known.work.subtitle);
      return score >= 0.82 ? [{ copy, score }] : [];
    });
  }

  // ------------------------------------------------------------------------------ results

  finish(id: Id): Scan {
    const session = this.session(id);
    session.status = 'processing';
    void this.conclude(session);
    return this.get(id);
  }

  private async conclude(session: Session) {
    while (session.shots.some((s) => s.status === 'queued' || s.status === 'reading')) await new Promise((next) => setTimeout(next, 300));
    const usable = session.shots.filter((s) => s.status === 'done' && s.shelf && s.seen);
    session.lost = session.shots.length - usable.length;
    if (!usable.length) {
      session.status = 'failed';
      return;
    }
    session.before = this.shelf.data;
    const shelves = [...new Set(usable.map((s) => s.shelf!))];
    const seenElsewhere = new Set<Id>();
    const entries: ScanEntry[] = [];
    for (const shelf of shelves) entries.push(...this.compare(shelf, usable.filter((s) => s.shelf === shelf), seenElsewhere, session));
    // A book that has turned up on another shelf in the same scan has moved; it isn't lost.
    session.entries = entries.filter((e) => e.type !== 'not_seen' || !entries.some((o) => o !== e && o.copy === e.copy));
    const counts: Partial<Record<EntryType | 'unchanged', number>> = { ...session.counts };
    for (const e of session.entries) counts[e.type] = (counts[e.type] ?? 0) + 1;
    Object.assign(session, { counts, shelves, status: 'done', finished: new Date().toISOString() });
    this.kept([this.get(session.id), ...this.past].slice(0, 20));
  }

  private compare(shelfId: Id, shots: Shot[], taken: Set<Id>, session: Session): ScanEntry[] {
    const entries: ScanEntry[] = [];
    const old = this.shelf.library.itemsOn(shelfId);
    const mine = new Map(old.flatMap((i) => (i.copy ? [[i.copy, i] as const] : [])));
    const fresh: Item[] = [];
    const reached: number[] = [];
    let unchanged = 0;
    for (const shot of shots) {
      // First who is who, then where: books we know also tell how large everything in the photo is.
      const known = new Map<Seen, Copy>();
      for (const seen of shot.seen!) {
        if (!seen.book) continue;
        const [best] = this.copiesLike(seen.book)
          .filter(({ copy, score }) => !taken.has(copy.id) && (mine.has(copy.id) || score >= 0.86))
          .sort((a, b) => Number(mine.has(b.copy.id)) - Number(mine.has(a.copy.id)) || b.score - a.score);
        if (!best) continue;
        known.set(seen, best.copy);
        taken.add(best.copy.id);
      }
      const place = this.ruler(shelfId, shot, new Map([...known].flatMap(([seen, copy]) => (mine.get(copy.id)?.box ? [[seen, mine.get(copy.id)!.box!] as const] : []))));
      for (const seen of shot.seen!) {
        const item: Item = {
          id: crypto.randomUUID(),
          kind: seen.object ? 'prop' : 'book',
          shelf: shelfId,
          box: place(seen),
          image: seen.image,
          colour: seen.colour,
          flat: seen.flat || undefined,
          lean: seen.lean || undefined,
          far: session.overview || undefined,
          where: this.shelf.whereOf(shelfId),
        };
        const copy = known.get(seen);
        if (copy) {
          const before = this.shelf.library.placeOf(copy);
          reached.push(old.findIndex((i) => i.copy === copy.id));
          Object.assign(item, { id: before?.shelf === shelfId ? before.id : item.id, copy: copy.id });
          if (before?.shelf === shelfId) unchanged++;
          else entries.push({ type: before ? 'moved_in' : 'found', compartment: shelfId, copy: copy.id, title: this.titleOf(copy), from: before?.shelf });
          this.shelf.set({
            items: this.shelf.data.items.filter((i) => i.copy !== copy.id),
            copies: this.shelf.data.copies.map((c) => (c.id === copy.id ? { ...c, status: c.status === 'missing' || c.status === 'out' ? 'on_shelf' : c.status, spine: seen.image } : c)),
          });
        } else if (seen.book && seen.confidence >= 0.8) {
          const had = this.shelf.known(seen.book);
          const work = this.shelf.save(seen.book);
          item.copy = this.shelf.addCopy(work, { language: seen.book.language, spine: seen.image });
          taken.add(item.copy);
          entries.push({ type: 'new', compartment: shelfId, copy: item.copy, title: this.shelf.library.works.get(work)?.title, again: Boolean(had && this.shelf.library.book(had.id)!.copies.length > 1) || undefined });
        } else if (seen.book) {
          Object.assign(item, { label: seen.book.title, question: { candidate: candidate(seen.book), confidence: seen.confidence, why: seen.text ? `The spine reads "${seen.text}"` : undefined } });
          entries.push({ type: 'to_review', compartment: shelfId, placement: item.id, title: seen.book.title });
        } else if (!seen.object) {
          entries.push({ type: 'needs_photo', compartment: shelfId, placement: item.id });
        } else item.label = seen.object;
        fresh.push(item);
      }
    }
    // What stood here and wasn't seen. Beyond the edges of the photo nothing is concluded.
    const whole = shots.some((s) => s.exact) || fresh.length >= old.length * 0.6;
    const [from, to] = [Math.min(...reached.filter((n) => n >= 0)), Math.max(...reached)];
    const stay: Item[] = [];
    old.forEach((item, n) => {
      if (fresh.some((f) => f.id === item.id || (item.copy && f.copy === item.copy))) return;
      if (!whole && !(n > from && n < to)) return stay.push(item);
      if (item.copy) {
        const copy = this.shelf.library.copies.get(item.copy);
        if (!copy || taken.has(copy.id)) return;
        entries.push({ type: 'not_seen', compartment: shelfId, copy: copy.id, title: this.titleOf(copy) });
        this.shelf.set({ copies: this.shelf.data.copies.map((c) => (c.id === copy.id && c.status === 'on_shelf' ? { ...c, status: 'missing' } : c)) });
      }
    });
    session.counts.unchanged = (session.counts.unchanged ?? 0) + unchanged;
    this.put(shelfId, [...stay, ...fresh]);
    return entries;
  }

  private titleOf = (copy: Copy) => this.shelf.library.works.get(copy.work)?.title;

  /** Everything on a shelf, in order, each with its spot in words. */
  private put(shelfId: Id, items: Item[]) {
    const middle = (i: Item) => (i.box ? (i.box[0] + i.box[2]) / 2 : 0);
    const stacked = (a: Item, b: Item) => a.flat && b.flat && a.box && b.box && Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]) > 0.4 * Math.min(a.box[2] - a.box[0], b.box[2] - b.box[0]);
    const groups: Item[][] = [];
    for (const item of [...items].sort((a, b) => middle(a) - middle(b))) {
      const group = groups.find((g) => stacked(g[0], item)) ?? (item.flat ? undefined : groups.at(-1)?.[0].flat ? undefined : groups.at(-1));
      if (group) group.push(item);
      else groups.push([item]);
    }
    for (const group of groups) if (group[0].flat) group.sort((a, b) => a.box![1] - b.box![1]);
    const all = groups.flat();
    const spots = new Map(groups.flatMap((g) => spotsIn(g, groups)));
    const ordered = all.map((item, order) => ({ ...item, order, where: this.shelf.whereOf(shelfId, spots.get(item.id) ?? '') }));
    const ids = new Set(ordered.map((i) => i.id));
    this.shelf.set({ items: [...this.shelf.data.items.filter((i) => i.shelf !== shelfId && !ids.has(i.id)), ...ordered] });
  }

  /** From a place in the photo to millimetres on the front of the bookcase. */
  private ruler(shelfId: Id, shot: Shot, known: Map<Seen, Box>): (seen: Seen) => Box {
    const [x0, y0, x1, y1] = this.shelf.floorOf(shelfId);
    const [kx, ky] = [shot.width / 1000, shot.height / 1000];
    if (shot.exact) {
      return ({ box }) => [x0 + (box[0] / 1000) * (x1 - x0), y0 + (box[1] / 1000) * (y1 - y0), x0 + (box[2] / 1000) * (x1 - x0), y0 + (box[3] / 1000) * (y1 - y0)];
    }
    const all = shot.seen!;
    const left = Math.min(...all.map((s) => s.box[0])) * kx;
    const floor = Math.max(...all.map((s) => s.box[3])) * ky;
    const tallest = Math.max(...all.map((s) => (s.box[3] - s.box[1]) * ky));
    let scale = Math.min((x1 - x0) / shot.width, (0.96 * (y1 - y0)) / tallest);
    let shift = x0 + 8 - left * scale;
    const pairs = [...known].map(([seen, box]) => [((seen.box[0] + seen.box[2]) / 2) * kx, (box[0] + box[2]) / 2] as const);
    if (pairs.length >= 3) {
      const [mx, my] = [0, 1].map((n) => pairs.reduce((sum, p) => sum + p[n], 0) / pairs.length);
      const spread = pairs.reduce((sum, [x]) => sum + (x - mx) ** 2, 0);
      const slope = pairs.reduce((sum, [x, y]) => sum + (x - mx) * (y - my), 0) / spread;
      if (slope > scale * 0.6 && slope < scale * 1.7) [scale, shift] = [slope, my - slope * mx];
    }
    return ({ box }) => {
      const at = (x: number) => Math.min(x1, Math.max(x0, shift + x * kx * scale));
      const up = (y: number) => Math.max(y0, y1 - (floor - y * ky) * scale);
      const foot = up(box[3]);
      return [at(box[0]), up(box[1]), at(box[2]), y1 - foot < 12 ? y1 : foot];
    };
  }

  undo(id: Id) {
    const session = this.open.get(id);
    if (!session?.before) throw new Error('This scan can’t be undone any more in the preview');
    this.shelf.set({ ...session.before });
    Object.assign(session, { status: 'undone', before: undefined });
    this.kept([this.get(id), ...this.past].slice(0, 20));
  }

  // -------------------------------------------------------------------------------- places

  /** Reads a new place from one wide photo: every shelf is straightened and read on its own. */
  async overview(unit: Unit, photo: ImageBitmap): Promise<Id> {
    const scan = this.start(true);
    const session = this.session(scan.id);
    session.status = 'processing';
    const fronts = await Promise.all(
      unit.compartments.slice(0, 12).map(async (shelf) => {
        const [x0, y0, x1, y1] = bounds(shelf.polygon);
        const quad = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => project(unit.photo!.fromFace, p as Point));
        const width = Math.min(1600, Math.max(700, Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1])));
        return [shelf.id, await straighten(photo, partOf(unit.photo!.fromFace, [x0, y0, x1, y1]), width, (width * (y1 - y0)) / (x1 - x0))] as const;
      }),
    );
    for (const [shelf, front] of fronts) await this.add(scan.id, front, shelf, true);
    void this.conclude(session);
    return scan.id;
  }
}

/** "3rd from the left of the row on the right", "on top of the stack" */
function spotsIn(group: Item[], groups: Item[][]): [Id, string][] {
  const flat = Boolean(group[0].flat);
  const alike = groups.filter((g) => Boolean(g[0].flat) === flat);
  const n = alike.indexOf(group);
  const side = alike.length === 1 ? '' : alike.length <= 3 ? [' on the left', alike.length === 2 ? ' on the right' : ' in the middle', ' on the right'][n] : `, ${ordinal(n + 1)} from the left`;
  const what = flat ? ` the stack${side}` : groups.length > 1 ? ` of the row${side}` : '';
  return group.map((item, i) => {
    const last = group.length - 1 - i;
    if (flat && group.length === 1) return [item.id, side ? `lying flat${side}` : 'lying flat'];
    if (flat) return [item.id, i === 0 ? `on top of${what}` : last === 0 ? `at the bottom of${what}` : `${ordinal(i + 1)} from the top of${what}`];
    if (group.length === 1) return [item.id, ''];
    const spot = i === 0 ? 'far left' : last === 0 ? 'far right' : i <= last ? `${ordinal(i + 1)} from the left` : `${ordinal(last + 1)} from the right`;
    return [item.id, spot + what];
  });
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
