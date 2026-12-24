/** A book somebody wants to know about: whether we have it, where, and what can be done about it. */
import { BookOpenText, Check, ChevronRight, Heart, Plus } from 'lucide-react';
import { useState } from 'react';
import type { Verdict } from '../api';
import type { Library } from '../data/library';
import { awayAgain, change, changeWithUndo } from '../data/store';
import type { Copy, Id } from '../data/types';
import { takeOffList } from '../lib/listing';
import { askHowFar } from '../lib/reading';
import { isSame } from '../lib/same';
import { tell, type Told } from '../lib/verdict';
import { Link } from './Bits';
import { ShelfPicker } from './Pickers';
import { toast } from './Toasts';
import { copyIn, VerdictCard } from './VerdictCard';

export function bringBack(library: Library, copy: Copy, placed: boolean) {
  void change({ kind: 'put_back', copy: copy.id });
  const again = awayAgain(copy);
  toast(placed ? 'Back on the shelf' : 'It’s back', again && { action: { label: 'Undo', run: () => void change(again) } });
  askHowFar(library, copy);
}

interface Props {
  verdict: Verdict;
  library: Library;
  big: boolean;
  /** Bought just now, and perhaps not in the library yet. */
  added: boolean;
  /** They say they bought it. Gives what to call with the book it became, or with nothing when it isn't in the library after all. */
  onBought: () => (became?: { work?: Id }) => void;
  /** To talk about it. */
  onAsk?: (text: string) => void;
  /** The book is another one than was found behind its barcode. */
  onMistaken?: () => void;
}

export function Seen({ verdict: v, library, big, added, onBought, onAsk, onMistaken }: Props) {
  const [placing, setPlacing] = useState(false);
  const now = tell(v, library);
  const told: Told = added && now.tone !== 'have' ? { head: 'Now in your library', tone: 'have', say: '' } : now;
  const copy = told.copy ?? copyIn(v, library);
  const ours = v.verdict === 'have' || v.verdict === 'inside' ? v.work : told.copy?.work;
  const away = copy && copy.status !== 'on_shelf' ? copy : undefined;
  const lacking = !added && v.verdict !== 'have' && v.verdict !== 'inside';
  const spine = told.item ?? told.hint;
  const wish = () => {
    const undo = changeWithUndo({ kind: 'wish', title: v.title, authors: v.authors, series: v.series?.id, book: v.book });
    toast(`${v.title} is on the wish list`, { action: { label: 'Undo', run: () => void undo() } });
  };
  const listed = now.tone === 'wish' && library.data.wishlist.find((w) => (w.work && w.work === v.work) || isSame(v, w));
  const add = (shelf?: Id) => {
    const became = onBought();
    const book = v.book ?? { source: 'manual', title: v.title, authors: v.authors };
    const takeBack = changeWithUndo({ kind: 'add_book', book, shelf }, (made) => became(made.ok ? { work: made.work as Id | undefined } : undefined));
    const undo = () => {
      became(undefined);
      return takeBack();
    };
    setPlacing(false);
    toast(`${v.title} is in your library`, { action: { label: 'Undo', run: () => void undo() } });
  };
  return (
    <>
      <VerdictCard verdict={v} told={told} library={library} big={big}>
        {away && (
          <button type="button" className="chip chip--main" onClick={() => bringBack(library, away, Boolean(library.placeOf(away)))}>
            <Check aria-hidden /> It’s back
          </button>
        )}
        {ours && (
          <Link className="chip" to={`/book/${ours}${copy ? `?copy=${copy.id}` : ''}`}>
            <BookOpenText aria-hidden /> {copy && !away && library.placeOf(copy) ? 'Show me where' : 'Open'}
          </Link>
        )}
        {spine && (
          <Link className="chip" to={`/item/${spine}`}>
            <BookOpenText aria-hidden /> Look at {told.item ? 'it' : 'that spine'}
          </Link>
        )}
        {lacking && now.tone !== 'have' && now.tone !== 'wish' && (
          <button type="button" className="chip" onClick={wish}>
            <Heart aria-hidden /> Wish list
          </button>
        )}
        {lacking && (
          <button type="button" className={`chip${listed ? ' chip--main' : ''}`} onClick={() => setPlacing(true)}>
            <Plus aria-hidden /> I bought it
          </button>
        )}
        {onAsk && (
          <button type="button" className="chip" onClick={() => onAsk(`Tell me about ${v.title}${v.authors[0] ? ` by ${v.authors[0]}` : ''}.`)}>
            Tell me about it
          </button>
        )}
        {v.series?.id && now.tone !== 'have' && (
          <Link className="chip" to={`/series/${v.series.id}`}>
            The series <ChevronRight aria-hidden />
          </Link>
        )}
        {lacking && listed && (
          <button type="button" className="chip is-on" onClick={() => takeOffList(listed)}>
            <Heart aria-hidden /> Take it off the list
          </button>
        )}
        {onMistaken && (
          <button type="button" className="chip" onClick={onMistaken}>
            It’s another book
          </button>
        )}
      </VerdictCard>
      {placing && <ShelfPicker library={library} title={`Where will ${v.title} stand?`} series={v.series?.id ?? undefined} onClose={() => setPlacing(false)} onPick={add} later={() => add()} />}
    </>
  );
}
