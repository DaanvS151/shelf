/**
 * Scanning shelves in the preview: the photos of a scan are read two at a time, compared with what
 * stood there (settle.ts), and an unfinished scan is kept so it can go on after a reload. The server
 * does this with more care (backend services/scans.py); the outcome has the same shape, so the
 * screens can't tell the difference.
 */
import type { Capture, Outline, Scan, Verdict } from '../api';
import type { Box, Compartment, Id, Point, Unit } from '../data/types';
import { broke } from '../lib/diary';
import { bounds, corners, fromSquare, project } from '../lib/geometry';
import { asNow } from '../lib/report';
import { ordinal } from '../lib/text';
import { find, peek, photoOf, setAside, undoOf } from './aside';
import { asText, breather, cut, fromText, load, partOf, straighten } from './image';
import { check } from '../lib/have';
import { full, namesIn, pictureData } from './packs';
import { HELD, readPhoto, type Read, type SavePicture, type Seen } from './reading';
import { settle, takeBack, touched, type View } from './settle';
import { Refusal, Shelf, type Found } from './shelf';
import { area, common, inPixels, outlineOf, pixels, sidesOf } from './slant';

/**
 * An unfinished scan as it is kept. As long as a photo hasn't been read it is set aside, small and as
 * text (aside.ts). An earlier version of this preview had it right here, as `photo`.
 */
export interface OpenScan extends Pick<Session, 'id' | 'status' | 'started' | 'overview' | 'error'> {
  shots: (Capture & Pick<Shot, 'exact' | 'seen' | 'said' | 'asHand' | 'sum'> & { aside?: boolean; photo?: string })[];
}

/** A finished scan as it is kept. */
export interface PastScan extends Scan {
  /** What it changed has been set aside, so it can be undone. These are the pictures that takes. */
  undo?: string[];
}

interface Shot extends Capture {
  /** As long as it hasn't been read. */
  photo?: Blob;
  /** What tells it from another photo. */
  sum?: string;
  /** The same photo has been set aside, for after a reload. */
  aside?: boolean;
  /** The photo is exactly the front of the shelf. */
  exact?: boolean;
  /** What somebody said it shows. */
  said?: 'hand' | 'shelf';
  /** It was read for the book in somebody's hand only: what stands behind that was left out. */
  asHand?: boolean;
  /** Its shelf was compared with it, so it belongs to its scan for good. */
  used?: boolean;
  seen?: Seen[];
  /** What has been read while it is still being read. */
  sofar?: Read[];
  /** Breaks off the reading, and tells it from an earlier one. */
  stop?: AbortController;
}

interface Session extends Omit<Scan, 'captures' | 'photos' | 'undoable'> {
  shots: Shot[];
  /** Photos that are on their way in, by what tells them apart. */
  coming?: Map<string, Promise<Shot>>;
  undo?: string[];
}

const DAY = 24 * 3600 * 1000;
const UNDO = 5; // only the latest scans can be undone
/** Somebody can hold no more books than this. */
const IN_HAND = 3;
/** With this many titles on a photo of a shelf we know, it is a photo of that shelf. */
const MANY = 8;
const LOST = 'This photo is lost. Take it again';
const STOPPED = 'You stopped before it was read';
/** So many scans that were thrown away are remembered, for another phone that still has them open. */
const THROWN = 5;

const newestFirst = (a: { started: string }, b: { started: string }) => b.started.localeCompare(a.started);
/** Thrown away: there is nothing to show of it, but it doesn't begin again either. */
const isThrown = ({ status }: Pick<Scan, 'status'>, photos: number) => status === 'undone' && !photos;
const isUnfinished = ({ status }: Session) => status === 'open' || status === 'processing' || status === 'failed';
const said = (error: unknown) => (error as Error).message.replace(/\.$/, '');

const books = (read: Read[]) => read.filter((s) => !s.object).length;

const shown = ({ photo: _p, aside: _s, exact: _e, sum: _m, said: _d, asHand: _h, used: _u, seen, sofar, stop: _t, ...capture }: Shot): Capture => {
  const read = seen ?? sofar;
  return { ...capture, spines: read?.map((s) => outline(s, capture)), found: capture.found ?? (read && books(read)) };
};

