import { describe, expect, it } from 'vitest';
import type { Book } from '../data/library';
import { alongTime, bars, sayYear, yearMarks } from './years';

const book = (year?: number) => ({ work: { id: String(year), title: String(year), year } }) as unknown as Book;
const years = (...list: (number | undefined)[]) => list.map(book);

describe('alongTime', () => {
  it('shows a century as one while it has few books, the oldest first', () => {
    const { periods } = alongTime(years(1719, 1623, 1600, 1321));
    expect(periods.map((p) => p.name)).toEqual(['14th century', '17th century', '18th century']);
    expect(periods[1].books.map((b) => b.work.year)).toEqual([1600, 1623]);
  });
  it('shows it by decade once there are many, without the empty ones', () => {
    const { periods } = alongTime(years(1901, 1909, 1910, 1999, 2001), 3);
    expect(periods.map((p) => [p.name, p.century, p.books.length])).toEqual([
      ['1900s', '20th century', 2],
      ['1910s', '20th century', 1],
      ['1990s', '20th century', 1],
      ['21st century', '21st century', 1],
    ]);
  });
  it('keeps apart what has no year', () => {
    const { periods, undated } = alongTime(years(undefined, 1999, 0));
    expect(periods).toHaveLength(1);
    expect(undated).toHaveLength(2);
  });
  it('knows the centuries before Christ', () => {
    expect(alongTime(years(-750, -800, -701, -700, -1)).periods.map((p) => [p.name, p.books.length])).toEqual([
      ['8th century BC', 3],
      ['7th century BC', 1],
      ['1st century BC', 1],
    ]);
    expect(sayYear(-750)).toBe('750 BC');
  });
  it('is fine without books', () => expect(alongTime([])).toEqual({ periods: [], undated: [] }));
});

describe('the strip', () => {
  const { periods } = alongTime(years(1321, 1532, 1600, 1810, 1811, 1812, 1813, 1840, 1900), 3);
  it('makes the highest bar the period with most books', () => {
    const high = bars(periods);
    expect(Math.max(...high)).toBe(1);
    expect(high[0]).toBeCloseTo(0.25 ** 0.7);
    expect(bars([])).toEqual([]);
  });
  it('writes years that do not touch', () => {
    const marks = yearMarks(periods, 13);
    expect([marks[0].year, marks.at(-1)!.year]).toEqual(['1300', '1900']);
    marks.slice(1).forEach((m, n) => expect((m.at - marks[n].at) * 13).toBeGreaterThanOrEqual(38));
    expect(yearMarks(periods, 60).map((m) => m.year)).toEqual(['1300', '1500', '1600', '1800', '1900']);
  });
});
