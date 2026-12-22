/** What the lens saw, in words: for the eye in a line or two, for the ear in a sentence. */
import type { Verdict } from '../api';
import { placeLine, statusLine } from '../components/Bits';
import type { Library } from '../data/library';
import type { Id } from '../data/types';
import { numbers, plural, volumeNumber } from './text';

export interface Told {
  head: string;
  line?: string;
  tone: 'have' | 'gap' | 'wish' | 'new';
  say: string;
  /** A spine at home that is probably this book. */
  item?: Id;
}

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
    const line = [v.as && `Yours is called ${v.as}`, where].filter(Boolean).join(' · ') || undefined;
    return { head: copies.length > 1 ? `You have ${copies.length} copies` : 'You have it', line, tone: 'have', say: `${own} ${more}${aloud}` };
  }
  if (v.verdict === 'inside') {
    const whole = copies[0] && library.book(copies[0].work)?.work.title;
    return { head: 'You have it in a collection', line: [whole, where].filter(Boolean).join(' · '), tone: 'have', say: `You already have this, inside ${whole ?? 'a collected edition'}. ${aloud}` };
  }
  const seen = library.reads(v.title);
  if (seen) {
    return {
      head: 'Probably yours',
      line: `${placeLine(seen)}. Read from the spine, not confirmed yet`,
      tone: 'have',
      say: `I think you have ${v.title}. A spine that reads like it stands in ${inTheRoom(seen.where.room)}, ${seen.where.shelf || seen.where.unit}, but nobody has confirmed it.`,
      item: seen.id,
    };
  }
  const s = v.series;
  const have = (s?.have ?? []).filter((n): n is number => n !== null);
  const number = s?.number ?? (s?.position ? Number(s.position) : undefined);
  const which = s && number ? `No. ${volumeNumber(number)} of ${s.name}` : s ? `Part of ${s.name}` : undefined;
  if (v.verdict === 'missing') {
    const others = have.length ? `You have ${have.length === 1 ? 'number ' : 'numbers '}${numbers(have)}` : undefined;
    return {
      head: 'Fills a gap',
      line: [which, others].filter(Boolean).join('. '),
      tone: 'gap',
      say: `You don't have this one, and it fills a gap. ${which ? `It's ${which.charAt(0).toLowerCase()}${which.slice(1)}.` : ''} ${others ? `${others}.` : ''}`.replace('no. ', 'number '),
    };
  }
  if (v.verdict === 'wished') return { head: 'On your wish list', line: which, tone: 'wish', say: `${v.title} is on your wish list. You don't have it yet.` };
  return { head: 'Not in your library', line: which, tone: 'new', say: `You don't have ${v.title}.${which ? ` It's ${which.charAt(0).toLowerCase()}${which.slice(1)}.`.replace('no. ', 'number ') : ''}` };
}

const inTheRoom = (room: string) => (/^(the|my|our|\w+'s)\b/i.test(room) ? room : `the ${room.charAt(0).toLowerCase()}${room.slice(1)}`);

const RANK: Record<Told['tone'], number> = { gap: 0, wish: 1, new: 2, have: 3 };

/** What someone in a shop wants to see first comes first. */
export const inOrder = (books: Verdict[], library: Library) =>
  books.map((verdict, n) => ({ verdict, n, told: tell(verdict, library) })).sort((a, b) => RANK[a.told.tone] - RANK[b.told.tone] || a.n - b.n);

/** One sentence or two for a whole shelf. */
export function tellAll(books: Verdict[], library: Library): string {
  if (books.length === 1) return tell(books[0], library).say;
  const told = inOrder(books, library);
  const of = (tone: Told['tone']) => told.filter((t) => t.told.tone === tone).map((t) => t.verdict.title);
  const [gaps, wishes, have] = [of('gap'), of('wish'), of('have')];
  const list = (titles: string[]) => (titles.length > 3 ? `${titles.slice(0, 3).join(', ')} and ${titles.length - 3} more` : titles.join(' and '));
  return [
    `I see ${plural(books.length, 'book')}.`,
    gaps.length && `${list(gaps)} would fill ${gaps.length === 1 ? 'a gap' : 'gaps'}.`,
    wishes.length && `${list(wishes)} ${wishes.length === 1 ? 'is' : 'are'} on your wish list.`,
    have.length === books.length ? 'You have them all.' : have.length ? `You have ${have.length === 1 ? have[0] : `${have.length} of them`}.` : "You don't have any of them.",
  ]
    .filter(Boolean)
    .join(' ');
}
