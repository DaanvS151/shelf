/** Putting a book in the library by hand: which one, and where it stands. */
import { useState } from 'react';
import type { Library } from '../data/library';
import { changeWithUndo } from '../data/store';
import type { Candidate, Id } from '../data/types';
import { seriesOf } from '../lib/wishes';
import { BookPicker, ShelfPicker } from './Pickers';
import { toast } from './Toasts';

export function AddBook({ library, title = '', onClose, onAdded }: { library: Library; title?: string; onClose: () => void; onAdded?: () => void }) {
  const [book, setBook] = useState<Candidate>();
  const add = (which: Candidate, shelf?: Id) => {
    const undo = changeWithUndo({ kind: 'add_book', book: which.raw, shelf });
    toast(`${which.title} is in your library`, { action: { label: 'Undo', run: () => void undo() } });
    onClose();
    onAdded?.();
  };
  const pick = (which: Candidate) => (library.data.units.length ? setBook(which) : add(which));
  // The first question stays open under the second, so going back finds it as it was left.
  return (
    <>
      <BookPicker title="Which book do you have?" start={title} eager library={library} onClose={onClose} onPick={pick} />
      {book && <ShelfPicker library={library} title={`Where does ${book.title} stand?`} series={seriesOf(library, book)} onClose={() => setBook(undefined)} onPick={(shelf) => add(book, shelf)} later={() => add(book)} />}
    </>
  );
}
