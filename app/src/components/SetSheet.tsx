/** The volumes of a set get their name in one go: tap which ones they are, give one title, and they are numbered as they stand. */
import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Library } from '../data/library';
import type { Id, Item } from '../data/types';
import { along } from '../lib/along';
import { bounds, sizeOf } from '../lib/geometry';
import { readOn, setAround } from '../lib/round';
import { plural, tidied } from '../lib/text';
import { Sheet } from './Sheet';
import { ShelfRow } from './ShelfRow';

export interface Named {
  item: Id;
  book: Record<string, unknown>;
}

const TALL = 170; // pixels

export function SetSheet({ library, item, done, onClose, onName }: { library: Library; item: Item; /** These have just got their name. */ done: Id[]; onClose: () => void; onName: (title: string, volumes: Named[]) => void }) {
  const place = library.shelves.get(item.shelf)!;
  const books = useMemo(() => along(library.itemsOn(item.shelf).filter((i) => i.kind === 'book')), [library, item.shelf]);
  const named = (i: Item) => Boolean(i.copy) || done.includes(i.id);
  const [chosen, setChosen] = useState(() => new Set(setAround(books, item, named)));
  const read = readOn(item);
  const [title, setTitle] = useState(read.title);
  const [author, setAuthor] = useState(read.author);
  const [typedFirst, setFirst] = useState<string>();
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    row.current?.querySelector(`[data-held="spine-${item.id}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [item.id]);
  const set = books.filter((i) => chosen.has(i.id));
  const first = typedFirst ?? String(library.volumeAfter(books[books.indexOf(set[0]) - 1], title) ?? 1);
  const number = (n: number) => (first ? String(Number(first) + n) : undefined);
  const tags = new Map(set.map((i, n) => [i.id, number(n) ?? '✓']));
  const [, y0, , y1] = bounds(place.shelf.polygon);
  // Not the air above the books: the larger they are, the easier a thin one is to tap.
  const high = Math.min(y1 - y0, 10 + Math.max(...books.map((i) => (i.box ? y1 - i.box[1] : sizeOf(i)[1]))));
  const toggle = (book: Item) => {
    if (named(book) || book.kind !== 'book') return;
    const { id } = book;
    setChosen((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const name = tidied(title);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const authors = tidied(author).split(/\s*&\s*/).filter(Boolean);
    onName(
      name,
      set.map((i, n) => ({ item: i.id, book: { source: 'manual', title: name, authors, set_name: name, volume: number(n) } })),
    );
  };
  return (
    <Sheet title="Which books are the set?" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <p className="hint">Tap a book to add it or leave it out.</p>
        <div className="wall setrow" ref={row}>
          <ShelfRow library={library} place={place} scale={TALL / high} headroom={high} tags={tags} onPick={toggle} slips={false} eager />
        </div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title of the set" aria-label="Title of the set" autoComplete="off" autoCapitalize="words" />
        <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" aria-label="Author" autoComplete="off" autoCapitalize="words" />
        <label className="setrow__first">
          <span>
            Number of the first one
            <small>Leave it empty if they have no numbers</small>
          </span>
          <input inputMode="numeric" value={first} onChange={(e) => setFirst(e.target.value.replace(/\D/g, '').slice(0, 3))} autoComplete="off" />
        </label>
        <button className="button" disabled={name.length < 2 || !set.length}>
          Name {plural(set.length, 'book')}
        </button>
      </form>
    </Sheet>
  );
}
