import { describe, expect, it, vi } from 'vitest';
import { Library, type Book } from '../data/library';
import type { Author, Copy, Item, Snapshot, Work } from '../data/types';

vi.mock('../data/store', () => ({}));
vi.mock('../api', () => ({ api: {} }));
const { aloud, blurb, draw, eraOf, glide, hide, lengthOf, parcels, reached, rowTo, secretOf, sentences, sortOf, surprises, wrap } = await import('./surprise');

const shelf = (id: string) => ({ id, unit: 'u', kind: 'shelf', order: 0 });
/** Every book stands on the shelf that `on` gives it, 30 mm thick, or is nowhere. */
const home = (works: (Partial<Work> & { id: string; title: string; on?: string | null; copy?: Partial<Copy> })[], authors: Partial<Author>[] = [], more: object = {}) =>
  new Library({
    me: 'me', people: [], rooms: [{ id: 'r', name: 'Study' }], wishlist: [], series: [], states: [], memories: [],
    units: [{ id: 'u', room: 'r', name: 'Bookcase', compartments: ['one', 'two', 'three'].map(shelf) }],
    authors, works,
    copies: works.map(({ id, copy }) => ({ id: `c-${id}`, work: id, status: 'on_shelf', ...copy })),
    items: works.filter((w) => w.on !== null).map(({ id, on = 'one' }, n) => ({ id: `i-${id}`, copy: `c-${id}`, kind: 'book', shelf: on, box: [n * 30, 0, n * 30 + 30, 200], image: `${id}.webp`, where: { room: 'Study', unit: 'Bookcase', shelf: on } }) as unknown as Item),
    ...more,
  } as unknown as Snapshot);
const work = (about: string, title = 'The Glass Harbour', author = 'Marta Quill') => home([{ id: 'w', title, authors: ['a'], about, kinds: ['crime'] }], [{ id: 'a', name: author }]);
const clue = (...args: Parameters<typeof work>) => {
  const library = work(...args);
  const parcel = wrap(library, library.book('w')!);
  return parcel && aloud(parcel.about, '[]');
};

describe('what is hidden on the label', () => {
  it('blots out the names of the people in it', () => {
    expect(clue('Edda Marsh keeps a small shop in Dublin. One night in 1951 her brother Tobias does not come home.')).toBe('[] keeps a small shop in Dublin. One night in 1951 her brother [] does not come home.');
    expect(clue('A young doctor from Norway falls in love with Mrs Pellworthy, who has buried three husbands.')).toBe('A young doctor from Norway falls in love with Mrs [], who has buried three husbands.');
    expect(clue("Quennell's daughter has run away, and nobody in the village will say where she went.")).toBe("[]'s daughter has run away, and nobody in the village will say where she went.");
  });

  it('takes a name with its small words and points as one', () => {
    const secret = secretOf({ work: { id: 'w', title: 'Home', about: 'It is about J. T. van der Berg and nobody else.' }, authors: [] });
    expect(aloud(hide('It is about J. T. van der Berg and nobody else.', secret).bits, '[]')).toBe('It is about [] and nobody else.');
  });

  it('blots out the words of the title, bent as well', () => {
    expect(clue('An old sailor builds a boat for the harbours of the north, and teaches a deaf boy to steer it.')).toBe('An old sailor builds a boat for the [] of the north, and teaches a deaf boy to steer it.');
    expect(clue('Glass is all they make in the town, and the owner of the works pays badly and hits people.')).not.toMatch(/glass/i);
  });

  it('does not use a sentence with the title in it, or with who wrote it', () => {
    expect(clue('The Glass Harbour is about a pilot who loses his licence and goes to live on a small island.')).toBeUndefined();
    expect(clue('In this tale by Quill a pilot loses his licence and goes to live on a small island in the north.')).toBeUndefined();
    expect(clue('A new novel by Marta Quill. A pilot loses his licence and goes to live on a small island in the north.')).toBe('A pilot loses his licence and goes to live on a small island in the north.');
  });

  it('leaves out what is about the book and what hangs in the air', () => {
    expect(clue('It was published in 1951 and won a prize for the best novel of the year.')).toBeUndefined();
    expect(clue('This novel has been translated many times. He goes back to the farm and finds that everybody has left it.')).toBeUndefined();
    expect(clue('')).toBeUndefined();
    expect(clue('Short.')).toBeUndefined();
  });

  it('keeps places, months and wars that everybody knows', () => {
    expect(clue('In June 1944 a nurse from New York is sent to a hospital in France, during the Second World War.')).toBe('In June 1944 a nurse from New York is sent to a hospital in France, during the Second World War.');
    expect(clue('In 1950 a teacher called June Harrow moves to a farm in Wales and starts a school there.')).toBe('In 1950 a teacher called [] moves to a farm in Wales and starts a school there.');
  });

  it('shows the same with the names in it afterwards', () => {
    const library = work('Edda Marsh keeps a small shop in Dublin, and buys what other people have stolen.');
    expect(wrap(library, library.book('w')!)!.told).toBe('Edda Marsh keeps a small shop in Dublin, and buys what other people have stolen.');
  });

  it('does not end a sentence after "Mr." or an initial', () => {
    expect(sentences('Mr. Tolliver waits. J. R. Hart comes at ten! Does he? Yes.')).toEqual(['Mr. Tolliver waits.', 'J. R. Hart comes at ten!', 'Does he? Yes.'].flatMap((s) => (s.startsWith('Does') ? ['Does he?', 'Yes.'] : [s])));
  });
});

