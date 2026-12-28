/** The library as the server sends it (see backend services/snapshot.py). Empty values are left out. */

export type Id = string;
export type Point = [number, number];
export type Box = [x0: number, y0: number, x1: number, y1: number];
export type Matrix = [[number, number, number], [number, number, number], [number, number, number]];

export interface Snapshot {
  format: number;
  revision: number;
  generated: string;
  library: { id: Id; name: string };
  me: Id;
  people: Person[];
  rooms: Room[];
  units: Unit[];
  authors: Author[];
  works: Work[];
  series: Series[];
  copies: Copy[];
  items: Item[];
  states: Reading[];
  wishlist: Wish[];
  slips?: Slip[];
  /** Only of the person who asks. A library kept from before they were there has none. */
  memories?: Memory[];
  /** The last one first. A library kept from before they were listed has none. */
  removed?: Removed[];
}

/** A book that somebody took out of the library, and can still put back. */
export interface Removed {
  /** Its copy. */
  id: Id;
  title: string;
  by?: string;
  cover?: string;
  at?: string;
}

/** One plain fact that the librarians know about this person. */
export interface Memory {
  id: Id;
  text: string;
  /** The librarian who noted it. Without one the person wrote it. */
  by?: string;
  /** Since when they know it. */
  at: string;
}

/** A piece of paper in a book: a line from one of the librarians, or what was said about the book in a talk with them. */
export interface Slip {
  id: Id;
  copy: Id;
  who: string;
  text: string;
  /** What somebody else scribbled underneath. */
  under?: { who: string; text: string };
  talk?: KeptTalk[];
  /** Waiting: between the pages, where nobody has seen it. Out: it sticks out at the top. */
  state: 'waiting' | 'out' | 'read' | 'away';
  /** The day it came out. */
  out?: string;
  made?: string;
}

/** A question and what was said to it; or what stood on the slip it began with. */
export interface KeptTalk {
  heard: string;
  slip?: boolean;
  said: { who: string; to?: string; text: string }[];
}

export interface Person {
  id: Id;
  name: string;
  role: 'owner' | 'member';
}

export interface Room {
  id: Id;
  name: string;
}

/** A bookcase, shelf, box, … seen from the front; millimetres, origin top left. */
export interface Unit {
  id: Id;
  room: Id;
  label: string;
  name: string;
  kind: string;
  width: number;
  height: number;
  depth: number;
  outline?: Point[];
  /** `measured`: how its size is known. Empty means guessed from the photo's proportions. */
  appearance?: { style?: string; board_mm?: number; board_colour?: string; scene?: string; measured?: '' | 'books' | 'tape' };
  photo?: { image: string; width: number; height: number; fromFace: Matrix };
  /** The 3D view of it, as pictures; `of` marks what stood there (lib/view.ts). */
  view?: Partial<Record<'day' | 'evening', { image: string; of: string }>>;
  compartments: Compartment[];
}

export interface Compartment {
  id: Id;
  label: string;
  name: string;
  polygon: Point[];
  depth?: number;
}

export interface Author {
  id: Id;
  name: string;
  bio?: string;
  /** "written" when the text isn't from Open Library. */
  bioBy?: string;
  /** As the source has it: "1936", "24 Aug 1936", "620 BC". */
  born?: string;
  died?: string;
}

export interface Work {
  id: Id;
  title: string;
  subtitle?: string;
  authors?: Id[];
  year?: number;
  about?: string;
  aboutBy?: string;
  subjects?: string[];
  /** How much a catalogue has about it, up to 40: a book everybody knows has most. */
  known?: number;
  cover?: string;
  /** What kinds of book it is (lib/kinds.ts), when somebody checked that. */
  kinds?: string[];
  pages?: number;
  /** Why somebody would read it now, or wouldn't, each by another librarian (lib/whatnext.ts). */
  says?: { who: string; text: string }[];
}

export interface Volume {
  title: string;
  position?: string;
  number?: number;
  year?: number;
  /** Who wrote it, when that isn't who wrote the rest of the series. */
  authors?: string[];
  /** Set when we have it. */
  work?: Id;
  /** Set when we have it inside a one-volume edition of the whole series. */
  inside?: Id;
  /** Side stories and collections, not part of the numbered run. */
  extra?: boolean;
}

/** The run of a series: the numbered volumes or, when nobody numbered them, all of them. */
export function runOf(series: Series): Volume[] {
  const main = series.volumes.filter((v) => !v.extra);
  return main.length ? main : series.volumes;
}

/** The book that holds this volume, if we have it at all. */
export const heldIn = (volume: Volume) => volume.work ?? volume.inside;

export interface Series {
  id: Id;
  name: string;
  volumes: Volume[];
  /** Nobody has looked up yet which volumes there are. */
  partial?: boolean;
}

export type CopyStatus = 'on_shelf' | 'out' | 'lent' | 'missing';

export interface Copy {
  id: Id;
  work: Id;
  status: CopyStatus;
  publisher?: string;
  isbn?: string;
  language?: string;
  set?: string;
  volume?: string;
  contents?: Id[];
  spine?: string;
  /** How its spine was printed: shown instead of the photo wherever we have it. */
  art?: Art;
  /** The cover of the printing we have, and how sure that is. */
  front?: string;
  match?: 'exact' | 'same art' | 'other printing';
  text?: string;
  sure?: number;
  notes?: string;
  loan?: { to: string; since: string; due?: string };
  added?: string;
}

