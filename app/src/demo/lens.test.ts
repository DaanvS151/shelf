import { describe, expect, it, vi } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { check, look } from './lens';
import { found, type Raw } from './shelf';

/** Dune (1 of 6) and Northern Lights (1 of 3) stand here, Emma inside a collection, and Stoner is wished for. */
const home = (more: Partial<Snapshot> = {}) =>
  new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], items: [], states: [],
    authors: ['Frank Herbert', 'Jane Austen', 'Philip Pullman', 'John Williams'].map((name) => ({ id: name, name })),
    works: [
      { id: 'dune', title: 'Dune', authors: ['Frank Herbert'], year: 1965 },
      { id: 'novels', title: 'The Complete Novels', authors: ['Jane Austen'] },
      { id: 'emma', title: 'Emma', authors: ['Jane Austen'] },
      { id: 'lights', title: 'Northern Lights', authors: ['Philip Pullman'] },
    ],
    copies: [{ id: 'c1', work: 'dune', status: 'on_shelf' }, { id: 'c2', work: 'novels', status: 'on_shelf', contents: ['emma'] }, { id: 'c3', work: 'lights', status: 'on_shelf' }],
    series: [
      { id: 's1', name: 'Dune', volumes: ['Dune', 'Dune Messiah', 'Children of Dune', 'God Emperor of Dune'].map((title, n) => ({ title, number: n + 1, work: n ? undefined : 'dune' })) },
      { id: 's2', name: 'His Dark Materials', volumes: ['Northern Lights', 'The Subtle Knife', 'The Amber Spyglass'].map((title, n) => ({ title, number: n + 1, work: n ? undefined : 'lights' })) },
    ],
    wishlist: [{ id: 'w', title: 'Stoner', authors: ['John Williams'] }],
    ...more,
  });
const lens = (read: Raw, library = home()) => check(found(read), library, read);

