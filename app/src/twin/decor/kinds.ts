/** Which ornament is which, by what it is, or else by what the library calls it. */
import type { Item } from '../../data/types';

const KINDS: [kind: string, name: RegExp][] = [
  ['bookbox', /\bbox\b.*\bbooks?\b|\bbooks?\b.*\bbox\b|\bbook ?box\b/i], // before the other boxes: this one passes for a pile of books
  ['chess', /chess/i],
  ['owl', /\bowl\b/i],
  ['buddha', /buddha/i],
  ['butterflies', /painted tin|spherical tin|floral tin/i],
  ['flowers', /flower|\bplant\b/i],
  ['freshener', /air freshener/i],
  ['fireflies', /green .*tin|\btin\b/i],
  ['musicbox', /(decorative|dark|music) .*box|\bmusic box\b/i],
  ['keys', /\bkeys?\b/i],
  ['pen', /\bpen\b/i],
];

const UNSURE = /uncertain|unclear|out of focus|partly|something/i;

/** Somebody said that this spine is no book, and not what it is then. Its name is still what was read on it. */
export const NAMELESS = 'object';

type Thing = Pick<Item, 'is' | 'label'>;
const figure = (name?: string) => name && KINDS.find(([, words]) => words.test(name))?.[0];

/** What it is, whatever it is called. */
export const whatIs = ({ is, label }: Thing) => (is === NAMELESS ? undefined : (is ?? label));

/** Which ornament this is. 'standee' is its own photo on a card, for things nobody has modelled. */
export function kindOf({ is, label }: Thing): string | undefined {
  if (is === NAMELESS) return 'standee'; // a title says nothing: "The Keys of the Kingdom" are no keys
  const name = label ?? is;
  return figure(is) || figure(label) || (name && !UNSURE.test(name) ? 'standee' : undefined);
}

/** What somebody may want to see next, once they have seen what is in it: a search in the library. */
export const LEADS: Record<string, { q: string; text: string } | undefined> = { bookbox: { q: 'Sherlock Holmes', text: 'Sherlock Holmes on your shelves' } };

/** It gets another name, and stays what it is. */
export function renamed({ is, label }: Thing, name: string): { label: string; is: string } {
  if (is === NAMELESS) return { label: name, is: name };
  return { label: name, is: (figure(is) ? is : figure(label) ? label : (is ?? label)) ?? name };
}
