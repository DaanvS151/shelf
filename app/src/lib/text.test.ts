import { afterEach, describe, expect, it, vi } from 'vitest';
import { brief, capital, inTheRoom, isbnIn, numbers, ordinal, plural, prose, shelfFirst, surnameIn, theShelf, theSeries, tidied, volumeNumber, when, whoIs, yearIn } from './text';

it('knows an ISBN from any other number', () => {
  for (const typed of ['9780552773898', '978-0-552-77389-8', 'ISBN 978 0 552 77389 8', '0552773891', '0-552-77389-1']) expect(isbnIn(typed), typed).toBe('9780552773898');
  for (const typed of ['1984', '9780552773899', '0552773892', '2001: A Space Odyssey', '']) expect(isbnIn(typed), typed).toBeUndefined();
});

it('counts in words', () => {
  expect(plural(0, 'book')).toBe('0 books');
  expect(plural(1, 'book')).toBe('1 book');
  expect(plural(1234, 'book')).toBe('1,234 books');
  expect(plural(1, 'shelf', 'shelves')).toBe('1 shelf');
  expect(plural(2, 'shelf', 'shelves')).toBe('2 shelves');
});

it('knows first from eleventh', () => {
  expect([1, 2, 3, 4, 10, 11, 12, 13, 20, 21, 22, 23, 101, 111, 112].map(ordinal)).toEqual([
    '1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '20th', '21st', '22nd', '23rd', '101st', '111th', '112th',
  ]);
});

it('starts a sentence with a capital, also an accented one', () => {
  expect(capital('middle section')).toBe('Middle section');
  expect(capital('émile')).toBe('Émile');
  expect(capital('')).toBe('');
});

describe('a date', () => {
  afterEach(() => void vi.unstubAllEnvs());
  const now = new Date(2027, 0, 2, 0, 30); // half past twelve in the night, on this phone's clock
  it.each([
    ['2027-01-02', 'today'],
    ['2027-01-01', 'yesterday'],
    ['2026-12-31', '31 Dec 2026'],
    ['2024-03-03', '3 Mar 2024'],
  ])('%s is written as "%s"', (iso, words) => {
    expect(when(iso, now)).toBe(words);
  });

  it('leaves out the year when it is this one', () => {
    expect(when('2026-12-12', new Date(2026, 11, 22))).toBe('12 Dec');
  });

  it('goes by the day here, not by 24 hours', () => {
    const lateLastNight = new Date(2027, 0, 1, 23, 50).toISOString();
    expect(when(lateLastNight, now)).toBe('yesterday');
    expect(when(new Date(2027, 0, 2, 0, 5).toISOString(), now)).toBe('today');
  });

  it.each(['Pacific/Auckland', 'Africa/Johannesburg', 'America/Los_Angeles'])('without a time is the same day in %s', (zone) => {
    vi.stubEnv('TZ', zone);
    expect(when('2027-01-02', new Date(2027, 0, 2, 9))).toBe('today');
    expect(when('2027-01-01', new Date(2027, 0, 2, 9))).toBe('yesterday');
  });
});

describe('volumes', () => {
  it('have a number as it is printed on the spine', () => {
    expect([8, 8.0, 2.5, 0].map(volumeNumber)).toEqual(['8', '8', '2.5', '0']);
  });

  it('are read out as people say them', () => {
    expect(numbers([])).toBe('');
    expect(numbers([4])).toBe('4');
    expect(numbers([4, 3])).toBe('3 and 4');
    expect(numbers([5, 1, 2])).toBe('1, 2 and 5');
    expect(numbers([1, 2, 3, 4])).toBe('1 to 4');
    expect(numbers([1, 2, 3, 5, 6, 8, 9, 10])).toBe('1 to 3, 5, 6 and 8 to 10');
    expect(numbers([2, 2.5, 3])).toBe('2, 2.5 and 3');
  });
});