describe('a book held up to the camera', () => {
  it('is one we have, with its name and copies as the library knows them', () => {
    expect(lens({ title: 'DUNE', authors: ['F. Herbert'], confidence: 0.9, box: { x0: 10, y0: 20, x1: 300, y1: 900 } })).toMatchObject({
      verdict: 'have', title: 'Dune', authors: ['Frank Herbert'], work: 'dune', copies: ['c1'], confidence: 0.9, box: [10, 20, 300, 900],
      series: { name: 'Dune', number: 1, have: [1], missing: [2, 3, 4], of: 4 },
    });
  });

  it('is one we have in a finer edition too, but not when it is made after the book', () => {
    for (const title of ['Dune: Deluxe', 'Dune: The Collector’s Edition', 'Dune (Dune, 1)', 'Dune (Dune Bk. 1)']) expect(lens({ title, authors: ['Frank Herbert'] }).verdict, title).toBe('have');
    expect(lens({ title: 'Dune: The Graphic Novel', authors: ['Frank Herbert', 'Brian Herbert'] }).verdict).toBe('new');
  });

  it('is one we have inside another book', () => {
    expect(lens({ title: 'Emma', authors: ['Jane Austen'] })).toMatchObject({ verdict: 'inside', work: 'emma', copies: ['c2'] });
  });

  it('is one we have when it holds the same works as a collection of ours', () => {
    const { data } = home();
    const library = home({ works: [...data.works, { id: 'persuasion', title: 'Persuasion', authors: ['Jane Austen'] }], copies: [{ id: 'c2', work: 'novels', status: 'on_shelf', contents: ['emma', 'persuasion'] }] });
    for (const title of ['Emma; Persuasion', 'Persuasion / Emma', 'Emma and Persuasion']) expect(lens({ title, authors: ['Jane Austen'] }, library), title).toMatchObject({ verdict: 'have', title, as: 'The Complete Novels', copies: ['c2'] });
    expect(lens({ title: 'Emma; Sanditon; Lady Susan', authors: ['Jane Austen'] }, library).verdict).not.toBe('have');
  });

  it('is one we have with its title in numbers, or after the name of its writer', () => {
    const library = home({ works: [{ id: 'dune', title: 'Nineteen Eighty-Four', authors: ['Frank Herbert'] }], series: [] });
    for (const title of ['1984', 'Frank Herbert: Nineteen Eighty-Four']) expect(lens({ title, authors: ['Frank Herbert'] }, library).verdict, title).toBe('have');
  });

  it('is the one that is looked for, of two with the same title', () => {
    const one = home();
    const two = new Library({ ...one.data, works: [...one.data.works, { id: 'other', title: 'Dune', authors: [] }], copies: [...one.data.copies, { id: 'c9', work: 'other', status: 'on_shelf' }] });
    const read = { title: 'Dune', authors: [] };
    expect(check(found(read), two, read)).toMatchObject({ work: 'dune' });
    expect(check(found(read), two, read, 'other')).toMatchObject({ work: 'other', copies: ['c9'] });
  });

  it('is not ours because a book of that name is', () => {
    expect(lens({ title: 'Dune', authors: ['Somebody Else'] }).verdict).toBe('new');
  });

  it('fills a gap in a series we collect, by its number or by its title', () => {
    expect(lens({ title: 'Children of Dune', authors: ['Frank Herbert'], series: 'Dune series', volume: '3' })).toMatchObject({ verdict: 'missing', series: { id: 's1', number: 3, have: [1] } });
    expect(lens({ title: 'Children of Dune', authors: ['Frank Herbert'], series: 'Dune' })).toMatchObject({ verdict: 'missing', series: { number: 3 } });
  });

  it('is on the wish list', () => {
    expect(lens({ title: 'Stoner', authors: ['John Williams'] }).verdict).toBe('wished');
  });

  it('fills that gap still when it is on the wish list', () => {
    const { data } = home();
    const library = home({ works: [...data.works, { id: 'messiah', title: 'Dune Messiah', authors: ['Frank Herbert'] }], wishlist: [{ id: 'w2', title: 'Dune Messiah', authors: ['Frank Herbert'], work: 'messiah' }] });
    expect(lens({ title: 'Dune Messiah', authors: ['Frank Herbert'] }, library)).toMatchObject({ verdict: 'wished', series: { number: 2, have: [1] } });
  });

  it('is new, and tells which series it belongs to', () => {
    const answer = lens({ title: 'Mort', authors: ['Terry Pratchett'], series: 'Discworld', volume: 4, year: 1987 });
    expect(answer).toMatchObject({ verdict: 'new', title: 'Mort', year: 1987, series: { name: 'Discworld', position: '4', have: [] } });
    expect(answer.book).toMatchObject({ title: 'Mort', authors: ['Terry Pratchett'] }); // to add it, or wish for it
    expect(answer.copies).toBeUndefined();
  });

  it('is judged in an empty library too', () => {
    const empty = home({ works: [], copies: [], series: [], wishlist: [] });
    expect(lens({ title: 'Dune', authors: ['Frank Herbert'] }, empty).verdict).toBe('new');
  });

  it('is new again when we had it and gave it away', () => {
    expect(lens({ title: 'Dune', authors: ['Frank Herbert'] }, home({ copies: [], series: [] })).verdict).toBe('new');
  });

  it('fills no gap when we have that volume under another title', () => {
    expect(lens({ title: 'The Golden Compass', authors: ['Philip Pullman'], series: 'His Dark Materials', volume: '1' }).verdict).not.toBe('missing');
  });

  it('fills no gap when that volume is part of a book we have', () => {
    const { data } = home();
    const library = home({
      works: [...data.works, { id: 'rings', title: 'The Lord of the Rings', authors: ['J. R. R. Tolkien'] }],
      authors: [...data.authors, { id: 'J. R. R. Tolkien', name: 'J. R. R. Tolkien' }],
      copies: [...data.copies, { id: 'c4', work: 'rings', status: 'on_shelf' }],
      series: [{ id: 's3', name: 'The Lord of the Rings', volumes: ['The Fellowship of the Ring', 'The Two Towers', 'The Return of the King'].map((title, n) => ({ title, number: n + 1, inside: 'rings' })) }],
    });
    expect(lens({ title: 'The Two Towers', authors: ['J. R. R. Tolkien'], series: 'The Lord of the Rings', volume: '2' }, library).verdict).not.toBe('missing');
  });
});

describe('an answer that is no list of books', () => {
  const answers = (answer: unknown) => {
    vi.stubGlobal('window', { claude: { use: async () => ({ json: async () => answer }) } });
    vi.stubGlobal('createImageBitmap', async () => ({ width: 800, height: 600, close: () => {} }));
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage: () => {} }), toBlob: (done: (b: Blob) => void) => done(new Blob()) }) });
    return look(new Blob(['photo']), home(), '');
  };

  it.each([[null], [[]], [{}], [{ books: null }], [{ books: { title: 'Dune' } }]])('is a reason to try again: %j', async (answer) => {
    await expect(answers(answer)).rejects.toThrow('Claude didn’t answer. Try again in a moment.');
  });

  it('is used as far as it is one', async () => {
    const books = await answers({ books: [null, 'Dune', { title: 7 }, { title: 'Dune', authors: [null, 'Frank Herbert'], series: [null, 1961] }] });
    expect(books).toMatchObject([{ title: 'Dune', verdict: 'have' }]);
  });
});
