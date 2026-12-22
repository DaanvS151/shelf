import { describe, expect, it, vi } from 'vitest';
import type { Verdict } from '../api';
import { Library } from '../data/library';
import type { Copy, Item } from '../data/types';
import { inOrder, tell, tellAll } from './verdict';

// The pieces that write a place also draw links; nobody taps one here.
vi.mock('./router', () => ({ go: () => {}, goBack: () => {}, carriedAs: () => 'spine', reducedMotion: () => true }));

const onShelf = (copy: string, where: Partial<Item['where']> = {}): Item => ({
  id: `item of ${copy}`, copy, kind: 'book', shelf: 's',
  where: { room: 'Study', unit: 'White bookcase', shelf: 'middle section, third shelf from the top', spot: '', label: 'A-1', ...where },
});

function library(copies: Copy[], items: Item[]) {
  return new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], authors: [],
    works: [{ id: 'dune', title: 'Dune' }, { id: 'novels', title: 'The Complete Novels' }, { id: 'emma', title: 'Emma' }],
    series: [], states: [], wishlist: [], copies, items,
  });
}
const dune = (more: Partial<Copy> = {}): Copy => ({ id: 'c1', work: 'dune', status: 'on_shelf', ...more });
const seen = (verdict: Verdict['verdict'], more: Partial<Verdict> = {}): Verdict => ({ title: 'Dune', authors: ['Frank Herbert'], confidence: 0.9, verdict, ...more });
const said = (text: string) => text.replace(/\s+/g, ' ').trim();
const none = library([], []);