type Size = Pick<Capture, 'width' | 'height'>;
/** As wide and as high as it is itself, also when it slants. */
const sides = (read: Read, size: Size) => sidesOf(inPixels(read, size));

/** How far two things overlap in the photo, from side to side (0) or from top to bottom (1). */
const overlap = (a: Box, b: Box, n: 0 | 1 = 0) => Math.min(a[n + 2], b[n + 2]) - Math.max(a[n], b[n]);

/**
 * Is `b` partly behind `a`? What is seen as a whole isn't: that is a volume in its box. Nor is what
 * only touches it, for an outline is never quite right: half of its thickness has to be behind it.
 */
function isBehind(b: Read, a: Read, size: Size): boolean {
  const [back, front] = [b, a].map((read) => inPixels(read, size));
  const part = common(back, front);
  const hidden = area(part) / area(outlineOf(back));
  const [w, h] = sidesOf(back);
  // Straight across it, however it slants.
  const turn = ((back.lean ?? 0) * Math.PI) / 180 + (w <= h ? 0 : Math.PI / 2);
  const across = part.map(([x, y]) => x * Math.cos(turn) + y * Math.sin(turn));
  return hidden >= 0.2 && hidden < 0.9 && Math.max(...across) - Math.min(...across) >= 0.5 * Math.min(w, h);
}

/** What stands or lies on the same board as this: its foot is at the same height, or it is in a pile with something of which that is so. This may stand on a pile itself. */
function besides({ box }: Seen, others: Seen[]): Seen[] {
  const [, top, , foot] = box;
  const near = 0.15 * (foot - top); // no photo is quite level
  const standing = others.filter((s) => Math.abs(s.box[3] - foot) <= near);
  const lying = others.filter((s) => s.flat && !standing.includes(s) && standing.some((o) => o.box[1] > s.box[1] && overlap(o.box, s.box) > 0));
  const under = others.filter((s) => s.flat && !standing.includes(s) && s.box[1] >= foot - near && overlap(s.box, box) > 0);
  return [...standing, ...lying, ...(under.some((s) => s.box[1] <= foot + near) ? under : [])];
}

/**
 * The books that are seen by their covers, much larger than whatever else there is. On a photo of a
 * shelf that is a single one, and larger than the ornaments too.
 */
function coversOn(seen: Seen[], size: Size, onShelf = false): Seen[] {
  const all = onShelf ? seen : seen.filter((s) => !s.object);
  const areas = new Map(all.map((s) => { const [w, h] = sides(s, size); return [s, w * h]; }));
  const largest = Math.max(...areas.values());
  const large = all.filter((s) => areas.get(s)! > largest / (onShelf ? 4 : 3));
  const isCover = (s: Seen) => { const [w, h] = sides(s, size); return !s.object && Math.min(w, h) >= 0.5 * Math.max(w, h); };
  if (largest < 0.04 * size.width * size.height || !large.every(isCover) || (onShelf && large.length > 1)) return [];
  return large;
}

/**
 * The books that somebody holds up or has put down for the photo. This is the rule, here and on the
 * server (backend services/in_hand.py):
 *
 * A photo is of a book in the hand when a person or the reader says so. Otherwise a book is in the
 * hand only when it stands out in size, a cover among spines, and doesn't stand among the others:
 * - it covers a good part of another book, or
 * - it fills a good part of the photo (15%), with fewer than four titles in its own row, or
 * - nothing at all stands in its row or lies under it: it hangs in the air.
 * With many titles on a photo of a shelf that was chosen or recognised it is a shelf all the same. A
 * cover that faces the room, an atlas and a boxed set stand on a shelf like any other book. A shelf
 * that is taken for a book is lost without a word; a book taken for a shelf can be put right.
 *
 * `known`: we know the shelf. `onShelf`: the photo was taken to be of that shelf before it was read.
 */
