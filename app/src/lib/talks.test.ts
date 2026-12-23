import { beforeEach, expect, it, vi } from 'vitest';
import { keep } from './keep';
import type { Exchange } from './talk';
import { dropTalk, earlierTalk, fileTalk } from './talks';

const talk = (heard: string, text = 'Yes.'): Exchange[] => [{ heard, photo: 'blob:1', said: [{ who: 'nell', text, books: ['dune'], loans: [{ book: 'dune' }] }] }];
const asked = () => (JSON.parse(keep.get('talks') ?? '[]') as { asked: string }[]).map((t) => t.asked);

beforeEach(() => {
  keep.set('talks', undefined);
  let now = 0;
  vi.spyOn(Date, 'now').mockImplementation(() => now++);
});

it('keeps the last ones, the latest first, without photos and loans', () => {
  for (let n = 1; n <= 9; n++) fileTalk(`t${n}`, talk(`Question ${n}`));
  fileTalk('t5', [...talk('Question 5'), ...talk('And now?')]);
  expect(asked()).toEqual([5, 9, 8, 7, 6, 4].map((n) => `Question ${n}`));
  expect(earlierTalk('t9')!.past).toEqual([{ heard: 'Question 9', said: [{ who: 'nell', text: 'Yes.', books: ['dune'] }] }]);
});

it('never grows past what the account can hold', () => {
  for (let n = 1; n <= 5; n++) fileTalk(`t${n}`, talk(`${n}`, 'x'.repeat(30_000)));
  expect(asked()).toEqual(['5', '4']);
});

it('throws one away, and brings it back in its place', () => {
  for (const id of ['a', 'b', 'c']) fileTalk(id, talk(id));
  const undo = dropTalk('b');
  expect(asked()).toEqual(['c', 'a']);
  undo();
  expect(asked()).toEqual(['c', 'b', 'a']);
});
