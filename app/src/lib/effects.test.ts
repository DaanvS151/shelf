/** Scrolling gives a promise in new browsers. An effect that hands that to React makes the next page fail: React calls it to tidy up. */
import { expect, test } from 'vitest';

const files = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.*'], { query: '?raw', import: 'default', eager: true });

test('nothing gives back what scrolling gives', () => {
  const given = /(return|Effect\(\(\) =>) [\w.?!()]*\.?(scrollIntoView|scrollTo|scrollBy)\(/;
  expect(Object.keys(files).length).toBeGreaterThan(100);
  expect(Object.keys(files).filter((name) => given.test(files[name]))).toEqual([]);
});