export interface Candidate {
  title: string;
  authors?: string[];
  year?: number;
  contents?: unknown[];
  coverUrl?: string;
  /** Goes back to the server unchanged when the person picks it. */
  raw: Record<string, unknown>;
}

export interface Question {
  candidate?: Candidate;
  options?: Candidate[];
  confidence?: number;
  why?: string;
}

export interface Where {
  room: string;
  unit: string;
  shelf: string;
  spot: string;
  label: string;
}

/** Something standing on a shelf: a known book (`copy`), an unread one, or an ornament. */
/** A spine as it was printed, upright. */
export interface Art {
  spine: string;
  /** The part of what was measured that is really its spine, from left to right. */
  share?: [from: number, to: number];
  /** It stands on its head. */
  flipped?: boolean;
  finish?: 'matt' | 'gloss' | 'cloth' | 'leather';
  /** What colour it was printed in, without the light of a photo. */
  colour?: string;
}

export interface Item {
  id: Id;
  copy?: Id;
  kind: 'book' | 'prop';
  /** What it says on the spine, or what an ornament is called. */
  label?: string;
  /** What else a photo showed on the spine of a book that nobody confirmed yet. */
  text?: string;
  /** Who wrote that book, as far as its spine tells. */
  by?: string[];
  /** What an ornament is, when it is called something else: an owl by the name of Hedwig. See twin/decor/kinds.ts. */
  is?: string;
  shelf: Id;
  box?: Box;
  /** Thickness and height, of a book that was moved by hand and has no box until the next photo. */
  size?: [thickness: number, height: number];
  lean?: number;
  /** It lies, or did when its spine was cut out of the photo. */
  flat?: boolean;
  /** Its cover faces the room. */
  front?: boolean;
  order?: number;
  /** Its spine, cut out of the photo, the way it lies on the shelf. */
  image?: string;
  /** Of a spine without a name: as the photo has it. Sharpening guesses at the letters. */
  cut?: string;
  /** The same as its copy has; the library puts it here. */
  art?: Art;
  colour?: string;
  /** Only seen from a distance so far. */
  far?: boolean;
  question?: Question;
  photo?: { image: string; width: number; height: number; quad: Point[] };
  where: Where;
}

export type ReadStatus = 'unread' | 'want' | 'reading' | 'read' | 'abandoned' | 'not_for_me';

export interface Reading {
  user: Id;
  work: Id;
  status?: ReadStatus;
  rating?: number;
  notes?: string;
  /** When they began and finished it, as far as they know: a day, a month or a year, or that it was long ago (lib/reading.ts). */
  begun?: string;
  finished?: string;
}

export interface Wish {
  id: Id;
  title: string;
  authors?: string[];
  work?: Id;
  series?: Id;
  note?: string;
  by?: Id;
  added?: string;
}

/** A change made on this phone (see backend services/ops.py). */
export type Op = { id: Id; at: string } & (
  | { kind: 'take_out'; copy: Id }
  | { kind: 'lend'; copy: Id; to: string; due?: string; /** When that wasn't now. */ since?: string }
  | { kind: 'put_back'; copy: Id; shelf?: Id }
  | { kind: 'move'; copy: Id; shelf: Id }
  | { kind: 'remove'; copy: Id }
  | { kind: 'restore'; copy: Id }
  | { kind: 'copy_notes'; copy: Id; notes: string }
  | { kind: 'correct'; copy: Id; book: Record<string, unknown> }
  | { kind: 'add_book'; book: Record<string, unknown>; shelf?: Id }
  | { kind: 'reading'; work: Id; status?: ReadStatus; rating?: number; notes?: string; /** Empty: not known. */ begun?: string; finished?: string }
  | { kind: 'wish'; title: string; authors?: string[]; series?: Id; note?: string; book?: Record<string, unknown> }
  | { kind: 'unwish'; wish: Id }
  | { kind: 'rename_room'; room: Id; name: string }
  | { kind: 'rename_unit'; unit: Id; name: string }
  | { kind: 'measure_unit'; unit: Id; width_mm: number }
  | { kind: 'name_item'; item: Id; label: string; is?: string }
  /** The answer about what this is was a mistake: everything as it was before, the question too. */
  | { kind: 'reopen'; item: Id }
  | { kind: 'slip'; slip: Id; state: 'out' | 'read' | 'away' }
  /** What was said about a book stays in it, on one slip; `text` is what it says outside. */
  | { kind: 'keep_talk'; copy: Id; who: string; text: string; talk: KeptTalk[] }
  /** Something the librarians know about this person. The same memory again: in other words, or back after it was forgotten. */
  | { kind: 'remember'; memory: Id; text: string; by?: string }
  | { kind: 'forget'; memory: Id }
  /** What the person who uses this phone is called. */
  | { kind: 'my_name'; name: string }
);

type WithoutStamp<T> = T extends unknown ? Omit<T, 'id' | 'at'> : never;
export type Change = WithoutStamp<Op>;
