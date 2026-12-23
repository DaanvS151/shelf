import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, type LookedUp, type Verdict } from '../api';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { onScreen } from './subject';
import { dropLook, loadLooks, lookedUp, matches } from './looks';

vi.mock('./router', () => ({ go: () => {}, goBack: () => {} }));

const book = (title: string, author: string): Verdict => ({ title, authors: [author], confidence: 1, verdict: 'new' });
const look = (id: string, at: string, ...books: Verdict[]): LookedUp => ({ id, at, books });
const library = new Library({ library: {}, people: [], rooms: [], units: [], authors: [{ id: 'h', name: 'Frank Herbert' }], works: [{ id: 'dune', title: 'Dune', authors: ['h'] }], series: [], copies: [{ id: 'c', work: 'dune', status: 'on_shelf' }], items: [], states: [], wishlist: [] } as unknown as Snapshot);
const piranesi = look('p', '2026-12-22T10:00:00Z', book('Piranesi', 'Susanna Clarke'));
const pile = look('q', '2026-12-21T10:00:00Z', book('Dune', 'Frank Herbert'), book('Piranesi', 'Susanna Clarke'));

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-23T12:00:00Z') });
  vi.spyOn(api, 'looks').mockResolvedValue([piranesi, pile]);
});

describe('what was looked up before', () => {
  it('is found by a title, a writer or a number, also with other letters', () => {
    expect(matches(piranesi, 'clarke pira')).toBe(true);
    expect(matches(piranesi, 'dune')).toBe(false);
    expect(matches({ ...piranesi, isbn: '9781526622433' }, '97815266')).toBe(true);
  });

  it('is told to the librarian, each book once, with whether it is here now', () => {
    const told = lookedUp(library, [piranesi, pile])!;
    expect(told).toContain('Piranesi by Susanna Clarke (yesterday, not theirs); Dune by Frank Herbert (');
    expect(told).toMatch(/, theirs\)\.$/);
    expect(told.match(/Piranesi/g)).toHaveLength(1);
    expect(lookedUp(library, [])).toBeUndefined();
  });

  it('can be taken off, and comes back while there is an undo', async () => {
    const gone = vi.spyOn(api, 'dropLook').mockReset().mockResolvedValue({});
    await loadLooks();
    expect(onScreen(library)).toContain('Piranesi by Susanna Clarke (yesterday');
    const undo = dropLook('p', () => {});
    expect(lookedUp(library)).not.toContain('yesterday');
    await loadLooks(); // the server still has it
    expect(lookedUp(library)).not.toContain('yesterday');
    undo();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(gone).not.toHaveBeenCalled();
    expect(lookedUp(library)).toContain('yesterday');
  });

  it('is gone for good later, or shown again when that fails', async () => {
    const gone = vi.spyOn(api, 'dropLook').mockReset().mockRejectedValueOnce(new Error('No connection')).mockResolvedValue({});
    const failed = vi.fn();
    await loadLooks();
    dropLook('p', failed);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(failed).toHaveBeenCalled();
    expect(lookedUp(library)).toContain('yesterday');
    dropLook('p', failed);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(gone).toHaveBeenCalledTimes(2);
    expect(lookedUp(library)).not.toContain('yesterday');
  });
});
