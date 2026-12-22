/** The ornaments from the front, for the shelves that are drawn flat. Made with make.mjs. */
import type { Item } from '../../../data/types';
import { kindOf, whatIs } from '../kinds';

const FILES = import.meta.glob<string>('./*.webp', { query: '?url', import: 'default', eager: true });
const MEN = /\b(king|queen|bishop|knight|rook|pawn)\b/i;

/** Its picture, for one that somebody has modelled. The rest have their photo. */
export function stillOf(item: Pick<Item, 'kind' | 'is' | 'label'>): string | undefined {
  if (item.kind !== 'prop') return undefined;
  const name = nameOf(item);
  return name && FILES[`./${name}.webp`];
}

function nameOf(item: Pick<Item, 'is' | 'label'>): string | undefined {
  const kind = kindOf(item);
  if (kind !== 'chess') return kind;
  const what = `${whatIs(item)} ${item.label}`;
  const dark = /black|dark/i.test(what);
  if (/board/i.test(what)) return undefined;
  if (/pieces|row of/i.test(what)) return dark ? 'row-dark' : undefined;
  return `${MEN.exec(what)?.[1].toLowerCase() ?? 'rook'}-${dark ? 'dark' : 'light'}`;
}
