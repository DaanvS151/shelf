import { describe, expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot, Work } from '../data/types';
import { alike, prepareAlike } from './alike';

const library = (parts: Partial<Snapshot>) =>
  new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [],
    rooms: [], units: [], authors: [], works: [], series: [], copies: [], items: [], states: [], wishlist: [],
    ...parts,
  });

/** One copy of each book. A title is its own id here, and so is an author's name. */
function books(...list: [title: string, author: string, about?: string, kinds?: string[], more?: Partial<Work>][]): Partial<Snapshot> {
  return {
    authors: [...new Set(list.map(([, author]) => author))].map((name) => ({ id: name, name })),
    works: list.map(([title, author, about, kinds, more]) => ({ id: title, title, authors: [author], about, kinds, ...more })),
    copies: list.map(([title]) => ({ id: `copy of ${title}`, work: title, status: 'on_shelf' })),
  };
}

const HOUSE = books(
  ['The Red Moon', 'Ann Able', 'A crew sets off in a spaceship for a red moon and finds that somebody has been there before them.', ['space', 'adventure']],
  ['The Blue Moon', 'Ann Able', 'The same spaceship and the same crew, a year later, on their way to another moon.', ['space', 'adventure']],
  ['Far Station', 'Ben Baker', 'On a space station behind Saturn the crew of a spaceship waits for a message that does not come.', ['space']],
  ['Dust and Orbit', 'Cato Cole', 'A spaceship drifts without fuel, and its crew has to choose who goes home.', ['space', 'adventure']],
  ['The Last Orbit', 'Dora Dale', 'A pilot takes one more spaceship out, with a crew that does not trust her.', ['space']],
  ['A Killing at the Mill', 'Eve Ellis', 'A detective comes to a village where the miller was murdered, and everybody has a reason to lie.', ['crime']],
  ['Death by Lamplight', 'Finn Ford', 'The detective is on holiday when a guest at the hotel is murdered.', ['crime']],
  ['Bread for Beginners', 'Gina Gale', 'Recipes for baking bread at home, from a plain loaf to rye.', ['food']],
  ['Cakes', 'Hugo Hall', 'Recipes for baking cakes, for birthdays and for every day.', ['food']],
  ['Untold', 'Ida Ives'],
  ['Letters to a Miller', 'Jan Jones', 'A miller answers the letters of a woman he never met.', ['love']],
);
const home = library({
  ...HOUSE,
  series: [{ id: 'orbit', name: 'Orbit', volumes: [{ title: 'Dust and Orbit', number: 1, work: 'Dust and Orbit' }, { title: 'The Last Orbit', number: 2, work: 'The Last Orbit' }] }],
});
const like = (title: string, at = home) => alike(at, at.book(title)!);
const titles = (title: string, at = home) => like(title, at).map((a) => a.book.work.title);

describe('more like this', () => {
  it('finds what is about the same, and nothing else', () => {
    expect(titles('Far Station')).toHaveLength(2);
    expect(titles('Far Station').every((t) => /Moon|Orbit/.test(t))).toBe(true);
    expect(titles('A Killing at the Mill')).toEqual(['Death by Lamplight']);
    expect(titles('Cakes')).toEqual(['Bread for Beginners']);
  });

  it('leaves out the book itself, its writer and its series', () => {
    expect(titles('The Red Moon')).not.toContain('The Red Moon');
    expect(titles('The Red Moon')).not.toContain('The Blue Moon');
    expect(titles('Dust and Orbit')).not.toContain('The Last Orbit');
  });

  it('takes one book of each writer and of each series', () => {
    const found = titles('Far Station');
    expect(found.filter((t) => t.endsWith('Moon'))).toHaveLength(1);
    expect(found.filter((t) => t.endsWith('Orbit'))).toHaveLength(1);
  });

  it('gives a reason that is true of both', () => {
    expect(like('Far Station')[0].why).toBe('Also space travel');
    expect(like('Cakes')[0].why).toBe('Also baking');
    expect(like('A Killing at the Mill')[0].why).toMatch(/^Also a (detective|murder)$/);
  });

  it('does not take what is said about a book for what is in it', () => {
    const at = library(books(
      ['One', 'Ann Able', 'Two sisters keep a shop by the harbour. The book was filmed in Scotland.', ['modern']],
      ['Two', 'Ben Baker', 'A man walks across Scotland with his father. In Edinburgh they part.', ['modern']],
    ));
    expect(like('One', at).map((a) => a.why)).not.toContain('Also set in Scotland');
  });

  it('gives the same reason three times at most', () => {
    const at = library(books(...'ABCDEFG'.split('').map((x): [string, string, string, string[]] => [`Ship ${x}`, `Writer ${x}`, 'A spaceship and its crew, on their way to a moon nobody knows.', ['space']])));
    const why = like('Ship A', at).map((a) => a.why);
    expect(why).toHaveLength(6);
    for (const reason of new Set(why.filter(Boolean))) expect(why.filter((w) => w === reason).length).toBeLessThanOrEqual(3);
  });

  it('says nothing about a book nobody describes, or in a small or empty house', () => {
    expect(titles('Untold')).toEqual([]);
    expect(home.owned.flatMap((b) => alike(home, b)).some((a) => a.book.work.title === 'Untold')).toBe(false);
    const alone = library(books(['Alone', 'Ann Able', 'A man lives alone on an island and talks to the birds.', ['modern']]));
    expect(titles('Alone', alone)).toEqual([]);
    const bare = library(books(['One', 'Ann Able'], ['Two', 'Ben Baker']));
    expect(titles('One', bare)).toEqual([]);
  });

  it('is the same when it was prepared before', async () => {
    const again = library(home.data);
    await prepareAlike(again);
    expect(titles('Far Station', again)).toEqual(titles('Far Station'));
  });
});
