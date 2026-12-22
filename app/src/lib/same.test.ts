import { expect, it } from 'vitest';
import { isSame } from './same';

const hobbit = { title: 'The Hobbit', authors: ['J. R. R. Tolkien'] };

it.each([
  [{ title: 'The Hobbit', authors: ['J.R.R. Tolkien'] }, true],
  [{ title: 'The Hobbit: There and Back Again', authors: ['J. R. R. Tolkien'] }, true],
  [{ title: 'the hobbit' }, true],
  [{ title: 'The Hobbit', authors: ['Wayne Hammond'] }, false],
  [{ title: 'The Silmarillion', authors: ['J. R. R. Tolkien'] }, false],
])('%j: %s', (picked, same) => expect(isSame(picked, hobbit)).toBe(same));
