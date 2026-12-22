/** Putting a book in the library by hand: which one, and where it stands. */
import { useState } from 'react';
import type { Library } from '../data/library';
import { change } from '../data/store';
import type { Candidate, Id } from '../data/types';
import { BookPicker, ShelfPicker } from './Pickers';
import { toast } from './Toasts';

export function AddBook({ library, title = '', onClose }: { library: Library; title?: string; onClose: () => void }) {
  const [book, setBook] = useState<Candidate>();
  const add = (shelf?: Id) => {
    void change({ kind: 'add_book', book: book!.raw, shelf });
    toast(`${book!.title} is in your library`);
    onClose();
  };
  if (!book) return <BookPicker title="Which book do you have?" start={title} eager onClose={onClose} onPick={setBook} />;
  return <ShelfPicker library={library} title={`Where does ${book.title} stand?`} onClose={onClose} onPick={add} later={() => add()} />;
}
