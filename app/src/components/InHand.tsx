/**
 * A photo of one book, or a few, that somebody holds or has put down: what it is, whether we have it,
 * and where it goes. The answer comes from the library as it is now, so what is done shows at once.
 */
import { BookOpenText, MoveRight, Plus } from 'lucide-react';
import { useState } from 'react';
import type { Verdict } from '../api';
import type { Library } from '../data/library';
import { change } from '../data/store';
import type { Id } from '../data/types';
import { tick } from '../lib/hooks';
import { inOrder } from '../lib/verdict';
import { Link, statusLine } from './Bits';
import { ShelfPicker } from './Pickers';
import { toast } from './Toasts';
import { copyIn, VerdictCard } from './VerdictCard';

export function InHand({ library, books, onDone }: { library: Library; books: Verdict[]; /** One of them got a place. */ onDone?: () => void }) {
  const [placing, setPlacing] = useState<Verdict>();
  const told = inOrder(books, library);
  const put = (v: Verdict, shelf?: Id) => {
    const copy = copyIn(v, library);
    if (!copy) void change({ kind: 'add_book', book: v.book ?? { source: 'manual', title: v.title, authors: v.authors }, shelf });
    else if (shelf) void change({ kind: 'move', copy: copy.id, shelf });
    if (copy && shelf && library.placeOf(copy)) toast('Moved', { action: { label: 'Undo', run: () => void change({ kind: 'restore', copy: copy.id }) } });
    tick();
    setPlacing(undefined);
    onDone?.();
  };
  const at = placing && copyIn(placing, library);
  return (
    <>
      <ul className={`verdicts verdicts--inhand${books.length === 1 ? ' is-one' : ''}`}>
        {told.map(({ verdict: v, told: t, n }) => {
          const copy = copyIn(v, library);
          const away = copy && statusLine(copy);
          return (
            <li key={n}>
              <VerdictCard verdict={v} told={t} library={library} big={books.length === 1}>
                {copy && v.work ? (
                  <>
                    <Link className="chip" to={`/book/${v.work}?copy=${copy.id}`}>
                      <BookOpenText aria-hidden /> {library.placeOf(copy) && !away ? 'Show me where' : 'Open'}
                    </Link>
                    <button type="button" className="chip" onClick={() => setPlacing(v)}>
                      <MoveRight aria-hidden /> {away || !library.placeOf(copy) ? 'Put it on a shelf' : 'It stands elsewhere'}
                    </button>
                  </>
                ) : t.item ? (
                  <Link className="chip" to={`/item/${t.item}`}>
                    <BookOpenText aria-hidden /> Look at it
                  </Link>
                ) : (
                  <button type="button" className="chip chip--main" onClick={() => setPlacing(v)}>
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
          onClose={() => setPlacing(undefined)}
          onPick={(shelf) => put(placing, shelf)}
          later={at ? undefined : () => put(placing)}
        />
      )}
    </>
  );
}
