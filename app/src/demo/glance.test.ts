import { expect, it } from 'vitest';
import { told } from './glance';

it.each([
  [{ place: true, shelves: 4 }, { place: true, shelves: 4 }],
  [{ place: true, shelves: '4' }, { place: true, shelves: 4 }],
  [{ place: true, shelves: 40 }, { place: true, shelves: undefined }],
  [{ place: true }, { place: true, shelves: undefined }],
  [{ place: false, shelves: 5 }, { place: false, shelves: 1 }],
  [{ shelves: 5 }, undefined],
  ['a bookcase', undefined],
  [null, undefined],
])('of %j it takes %j', (answer, glance) => expect(told(answer)).toEqual(glance));