export function inFront(seen: Seen[], size: Size, known = false, onShelf = known): Seen[] {
  const held = seen.filter((s) => s.held && !s.object);
  if (held.length) return held;
  const large = coversOn(seen, size, onShelf);
  const others = seen.filter((s) => !large.includes(s));
  const titles = (among: Seen[]) => among.filter((s) => s.book).length;
  if (known && titles(others) >= MANY) return [];
  const isLoose = (s: Seen) => {
    const row = besides(s, others);
    const covers = others.some((o) => !o.object && isBehind(o, s, size));
    const [w, h] = sides(s, size);
    return covers || !row.length || (w * h >= 0.15 * size.width * size.height && titles(row) <= IN_HAND);
  };
  return large.every(isLoose) ? large : [];
}

/** Where something is in the photo, for the screen that shows what was read. */
function outline(read: Read, size: Size): Outline {
  const { corners, book, object, confidence, text } = read;
  const quad = (corners ? pixels(corners, size) : outlineOf(inPixels(read, size))).map(([x, y]): Point => [x / size.width, y / size.height]);
  return { quad, title: book?.title ?? object ?? text?.slice(0, 60), state: object ? 'object' : !book ? 'unread' : confidence >= 0.8 ? 'sure' : 'unsure' };
}
const card = ({ shots, undo, entries: _e, coming: _c, ...scan }: Session): Scan => ({ ...scan, photos: shots.length, undoable: scan.status === 'done' ? Boolean(undo) : undefined });
const told = ({ undo: _, ...scan }: PastScan): Scan => scan;
/** An unread photo takes a hundred times the room of what is read from it, so it isn't kept for longer than a day. */
const forLater = ({ id, status, started, overview, error, shots }: Session): OpenScan => ({
  id, status, started, overview, error,
  shots: shots.map((s) => ({ ...shown({ ...s, sofar: undefined }), spines: undefined, exact: s.exact, said: s.said, asHand: s.asHand, sum: s.sum, seen: s.seen, aside: (s.aside && Date.now() - Date.parse(started) < DAY) || undefined })),
});

/** Other pages with the same scans: another phone, or another tab. */
export interface Others {
  /** May this page finish this scan? Afterwards it knows what the others did. */
  turn: (scan: Id) => Promise<boolean>;
  /** What a scan changed, wherever that was set aside. */
  undoing: (scan: Id) => Promise<string | undefined>;
}
const ALONE: Others = { turn: async () => true, undoing: async (scan) => find(undoOf(scan), async () => undefined) };

export class Scans {
  /** The scans of this visit, and the unfinished ones from before. */
  private readonly mine = new Map<Id, Session>();

  constructor(
    private readonly shelf: Shelf,
    private readonly instructions: string,
    private readonly save: SavePicture,
    /** Scans from before: made at home, or earlier in this preview. */
    private past: PastScan[],
    private readonly kept: (past: PastScan[], open: OpenScan[]) => void,
    private readonly others: Others = ALONE,
  ) {}

  list = (): Scan[] => [...[...this.mine.values()].filter((s) => s.shots.length).map((s) => ({ ...card(s), counts: this.countsOf(s) })), ...this.past.filter((s) => s.photos && !this.mine.has(s.id)).map((s) => ({ ...told(s), counts: this.countsOf(s) }))].sort(newestFirst);
  /** With the answers that were given since. */
  private countsOf = (scan: Pick<Scan, 'status' | 'counts' | 'entries'>) => (scan.status === 'done' ? asNow(scan, this.shelf.library).counts : scan.counts);

  get(id: Id): Scan {
    const session = this.mine.get(id);
    if (session) return { ...card(session), undoable: session.status === 'done' ? Boolean(session.undo) && this.stand(session) : undefined, entries: session.entries, captures: session.shots.map((shot) => ({ ...shown(shot), loose: this.loose(shot), left: (session.status === 'done' && this.isLeft(shot)) || undefined })) };
    const past = this.past.find((s) => s.id === id);
    if (!past) throw new Refusal("That scan doesn't exist");
    // Of a scan from an earlier visit the photos may not be here any more.
    const captures = past.captures?.filter((c) => pictureData(c.image)).map((c) => (c.loose ? { ...c, loose: past.overview ? undefined : c.loose.map(this.checked) } : c));
    return { ...told(past), captures, undoable: past.status === 'done' && Boolean(past.undo) && this.stand(past) };
  }

