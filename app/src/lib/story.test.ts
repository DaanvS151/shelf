import { expect, it } from 'vitest';
import type { Book } from '../data/library';
import type { Reading } from '../data/types';
import { asksForStory, canCatchUp, isUnderway, storyTitle } from './story';

it('can be asked of a story somebody is reading, once it is known how far they are', () => {
  const reading = (mine: Partial<Reading>, subjects = ['Fiction']) => ({ work: { id: 'one', title: 'Volume one', authors: [], subjects }, copies: [], authors: [], mine }) as unknown as Book;
  const reached = 'chapter 3';
  expect(isUnderway(reading({ status: 'reading' }))).toBe(true);
  expect(canCatchUp(reading({ status: 'reading' }))).toBe(false);
  expect(canCatchUp(reading({ status: 'reading', reached }))).toBe(true);
  for (const status of ['read', 'abandoned', 'want'] as const) expect(canCatchUp(reading({ status, reached }))).toBe(false);
  expect(canCatchUp(reading({ status: 'reading', reached }, ['Cooking']))).toBe(false);
});

const asks = (heard: string, answer = '', about = 'book:one') => ({ heard, about, said: [{ who: 'nell', text: answer, books: [] }] });

it.each([
  ['Where was I?', true], ['Nell, where was I in Dune?', true], ['Tell me the story so far', true], ['Waar was ek?', true],
  ['What happened in the war?', false], ['Where was it printed?', false], ['Where was I born, do you think?', false], ['What do you think of it?', false],
])('is heard in the words of the question: %s', (heard, story) => {
  expect(asksForStory([asks(heard)])).toBe(story);
});

it('goes on when they are asked where they are, and only then', () => {
  const [asked, told] = [asks('Where was I?', 'Which boat was that?'), asks('Where was I?', 'Paul is in the desert.')];
  expect(asksForStory([asked, asks('The one on the lake')])).toBe(true);
  expect(asksForStory([asked, asks('The one on the lake', 'With whom?'), asks('With his sister')])).toBe(true);
  expect(asksForStory([asked, asks('And is this one any good?', '', 'book:two')])).toBe(false);
  expect(asksForStory([told, asks('Thank you')])).toBe(false);
  expect(asksForStory([])).toBe(false);
});

it('says on the outside of a slip only what is told in it', () => {
  expect([storyTitle('chapter 3'), storyTitle()]).toEqual(['The story so far, up to: chapter 3', 'The story so far']);
});
