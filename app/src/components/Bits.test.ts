import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Copy, Item } from '../data/types';
import { placeLine, statusLine } from './Bits';

vi.mock('../lib/router', () => ({ go: () => {}, goBack: () => {} })); // needs a browser

beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 11, 22, 21) }));
afterEach(() => void vi.useRealTimers());

describe('where a book is, on one line', () => {
  const at = (where: Partial<Item['where']>) => placeLine({ id: 'i', kind: 'book', shelf: 's', where: { room: 'Study', unit: 'White bookcase', shelf: '', spot: '', label: '', ...where } });

  it('is the room and the shelf, in few words', () => {
    expect(at({ shelf: 'middle section, third shelf from the top' })).toBe('Study · middle, 3rd shelf');
  });

  it('is the room and the bookcase when that has only one shelf', () => {
    expect(at({ shelf: '' })).toBe('Study · White bookcase');
  });
});

describe('what is the matter with a copy', () => {
  const told = (copy: Partial<Copy>) => statusLine({ id: 'c', work: 'w', status: 'on_shelf', ...copy });

  it('is who has it, and since when', () => {
    expect(told({ status: 'lent', loan: { to: 'a friend', since: '2026-12-21' } })).toBe('Lent to a friend, yesterday');
    expect(told({ status: 'lent' })).toBe('Lent out');
  });

  it('is that it isn’t where it belongs', () => {
    expect(told({ status: 'out' })).toBe('Off the shelf');
    expect(told({ status: 'missing' })).toBe('Not seen in the last scan');
  });

  it('is nothing when it stands on its shelf', () => {
    expect(told({})).toBeUndefined();
  });
});