  /** The shelves of this scan are all still there. */
  private stand = ({ shelves }: Pick<Scan, 'shelves'>) => shelves.every((id) => this.shelf.library.shelves.has(id));

  /**
   * The books on a photo that somebody holds or has put down, and whether we have them: whatever
   * stands behind them, and wherever the scan began. None at all when somebody says that it is one,
   * and its title can't be read. The first look at a new place shows shelves and nothing else.
   */
  private loose(shot: Shot): Verdict[] | undefined {
    const { status, placed, said, exact, seen = [] } = shot;
    if (status !== 'done' || said === 'shelf' || exact) return undefined;
    const held = seen.filter((s) => s.held && !s.object);
    // Of what a person says is one, only which it is has to be found out.
    const front = said ? (held.length ? held : coversOn(seen, shot)) : inFront(seen, shot, placed);
    const known = (from: Seen[]) => from.flatMap(({ book, confidence, box, colour }) => (book ? [{ ...this.verdict(book, confidence, box), colour }] : []));
    // Without covers: spines, but no more of them than somebody can hold.
    const few = !front.length && (said || !placed) && books(seen) <= IN_HAND;
    const answer = known(few ? seen : front);
    return answer.length || said ? answer : undefined;
  }

  private verdict = (book: Found, confidence: number, [x0, y0, x1, y1]: Box) => check(book, this.shelf.library, { confidence, box: { x0, y0, x1, y1 } });
  /** What we have may have changed since. */
  private checked = (v: Verdict): Verdict => (v.book && v.box ? { ...this.verdict(v.book as unknown as Found, v.confidence, v.box), colour: v.colour } : v);

  /** Nothing came of it: it wasn't read, or it isn't known what it shows. Somebody can still say so. */
  private isLeft = (shot: Shot) => !shot.used && !this.loose(shot)?.length;

  has = (id: Id) => this.mine.has(id) || this.past.some((s) => s.id === id);

  /** The scan at this address. One that a reload took away before it had a photo begins again. */
  at(id: Id): Scan {
    if (!this.has(id)) this.begin(false, id);
    return this.get(id);
  }

  /** A new scan, or the one that isn't finished yet. */
  start(): Scan {
    return this.get(this.open().id);
  }
  private open = () => [...this.mine.values()].filter((s) => s.status === 'open').sort(newestFirst)[0] ?? this.begin(false);

  private begin(overview: boolean, id: Id = crypto.randomUUID()): Session {
    const session: Session = { id, status: overview ? 'processing' : 'open', started: new Date().toISOString(), counts: {}, shelves: [], overview, lost: 0, shots: [] };
    this.mine.set(session.id, session);
    return session;
  }

  /** What is kept for the next visit. */
  private keep() {
    const mine = [...this.mine.values()].sort(newestFirst);
    const late = [...mine, ...this.past].filter((s) => s.undo).sort(newestFirst).slice(UNDO);
    for (const session of mine) if (late.includes(session)) session.undo = undefined;
    this.past = this.past.map((s) => (late.includes(s) ? { ...s, undo: undefined } : s));
    const all = [...mine.filter((s) => !isUnfinished(s) && (s.shots.length || isThrown(s, 0))).map((s): PastScan => ({ ...this.get(s.id), undo: s.undo })), ...this.past.filter((s) => (s.photos || isThrown(s, 0)) && !this.mine.has(s.id))].sort(newestFirst);
    const [thrown, past] = [true, false].map((is) => all.filter((s) => isThrown(s, s.photos) === is));
    this.kept([...past.slice(0, 20), ...thrown.slice(0, THROWN)], mine.filter((s) => isUnfinished(s) && s.shots.length).slice(0, 5).map(forLater));
  }

