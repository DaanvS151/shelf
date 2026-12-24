/** What the lens saw, in words: for the eye in a line or two, for the ear in a sentence. */
import type { Verdict } from '../api';
import { copiesLine, placeLine, statusLine } from '../components/Bits';
import { sortable, type Library } from '../data/library';
import { heldIn, type Copy, type Id } from '../data/types';
import { isSame } from './same';
import { named } from './subject';
import { inTheRoom, isbnIn, numbers, plural, theSeries, volumeNumber } from './text';

export interface Told {
  head: string;
  line?: string;
  tone: 'have' | 'gap' | 'wish' | 'new';
  say: string;
  /** A spine at home that is probably this book. */
  item?: Id;
  /** Our own book that is probably this one. */
  copy?: Copy;
  /** Why it may still be here after all, and the spine that makes us think so. */
  doubt?: string;
  hint?: Id;
}

/** What was read stays; whether we have it is asked of the library as it is now. */
export function renew(v: Verdict, library: Library): Verdict {
  const ours = v.series?.id ? library.series.get(v.series.id) : undefined;
  const number = v.series?.number ?? undefined;
  // Bought just now, it has the title that was read. Its volume in the series still is the same one:
  // the one of that name, or else of that number. A book in two halves can have one number for both.
  const numbered = ours?.volumes.filter((n) => number !== undefined && n.number === number && !n.extra) ?? [];
  const same = ours?.volumes.find((n) => sortable(n.title) === sortable(v.title)) ?? (numbered.every(heldIn) ? numbered[0] : undefined);
  const volume = same && heldIn(same) ? same : undefined;
  const titles = [v.title, ...(typeof v.book?.title === 'string' ? [v.book.title] : [])];
  const titled = () => titles.map((title) => library.titled(title, v.authors)?.work.id).find(Boolean);
  const work = v.work && library.book(v.work)?.copies.length ? v.work : (volume?.work ?? titled());
  const holds = work ?? volume?.inside;
  const all = holds ? (library.book(holds)?.copies ?? []) : (v.copies ?? []).flatMap((id) => library.copies.get(id) ?? []);
  const own = all.filter((c) => c.work === work);
  const main = ours?.volumes.filter((n) => !n.extra) ?? [];
  const series = v.series && ours ? { ...v.series, have: main.filter(heldIn).map((n) => n.number ?? null), missing: main.filter((n) => !heldIn(n)).map((n) => n.number ?? null) } : v.series;
  const now = { ...v, work: work ?? v.work, series };
  if (all.length) return { ...now, copies: (own.length ? own : all).map((c) => c.id), verdict: own.length ? 'have' : 'inside' };
  // What the server found on the list may be called something else there.
  const listed = () => v.verdict === 'wished' && library.data.wishlist.some((w) => (w.work && w.work === v.work) || titles.some((title) => isSame({ title, authors: v.authors }, w)));
  if (titles.some((title) => library.wishes(title, v.authors)) || listed()) return { ...now, copies: undefined, verdict: 'wished' };
  const gap = v.verdict === 'missing' || (v.verdict !== 'new' && number !== undefined && series?.have.length && series.missing?.includes(number));
  return { ...now, copies: undefined, verdict: gap ? 'missing' : 'new' };
}

/** With so many books that nobody has recognised, "we don't have it" is never certain. */
function doubts(v: Verdict, library: Library): Pick<Told, 'doubt' | 'hint'> {
  const signed = library.signedBy(v.authors);
  const spine = signed ?? library.mentions(v.title);
  if (spine) return { doubt: `But a spine at home says ${signed ? 'only ' : ''}“${spine.label ?? spine.question?.candidate?.title}”: ${placeLine(spine)}`, hint: spine.id };
  const unread = library.unread.length;
  return unread ? { doubt: `${unread} of your books ${unread === 1 ? 'isn’t' : 'aren’t'} recognised yet, so it may be ${unread === 1 ? 'that one' : 'one of those'}` } : {};
}

/** Both numbers are known, and they differ. A book in several editions has a number for each. */
const isOther = ({ book }: Verdict, copies: Copy[]) => {
  const isbn = isbnIn(String(book?.isbn ?? ''));
  return Boolean(isbn) && copies.length > 0 && copies.every((c) => c.isbn && isbnIn(c.isbn) !== isbn);
};

