/** The same lists as the server makes of the same library: backend/tests/ai/test_taste.py goes through the same file. */
import { expect, it } from 'vitest';
import example from '../../../backend/tests/ai/taste_lists.json';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import type { Prompts } from './librarian';
import { knownIn, marksIn, tasteWords } from './taste';

const taste: Prompts['taste'] = {
  question: '{who}\n# Marks\n{marks}\n# Known\n{known}\n{{"say"}}',
  nothing: 'Nothing.',
  marks: [['loved', 'Loved', 60], ['not_for_me', 'Not for them', 50], ['abandoned', 'Gave up on', 20], ['read', 'Read, and said no more', 60], ['reading', 'Reading now', 10], ['want', 'Want to read', 40]],
};
const home = (more: object = {}) => new Library({ wishlist: [], people: [], ...example.library, ...more } as unknown as Snapshot);
const nell = { called: 'Nell', character: 'You are Nell.', own: [], guest: false, manner: '', lines: [], calls: {}, regards: {} };

it('names every mark once, and only theirs', () => {
  expect(marksIn(home(), taste).split('\n')).toEqual(example.marks);
  expect(knownIn(home()).split('\n')).toEqual(example.known);
});

it('takes some from the whole of a long list', () => {
  const works = Array.from({ length: 130 }, (_, n) => ({ id: `w${n}`, title: `Book ${n}` }));
  const named = marksIn(home({ works, states: works.map(({ id }) => ({ work: id, user: 'me', status: 'read' })) }), taste).match(/\d+/g)!.map(Number);
  expect(named.length).toBeLessThanOrEqual(60);
  expect([named[0], named.at(-1)! > 125]).toEqual([0, true]);
});

it('asks one of them, and says so when there is nothing yet', () => {
  const prompts = { manners: 'Manners.', personas: { nell }, taste } as unknown as Prompts;
  const text = tasteWords(prompts, 'somebody else', home({ states: [], memories: [] }));
  expect(text).toContain('You are Nell.');
  expect(text).toContain('# Marks\nNothing.\n# Known\nNothing.\n{"say"}');
});