  /** Takes over what was kept earlier, or arrives late from the account. What is going on here goes on. */
  recall(past: PastScan[], open: OpenScan[]) {
    this.past = past;
    for (const { id, status } of past) {
      const mine = this.mine.get(id);
      if (!mine || mine.status === status) continue;
      for (const shot of mine.shots) shot.stop?.abort(); // it was finished on another phone, or undone there
      this.mine.delete(id);
    }
    for (const scan of open) {
      if (this.mine.get(scan.id)?.shots.length || past.some((s) => s.id === scan.id)) continue;
      const session: Session = { ...scan, counts: {}, shelves: [], lost: 0, shots: scan.shots.map((shot) => this.revive(shot)) };
      this.mine.set(scan.id, session);
      if (session.status === 'processing') void this.conclude(session);
    }
    this.next();
  }

  private revive({ photo: old, aside: _a, ...shot }: OpenScan['shots'][number]): Shot {
    const small = old ?? peek(photoOf(shot.id));
    if (old) setAside(photoOf(shot.id), old);
    const aside = Boolean(small);
    shot.waiting = undefined;
    const photo = small ? fromText(small) : pictureData(shot.image);
    const image = photo && !pictureData(shot.image) ? this.save(photo) : shot.image;
    if (shot.seen || (shot.status === 'failed' && shot.error !== LOST)) return { ...shot, image, photo, aside };
    return { ...shot, image, photo, aside, ...(photo ? { status: 'queued' } : { status: 'failed', error: LOST }) };
  }

  // ------------------------------------------------------------------------------- photos

  /** A scan that can still be changed. */
  private going(id: Id): Session {
    const session = this.mine.get(id);
    if (!session || !this.isGoing(session)) throw new Refusal('That scan has been finished');
    return session;
  }
  private isGoing = ({ status }: Session) => status === 'open' || status === 'failed';