it('a place fits on one line under a title', () => {
  expect(brief('middle section, fourth shelf from the top, left half')).toBe('middle, 4th shelf, left half');
  expect(brief('second section from the left, twelfth shelf from the top')).toBe('2nd from the left, 12th shelf');
  expect(brief('top shelf')).toBe('top shelf');
  expect(brief('right section')).toBe('right section');
  expect(brief('bottom shelf, right half')).toBe('bottom shelf, right half');
  expect(brief('')).toBe('');
});

it('lists a writer by surname', () => {
  expect(['Ursula K. Le Guin', 'Martin Luther King Jr.', 'Aesop', ''].map(surnameIn)).toEqual([['Ursula K. Le ', 'Guin'], ['Martin Luther ', 'King Jr.'], ['', 'Aesop'], ['', '']]);
});

it('names a room in a sentence', () => {
  expect(['Blue room', 'The den', "Maria's room"].map(inTheRoom)).toEqual(['the blue room', 'The den', "Maria's room"]);
});

describe('a place in a sentence', () => {
  it.each([
    ['right section, fifth shelf from the top, left half', '5th shelf on the right, left half'],
    ['left section, bottom shelf', 'bottom shelf on the left'],
    ['middle section, top shelf, right half', 'top shelf in the middle, right half'],
    ['far left section, second shelf from the top', '2nd shelf on the far left'],
    ['second section from the right, third shelf from the top, second part from the left', '3rd shelf in the 2nd section from the right, 2nd part from the left'],
    ['fourth shelf from the top, middle part', '4th shelf, middle part'],
    ['top shelf', 'top shelf'],
    ['right section', 'right section'],
  ])('%s is the %s', (name, words) => {
    expect(shelfFirst(name)).toBe(words);
    expect(theShelf(name)).toBe(`the ${words}`);
  });
  it.each(['', 'Window sill', 'Kitchen, by the stove'])('%j keeps its name', (name) => {
    expect([shelfFirst(name), theShelf(name)]).toEqual([name, name]);
  });
});

it('sets titles in italics and leaves out what belongs to the database', () => {
  const plain = (text: string) => prose(text).map((p) => (p.italic ? `<${p.text}>` : p.text)).join('');
  expect(plain("In 2008, *The Times* named her on its list.")).toBe('In 2008, <The Times> named her on its list.');
  expect(plain('**Frankenstein** is a novel.[1] It is old.[c]')).toBe('<Frankenstein> is a novel. It is old.');
  expect(plain('Boys on an island.\n\n(From https://en.wikipedia.org/wiki/Lord_of_the_Flies)')).toBe('Boys on an island.');
  expect(plain('A tale.\r\n\r\n----------\r\nAlso contained in: something')).toBe('A tale.');
  expect(plain('See [Dune][1] and [Emma](https://x.org/emma).')).toBe('See Dune and Emma.');
  expect(plain('or, The Modern Prometheus* is a novel')).toBe('or, The Modern Prometheus is a novel');
  expect(plain('')).toBe('');
});

it('finds the year in any kind of date', () => {
  expect(['24 Aug 1936', '1936-08-24', '1936', '620 BC', '21', undefined].map(yearIn)).toEqual(['1936', '1936', '1936', '620 BC', undefined, undefined]);
});

describe('what was typed in a hurry', () => {
  it.each([
    ['die uile omnibus 1', 'Die Uile Omnibus 1'],
    ['the lord of the rings', 'The Lord of the Rings'],
    ['CIRCE', 'Circe'],
    ['IQ84', 'IQ84'],
    ['  Fiela se   Kind ', 'Fiela se Kind'],
    ["'n vlieg", "'N Vlieg"],
  ])('%s becomes %s', (typed, tidy) => expect(tidied(typed)).toBe(tidy));
  it('a borrower is a name or somebody of ours', () => {
    expect([whoIs('jan pieters'), whoIs('My sister ')]).toEqual(['Jan Pieters', 'my sister']);
  });
});

it('names a series inside a line as somebody says it', () => {
  expect(['Robert Langdon series', 'Discworld', 'The Wheel of Time', 'The Night Angel Trilogy', 'March Trilogy'].map(theSeries)).toEqual(['the Robert Langdon series', 'Discworld', 'The Wheel of Time', 'The Night Angel Trilogy', 'the March Trilogy']);
});
