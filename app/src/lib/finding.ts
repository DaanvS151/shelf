/** Where one of our books should be, and what stands beside it. */
import { placeLine } from '../components/Bits';
import type { Library, Place } from '../data/library';
import type { Id, Item } from '../data/types';

/** Which place to look at, and that in words. The nearest copy will do, unless the one that was asked for got lost. */
export function whereToLook(library: Library, work: Id, asked?: Id, here?: Place): { item?: Item; whole?: string; line: string } {
  const copies = [...(library.book(work)?.copies ?? [])].sort((a, b) => Number(b.id === asked) - Number(a.id === asked));
  const lost = copies.filter((c) => c.id === asked && c.status !== 'on_shelf');
  const standing = copies.filter((c) => c.status === 'on_shelf');
  const items = [lost, standing, copies].map((list) => list.flatMap((c) => library.placeOf(c) ?? [])).find((list) => list.length) ?? [];
  const item = items.find((i) => i.shelf === here?.shelf.id) ?? items.find((i) => library.shelves.get(i.shelf)?.unit === here?.unit) ?? items[0];
  const volume = item ? library.bookOf(item) : copies[0] && library.book(copies[0].work);
  const whole = volume && volume.work.id !== work ? volume.work.title : undefined;
  const line = item ? `${whole ? `It is inside ${whole}, which` : 'It'} should be in the ${placeLine(item)}` : `${whole ? `It is inside ${whole}. ` : ''}I don’t know where it stands`;
  return { item, whole, line };
}

/** The books that are recorded on either side of it, in the same row or stack. */
export function neighbours(library: Library, item: Item): { work: Id; title: string }[] {
  const row = library.itemsOn(item.shelf);
  const n = row.findIndex((i) => i.id === item.id);
  return [row[n - 1], row[n + 1]].flatMap((other) => {
    const book = other && library.bookOf(other);
    return book ? [{ work: book.work.id, title: book.work.title }] : [];
  });
}
