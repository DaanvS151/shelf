import { expect, it } from 'vitest';
import type { Loan } from '../api';
import { Library } from '../data/library';
import type { Copy, Snapshot } from '../data/types';
import { toldIn } from './loans';

const copy = (id: string, status: Copy['status'], to?: string) => ({ id, work: 'dune', status, ...(to && { loan: { to, since: '2026-12-01' } }) }) as Copy;
const told = (copies: Copy[], loan: Omit<Loan, 'book'>, about?: string) => {
  const items = copies.map((c) => ({ id: `at-${c.id}`, kind: 'book', shelf: 's', copy: c.id }));
  const library = new Library({ rooms: [], units: [], authors: [], series: [], items, states: [], wishlist: [], people: [], works: [{ id: 'dune', title: 'Dune' }], copies } as unknown as Snapshot);
  return toldIn(library, [{ who: 'nell', text: '', books: [], loans: [{ book: 'dune', ...loan }] }], { about }).map((found) => [found.copy.id, found.to, found.noted]);
};

it('takes the copy that can go, and knows when that is noted', () => {
  expect(told([copy('a', 'lent', 'Jan'), copy('b', 'on_shelf')], { to: 'maria' })).toEqual([['b', 'Maria', false]]);
  expect(told([copy('a', 'on_shelf'), copy('b', 'lent', 'Maria')], { to: 'maria' })).toEqual([['b', 'Maria', true]]);
  expect(told([copy('a', 'lent', 'Jan')], { to: 'Maria' })).toEqual([['a', 'Maria', false]]);
  expect(told([copy('a', 'on_shelf')], { to: 'your sister' })).toEqual([['a', 'my sister', false]]);
});

it('takes the copy that was away when one is back', () => {
  expect(told([copy('a', 'on_shelf'), copy('b', 'lent', 'Maria')], {})).toEqual([['b', undefined, false]]);
  expect(told([copy('a', 'out')], {})).toEqual([['a', undefined, false]]);
  expect(told([copy('a', 'on_shelf')], {})).toEqual([['a', undefined, true]]);
});

it('takes the copy in their hand, and otherwise lets them choose', () => {
  const two = [copy('a', 'on_shelf'), copy('b', 'on_shelf')];
  expect(told(two, { to: 'Maria' }, 'item:at-b')).toEqual([['b', 'Maria', false]]);
  expect(told(two, { to: 'Maria' })).toEqual([['a', 'Maria', false], ['b', 'Maria', false]]);
  expect(told([copy('a', 'lent', 'Jan'), copy('b', 'lent', 'Maria')], {}, 'item:at-b')).toEqual([['b', undefined, false]]);
  expect(told([copy('a', 'lent', 'Jan'), copy('b', 'on_shelf')], {}, 'item:at-b')).toEqual([['a', undefined, false]]);
});

it('leaves a loan alone once they said something else about that book', () => {
  const library = new Library({ rooms: [], units: [], authors: [], series: [], items: [], states: [], wishlist: [], people: [], works: [{ id: 'dune', title: 'Dune' }, { id: 'emma', title: 'Emma' }], copies: [copy('a', 'on_shelf'), { ...copy('b', 'on_shelf'), work: 'emma' }] } as unknown as Snapshot);
  const said = (...loans: Loan[]) => [{ who: 'nell', text: '', books: [], loans }];
  const first = said({ book: 'dune', to: 'Maria' }, { book: 'emma', to: 'Maria' });
  expect(toldIn(library, first, { later: said({ book: 'dune' }) }).map(({ book }) => book)).toEqual(['emma']);
  expect(toldIn(library, first, { later: said() }).map(({ book }) => book)).toEqual(['dune', 'emma']);
});

it('says nothing of a book that isn’t here', () => expect(told([], { to: 'Maria' })).toEqual([]));
