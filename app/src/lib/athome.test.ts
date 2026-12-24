import { describe, expect, it } from 'vitest';
import { atHome } from './athome';
import type { Library } from '../data/library';

const books: Record<string, unknown> = {
  sawtelle: { work: { title: 'The Story of Edgar Sawtelle' }, byline: 'David Wroblewski' },
  watch: { work: { title: 'Night Watch' }, byline: 'Terry Pratchett' },
};
const library = { book: (id: string) => books[id], data: { slips: [] } } as unknown as Library;
const says = (heard: string, text: string, ...named: string[]) => atHome(library, { heard, said: [{ who: 'vimes', text, books: named }] });

describe('whose own book it is about', () => {
  it('is nobody when he only says his own name, or is called by it', () => {
    expect(says('Give me a vibe check on this one', 'It is done properly. Vimes likes that.', 'sawtelle')).toBeUndefined();
    expect(says('Vimes, is this any good?', 'It is.', 'sawtelle')).toBeUndefined();
    expect(says('What would Sam Vimes read?', 'Three Men in a Boat.')).toBeUndefined();
  });
  it('is him when it is asked about, or his book is named', () => {
    expect(says('Vimes, what happened in Night Watch?', 'I would rather not say.')).toBe('vimes');
    expect(says('What next?', 'This one.', 'watch')).toBe('vimes');
  });
});
