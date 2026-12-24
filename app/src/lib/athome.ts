/** Whose own book an exchange is about: they have a small surprise for that (src/eggs). */
import type { Library } from '../data/library';
import { personaOf } from './persona';
import { subject } from './subject';
import type { Exchange } from './talk';

/**
 * Goes by the question, what is open and the books that are named. Not by what they say themselves, and not by
 * their name in the question: "Vimes, any good?" is only said to him.
 */
export function atHome(library: Library, { heard, said, about }: Pick<Exchange, 'heard' | 'said' | 'about'>): string | undefined {
  return said.find(({ who, books }) => {
    const { name, called, own } = personaOf(who);
    const named = books.flatMap((id) => library.book(id) ?? []).flatMap((b) => [b.work.title, b.byline]);
    return own?.test([heard.replaceAll(name, '').replaceAll(called, ''), subject(library, about)?.title, ...named].join('\n'));
  })?.who;
}
