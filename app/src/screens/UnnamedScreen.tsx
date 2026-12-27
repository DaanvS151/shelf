/** All books without a name together, shelf by shelf: pointed out where they stand, and each to be named without leaving the page. */
import { Camera, Check, ChevronRight, PenLine, X } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { api } from '../api';
import { Empty, Link, Section, TopBar } from '../components/Bits';
import { BookPicker, UnitDrawing } from '../components/Pickers';
import { ShelfCamera } from '../components/ShelfCamera';
import { ShelfRow } from '../components/ShelfRow';
import { Spine } from '../components/Spine';
import type { Library, Place } from '../data/library';
import type { Id, Item } from '../data/types';
import { useAnswers } from '../lib/answers';
import { SHADES } from '../lib/coverage';
import { bounds, sizeOf } from '../lib/geometry';
import { guessOf, lacking, nameless, readOn } from '../lib/round';
import { reducedMotion } from '../lib/router';
import { couldBe } from '../lib/same';
import { capital, plural, shelfFirst } from '../lib/text';

const TALL = 190; // pixels, of a shelf
const LONG = 210; // of the longest spine in the list
const THICK = 40; // and of the thickest

const spot = (shelf: Id) => `shelf-${shelf}`;

export default function UnnamedScreen({ library }: { library: Library }) {
  const { answered, settle } = useAnswers((steps) => nameless(library, steps.map((s) => s.id)).length > 0);
  const [naming, setNaming] = useState<Item>();
  const done = answered.join();
  const shelves = useMemo(() => nameless(library, done ? done.split(',') : []), [library, done]);
  const left = shelves.reduce((n, { books }) => n + books.length, 0);
  const all = library.data.items.filter((i) => i.kind === 'book').length;
  const onShelf = new Map(shelves.map(({ place, books }) => [place.shelf.id, books]));

  const name = (item: Item, title: string, book?: Record<string, unknown>) => settle(`Noted: ${title}`, [[item.id, () => api.accept(item.id, book)]]);
  const notABook = (item: Item) => settle('Not a book', [[item.id, () => api.notABook(item.id)]]);
  const to = (shelf: Id) => document.getElementById(spot(shelf))?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });

  if (!left) {
    return (
      <main>
        <TopBar title="Books without a name" back="/" />
        <Empty title="Every book has a name">
          <p className="buttons">
            <Link className="button" to="/" replace>
              To the library
            </Link>
          </p>
        </Empty>
      </main>
    );
  }
  const options = naming && [...(naming.question?.options ?? []).filter((o) => couldBe(o, naming.label)), ...lacking(library, naming)];
  const read = naming && readOn(naming);
  return (
    <main className="unnamed">
      <TopBar title="Books without a name" back="/" />
      <div className="page">
        <div className="stack">
          <p>
            <b>{left}</b> of your {plural(all, 'book')} {left === 1 ? 'has' : 'have'} no name yet. They are the bright ones on each shelf. Tap one if you know it.
          </p>
          <Link to="/review?all" className="textlink">
            <PenLine aria-hidden /> Go through them one at a time
          </Link>
        </div>
        {library.data.units
          .filter((unit) => unit.compartments.some((c) => onShelf.has(c.id)))
          .map((unit) => (
            <Section key={unit.id} title={capital(unit.name)} more={<span className="unnamed__sum">{unit.compartments.reduce((n, c) => n + (onShelf.get(c.id)?.length ?? 0), 0)}</span>}>
              {unit.compartments.length > 1 && (
                <UnitDrawing unit={unit} onPick={to} fill={(id) => (onShelf.has(id) ? SHADES.todo : library.itemsOn(id).length ? SHADES.done : undefined)} label={(id) => String(onShelf.get(id)?.length ?? '')} />
              )}
              {shelves
                .filter(({ place }) => place.unit.id === unit.id)
                .map(({ place, books }) => (
                  <Shelf key={place.shelf.id} library={library} place={place} books={books} onName={setNaming} onYes={name} onNot={notABook} />
                ))}
            </Section>
          ))}
      </div>
      {naming && (
        <BookPicker
          title="Which book is it?"
          item={naming}
          library={library}
          start={read?.title}
          by={read?.author}
          options={options}
          onClose={() => setNaming(undefined)}
          onPick={(book) => {
            setNaming(undefined);
            name(naming, book.title, book.raw);
          }}
        />
      )}
    </main>
  );
}

interface ShelfProps {
  library: Library;
  place: Place;
  books: Item[];
  onName: (item: Item) => void;
  onYes: (item: Item, title: string, book?: Record<string, unknown>) => void;
  onNot: (item: Item) => void;
}

/** One shelf as it stands, with a number on every book that has no name; and those books again below it, large enough to read. */
function Shelf({ library, place, books, onName, onYes, onNot }: ShelfProps) {
  const { shelf, unit } = place;
  const here = library.itemsOn(shelf.id).filter((i) => i.kind === 'book');
  const [, y0, , y1] = bounds(shelf.polygon);
  const high = Math.min(y1 - y0, 10 + Math.max(...here.map((i) => (i.box ? y1 - i.box[1] : sizeOf(i)[1]))));
  const tags = useMemo(() => new Map(books.map((i, n) => [i.id, String(n + 1)])), [books]);
  const title = capital(shelfFirst(shelf.name)) || capital(unit.name);
  return (
    <section className="unnamed__shelf" id={spot(shelf.id)} aria-label={title}>
      <header>
        <h3>{title}</h3>
        <span>
          {books.length} of {here.length}
        </span>
      </header>
      <div className="wall setrow">
        <ShelfRow library={library} place={place} scale={TALL / high} headroom={high} tags={tags} onPick={(item) => tags.has(item.id) && onName(item)} slips={false} />
      </div>
      <ol>
        {books.map((item, n) => (
          <Row key={item.id} item={item} n={n + 1} guess={guessOf(library, item)} onName={onName} onYes={onYes} onNot={onNot} />
        ))}
      </ol>
      <ShelfCamera shelf={shelf.id} className="textlink">
        <Camera aria-hidden /> Take a closer photo of this shelf
      </ShelfCamera>
    </section>
  );
}

type RowProps = Pick<ShelfProps, 'onName' | 'onYes' | 'onNot'> & { item: Item; n: number; guess: ReturnType<typeof guessOf> };

const Row = memo(
  function Row({ item, n, guess, onName, onYes, onNot }: RowProps) {
    const [thick, long] = sizeOf(item);
    const read = readOn(item);
    const seen = guess ? `${guess.title}?` : read.title || (read.author && `By ${read.author}`);
    return (
      <li>
        <button type="button" className="unnamed__book" aria-label={`Name book ${n}${seen ? `: ${seen}` : ''}`} onClick={() => onName(item)}>
          <i>{n}</i>
          <span className="unnamed__spine">
            <Spine item={item.cut ? { ...item, image: item.cut } : item} title={seen || '?'} scale={Math.min(LONG / long, THICK / thick)} lying />
          </span>
          <span className="unnamed__seen">{seen || 'Nothing to read'}</span>
          {!guess && <ChevronRight aria-hidden />}
        </button>
        {guess && (
          <button type="button" className="round" aria-label={`Yes, ${n} is ${guess.title}`} onClick={() => onYes(item, guess.title, item.question ? undefined : guess.raw)}>
            <Check />
          </button>
        )}
        <button type="button" className="round" aria-label={`${n} is not a book`} onClick={() => onNot(item)}>
          <X />
        </button>
      </li>
    );
  },
  (a, b) => a.item === b.item && a.n === b.n && a.guess === b.guess,
);
