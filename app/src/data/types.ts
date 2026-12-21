/**
 * Domain model for the Shelf prototype.
 *
 * Kept deliberately storage-agnostic: the same shapes are returned by the
 * fixture repository today and will be returned by the API / on-device SQLite
 * later (see repository.ts).
 */

/** Pixel rectangle in the source photo's own coordinate space: [x0, y0, x1, y1]. */
export type Box = readonly [x0: number, y0: number, x1: number, y1: number];

export type Language = 'en' | 'af';

export interface Photo {
  id: string;
  src: string;
  /** natural size in pixels — boxes are expressed in this space */
  width: number;
  height: number;
  /** the compartment this photo shows (undefined for whole-bookcase overview shots) */
  compartmentId?: string;
  capturedAt: string; // ISO date
}

export interface Room {
  id: string;
  name: string;
}

export interface Bookcase {
  id: string; // "A", "B"
  name: string;
  roomId: string;
  description: string;
  overviewPhotoId: string;
}

export interface Compartment {
  /** "A-2-3" = bookcase A, column 2, row 3 (counted from the top-left) */
  id: string;
  bookcaseId: string;
  column: number;
  row: number;
  /** where this compartment sits in the bookcase overview photo */
  overviewBox: Box;
  /** most recent close-up photo of this compartment */
  photoId: string;
}

export interface Placement {
  compartmentId: string;
  photoId: string;
  box: Box;
  /** clockwise rotation (deg) of the box around its centre — for leaning books */
  angle?: number;
  /** books lying flat in a pile vs. standing side by side */
  arrangement: 'stack' | 'row';
  /** 1-based: counted from the top for stacks, from the left for rows */
  index: number;
  /** how many books are in that stack / row */
  of?: number;
  /** distinguishes several stacks in one compartment, e.g. "right-hand" */
  group?: string;
  /** a human landmark, e.g. "under the flower pot" */
  landmark?: string;
}

export interface SeriesRef {
  id: string;
  name: string;
  number?: number;
}

export interface Series {
  id: string;
  name: string;
  authors: string[];
  /** known volumes in reading order (may be empty when only the count is known) */
  volumes: { number: number; title: string; year?: number }[];
  totalVolumes?: number;
}

/** Placeholder cover art until real covers are fetched (e.g. Open Library covers). */
export interface CoverStyle {
  bg: string;
  fg: string;
  accent?: string;
}

export type BookFormat = 'Hardback' | 'Paperback' | 'Leather-bound' | 'Cloth' | 'Boxed set';

export interface Book {
  id: string;
  title: string;
  subtitle?: string;
  authors: string[];
  series?: SeriesRef;
  year?: number;
  publisher?: string;
  edition?: string;
  format: BookFormat;
  language: Language;
  synopsis?: string;
  authorNote?: string;
  subjects: string[];
  cover: CoverStyle;
  placement: Placement;
  addedAt: string; // ISO
  source: 'scan' | 'review' | 'manual';
}

export interface Candidate {
  id: string;
  /** the agent may also propose that the object is not a book at all */
  kind: 'book' | 'not_a_book';
  title: string;
  authors: string[];
  editionNote?: string;
  year?: number;
  language?: Language;
  format?: BookFormat;
  publisher?: string;
  series?: SeriesRef;
  synopsis?: string;
  /** agent's confidence that this candidate is correct, 0..1 */
  confidence: number;
  cover: CoverStyle;
}

export type ReviewStatus = 'pending' | 'skipped' | 'confirmed' | 'not_a_book';

export interface ReviewItem {
  id: string;
  scanId: string;
  photoId: string;
  box: Box;
  /** rotate the spine crop so that vertical spine text reads left-to-right */
  cropRotation?: 0 | -90 | 90;
  placement: Omit<Placement, 'photoId' | 'box'>;
  /** [top guess, ...alternatives] */
  candidates: Candidate[];
  /** one line from the checking agent about why it is unsure */
  rationale: string;
  /** short chips: what made this hard */
  flags: string[];
  status: ReviewStatus;
  resolvedAt?: string;
  /** set when the resolution created a library entry */
  bookId?: string;
}

export type Resolution =
  | { kind: 'confirm'; candidateId: string }
  | { kind: 'pick'; candidate: Candidate } // chosen via "Search instead"
  | { kind: 'not_a_book' }
  | { kind: 'skip' };

export interface ScanSession {
  id: string;
  label: string;
  startedAt: string;
  compartmentIds: string[];
}

export interface HouseLayout {
  rooms: Room[];
  bookcases: Bookcase[];
  compartments: Compartment[];
  photos: Photo[];
  scans: ScanSession[];
}

export interface SearchHit {
  book: Book;
  score: number;
  /** normalised query terms that matched — used for highlighting */
  terms: string[];
}

export interface LibraryStats {
  books: number;
  bookcases: number;
  compartmentsScanned: number;
  compartmentsTotal: number;
  byLanguage: Record<Language, number>;
  byBookcase: Record<string, number>;
  seriesTracked: number;
  reviewOpen: number;
}
