import { describe, expect, it } from 'vitest';
import type { Named } from '../api';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { inShopOrder, listToSend, seriesOf, wished, wishesIn } from './wishes';

const library = new Library({
  format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], states: [], wishlist: [],
  authors: [{ id: 'sc', name: 'Orson Scott Card' }],
  items: [{ id: 'i', kind: 'book', shelf: 'x', label: 'The Complete Asian Cookbook: Sri Lanka & the Philippines' },
    { id: 'four', kind: 'book', shelf: 'x', label: 'Jane Austen: Four Novels', text: 'Pride and Prejudice, Sense and Sensibility, Emma, Persuasion' },
    { id: 'hm', kind: 'book', shelf: 'x', label: 'Herman Melville: Treasury', question: { candidate: { title: 'Herman Melville: Treasury', authors: ['Herman Melville'], contents: ['Moby Dick', 'Billy Budd'], raw: {} } } }],
  works: [{ id: 'ender', title: 'Ender’s Game', authors: ['sc'] }, { id: 'thief', title: 'The Book Thief' }],
  copies: [{ id: 'c1', work: 'ender', status: 'on_shelf' }, { id: 'c2', work: 'thief', status: 'on_shelf' }],
  series: [{ id: 's', name: 'Ender', volumes: [{ title: 'Ender’s Game', work: 'ender' }, { title: 'Speaker for the Dead' }, { title: 'Xenocide' }] }],
} as unknown as Snapshot);

/** What is offered under one answer with these marks. */
const offered = (...wishes: Named[]) => wishesIn(library, { said: [{ who: 'nell', text: 'Well.', books: [], wishes }] })[0];

describe('a book in an answer that isn’t here', () => {
  it('is what the librarian marked, with the turn it was said in, and never what the words seem to say', () => {
    const said = ['No idea.', 'Stoner by John Williams. Then Speaker for the Dead.'].map((text) => ({ who: 'nell', text, books: [] }));
    expect(wishesIn(library, { said })).toEqual([[], []]);
    expect(wishesIn(library, { said: [said[0], { ...said[1], wishes: [{ title: 'Stoner', author: 'John Williams' }] }] })).toEqual([[], [{ title: 'Stoner', author: 'John Williams' }]]);
  });

  it('is none of ours, also when they want it on the list', () => {
    expect(offered({ title: 'The Book Thief' }, { title: 'Book Thief', put: true }, { title: 'The Book Thief', off: true })).toEqual([]);
  });

  it('is none that may be here on a spine nobody confirmed, unless they want it all the same', () => {
    expect(offered({ title: 'Persuasion', author: 'Jane Austen' }, { title: 'Moby Dick' }, { title: 'The Complete Asian Cookbook' }, { title: 'Moby Dick', off: true })).toEqual([]);
    expect(offered({ title: 'Dracula' }, { title: 'Moby Dick', put: true })).toEqual([{ title: 'Dracula' }, { title: 'Moby Dick', put: true }]);
  });

  it('has its writer, when a series of ours says who that is', () => {
    expect(offered({ title: 'Speaker for the Dead', put: true }, { title: 'Stoner' })).toEqual([{ title: 'Speaker for the Dead', author: 'Orson Scott Card', put: true }, { title: 'Stoner' }]);
  });

  it('is on the list under its own writer only', () => {
    const listed = new Library({ ...library.data, wishlist: [{ id: 'w', title: 'Emma', authors: ['Alexander McCall Smith'] }] });
    expect(wished(listed, { title: 'Emma', author: 'Jane Austen' })).toBeUndefined();
    expect(wished(listed, { title: 'Emma', author: 'A. McCall Smith' })?.id).toBe('w');
    expect(wished(listed, { title: 'emma' })?.id).toBe('w');
  });
});

it('a new book goes with the series that lacks it, when that stands somewhere', () => {
  const { items, ...rest } = library.data;
  const stands = new Library({ ...rest, items: [...items, { id: 'e', kind: 'book', copy: 'c1', shelf: 'x' }] } as Snapshot);
  expect(seriesOf(stands, { title: 'xenocide' })).toBe('s');
  expect(seriesOf(stands, { title: 'Stoner', series: 'other' })).toBe('other');
  expect(seriesOf(stands, { title: 'Ender’s Game' })).toBeUndefined(); // there already
  expect(seriesOf(library, { title: 'Xenocide' })).toBeUndefined(); // nothing to stand next to
});

describe('the wish list for a shop', () => {
  const wish = (title: string, more = {}) => ({ id: title, title, ...more });
  const listed = new Library({
    ...library.data,
    works: [...library.data.works, { id: 'shadow', title: 'Ender’s Shadow', authors: ['sc'] }],
    copies: [...library.data.copies, { id: 'c3', work: 'shadow', status: 'on_shelf' }],
    series: [{ id: 's', name: 'Ender', volumes: [{ title: 'Ender’s Game', number: 1, work: 'ender' }, { title: 'Speaker for the Dead', number: 2 }, { title: 'Xenocide', number: 3 }, { title: 'Ender’s Shadow', number: 5, work: 'shadow' }] }],
    wishlist: [wish('Piranesi', { authors: ['Susanna Clarke'] }), wish('Xenocide', { authors: ['Orson Scott Card', 'Somebody Else'], series: 's' }), wish('Persuasion', { authors: ['Jane Austen'] })],
  } as Snapshot);

  it('goes by the surname of the writer, and says which volume it is', () => {
    expect(inShopOrder(listed).map(({ wish, authors, which }) => [wish.title, authors, which])).toEqual([
      ['Persuasion', ['Jane Austen'], undefined],
      ['Xenocide', ['Orson Scott Card'], 'No. 3 of Ender'],
      ['Piranesi', ['Susanna Clarke'], undefined],
    ]);
  });

  it('is sent without what is probably at home', () => {
    expect(listToSend(listed)).toBe('Books we would like:\n- Orson Scott Card: Xenocide (No. 3 of Ender)\n- Susanna Clarke: Piranesi\n\nTo complete our series:\n- Orson Scott Card: Ender, numbers 2 and 3 (Speaker for the Dead, Xenocide)');
  });
});
