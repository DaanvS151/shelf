import { describe, expect, it } from 'vitest';
import { sameAuthors, sameBook, sameName, sameTitle, seriesKey } from './match';

describe('two titles', () => {
  it.each([
    ['The Hobbit', 'Hobbit, The'],
    ['HOBBIT', 'The Hobbit'],
    ["L'Etranger", 'L’Étranger'],
    ['Jonathan Strange and Mr Norrell', 'Jonathan Strange & Mr Norrell'],
    ["'n Vurk in die pad", '’n Vurk in die Pad'],
    ['The Eye of the World (The Wheel of Time, Book 1)', 'The Eye of the World'],
    ['Little Men: Life at Plumfield', 'Little Men'],
    ['Catch 22', 'Catch-22'],
  ])('are one book: %s = %s', (a, b) => {
    expect(sameTitle(a, b)).toBe(1);
    expect(sameTitle(b, a)).toBe(1);
  });

  it('are two books when one is a volume that holds the other among more', () => {
    expect(sameTitle('The Adventures of Tom Sawyer; The Adventures of Huckleberry Finn', 'The Adventures of Tom Sawyer')).toBeLessThan(0.86);
  });

  it('are one book when the spine leaves the subtitle out, or carries it', () => {
    expect(sameTitle('The Hobbit', 'The Hobbit', 'or There and Back Again')).toBe(1);
    expect(sameTitle('The Hobbit: or There and Back Again', 'The Hobbit', 'or There and Back Again')).toBe(1);
  });

  it('are two books when they are two parts of one story, however the parts are numbered', () => {
    for (const [one, other] of [['The Green Mile: Part One', 'The Green Mile: Part Two'], ['The Green Mile, Part One', 'The Green Mile, Part Two'], ['The Glass Heron: Volume I', 'The Glass Heron: Volume II']]) expect(sameTitle(one, other)).toBeLessThan(0.7);
    for (const [one, other] of [['The Green Mile: Part Two', 'The Green Mile: Part 2'], ['The Glass Heron: Volume II', 'The Glass Heron: Volume 2']]) expect(sameTitle(one, other)).toBeGreaterThan(0.86);
  });

  it('survive a misread letter', () => {
    expect(sameTitle('The Shinning', 'The Shining')).toBeGreaterThan(0.9);
  });

  it.each([
    ['The Wheel of Time 3', 'The Wheel of Time 4'],
    ['Dune', 'Dune Messiah'],
    ['Foundation', 'Foundation and Empire'],
    ['Die Uile', 'Die Uile en die rampokkers'],
    ['Harry Potter and the Philosopher’s Stone', 'Harry Potter and the Chamber of Secrets'],
    ['Emma', 'Emily'],
    ['', 'Emma'],
  ])('are two books: %s, %s', (a, b) => {
    expect(sameTitle(a, b)).toBeLessThan(0.75);
  });

  it('are two books when both begin with the name of their series', () => {
    expect(sameTitle('The Lord of the Rings: The Return of the King', 'The Lord of the Rings: The Two Towers')).toBeLessThan(0.75);
  });
});

describe('two names', () => {
  it.each([
    ['Tolkien, J.R.R.', 'J. R. R. Tolkien'],
    ['JRR Tolkien', 'J. R. R. Tolkien'],
    ['U. K. Le Guin', 'Ursula K. Le Guin'],
    ['Ursula Le Guin', 'Ursula K. Le Guin'],
    ['M. van Niekerk', 'Marlene van Niekerk'],
    ['Gabriel Garcia Marquez', 'Gabriel García Márquez'],
  ])('are one person: %s = %s', (a, b) => {
    expect(sameName(a, b)).toBeGreaterThan(0.95);
  });

  it('are probably one person when a spine has only the surname', () => {
    expect(sameName('TOLKIEN', 'J. R. R. Tolkien')).toBeGreaterThan(0.9);
  });

  it.each([
    ['Charlotte Brontë', 'Emily Brontë'],
    ['Tade Thompson', 'Hunter S. Thompson'],
    ['Stephen King', 'Ross King'],
    ['Jane Austen', 'Paul Auster'],
  ])('are two people: %s, %s', (a, b) => {
    expect(sameName(a, b)).toBeLessThan(0.6);
  });

  it('are one person with or without Jr.', () => {
    expect(sameName('Kurt Vonnegut, Jr.', 'Kurt Vonnegut')).toBeGreaterThan(0.9);
    expect(sameName('Kurt Vonnegut Jr.', 'Kurt Vonnegut')).toBeGreaterThan(0.9);
  });
});

describe('two books', () => {
  const ours = (title: string, authors: string[]) => sameBook({ title, authors }, 'Inheritance', ['Christopher Paolini']);
  // 0.82 and more is taken for the book that stands on the shelf, 0.86 for one we know.
  it('are the same with title and writer, also when somebody else helped to write it', () => {
    expect(ours('Inheritance', ['Paolini, C.'])).toBeGreaterThan(0.95);
    expect(sameBook({ title: 'Good Omens', authors: ['Terry Pratchett'] }, 'Good Omens', ['Neil Gaiman', 'Terry Pratchett'])).toBe(1);
  });
  it('are the same without a writer, but a little less surely', () => {
    expect(ours('Inheritance', [])).toBeGreaterThan(0.86);
    expect(ours('Inheritance', [])).toBeLessThan(ours('Inheritance', ['Christopher Paolini']));
  });
  it('are not the same when they only share a title', () => {
    expect(ours('Inheritance', ['Sharon Moalem'])).toBeLessThan(0.82);
  });
  it('are not the same when they only share a writer', () => {
    expect(ours('Eldest', ['Christopher Paolini'])).toBe(0);
  });
  it('can’t be compared by their writers when one has none', () => {
    expect(sameAuthors([], ['Homer'])).toBeUndefined();
    expect(sameAuthors(['Homer'], ['Homer', 'Emily Wilson'])).toBeGreaterThan(0.9);
  });
});

it('a series is the same one, however it is called', () => {
  expect(seriesKey('The Wheel of Time series')).toBe(seriesKey('Wheel of Time'));
  expect(seriesKey('The Chronicles of Narnia')).toBe(seriesKey('Narnia'));
  expect(seriesKey('Discworld novels')).toBe(seriesKey('DISCWORLD'));
  expect(seriesKey('Bourne trilogy')).not.toBe(seriesKey('Born trilogy'));
});
