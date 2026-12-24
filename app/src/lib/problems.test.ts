import { describe, expect, it, vi } from 'vitest';
import type { Facts, Kind, Line } from './diary';
import { inFull, isProblem, screenOf, told } from './problems';

vi.stubGlobal('history', { state: null, replaceState() {} });
vi.stubGlobal('location', { pathname: '/', search: '', hash: '' });
vi.stubGlobal('window', new EventTarget());
const { PATHS } = await import('./router');

const line = (kind: Kind, facts: Facts = {}): Line => ({ id: 'a', at: '2026-12-24T10:00:00Z', on: 'one', app: 'abc', where: 'lens', kind, facts });

describe('the log in words', () => {
  it('is something anybody understands', () => {
    expect([line('answer', { why: 'slow', seconds: 34.2 }), line('answer', { why: 'unheard of' }), line('refused', { what: 'camera', why: 'NotAllowedError' }), line('scan', { how: 'done', photos: 1, books: 24 }), line('photo', { why: 'nothing found' }), line('scan', { how: 'undone', photos: 3, stopped: 2 })].map(told)).toEqual([
      'An answer took 34 seconds',
      'An answer didn’t come',
      'The camera didn’t open',
      'A scan of 1 photo, 24 books',
      'No book was found in a photo',
      'You stopped a scan and threw it away',
    ]);
  });
  it('tells problems from what is only good to know', () => {
    expect([line('phone'), line('room', { fps: 55 }), line('room', { fps: 9 }), line('scan', { how: 'done' }), line('scan', { how: 'failed' }), line('tap'), line('reload')].map(isProblem)).toEqual([false, false, true, false, true, true, false]);
  });
  it('has a name for every screen', () => {
    expect(PATHS.flatMap(([, name]) => (name === 'join' || screenOf({ ...line('tap'), where: name }) ? [] : [name]))).toEqual([]);
  });
  it('has all of a line behind a tap', () => {
    expect(screenOf(line('tap'))).toBe('Camera');
    expect(inFull({ ...line('error', { what: 'TypeError', at: undefined }), n: 3 })).toEqual([['kind', 'error'], ['screen', 'lens'], ['first', '2026-12-24T10:00:00Z'], ['times', '3'], ['what', 'TypeError'], ['version', 'abc'], ['phone', 'one']]);
  });
});