describe('the other clues', () => {
  const book = (more: Partial<Work>, author: Partial<Author> = { name: 'Marta Quill' }) => {
    const library = home([{ id: 'w', title: 'Home', authors: ['a'], ...more }], [{ id: 'a', ...author }]);
    return library.book('w')!;
  };
  it('says when it is from', () => {
    expect(eraOf(book({ year: 1934 }))).toBe('From the 1930s');
    expect(eraOf(book({ year: 2004 }))).toBe('From the 2000s');
    expect(eraOf(book({ year: 1903 }))).toBe('From about 1900');
    expect(eraOf(book({}))).toBeUndefined();
    expect(eraOf(book({ year: 1995 }, { name: 'Quill', died: '1870' }))).toBeUndefined(); // the year of a printing
  });
  it('says how long it is, by its pages or else by its spine', () => {
    expect(lengthOf(book({ pages: 90 }))).toBe('Read in an evening');
    expect(lengthOf(book({ pages: 200 }))).toBe('Read in a weekend');
    expect(lengthOf(book({ pages: 900 }))).toBe('A very long one');
    expect(lengthOf(book({}))).toBe('A long one'); // 30 mm
  });
  it('says what kind it is', () => {
    expect(sortOf(book({ kinds: ['modern', 'crime', 'afrikaans'] }))).toBe('A crime story in Afrikaans');
    expect(sortOf(book({ kinds: ['plays'], about: 'A tragedy about a king.' }))).toBe('A play');
    expect(sortOf(book({ kinds: [] }))).toBe('');
  });
  it('tells one or two whole sentences', () => {
    expect(blurb(book({ about: 'A man loses his hat. He finds another. Then it rains.' }), 60)).toBe('A man loses his hat. He finds another.');
    expect(blurb(book({}))).toBe('');
  });
});

describe('which book it is', () => {
  const many = (n: number, more: (n: number) => object = () => ({})) => home(Array.from({ length: n }, (_, i) => ({ id: `w${i}`, title: `Title ${i}`, kinds: ['crime'], on: ['one', 'two', 'three'][i % 3], ...more(i) })));
  it('never gives the same one twice in a row', () => {
    for (const size of [2, 3, 12]) {
      const books = surprises(many(size));
      const before: string[] = [];
      for (let n = 0; n < 60; n++) before.push(draw(books, before)!.work.id);
      expect(before.some((id, n) => id === before[n - 1])).toBe(false);
      expect(new Set(before).size).toBe(size);
    }
    expect(draw([], [])).toBeUndefined();
    expect(draw(surprises(many(1)), ['w0'])?.work.id).toBe('w0');
  });
  it('takes books that are at home and not read, and no cookbooks', () => {
    const library = home(
      Array.from({ length: 20 }, (_, i) => ({ id: `w${i}`, title: `Title ${i}`, kinds: [i === 3 ? 'food' : 'crime'], copy: { status: i === 4 ? 'lent' : 'on_shelf' } as Partial<Copy> })),
      [],
      { states: [{ user: 'me', work: 'w5', status: 'read' }, { user: 'me', work: 'w6', status: 'want' }] },
    );
    const ids = surprises(library).map((b: Book) => b.work.id);
    expect(ids).toHaveLength(17);
    expect(ids).toContain('w6');
    for (const id of ['w3', 'w4', 'w5']) expect(ids).not.toContain(id);
    expect(surprises(library, 'food')).toHaveLength(0);
  });
  it('still has something when they have read it all', () => {
    const library = home([{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], [], { states: [{ user: 'me', work: 'a', status: 'read' }] });
    expect(surprises(library)).toHaveLength(2);
  });
  it('wraps other books than those that were here, until there are no others', () => {
    const about = (i: number) => ({ about: `A sailor finds ${i + 2} coins on the beach and does not tell anybody in the village about them.` });
    const library = many(5, about);
    const first = parcels(library, 3, []).map((p) => p.book.work.id);
    const then = parcels(library, 3, first).map((p) => p.book.work.id);
    expect(new Set([...first, ...then.slice(0, 2)]).size).toBe(5);
    expect(then[2]).toBe(first[0]);
    expect(parcels(home([]), 3, [])).toEqual([]);
  });
});

describe('the wheel', () => {
  it('ends at the book, among its own neighbours', () => {
    const library = home(Array.from({ length: 30 }, (_, i) => ({ id: `w${i}`, title: `Title ${i}`, on: i < 10 ? 'one' : 'two' })));
    const { row, at } = rowTo(library, library.book('w4')!, 20, 8)!;
    expect(row).toHaveLength(29);
    expect(row[at].id).toBe('i-w4');
    expect(row.slice(at - 4, at + 6).map((i) => i.id)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9'].map((id) => `i-${id}`));
  });
  it('goes round with only a few books, and does nothing with one', () => {
    const library = home([{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]);
    expect(rowTo(library, library.book('a')!, 20, 8)!.row).toHaveLength(29);
    const one = home([{ id: 'a', title: 'A' }]);
    expect(rowTo(one, one.book('a')!, 20, 8)!.row).toHaveLength(1);
    const nowhere = home([{ id: 'a', title: 'A', on: null }]);
    expect(rowTo(nowhere, nowhere.book('a')!, 20, 8)).toBeUndefined();
  });
  it('slows down and never goes back', () => {
    const way = glide(60);
    expect([way[0], way[60]]).toEqual([0, 1]);
    const steps = way.slice(1).map((w, n) => w - way[n]);
    expect(steps.every((s) => s >= 0)).toBe(true);
    expect(steps[8]).toBeGreaterThan(steps[40] * 4);
    const when = reached([0.1, 0.5, 0.99], way);
    expect(when[0]).toBeLessThan(when[1]);
    expect(when[2]).toBeGreaterThan(0.6);
  });
});
