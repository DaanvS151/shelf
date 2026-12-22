import { expect, it } from 'vitest';
import { couldBe, isSame } from './same';

const hobbit = { title: 'The Hobbit', authors: ['J. R. R. Tolkien'] };

it.each([
  [{ title: 'The Hobbit', authors: ['J.R.R. Tolkien'] }, true],
  [{ title: 'The Hobbit: There and Back Again', authors: ['J. R. R. Tolkien'] }, true],
  [{ title: 'the hobbit' }, true],
  [{ title: 'The Hobbit', authors: ['Wayne Hammond'] }, false],
  [{ title: 'The Silmarillion', authors: ['J. R. R. Tolkien'] }, false],
])('%j: %s', (picked, same) => expect(isSame(picked, hobbit)).toBe(same));

it('of the guesses for a spine only those that fit what is on it are worth showing', () => {
  const spine = 'WILBUR SMITH | Men of Men';
  expect(couldBe({ title: 'The Leopard Hunts in Darkness', authors: ['Wilbur Smith'] }, spine)).toBe(true);
  expect(couldBe({ title: 'Anne of Avonlea', authors: ['Lucy Maud Montgomery'] }, spine)).toBe(false);
  expect(couldBe({ title: 'The republic', authors: ['Πλάτων'] }, 'The Republic')).toBe(true);
  expect(couldBe({ title: 'The Return of Sherlock Holmes' }, 'Men of Men')).toBe(false); // short words count, but not the ones in every title
  expect(couldBe({ title: 'Anne of Avonlea' }, undefined)).toBe(true); // nothing was read, so it can be anything
});
