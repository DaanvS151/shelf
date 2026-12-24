import { describe, expect, it } from 'vitest';
import type { LibrarianEvent } from '../api';
import { asAnother, asThemselves } from './asthemselves';
import { personaOf } from './persona';

const vimes = personaOf('vimes');

describe('somebody who talks about themselves as if they were somebody else', () => {
  it.each(['It is done properly. Vimes likes that.', 'Vimes had a dog once.', 'There is a duke in it, and Vimes never trusts one.'])('%s', (text) => expect(asAnother(text, vimes)).toBe(true));
  it.each(['I like that.', 'They call me Vimes. I like that.', 'It is Vimes to you.', 'Granny likes that.'])('not: %s', (text) => expect(asAnother(text, vimes)).toBe(false));
});

/** What comes through of an answer that arrives in pieces of this many letters. */
async function through(text: string, size: number, more: LibrarianEvent[] = []) {
  async function* events(): AsyncGenerator<LibrarianEvent> {
    for (let n = 0; n < text.length; n += size) yield { text: text.slice(n, n + size) };
    yield* more;
    yield { books: [], done: true };
  }
  const came: LibrarianEvent[] = [];
  for await (const event of asThemselves(events(), vimes)) came.push(event);
  expect(came.at(-1)).toHaveProperty('done');
  return came.map((event) => ('text' in event ? event.text : 'book' in event ? `[${event.book}]` : '')).join('');
}

describe('an answer', () => {
  const dogs = 'Quiet and slow, and honest about dogs. The training is done properly, with no nonsense.';
  it.each([1, 3, 7, 40, 999])('leaves out that sentence, in pieces of %i', async (size) => {
    expect(await through(`${dogs} Vimes likes that.`, size)).toBe(dogs);
    expect(await through(`${dogs} Vimes likes that. The uncle I don't trust.`, size)).toBe(`${dogs} The uncle I don't trust.`);
  });
  it.each([1, 5, 999])('is otherwise as it was, in pieces of %i', async (size) => {
    for (const text of [dogs, 'Vimes. That is what they call me. "Your Grace" I do not hear.', 'Very good.\n\nV is a strange book. Vimes and Son it says on the box.', 'Mr. Darcy is rude... and rich! ', 'Vimes doubts it.']) expect(await through(text, size)).toBe(text);
  });
  it('keeps the book that was named in it', async () => expect(await through('Vimes', 2, [{ book: 'dune' }])).toBe('Vimes[dune]'));
});