  async add(id: Id, photo: Blob, shelf?: Id): Promise<Capture> {
    const session = this.going(id);
    // The same photo again is the same photo, now perhaps with its shelf, or with another one.
    const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await photo.arrayBuffer()))].slice(0, 12).join();
    const same = session.shots.find((s) => s.sum === sum) ?? (await session.coming?.get(sum));
    if (same) return shelf && shelf !== same.shelf ? this.place(id, same.id, shelf) : shown(same);
    session.coming ??= new Map();
    const taking = this.take(session, photo, shelf, sum).finally(() => session.coming!.delete(sum));
    session.coming.set(sum, taking);
    return shown(await taking);
  }

  private async take(session: Session, photo: Blob, shelf?: Id, sum?: string): Promise<Shot> {
    const shot = await this.shotOf(photo, shelf, false, sum);
    this.going(session.id); // it may have been stopped meanwhile
    this.addTo(session, shot);
    return shot;
  }

  private addTo(session: Session, ...shots: Shot[]) {
    session.shots.push(...shots);
    this.next();
    this.keep();
  }

  private async shotOf(photo: Blob, shelf?: Id, exact = false, sum?: string): Promise<Shot> {
    const image = await load(photo);
    const { width, height } = image;
    const whole: Box = [0, 0, width, height];
    const shot: Shot = {
      id: crypto.randomUUID(), status: 'queued', width, height, placed: false, exact, sum, photo,
      image: this.save(await cut(image, whole, 1400)),
      aside: true,
      quality: Math.min(width, height) < 700 ? { verdict: 'warn', reasons: ['This photo is small, so some titles may be hard to read'] } : undefined,
    };
    const small = await asText(await cut(image, whole, 1280, 0.5));
    image.close();
    if (shelf) this.put(shot, shelf);
    setAside(photoOf(shot.id), small);
    return shot;
  }

  private put = (shot: Shot, shelf: Id) => Object.assign(shot, { shelf, unit: this.shelf.library.shelves.get(shelf)?.unit.id, placed: true });

  /**
   * Says what a photo shows: this shelf, or a book in somebody's hand. One that couldn't be read is
   * read again, and so is one that was read for something else. A photo that nothing came of leaves
   * its scan for that, when the scan is over, and goes to the one that is open. The answer says in
   * which it is now.
   */
  place(id: Id, capture: Id, shelf?: Id, hand = false): Capture {
    const session = this.mine.get(id);
    const here = session && this.isGoing(session) ? session : this.moveOn(id, capture);
    const shot = here.shots.find((s) => s.id === capture);
    if (!shot) throw new Refusal('That photo is gone');
    if (shelf) Object.assign(this.put(shot, shelf), { said: 'shelf', elsewhere: undefined });
    else if (hand) Object.assign(shot, { said: 'hand', elsewhere: undefined });
    const { status, seen, asHand } = shot;
    const other = shelf ? asHand : hand && !asHand && (status === 'reading' || !this.loose(shot)?.length);
    if (status === 'failed' || (status === 'done' && !seen) || (status !== 'queued' && other)) this.again(shot);
    this.keep();
    return { ...shown(shot), scan: here.id };
  }

  private moveOn(id: Id, capture: Id): Session {
    const session = this.mine.get(id);
    const shot = session?.shots.find((s) => s.id === capture);
    const kept = this.past.find((s) => s.id === id)?.captures?.find((c) => c.id === capture && (c.left || c.loose));
    if (session ? !shot || shot.used || session.status !== 'done' : !kept) throw new Refusal('That scan has been finished');
    // Of a scan from an earlier visit only the picture is left. It is read again.
    const { loose: _l, left: _n, spines: _s, found: _f, ...photo } = kept ?? shot!;
    const next = this.open();
    const moved: Shot = shot ?? photo;
    this.withoutGone(moved);
    next.shots.push(moved);
    this.takeOut(id, capture);
    return next;
  }

  private takeOut(id: Id, capture: Id) {
    const session = this.mine.get(id);
    if (session) {
      session.shots = session.shots.filter((s) => s.id !== capture);
      if (session.status === 'done') session.lost = session.shots.filter(this.isLeft).length;
      return;
    }
    this.past = this.past.map((s) => {
      const captures = s.captures?.filter((c) => c.id !== capture);
      return s.id === id && captures ? { ...s, captures, photos: s.photos - 1, lost: captures.filter((c) => c.left).length } : s;
    });
  }

  drop(id: Id, capture: Id) {
    const session = this.mine.get(id);
    const shot = session?.shots.find((s) => s.id === capture);
    if (session?.status === 'processing' || shot?.used) throw new Refusal('That scan has been finished');
    shot?.stop?.abort();
    this.takeOut(id, capture);
    this.next();
    this.keep();
  }

  /** A photo of a shelf that was removed is a photo of a shelf we don't know. */
  private withoutGone(shot: Shot) {
    const { shelves } = this.shelf.library;
    if (shot.elsewhere && !shelves.has(shot.elsewhere)) shot.elsewhere = undefined;
    if (shot.shelf && !shelves.has(shot.shelf)) Object.assign(shot, { shelf: undefined, unit: undefined, placed: false, elsewhere: undefined, said: shot.said === 'hand' ? 'hand' : undefined });
  }

  /** A place is gone: nobody needs its first look any more. */
  leave(unit: Id) {
    for (const session of this.mine.values()) {
      if (!isUnfinished(session)) continue;
      if (!session.overview) session.shots.forEach((shot) => this.withoutGone(shot));
      else if (session.shots.some((s) => s.unit === unit)) {
        for (const shot of session.shots) shot.stop?.abort(new Error('That shelf has been removed'));
        session.shots = [];
        this.mine.delete(session.id);
      }
    }
    this.next();
    this.keep();
  }

  private again(shot: Shot, tried = false) {
    const whole = !shot.photo && !tried && full(shot.image); // only a small one is here
    if (whole) return void whole.then(() => this.again(shot, true));
    const photo = shot.photo ?? pictureData(shot.image);
    shot.stop?.abort();
    Object.assign(shot, { stopped: undefined, seen: undefined, sofar: undefined, found: undefined, waiting: undefined, stop: undefined }, photo ? { photo, status: 'queued', error: undefined } : { status: 'failed', error: LOST });
    this.next();
  }

  /** Two at a time: enough to keep up with someone walking along the shelves. */
  private next() {
    const shots = [...this.mine.values()].flatMap((s) => s.shots);
    const free = 2 - shots.filter((s) => s.status === 'reading').length;
    for (const shot of shots.filter((s) => s.status === 'queued').slice(0, Math.max(0, free))) void this.read(shot);
  }

  private async read(shot: Shot) {
    const stop = new AbortController();
    const asHand = shot.said === 'hand';
    Object.assign(shot, { status: 'reading', stop, asHand: asHand || undefined });
    let outcome: Partial<Shot>;
    try {
      const seen = await readPhoto(shot.photo!, asHand ? this.instructions + HELD : this.instructions, this.save, stop, (sofar) => (shot.sofar = sofar), (waiting) => (shot.waiting = waiting || undefined));
      const votes = shot.said || shot.exact ? undefined : await this.recognise(seen);
      if (votes && shot.stop === stop) this.sayWhere(shot, seen, votes);
      outcome = { status: 'done', seen, found: books(seen), photo: undefined, aside: undefined, sofar: undefined };
    } catch (error) {
      outcome = { status: 'failed', error: said(error), sofar: undefined, waiting: undefined };
    }
    if (shot.stop !== stop) return; // it is being read again
    Object.assign(shot, outcome);
    this.next();
    this.keep();
  }

  /** On which shelves these books stand, by how many of them. A book that stands on two says less about either. */
  private async recognise(seen: Seen[]): Promise<Map<Id, number>> {
    const votes = new Map<Id, number>();
    const breathe = breather();
    for (const { book } of seen) {
      const { library } = this.shelf;
      const copies = (book && library.book(this.shelf.known(book)?.id ?? '')?.copies) ?? [];
      const shelves = new Set(copies.flatMap((copy) => library.placeOf(copy)?.shelf ?? []));
      for (const shelf of shelves) votes.set(shelf, (votes.get(shelf) ?? 0) + 1 / shelves.size);
      await breathe();
    }
    return votes;
  }

  /**
   * Which shelf is this? The one where most of these books stood. When somebody chose another one it
   * is only said: books do move.
   */
  private sayWhere(shot: Shot, seen: Seen[], votes: Map<Id, number>) {
    const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
    if (shot.said || !first || first[1] < 2 || first[1] < (second?.[1] ?? 0) * 1.6 || first[0] === shot.shelf) return;
    if (inFront(seen, shot, true, shot.placed).length) return;
    if (!shot.shelf) this.put(shot, first[0]);
    else if (first[1] >= 4 * (votes.get(shot.shelf) ?? 0) && first[1] >= seen.filter((s) => s.book).length / 4) shot.elsewhere = first[0];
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

  /**
   * Stops a scan, and with it all reading. What was read is kept and put in its place, and the other photos wait until
   * somebody wants them read after all. Or nothing of it is kept.
   */
  async stop(id: Id, keep: boolean): Promise<Scan> {
    const session = this.mine.get(id);
    if (!session || !isUnfinished(session)) {
      // It was finished just now. To throw it away, what it changed is taken back.
      if (!keep && this.get(id).status === 'done') await this.undo(id);
      return this.get(id);
    }
    const isKept = keep && (!session.overview || session.shots.some((s) => s.seen));
    for (const shot of session.shots) {
      if (shot.status !== 'queued' && shot.status !== 'reading') continue;
      const { stop } = shot;
      Object.assign(shot, { status: 'failed', error: STOPPED, stopped: true, stop: undefined, sofar: undefined, found: undefined, waiting: undefined });
      stop?.abort(new Error(STOPPED));
    }
    if (isKept) {
      const isWaited = session.status === 'processing'; // for the last photo
      Object.assign(session, { status: 'processing', error: undefined });
      if (!isWaited) void this.conclude(session);
    } else Object.assign(session, { status: 'undone', finished: new Date().toISOString(), shots: [], error: undefined });
    this.next();
    this.keep();
    return this.get(id);
  }

  private async conclude(session: Session) {
    try {
      while (session.shots.some((s) => s.status === 'queued' || s.status === 'reading')) await new Promise((next) => setTimeout(next, 300));
      if (session.status !== 'processing') return; // it was thrown away
      if (!session.overview) session.shots.forEach((shot) => this.withoutGone(shot));
      const views = session.shots.flatMap((shot): View[] => {
        const { shelf, seen, width, height, exact } = shot;
        const says = shelf && seen && !shot.elsewhere && !this.loose(shot) && this.shelf.library.shelves.has(shelf) && this.isOf(shelf, seen);
        shot.used = says || undefined;
        return says ? [{ shelf, seen, width, height, exact }] : [];
      });
      // In a first look a shelf without books is just empty.
      session.lost = session.shots.filter(session.overview ? (s) => !s.seen : this.isLeft).length;
      if (!views.length && session.overview) throw new Refusal(session.shots.some((s) => s.seen) ? 'I see no books in this photo' : (session.shots.find((s) => s.error)?.error ?? 'The photo couldn’t be read'));
      if (!views.length) {
        // Books in somebody's hand, or photos that somebody has to say something about. No shelf changes.
        Object.assign(session, { status: 'done', finished: new Date().toISOString() });
        return this.keep();
      }
      // Another phone may have it open as well. Then one of them puts the books in their place.
      while (this.mine.get(session.id) === session && !(await this.others.turn(session.id)) && session.status === 'processing') await new Promise((next) => setTimeout(next, 3000));
      const isOver = () => this.mine.get(session.id) !== session || session.status !== 'processing';
      if (isOver()) return;
      const { before, after, report } = await this.compare(views, session.overview);
      if (isOver()) return;
      const change = touched(before, after);
      setAside(undoOf(session.id), JSON.stringify(change));
      Object.assign(session, report, { status: 'done', finished: new Date().toISOString(), undo: namesIn(change) });
      this.shelf.set(after);
    } catch (error) {
      if (session.status !== 'processing') return;
      if (!(error instanceof Refusal)) broke(error, 'comparing a scan');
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

  async undo(id: Id) {
    const change = await this.others.undoing(id).catch(() => {
      throw new Refusal('I can’t reach what this scan changed right now. Try again in a moment.');
    });
    const scan = this.mine.get(id) ?? this.past.find((s) => s.id === id);
    if (scan?.status !== 'done' || !scan.undo || !change) throw new Refusal('This scan can’t be undone any more');
    if (!this.stand(scan)) throw new Refusal('One of these shelves was removed since, so this scan can’t be undone');
    const newer = this.list().some((s) => s.id !== id && s.status === 'done' && s.finished! > scan.finished! && s.shelves.some((x) => scan.shelves.includes(x)));
    if (newer) throw new Refusal('A newer scan covers the same shelves. Undo that one first.');
    const undone = { status: 'undone', undo: undefined } as const;
    if (this.mine.has(id)) Object.assign(scan, undone);
    else this.past = this.past.map((s) => (s === scan ? { ...s, ...undone } : s));
    takeBack(this.shelf, ...(JSON.parse(change) as ReturnType<typeof touched>));
    this.keep();
  }

  // -------------------------------------------------------------------------------- places

  /** Reads a new place from one wide photo: every shelf is straightened and read on its own. */
  async overview(unit: Unit, photo: ImageBitmap): Promise<Id> {
    const session = this.begin(true);
    const shots: Shot[] = [];
    try {
      for (const { id, polygon } of unit.compartments.slice(0, 30)) {
        const [x0, y0, x1, y1] = bounds(polygon);
        const [a, b] = corners([x0, y0, x1, y1]).map((p) => project(unit.photo!.fromFace, p));
        const width = Math.min(1600, Math.max(700, Math.hypot(b[0] - a[0], b[1] - a[1])));
        shots.push(await this.shotOf(await straighten(photo, partOf(unit.photo!.fromFace, [x0, y0, x1, y1]), width, (width * (y1 - y0)) / (x1 - x0)), id, true));
      }
    } catch (error) {
      broke(error, 'the photo of a new bookcase');
      // The bookcase is there. The shelves that are missing now can be photographed from close by.
    }
    this.addTo(session, ...shots); // all at once: a scan that is kept with half of its shelves would never miss the others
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
