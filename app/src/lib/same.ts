/** Is what somebody picked in the catalogue a book we know? */
import { fold } from '../data/library';
import { sameBook } from '../demo/match';

interface Named {
  title: string;
  subtitle?: string;
  authors?: string[];
}

export const isSame = (picked: Named, known: Named) => sameBook({ title: picked.title, authors: picked.authors ?? [] }, known.title, known.authors ?? [], known.subtitle) >= 0.86;

const small = new Set('the and for his her not van die het een den der les des una con mit und'.split(' '));
const telling = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 && !small.has(word));

/** Whether a book has anything to do with what was read on a spine: a word of its title, or the name of its writer. */
export function couldBe({ title, authors = [] }: Named, spine?: string): boolean {
  const read = new Set(telling(spine ?? ''));
  return !read.size || [title, ...authors].flatMap(telling).some((word) => read.has(word));
}
