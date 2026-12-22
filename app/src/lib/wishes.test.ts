import { describe, expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import type { Exchange } from './talk';
import { wishesIn } from './wishes';

const library = new Library({
  format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], states: [], wishlist: [],
  authors: [{ id: 'sc', name: 'Orson Scott Card' }, { id: 'hm', name: 'Haruki Murakami' }],
  items: [{ id: 'i', kind: 'book', shelf: 'x', label: 'The Complete Asian Cookbook: Sri Lanka & the Philippines' }, { id: 'j', kind: 'book', shelf: 'x', label: 'TIDES' }],
  works: [{ id: 'ender', title: 'Ender’s Game', authors: ['sc'] }, { id: 'thief', title: 'The Book Thief' }],
  copies: [{ id: 'c1', work: 'ender', status: 'on_shelf' }, { id: 'c2', work: 'thief', status: 'on_shelf' }],
  series: [{ id: 's', name: 'Ender', volumes: [{ title: 'Ender’s Game', work: 'ender' }, { title: 'Speaker for the Dead' }, { title: 'Xenocide' }] }],
} as unknown as Snapshot);

const exchange = (heard: string, ...texts: string[]): Exchange => ({ heard, said: texts.map((text) => ({ who: 'nell', text, books: [] })) });
const found = (heard: string, ...texts: string[]) => wishesIn(library, exchange(heard, ...texts)).flat().map((w) => [w.title, w.author].filter(Boolean).join(' / '));

describe('a book in an answer that isn’t here', () => {
  it('is what the librarian marked, with the turn it was said in', () => {
    const said = exchange('One to buy?', 'No idea.', 'Stoner.');
    said.said[1].wishes = [{ title: 'Stoner', author: 'John Williams' }, { title: 'The Book Thief' }]; // we have that one
    expect(wishesIn(library, said)).toEqual([[], [{ title: 'Stoner', author: 'John Williams' }]]);
  });

  it.each([
    ['name one book to buy', 'A Wizard of Earthsea, by Ursula Le Guin. It is slim.', ['A Wizard of Earthsea / Ursula Le Guin']],
    ['anything new?', 'Try The Fellowship of the Ring by J. R. R. Tolkien, then rest.', ['The Fellowship of the Ring / J. R. R. Tolkien']],
    ['which next', 'Midnight Tides by Steven Erikson.', ['Midnight Tides / Steven Erikson']],
    ['should i get this', 'You do not have Piranesi, so far as I can see.', ['Piranesi']],
    ['what comes next', 'Speaker for the Dead, and after that Xenocide.', ['Speaker for the Dead / Orson Scott Card', 'Xenocide / Orson Scott Card']],
    ['put the next one on my wishlist', 'Put down Little Men with your own hand.', ['Little Men']],
    ['put stoner on my wish list please', 'It only takes a tap below.', ['Stoner']],
    ['sit wuthering heights op my wenslys', 'Goeie keuse.', ['Wuthering Heights']],
  ])('is found when it wasn’t marked: %s', (heard, text, titles) => expect(found(heard, text)).toEqual(titles));

  it.each([
    ['What book is this?', 'The Book Thief, by Markus Zusak. It stands in the loft.'],
    ['do we have any murakami, should i buy one', 'You don’t have Haruki Murakami.'],
    ['any good?', 'Yes. The Night Watch are in it, and it was praised by Stephen King.'],
    ['what is next to it', 'Probably The Complete Asian Cookbook for Sri Lanka and the Philippines by Charmaine Solomon.'],
    ['where is it', 'Loft, left section. By Monday you will have read it.'],
  ])('is not made up: %s', (heard, text) => expect(found(heard, text)).toEqual([]));

  it('is the one they were talking of when somebody says "that one"', () => {
    const before = exchange('What comes after it?', 'Speaker for the Dead.');
    const now = exchange('ok put that one on my wish list', 'Tap the button.');
    expect(wishesIn(library, now, before)).toEqual([[{ title: 'Speaker for the Dead', author: 'Orson Scott Card' }]]);
    expect(wishesIn(library, now)).toEqual([[]]);
  });
});
