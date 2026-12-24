import { expect, it } from 'vitest';
import { Library } from '../data/library';
import type { Reading, Snapshot, Work } from '../data/types';
import { storyIn, storyQuestions, storyTitle } from './story';

const works: Partial<Work>[] = [
  { id: 'one', title: 'Volume one' }, { id: 'two', title: 'Volume two' }, { id: 'all', title: 'All of them' }, { id: 'last', title: 'The last two' },
  { id: 'beside', title: 'A guide to it', subjects: ['Fiction'] }, { id: 'cook', title: 'Recipes for two', subjects: ['Cooking'] }, { id: 'words', title: 'A small dictionary' },
];
const home = (work: string, mine: Partial<Reading> = {}) => {
  const library = new Library({
    library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], authors: [], items: [], wishlist: [], works,
    copies: works.map(({ id }) => ({ id: `c-${id}`, work: id, status: 'on_shelf' })),
    series: [
      { id: 's', name: 'S', volumes: [{ title: 'Volume one', number: 1, work: 'one' }, { title: 'Volume two', number: 2, work: 'two' }, { title: 'A guide to it', number: 7, extra: true, work: 'beside' }] },
      { id: 't', name: 'T', volumes: [{ title: 'A', number: 1, inside: 'all' }, { title: 'B', number: 2, inside: 'all' }, { title: 'C', number: 3, inside: 'last' }, { title: 'D', number: 4, inside: 'last' }] },
    ],
    states: [{ user: 'me', work, ...mine }],
  } as unknown as Snapshot);
  return storyQuestions(library, library.book(work)!);
};

it('is asked where somebody is reading, once it is known how far they are, and of a later volume also before', () => {
  const [here, before] = ['Where was I?', 'What happened before this one?'];
  expect(home('one')).toEqual([]);
  expect(home('one', { status: 'reading' })).toEqual([]);
  expect(home('one', { status: 'reading', reached: 'chapter 3' })).toEqual([here]);
  expect(home('two')).toEqual([before]);
  expect(home('two', { status: 'reading', reached: 'chapter 3' })).toEqual([here, before]);
  expect(home('two', { status: 'read' })).toEqual([]);
  expect(home('two', { status: 'abandoned', reached: 'chapter 3' })).toEqual([]);
  expect([home('all'), home('last'), home('beside')]).toEqual([[], [before], []]);
  for (const other of ['cook', 'words']) expect(home(other, { status: 'reading', reached: 'page 3' })).toEqual([]);
});

const asks = (heard: string, answer = '', about = 'book:one') => ({ heard, about, said: [{ who: 'nell', text: answer, books: [] }] });

it.each([
  ['Where was I?', 'here'], ['Nell, where was I in Dune?', 'here'], ['Tell me the story so far', 'here'], ['Waar was ek?', 'here'],
  ['What happened before this one?', 'before'], ['What happened in the last two books?', 'before'], ['Wat het in die vorige boek gebeur?', 'before'],
  ['What happened in the war?', undefined], ['Where was it printed?', undefined], ['Where was I born, do you think?', undefined], ['What do you think of it?', undefined],
])('is heard in the words of the question: %s', (heard, story) => {
  expect(storyIn([asks(heard)])).toBe(story);
});

it('goes on when they are asked where they are, and only then', () => {
  const [asked, told] = [asks('Where was I?', 'Which boat was that?'), asks('Where was I?', 'Paul is in the desert.')];
  expect(storyIn([asked, asks('The one on the lake')])).toBe('here');
  expect(storyIn([asked, asks('The one on the lake', 'With whom?'), asks('With his sister')])).toBe('here');
  expect(storyIn([asked, asks('And is this one any good?', '', 'book:two')])).toBeUndefined();
  expect(storyIn([told, asks('Thank you')])).toBeUndefined();
  expect(storyIn([])).toBeUndefined();
});

it('says on the outside of a slip only what is told in it', () => {
  expect([storyTitle('here', 'chapter 3'), storyTitle('here'), storyTitle('before', 'chapter 3')]).toEqual(['The story so far, up to: chapter 3', 'The story so far', 'What happened before this one']);
});
