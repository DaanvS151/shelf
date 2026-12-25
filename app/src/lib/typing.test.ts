import { describe, expect, it, vi } from 'vitest';
import type { LookedUp } from '../api';
import { Library } from '../data/library';
import type { Item } from '../data/types';
import { checkCandidate } from './have';
import { halfNumber, meant, typed } from './typing';

// The pieces that write a place also draw links; nobody taps one here.
vi.mock('./router', () => ({ go: () => {}, goBack: () => {}, carriedAs: () => 'spine', reducedMotion: () => true }));

const DUNE = '9780441172719';
const where: Item['where'] = { room: 'Study', unit: 'White bookcase', shelf: 'top shelf', spot: '', label: 'A-1' };
const library = new Library({
  format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], states: [],
  authors: [{ id: 'fh', name: 'Frank Herbert' }, { id: 'ja', name: 'Jane Austen' }],
  works: [{ id: 'dune', title: 'Dune', authors: ['fh'] }, { id: 'novels', title: 'The Complete Novels', authors: ['ja'] }, { id: 'emma', title: 'Emma', authors: ['ja'] }],
  copies: [{ id: 'c1', work: 'dune', status: 'lent', isbn: DUNE }, { id: 'c2', work: 'novels', status: 'on_shelf', contents: ['emma'] }],
  series: [{ id: 's', name: 'Dune', volumes: [{ title: 'Dune', number: 1, work: 'dune' }, { title: 'Dune Messiah', number: 2 }] }],
  wishlist: [{ id: 'w', title: 'Piranesi', authors: ['Susanna Clarke'] }],
  items: [{ id: 'i', copy: 'c2', kind: 'book', shelf: 'x', where }, { id: 'spine', kind: 'book', shelf: 'x', label: 'Shantaram', where }],
});
const said = (text: string, looks?: LookedUp[]) => {
  const { books, sure, near } = typed(text, library, looks);
  return { books: books.map((v) => [v.title, v.verdict]), sure, near: near.length };
};

describe('do I have it, typed', () => {
  it.each([
    ['a title', 'dune', ['Dune', 'have']],
    ['its number', 'ISBN 0-441-17271-7', ['Dune', 'have']],
    ['a book in a collection', 'Emma', ['Emma', 'inside']],
    ['a volume that is missing', 'Dune Messiah', ['Dune Messiah', 'missing']],
    ['a wish', 'piranesi', ['Piranesi', 'wished']],
    ['a title with its writer', 'Emma Austen', ['Emma', 'inside']],
  ])('knows %s at once, and nobody has to look further', (_, text, first) => {
    expect(said(text)).toMatchObject({ sure: true, near: 0, books: expect.arrayContaining([first]) });
  });

  it('shows everything by a writer', () => {
    expect(said('Herbert')).toMatchObject({ sure: true });
    expect(said('Herbert').books[0]).toEqual(['Dune', 'have']);
  });

  it('is not sure of half a title, or of nothing', () => {
    expect(said('pira')).toMatchObject({ sure: false, books: [['Piranesi', 'wished']] });
    expect(said('Fiela se Kind')).toMatchObject({ sure: false, books: [] });
  });

  it('says no more than what goes by that name', () => {
    expect(typed('dune messiah', library)).toMatchObject({ exact: true });
    expect(typed('Herbert', library)).toMatchObject({ exact: false }); // a writer, not a book
    expect(typed('dune', library)).toMatchObject({ exact: true, series: { id: 's' } });
    expect(said('dune').books).toEqual([['Dune', 'have']]); // what is missing stands with the series
    expect(said('piranezi')).toMatchObject({ sure: false, books: [], near: 1 });
    expect(said('dune 2')).toMatchObject({ sure: true, books: [['Dune Messiah', 'missing']] });
  });

  it('shows a spine that nobody has recognised yet', () => {
    expect(typed('shantaram', library).spines.map((i) => i.id)).toEqual(['spine']);
  });

  it('knows a number that led to a book before', () => {
    const isbn = '9781485701156';
    expect(said(isbn)).toEqual({ books: [], sure: false, near: 0 });
    const look: LookedUp = { id: 'l', at: '', isbn, books: [{ title: 'Smart-Kids Grade 1', authors: [], confidence: 1, verdict: 'new' }] };
    expect(said(isbn, [look])).toEqual({ books: [['Smart-Kids Grade 1', 'new']], sure: true, near: 0 });
  });

  it.each([
    ['978148570', 'short'],
    ['9781485701157', 'wrong'],
    ['978-1-4857-0115-6', undefined],
    ['1984', undefined],
    ['2001 A Space Odyssey', undefined],
  ])('says when %s is no whole number', (text, half) => {
    expect(halfNumber(text)).toBe(half);
  });

  it('takes the record of the catalogue along, with the number', () => {
    const raw = { source: 'openlibrary', title: 'Dune Messiah', series: [{ name: 'Dune', position: '2' }] };
    const v = checkCandidate({ title: 'Dune Messiah', authors: ['Frank Herbert'], raw }, library, '9780441172696');
    expect(v).toMatchObject({ verdict: 'missing', series: { have: [1] }, book: { ...raw, isbn: '9780441172696' } });
  });
});

it('knows the numbers in a title by their figures', () => {
  const { data } = library;
  const verne = new Library({ ...data, works: [...data.works, { id: 'days', title: 'Around the World in Eighty Days', authors: [] }], copies: [...data.copies, { id: 'c3', work: 'days', status: 'on_shelf' }] });
  expect(typed('around the world in 80 days', verne)).toMatchObject({ sure: true, exact: true, near: [], books: [{ verdict: 'have' }] });
});

describe('words from a search, looked up as a book', () => {
  const books = [
    { title: 'The Way of Kings', authors: ['Brandon Sanderson'] }, { title: 'Words of Radiance', authors: ['Brandon Sanderson'] },
    { title: 'Emma', authors: ['Jane Austen'] }, { title: 'Emma', authors: ['Alexander McCall Smith'] },
    { title: 'Good Omens', authors: ['Terry Pratchett', 'Neil Gaiman'] }, { title: 'Good Omens', authors: ['Neil Gaiman', 'Terry Pratchett'] },
    { title: 'The Hobbit', authors: ['J. R. R. Tolkien'] }, { title: 'Die wêreld van Hester', authors: ['Reza de Wet'] },
  ].map((b) => ({ ...b, raw: {} }));
  it.each([
    ['the way of kings sanderson', 'The Way of Kings'],
    ['Way of Kings by Brandon Sanderson', 'The Way of Kings'],
    ['words of radiance', 'Words of Radiance'],
    ['good omens pratchett gaiman', 'Good Omens'],
    ['hobbit jrr tolkien', 'The Hobbit'],
    ['die wereld van hester', 'Die wêreld van Hester'],
    ['emma austen', 'Emma'],
    ['emma', undefined], // which of the two?
    ['sanderson', undefined], // a writer is no book
    ['the way of kings king', undefined],
    ['way of kings sanderson 2', undefined],
    ['the way', undefined],
  ])('%s', (text, title) => expect(meant(text, books)?.title).toBe(title));
});
