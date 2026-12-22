/** Putting a book in the library by hand: which one, and where it stands. */
import { useState } from 'react';
import type { Library } from '../data/library';
import { change } from '../data/store';
import type { Candidate, Id } from '../data/types';
import { BookPicker, ShelfPicker } from './Pickers';
import { toast } from './Toasts';

export function AddBook({ library, title = '', onClose }: { library: Library; title?: string; onClose: () => void }) {
  const [book, setBook] = useState<Candidate>();
  const add = (which: Candidate, shelf?: Id) => {
    void change({ kind: 'add_book', book: which.raw, shelf });
    toast(`${which.title} is in your library`);
    onClose();
  };
  const pick = (which: Candidate) => (library.data.units.length ? setBook(which) : add(which));
  if (!book) return <BookPicker title="Which book do you have?" start={title} eager library={library} onClose={onClose} onPick={pick} />;
  return <ShelfPicker library={library} title={`Where does ${book.title} stand?`} onClose={onClose} onPick={(shelf) => add(book, shelf)} later={() => add(book)} />;
}
