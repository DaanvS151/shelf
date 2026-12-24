import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Reading, ReadStatus } from '../data/types';
import { dated, inItsYear, lastFirst, LONG_AGO, saying } from './reading';

beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 11, 24, 20) }));
afterEach(() => void vi.useRealTimers());

const today = '2026-12-24';
const after = (mine: Partial<Reading> | undefined, ...said: ReadStatus[]) =>
  said.reduce<Partial<Reading> | undefined>((now, status) => {
    const { begun, finished, reached } = { ...now, ...saying(now as Reading | undefined, status) };
    return { status, ...(begun && { begun }), ...(finished && { finished }), ...(reached && { reached }) };
  }, mine);

it('gives a date only to what happens now', () => {
  expect(after(undefined, 'reading')).toEqual({ status: 'reading', begun: today });
  expect(after({ status: 'reading', begun: '2026-12-03' }, 'read')).toEqual({ status: 'read', begun: '2026-12-03', finished: today });
  expect(after({ status: 'reading' }, 'read')).toEqual({ status: 'read', finished: today });
  expect(after(undefined, 'read')).toEqual({ status: 'read' }); // that may be years ago
  expect(after({ status: 'read' }, 'read')).toEqual({ status: 'read' });
  expect(after({ status: 'reading', begun: '2026-12-03' }, 'abandoned')).toEqual({ status: 'abandoned', begun: '2026-12-03' });
});

it('has the dates as they were after a wrong tap', () => {
  const begun = { status: 'reading', begun: '2026-12-03' } as const;
  expect(after(begun, 'read', 'reading')).toEqual(begun);
  expect(after(begun, 'unread', 'reading')).toEqual(begun);
  expect(after({ status: 'read', finished: '2019' }, 'reading', 'read')).toMatchObject({ status: 'read', finished: '2019' });
  expect(after({ status: 'read', finished: '2019' }, 'unread', 'read')).toEqual({ status: 'read', finished: '2019' });
});

it('begins again with a book that was read before', () => {
  expect(after({ status: 'read', begun: '2018', finished: '2019' }, 'reading')).toEqual({ status: 'reading', begun: today, finished: '2019' });
  expect(after({ status: 'reading', begun: '2026-12-03', finished: '2019' }, 'read')).toMatchObject({ finished: today });
});

it('knows how far you are until you have finished it, or begin again', () => {
  const halfway = { status: 'reading', begun: '2026-12-03', reached: 'chapter 10' } as const;
  expect(after(halfway, 'read')).toEqual({ status: 'read', begun: '2026-12-03', finished: today });
  expect(after(halfway, 'abandoned')).toEqual({ ...halfway, status: 'abandoned' });
  expect(after(halfway, 'abandoned', 'reading')).toEqual(halfway);
  expect(after({ ...halfway, status: 'abandoned', finished: '2019' }, 'reading')).toEqual({ status: 'reading', begun: today, finished: '2019' });
});

it.each([
  [today, 'today', 'today'],
  ['2026-12-20', '20 December', '20 December'],
  ['2024-03-02', '2 March 2024', '2 March'],
  ['2019-05', 'in May 2019', 'May'],
  ['2019', 'in 2019', ''],
  [LONG_AGO, 'long ago', ''],
])('says %s as people do', (date, said, short) => {
  expect([dated(date), inItsYear(date)]).toEqual([said, short]);
});

it('lists the last one first, and at the end what has no date', () => {
  expect([undefined, LONG_AGO, '2019', '2026-12-20', '2019-05', '2019-05-02'].sort(lastFirst).sort((a, b) => lastFirst(a, b))).toEqual(['2026-12-20', '2019-05-02', '2019-05', '2019', LONG_AGO, undefined]);
});
