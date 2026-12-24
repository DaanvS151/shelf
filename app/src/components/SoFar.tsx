/** How far you are in the story you are reading, and the way to the librarian who tells what came before that. */
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import type { Book, Library } from '../data/library';
import { change } from '../data/store';
import type { Reading } from '../data/types';
import { nameOf, useRoom } from '../lib/persona';
import { isUnderway, storyQuestions } from '../lib/story';
import { capital } from '../lib/text';
import { Link } from './Bits';
import { Sheet } from './Sheet';

const LONGEST = 120; // characters

/** "So far: chapter 10", to tap when you have read on. */
export function Reached({ mine: { work, reached } }: { mine: Reading }) {
  const [open, setOpen] = useState(false);
  const save = (reached: string) => {
    setOpen(false);
    void change({ kind: 'reading', work, reached });
  };
  return (
    <>
      <button type="button" className="textlink readwhen" onClick={() => setOpen(true)}>
        {reached ? `So far: ${reached}` : 'How far are you?'}
        {reached && <Pencil aria-label="Change how far you are" />}
      </button>
      {open && <Say reached={reached} onSave={save} onClose={() => setOpen(false)} />}
    </>
  );
}

function Say({ reached = '', onSave, onClose }: { reached?: string; onSave: (reached: string) => void; onClose: () => void }) {
  const [text, setText] = useState(reached);
  const room = useRoom();
  return (
    <Sheet title="How far are you?" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onSave(text.trim());
        }}
      >
        <input
          id="reached"
          data-first
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={({ target }) => target.setSelectionRange(text.length, text.length)} // "chapter 10" becomes "chapter 11"
          maxLength={LONGEST}
          placeholder="Chapter 10, or page 212"
          aria-label="How far you are"
          autoComplete="off"
          enterKeyHint="done"
        />
        <p className="hint">Or say what has just happened. {capital(nameOf(room))} can then tell you who is who and what came before, and nothing that is still to come.</p>
        <button className="button" disabled={!text.trim()}>
          Save
        </button>
        {reached && (
          <button type="button" className="textlink" onClick={() => onSave('')}>
            Remove it
          </button>
        )}
      </form>
    </Sheet>
  );
}

const askAbout = (book: Book, question: string) => `/ask?about=${encodeURIComponent(`book:${book.work.id}`)}&q=${encodeURIComponent(question)}`;

/** On the page of the book: "Where was I?", and of a later volume "What happened before this one?". */
export function StoryChips({ library, book }: { library: Library; book: Book }) {
  const questions = storyQuestions(library, book);
  if (!questions.length) return null;
  return (
    <div className="chips storychips">
      {questions.map((question) => (
        <Link key={question} to={askAbout(book, question)}>
          {question}
        </Link>
      ))}
    </div>
  );
}

/** Under a book you are reading in a list: how far you are, and "Where was I?" once that is known. */
export function Bookmark({ library, book }: { library: Library; book: Book }) {
  if (!isUnderway(book)) return null;
  const [question] = book.mine!.reached ? storyQuestions(library, book) : [];
  return (
    <div className="bookmark">
      <Reached mine={book.mine!} />
      {question && (
        <Link className="textlink" to={askAbout(book, question)}>
          {question}
        </Link>
      )}
    </div>
  );
}
