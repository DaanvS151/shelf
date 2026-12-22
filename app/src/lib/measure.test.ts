import { expect, it } from 'vitest';
import { centimetres } from './measure';

it.each([
  ['80', 80],
  ['80cm', 80],
  [' 80,5 CM. ', 80.5],
  ['800 mm', 80],
  ['1.2 m', 120],
  ['', undefined],
  ['8', undefined],
  ['2000', undefined],
  ['80 x 200', undefined],
  ['wide', undefined],
])('"%s" is %s centimetres wide', (typed, cm) => expect(centimetres(typed)).toBe(cm));
