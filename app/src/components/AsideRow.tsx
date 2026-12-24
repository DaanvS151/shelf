/** A copy that isn't on its shelf, with the button that puts it back, or on a shelf when it never had one. */
import { useState, type ReactNode } from 'react';
import type { Library } from '../data/library';
import type { Copy } from '../data/types';
import { putBack, putOn } from '../lib/placing';
import { BookRow } from './Bits';
import { ShelfPicker } from './Pickers';

export function AsideRow({ library, copy, children }: { library: Library; copy: Copy; /** What stands under it. */ children?: ReactNode }) {
  const [placing, setPlacing] = useState(false);
  const book = library.book(copy.work);
  const placeless = copy.status === 'on_shelf';
  if (!book) return null;
  return (
    <li className="volume">
      <BookRow book={book} copy={copy} note={placeless ? false : undefined} />
      <button type="button" className="chip" aria-label={placeless ? `Put ${book.work.title} on a shelf` : `${book.work.title} is back`} onClick={() => (placeless ? setPlacing(true) : putBack(library, copy))}>
        {placeless ? 'Put on a shelf' : "It's back"}
      </button>
      {children}
      {placing && (
        <ShelfPicker
          library={library}
          title="Where does it stand?"
          series={library.seriesWith(copy.work)[0]?.id}
          onClose={() => setPlacing(false)}
          onPick={(shelf) => {
            setPlacing(false);
            putOn(library, copy, shelf);
          }}
        />
      )}
    </li>
  );
}