export function tell(v: Verdict, library: Library): Told {
  const copies = (v.copies ?? []).flatMap((id) => library.copies.get(id) ?? []);
  // A book that is lent keeps its place, but that is not where it is.
  const place = copies.filter((c) => c.status === 'on_shelf').map((c) => library.placeOf(c)).find(Boolean);
  const away = copies.map(statusLine).find(Boolean);
  const where = place ? placeLine(place) : away;
  const aloud = place ? `It's in ${inTheRoom(place.where.room)}, ${place.where.shelf || place.where.unit}.` : away ? `It's ${away.charAt(0).toLowerCase()}${away.slice(1)}.` : '';
  if (v.verdict === 'have') {
    const more = copies.length > 1 ? `You have ${copies.length} copies. ` : '';
    const own = v.as ? `You have ${v.title} under another title, ${v.as}.` : `You have ${v.title}.`;
    const each = copies.length > 1 && v.work ? library.book(v.work) : undefined;
    const line = [v.as && `Yours is called ${v.as}`, isOther(v, copies) && 'Yours is another edition', (each && copiesLine(each).replace(/^\d+ copies[:,] /, '')) ?? where ?? 'No place yet'].filter(Boolean).join(' · ') || undefined;
    return { head: copies.length > 1 ? `You have ${copies.length} copies` : 'You have it', line, tone: 'have', say: `${own} ${more}${aloud}` };
  }
  if (v.verdict === 'inside') {
    const whole = copies[0] && library.book(copies[0].work)?.work.title;
    return { head: 'You have it in a collection', line: [whole, where].filter(Boolean).join(' · '), tone: 'have', say: `You already have this, inside ${whole ?? 'a collected edition'}. ${aloud}` };
  }
  const { item: seen, copy: like } = library.probably(v.title, v.authors) ?? {};
  if (seen) {
    return {
      head: 'You probably have it',
      line: `I think this is it: ${placeLine(seen)}`,
      tone: 'have',
      say: `I think you have ${v.title}. A book that looks like it is in ${inTheRoom(seen.where.room)}, ${seen.where.shelf || seen.where.unit}, but nobody has checked it yet.`,
      item: seen.id,
    };
  }
  if (like) {
    const [at, called] = [library.placeOf(like), library.book(like.work)!.work.title];
    const there = statusLine(like) ?? (at && placeLine(at));
    return {
      head: 'You probably have it',
      line: [`Yours is called ${called}`, there].filter(Boolean).join(' · '),
      tone: 'have',
      say: `I think you have ${v.title}. Yours is called ${called}.${at && like.status === 'on_shelf' ? ` It's in ${inTheRoom(at.where.room)}, ${at.where.shelf || at.where.unit}.` : ''}`,
      copy: like,
    };
  }
  const doubt = doubts(v, library);
  const absent = doubt.doubt ? 'As far as I know you don\'t have' : "You don't have";
  const s = v.series;
  const have = (s?.have ?? []).filter((n): n is number => n !== null);
  const number = s?.number ?? (s?.position ? Number(s.position) : undefined);
  const which = s && number ? `No. ${volumeNumber(number)} of ${theSeries(s.name)}` : s ? `Part of ${theSeries(s.name)}` : undefined;
  const others = have.length ? `You have ${have.length === 1 ? 'number ' : 'numbers '}${numbers(have)}` : undefined;
  if (v.verdict === 'missing') {
    return {
      head: 'Fills a gap in a series',
      line: [which, others].filter(Boolean).join('. '),
      tone: 'gap',
      ...doubt,
      say: `${absent} this one, and it fills a gap in a series. ${which ? `It's ${which.charAt(0).toLowerCase()}${which.slice(1)}.` : ''} ${others ? `${others}.` : ''}`.replace('no. ', 'number '),
    };
  }
  if (v.verdict === 'wished') return { head: 'On your wish list', line: [which, which && v.series?.id && others].filter(Boolean).join('. ') || undefined, tone: 'wish', ...(doubt.hint && doubt), say: `${v.title} is on your wish list. You don't have it yet.` };
  return { head: doubt.doubt ? 'Not found in your library' : 'Not in your library', line: which, tone: 'new', ...doubt, say: `${absent} ${v.title}.${which ? ` It's ${which.charAt(0).toLowerCase()}${which.slice(1)}.`.replace('no. ', 'number ') : ''}` };
}

const RANK: Record<Told['tone'], number> = { gap: 0, wish: 1, new: 2, have: 3 };

/** What someone in a shop wants to see first comes first. */
export const inOrder = (books: Verdict[], library: Library) =>
  books.map((verdict, n) => ({ verdict, n, told: tell(verdict, library) })).sort((a, b) => RANK[a.told.tone] - RANK[b.told.tone] || a.n - b.n);

export interface Groups {
  /** What we don't have. */
  first: number[];
  ours: number[];
}
export function inGroups(books: Verdict[], library: Library): Groups {
  const told = inOrder(books, library);
  const those = (ours: boolean) => told.filter((b) => (b.told.tone === 'have') === ours).map((b) => b.n);
  return { first: those(false), ours: those(true) };
}

/** As many as are read in one photo (backend ai/lens.py). */
const MOST = 15;
/** They stand so far away that most of what is there can't have been read. */
export function farAway(books: Verdict[]): boolean {
  const thick = books.flatMap(({ box: b }) => (b ? [Math.min(b[2] - b[0], b[3] - b[1])] : [])).sort((a, b) => a - b);
  const filled = books.reduce((sum, { box: b }) => sum + (b ? (b[2] - b[0]) * (b[3] - b[1]) : 0), 0) / 1e6;
  return thick.length > 2 && (thick[thick.length >> 1] < 22 || filled < 0.04); // or only a few thick ones could be read
}

/** What to do about the ones that weren't read. */
function andTheRest(books: Verdict[]): string | undefined {
  if (farAway(books)) return 'I couldn’t read them all. Come closer, one shelf at a time.';
  return books.length >= MOST ? `I read ${MOST} at most from one photo. Take another one for the rest.` : undefined;
}

/** The line over a pile or a shelf, and what to know about it. */
export function summary(books: Verdict[], library: Library): { head: string; line?: string } {
  const lacking = inGroups(books, library).first.length;
  const unread = library.unread.length;
  const rest = andTheRest(books);
  return {
    head: `${rest ? `I could read ${plural(books.length, 'book')}` : plural(books.length, 'book')}${rest && !lacking ? '. ' : ', '}${!lacking ? 'you have them all' : lacking === books.length ? 'you have none of them' : `${lacking} you don’t have`}`,
    line: rest ?? (lacking && unread > 1 ? `I can’t be sure: ${unread} of your books aren’t recognised yet.` : undefined),
  };
}

/** One sentence or two for a whole shelf. */
export function tellAll(books: Verdict[], library: Library): string {
  if (books.length === 1) return tell(books[0], library).say;
  const told = inOrder(books, library);
  const of = (tone: Told['tone']) => told.filter((t) => t.told.tone === tone).map((t) => t.verdict.title);
  const [gaps, wishes, news, have] = [of('gap'), of('wish'), of('new'), of('have')];
  const absent = library.unread.length ? "As far as I know you don't have" : "You don't have";
  const list = (titles: string[]) => (titles.length > 3 ? `${titles.slice(0, 3).join(', ')} and ${titles.length - 3} more` : titles.join(', ').replace(/, (?=[^,]*$)/, ' and '));
  return [
    andTheRest(books) ? `I could read ${books.length} books. Come closer for the rest.` : `I see ${plural(books.length, 'book')}.`,
    gaps.length && `${list(gaps)} would fill ${gaps.length === 1 ? 'a gap in a series' : 'gaps in your series'}.`,
    wishes.length && `${list(wishes)} ${wishes.length === 1 ? 'is' : 'are'} on your wish list.`,
    have.length > 0 && news.length > 0 && `${absent} ${list(news)}.`,
    have.length === books.length ? 'You have them all.' : have.length ? `You have ${have.length === 1 ? have[0] : `the other ${have.length}`}.` : `${absent} any of them.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Row by row from the top, and in a row from the left; a pile from the top. */
function inSight(books: Verdict[]): { verdict: Verdict; n: number }[] {
  const seen = books.map((verdict, n) => ({ verdict, n, box: verdict.box ?? [0, 0, 0, 0] })).sort((a, b) => a.box[1] - b.box[1]);
  const rows: (typeof seen)[] = [];
  for (const book of seen) {
    const row = rows.at(-1);
    if (row && (book.box[1] + book.box[3]) / 2 < row[0].box[3]) row.push(book);
    else rows.push([book]);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.box[0] - b.box[0]));
}

/** What the lens made of a photo, for the librarian. */
export function seenThroughLens(library: Library, books: Verdict[], marked?: number): string {
  const one = (v: Verdict) => {
    const t = tell(v, library);
    const ours = (v.work && library.book(v.work)) || undefined;
    const like = t.copy && library.book(t.copy.work);
    const spine = t.item && library.items.get(t.item);
    const have =
      spine ? `probably theirs: a spine that reads like it, not confirmed yet, stands in ${placeLine(spine)}`
      : like ? `probably theirs, as ${named(like)}`
      : v.verdict === 'have' ? (v.as ? `they have it, as ${v.as}` : 'they have it')
      : v.verdict === 'inside' ? 'they have it in a collection'
      : [
          v.verdict === 'wished' ? 'on their wish list, not in the house' : v.verdict === 'missing' ? `not in the house as far as we know; it would fill a gap in ${v.series?.name ?? 'a series'}` : 'not in the house as far as we know',
          t.hint && t.doubt?.replace('But', 'but'),
        ].filter(Boolean).join(', ');
    return `${ours?.copies.length ? named(ours) : `${v.title}${v.authors.length ? ` by ${v.authors.join(' and ')}` : ''}`} (${have})`;
  };
  if (books.length === 1) return `In the photo is the book ${one(books[0])}.`;
  const chosen = marked === undefined ? undefined : books[marked];
  const row = inSight(books).slice(0, 40).map(({ verdict }, n) => `${n + 1}. ${one(verdict)}`);
  return [chosen && `In the photo they have tapped the book ${one(chosen)}. "This one" is that book.`, row.length > 0 && `In the photo, from left to right, and what lies in a pile from the top: ${row.join('; ')}.`].filter(Boolean).join('\n');
}
