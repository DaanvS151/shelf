import { beforeEach, expect, it, vi } from 'vitest';
import { keep, forgetPerson } from './keep';
import type { Exchange } from './talk';
import { dropTalk, earlierTalk, fileTalk, hasWords } from './talks';

const talk = (heard: string, text = 'Yes.'): Exchange[] => [{ heard, photo: 'blob:1', said: [{ who: 'nell', text, books: ['dune'], loans: [{ book: 'dune' }] }] }];
const on = (key: string) => (JSON.parse(keep.get(key) ?? '[]') as { asked: string }[]).map((t) => t.asked);
const asked = () => on('talks');

beforeEach(() => {
  forgetPerson();
  let now = 0;
  vi.spyOn(Date, 'now').mockImplementation(() => now++);
});

it('keeps all of them, the latest first, without photos and loans', () => {
  for (let n = 1; n <= 9; n++) fileTalk(`t${n}`, talk(`Question ${n}`));
  fileTalk('t5', [...talk('Question 5'), ...talk('And now?')]);
  expect(asked()).toEqual([5, 9, 8, 7, 6, 4, 3, 2, 1].map((n) => `Question ${n}`));
  expect(earlierTalk('t9')!.past).toEqual([{ heard: 'Question 9', said: [{ who: 'nell', text: 'Yes.', books: ['dune'] }] }]);
});

it('turns a page when there are too many for one, and loses none', () => {
  for (let n = 1; n <= 9; n++) fileTalk(`t${n}`, talk(`${n}`, 'x'.repeat(30_000)));
  expect([asked(), on('talks-1'), on('talks-2'), on('talks-3')]).toEqual([['9', '8'], ['2', '1'], ['4', '3'], ['6', '5']]);
  for (let n = 1; n <= 9; n++) expect(earlierTalk(`t${n}`)?.asked).toBe(`${n}`);
  for (const key of ['talks', 'talks-1', 'talks-2', 'talks-3', 'talks-4']) expect(keep.get(key)?.length ?? 0).toBeLessThan(90_000);
});

it('goes on with one from an old page: it is the latest then, and stands in one place', () => {
  for (let n = 1; n <= 5; n++) fileTalk(`t${n}`, talk(`${n}`, 'x'.repeat(30_000)));
  const stamp = keep.get('talk-pages');
  fileTalk('t1', [...earlierTalk('t1')!.past, ...talk('More')]);
  expect(asked()[0]).toBe('1');
  expect(on('talks-1')).not.toContain('1');
  expect(keep.get('talk-pages')).not.toBe(stamp); // so that another phone notices
});

it('throws one away, and brings it back in its place', () => {
  for (const id of ['a', 'b', 'c']) fileTalk(id, talk(id));
  const undo = dropTalk('b');
  expect(asked()).toEqual(['c', 'a']);
  undo();
  expect(asked()).toEqual(['c', 'b', 'a']);
});

it('throws one away from an old page too, and nothing is left when somebody signs out', () => {
  for (let n = 1; n <= 5; n++) fileTalk(`t${n}`, talk(`${n}`, 'x'.repeat(30_000)));
  dropTalk('t1');
  expect(earlierTalk('t1')).toBeUndefined();
  forgetPerson();
  expect([keep.get('talks'), keep.get('talks-1'), keep.get('talk-pages')]).toEqual([undefined, undefined, undefined]);
});

it('is found by any word in it, by who spoke and by the book', () => {
  fileTalk('a', talk('Wat van Afrikaanse stories?', 'Lees gerus Poppie Nongena.'));
  const chat = earlierTalk('a')!;
  const found = (typed: string) => hasWords(chat, typed, () => 'Nell Wilde', 'Kringe in ’n Bos');
  expect(['poppie', 'NELL stories', 'kringe', 'nongena wat'].map(found)).toEqual([true, true, true, true]);
  expect(found('poppie dune')).toBe(false);
});
