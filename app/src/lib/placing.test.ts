import { expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Copy, Item, Snapshot, Unit } from '../data/types';
import { awayLine, borrowers, movedTo } from './placing';

const shelf = (id: string, name: string) => ({ id, name, label: id, polygon: [] });
const unit = (id: string, room: string, name: string, compartments: Unit['compartments']): Unit => ({ id, room, name, label: id, kind: 'bookcase', width: 1, height: 1, depth: 1, compartments });
const copy = (id: string, more: Partial<Copy> = {}): Copy => ({ id, work: 'w', status: 'on_shelf', ...more });
const lent = copy('lent', { status: 'lent', loan: { to: 'Maria', since: '2026-12-01' } });
const library = new Library({
  rooms: [{ id: 'study', name: 'Study' }, { id: 'hall', name: 'Hall' }],
  units: [
    unit('white', 'study', 'White bookcase', [shelf('top', 'left section, top shelf'), shelf('low', 'right section, third shelf from the top')]),
    unit('sill', 'hall', 'Window sill', [shelf('sill-1', '')]),
  ],
  works: [{ id: 'w', title: 'Dune' }],
  authors: [],
  series: [],
  copies: [copy('here'), copy('nowhere'), lent],
  items: [{ id: 'i1', copy: 'here', shelf: 'top' }, { id: 'i2', copy: 'lent', shelf: 'top' }] as Item[],
  states: [],
  wishlist: [],
} as unknown as Snapshot);

it('says where a book went, and the room when that is another one', () => {
  expect(movedTo(library, library.copies.get('here')!, 'low')).toBe('Moved to the 3rd shelf on the right');
  expect(movedTo(library, library.copies.get('here')!, 'sill-1')).toBe('Moved to Window sill');
  expect(movedTo(library, lent, 'low')).toBe('Moved to the 3rd shelf on the right. Maria still has it');
  expect(movedTo(library, library.copies.get('nowhere')!, 'low')).toBe('Its place is now: the 3rd shelf on the right, Study');
});

it('knows who has a book now, when nobody borrowed one on this phone', () => {
  expect(borrowers(library)).toEqual(['Maria']);
});

it('says what is not on its shelf by what became of it', () => {
  expect(awayLine(library)).toBe('1 without a place, 1 lent out');
  expect(awayLine(new Library({ ...library.data, copies: [library.copies.get('here')!] }))).toBe('');
});
