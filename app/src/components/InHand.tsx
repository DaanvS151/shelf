/**
 * A photo of one book, or a few, that somebody holds or has put down: what it is, whether we have it,
 * and where it goes. The answer comes from the library as it is now, so what is done shows at once.
 */
import { BookOpenText, MoveRight, Plus } from 'lucide-react';
import { useState } from 'react';
import type { Verdict } from '../api';
import type { Library } from '../data/library';
import { change, changeWithUndo } from '../data/store';
import type { Id } from '../data/types';
import { tick } from '../lib/hooks';
import { theShelf } from '../lib/text';
import { inOrder, renew } from '../lib/verdict';
import { Link, statusLine } from './Bits';
import { ShelfPicker } from './Pickers';
import { toast } from './Toasts';
import { copyIn, VerdictCard } from './VerdictCard';

/** Another copy of a book we have: it is that book, whatever this one is called on its cover. */
export function anotherOf(v: Verdict, library: Library): Record<string, unknown> {
  const { id, title } = library.book(v.work!)!.work;
  return { authors: v.authors, ...v.book, source: 'catalog', work_id: id, title };
}

interface Props {
  library: Library;
  books: Verdict[];
  /** The shelf somebody stands at: most likely the place for them. */
  at?: Id | null;
  /** One of them was put in its place. */
  onPlaced?: () => void;
}

export function InHand({ library, books, at: here, onPlaced }: Props) {
  const [placing, setPlacing] = useState<Verdict>();
  /** What was put in its place here: that leaves nothing to choose. */
  const [placed, setPlaced] = useState<Verdict[]>([]);
  /** It is another copy of the one that stands here already. */
  const [second, setSecond] = useState(false);
  const told = inOrder(books.map((v) => renew(v, library)), library);
  const nameOf = (shelf: Id) => theShelf(library.shelves.get(shelf)?.shelf.name || library.shelves.get(shelf)?.unit.name || '');
  const place = (v?: Verdict, isSecond = false) => {
    setPlacing(v);
    setSecond(isSecond);
  };
  const put = (v: Verdict, shelf?: Id) => {
    const copy = second ? undefined : copyIn(v, library);
    if (!copy) {
      const book = second && v.work && library.book(v.work) ? anotherOf(v, library) : (v.book ?? { source: 'manual', title: v.title, authors: v.authors });
      const undo = changeWithUndo({ kind: 'add_book', book, shelf }, (made) => ({ kind: 'remove', copy: String(made.copy) }));
      toast(shelf ? `Added to ${nameOf(shelf)}` : 'Added to your library', { action: { label: 'Undo', run: () => void undo() } });
    } else if (shelf) void change({ kind: 'move', copy: copy.id, shelf });
    if (copy && shelf && library.placeOf(copy)) toast(`Moved to ${nameOf(shelf)}`, { action: { label: 'Undo', run: () => void change({ kind: 'restore', copy: copy.id }) } });
    tick();
    place();
    setPlaced((all) => [...all, v]);
    onPlaced?.();
  };
  const at = placing && !second ? copyIn(placing, library) : undefined;
  const near = here && library.shelves.has(here) ? here : undefined;
  return (
    <>
      <ul className={`verdicts verdicts--inhand${books.length === 1 ? ' is-one' : ''}`}>
        {told.map(({ verdict: v, told: t, n }) => {
          const copy = copyIn(v, library);
          const away = copy && statusLine(copy);
          const done = copy && placed.some((p) => p.title === v.title);
          return (
            <li key={n}>
              <VerdictCard verdict={v} told={t} library={library} big={books.length === 1}>
                {done ? null : copy && v.work ? (
                  <>
                    <Link className="chip" to={`/book/${v.work}?copy=${copy.id}`}>
                      <BookOpenText aria-hidden /> {library.placeOf(copy) && !away ? 'Show me where' : 'Open'}
                    </Link>
                    {near && library.placeOf(copy)?.shelf !== near && (
                      <button type="button" className="chip" onClick={() => put(v, near)}>
                        <MoveRight aria-hidden /> Put it on {nameOf(near)}
                      </button>
                    )}
                    <button type="button" className="chip" onClick={() => place(v)}>
                      <MoveRight aria-hidden /> {away || !library.placeOf(copy) ? 'Put it on a shelf' : 'It stands elsewhere'}
                    </button>
                    {library.placeOf(copy) && !away && (
                      <button type="button" className="chip" onClick={() => place(v, true)}>
                        <Plus aria-hidden /> This is another copy
                      </button>
                    )}
                  </>
                ) : t.item ? (
                  <Link className="chip" to={`/item/${t.item}`}>
                    <BookOpenText aria-hidden /> Look at it
                  </Link>
                ) : t.copy ? (
                  <>
                    <Link className="chip chip--main" to={`/book/${t.copy.work}?copy=${t.copy.id}`}>
                      <BookOpenText aria-hidden /> Look at yours
                    </Link>
                    <button type="button" className="chip" onClick={() => place(v)}>
                      <Plus aria-hidden /> Add this one too
                    </button>
                  </>
                ) : near ? (
                  <>
                    <button type="button" className="chip chip--main" onClick={() => put(v, near)}>
                      <Plus aria-hidden /> Add it to {nameOf(near)}
                    </button>
                    <button type="button" className="chip" onClick={() => place(v)}>
                      <Plus aria-hidden /> Add it somewhere else
                    </button>
                  </>
                ) : (
                  <button type="button" className="chip chip--main" onClick={() => place(v)}>
                    <Plus aria-hidden /> Add it to the library
                  </button>
                )}
              </VerdictCard>
            </li>
          );
        })}
      </ul>
      {placing && (
        <ShelfPicker
          library={library}
          title={at ? 'Where does it stand?' : 'Where will it stand?'}
          at={at && library.placeOf(at)?.shelf}
          onClose={() => place()}
          onPick={(shelf) => put(placing, shelf)}
          later={at ? undefined : () => put(placing)}
        />
      )}
    </>
  );
}