describe('a book we have', () => {
  it('is somewhere: short on the screen, whole aloud', () => {
    const told = tell(seen('have', { copies: ['c1'] }), library([dune()], [onShelf('c1')]));
    expect(told).toMatchObject({ head: 'You have it', line: 'Study · middle, 3rd shelf', tone: 'have' });
    expect(said(told.say)).toBe("You have Dune. It's in the study, middle section, third shelf from the top.");
  });

  it.each([
    ["Grandma's room", "It's in Grandma's room,"],
    ['The attic', "It's in The attic,"],
    ['My study', "It's in My study,"],
    ['Hall', "It's in the hall,"],
  ])('stands in a room with a name of its own: %s', (room, words) => {
    expect(tell(seen('have', { copies: ['c1'] }), library([dune()], [onShelf('c1', { room })])).say).toContain(words);
  });

  it('twice is worth knowing in a shop', () => {
    const told = tell(seen('have', { copies: ['c1', 'c2'] }), library([dune(), dune({ id: 'c2' })], [onShelf('c1')]));
    expect(told.head).toBe('You have 2 copies');
    expect(said(told.say)).toMatch(/^You have Dune\. You have 2 copies\. It's in the study/);
  });

  it('that has no place is still ours', () => {
    expect(said(tell(seen('have', { copies: ['c1'] }), library([dune()], [])).say)).toBe('You have Dune.');
  });

  it('inside a collection is named with the collection', () => {
    const told = tell(seen('inside', { title: 'Emma', copies: ['c1'] }), library([dune({ work: 'novels', contents: ['emma'] })], [onShelf('c1')]));
    expect(told).toMatchObject({ head: 'You have it in a collection', line: 'The Complete Novels · Study · middle, 3rd shelf', tone: 'have' });
    expect(said(told.say)).toBe("You already have this, inside The Complete Novels. It's in the study, middle section, third shelf from the top.");
  });

  it('that is lent, and lost its place, is with somebody', () => {
    const lent = dune({ status: 'lent', loan: { to: 'the neighbours', since: '2024-03-03' } });
    expect(said(tell(seen('have', { copies: ['c1'] }), library([lent], [])).say)).toBe("You have Dune. It's lent to the neighbours, 3 Mar 2024.");
  });

  // A lent book keeps its place, and the place is looked at first.
  it.fails('that is lent is with somebody, not on the shelf it came from', () => {
    const lent = dune({ status: 'lent', loan: { to: 'the neighbours', since: '2024-03-03' } });
    const told = tell(seen('have', { copies: ['c1'] }), library([lent], [onShelf('c1')]));
    expect(told.line).toBe('Lent to the neighbours, 3 Mar 2024');
    expect(said(told.say)).toBe("You have Dune. It's lent to the neighbours, 3 Mar 2024.");
  });

  // A box, or a place with one shelf, has no name for the shelf (backend domain/shelf_names.py).
  it.fails('in a place with only one shelf is in that place', () => {
    const told = tell(seen('have', { copies: ['c1'] }), library([dune()], [onShelf('c1', { unit: 'Bedside table', shelf: '' })]));
    expect(told.line).toBe('Study · Bedside table');
    expect(said(told.say)).toBe("You have Dune. It's in the study, Bedside table.");
  });
});

describe('a book we do not have', () => {
  const series = { name: 'Dune', number: 3, have: [1, 2], missing: [3], of: 6 };

  it('may fill a gap', () => {
    const told = tell(seen('missing', { title: 'Children of Dune', series }), none);
    expect(told).toMatchObject({ head: 'Fills a gap', line: 'No. 3 of Dune. You have 1 and 2', tone: 'gap' });
    expect(said(told.say)).toBe("You don't have this one, and it fills a gap. It's number 3 of Dune. You have 1 and 2.");
  });

  it('may be half a volume, or have none', () => {
    expect(tell(seen('missing', { series: { ...series, number: 2.5 } }), none).line).toBe('No. 2.5 of Dune. You have 1 and 2');
    expect(tell(seen('new', { series: { name: 'Dune', have: [null] } }), none).line).toBe('Part of Dune');
    expect(tell(seen('new', { series: { name: 'Dune', number: null, position: '4', have: [] } }), none).line).toBe('No. 4 of Dune');
  });

  it('may be on the wish list', () => {
    expect(tell(seen('wished'), none)).toMatchObject({ head: 'On your wish list', tone: 'wish', say: "Dune is on your wish list. You don't have it yet." });
  });

  it('may just be new', () => {
    expect(tell(seen('new'), none)).toEqual({ head: 'Not in your library', line: undefined, tone: 'new', say: "You don't have Dune." });
    expect(said(tell(seen('new', { title: 'Dune Messiah', series: { ...series, number: 2 } }), none).say)).toBe("You don't have Dune Messiah. It's number 2 of Dune.");
  });
});

describe('a whole shelf in a shop', () => {
  const ours = library([dune()], [onShelf('c1')]);
  const have = seen('have', { copies: ['c1'] });
  const gap = (title: string) => seen('missing', { title });

  it('starts with what somebody would want to buy', () => {
    const books = [have, seen('new', { title: 'A' }), seen('wished', { title: 'B' }), gap('C'), seen('new', { title: 'D' })];
    expect(inOrder(books, ours).map((b) => b.verdict.title)).toEqual(['C', 'B', 'A', 'D', 'Dune']);
  });

  it('is told in a few sentences', () => {
    expect(tellAll([have, seen('new', { title: 'A' }), seen('wished', { title: 'Stoner' }), gap('Mort')], ours)).toBe(
      'I see 4 books. Mort would fill a gap. Stoner is on your wish list. You have Dune.',
    );
    expect(tellAll([gap('Mort'), gap('Sourcery'), seen('new')], ours)).toBe("I see 3 books. Mort and Sourcery would fill gaps. You don't have any of them.");
    expect(tellAll([have, have, seen('new')], ours)).toBe('I see 3 books. You have 2 of them.');
    expect(tellAll([have, have], ours)).toBe('I see 2 books. You have them all.');
  });

  it('is not read out title by title', () => {
    expect(tellAll(['Mort', 'Sourcery', 'Equal Rites', 'Wyrd Sisters', 'Pyramids'].map(gap), ours)).toContain('Mort, Sourcery, Equal Rites and 2 more would fill gaps.');
  });

  it('of one book is that book', () => {
    expect(tellAll([gap('Mort')], ours)).toBe(tell(gap('Mort'), ours).say);
  });
});
