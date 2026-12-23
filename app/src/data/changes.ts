/** Shows a change at once, before the server has heard of it. The next snapshot replaces this. */
import { sizeOf } from '../lib/geometry';
import type { Copy, Id, Item, Op, Slip, Snapshot, Unit } from './types';

const swap = <T>(list: T[], match: (x: T) => boolean, change: (x: T) => T) => list.map((x) => (match(x) ? change(x) : x));

function onCopy(data: Snapshot, id: Id, change: (copy: Copy) => Copy): Snapshot {
  return { ...data, copies: swap(data.copies, (c) => c.id === id, change) };
}

/** A new name for a room or a bookcase is also in the place of every book there. */
function reword(data: Snapshot, there: (unit: Unit) => boolean, name: Partial<Item['where']>): Item[] {
  const shelves = new Set(data.units.filter(there).flatMap((u) => u.compartments.map((c) => c.id)));
  return swap(data.items, (i) => shelves.has(i.shelf), (i) => ({ ...i, where: { ...i.where, ...name } }));
}

const back = ({ loan: _loan, ...copy }: Copy): Copy => ({ ...copy, status: 'on_shelf' });

/** At the end of a shelf, without an exact place until the next scan. */
function place(data: Snapshot, copy: Id, shelfId: Id): Snapshot {
  const current = data.items.find((i) => i.copy === copy);
  if (current?.shelf === shelfId) return data;
  const unit = data.units.find((u) => u.compartments.some((c) => c.id === shelfId));
  const shelf = unit?.compartments.find((c) => c.id === shelfId);
  if (!unit || !shelf) return data;
  const last = Math.max(-1, ...data.items.filter((i) => i.shelf === shelfId).map((i) => i.order ?? 0));
  const item: Item = {
    id: current?.id ?? `new-${copy}`,
    copy,
    kind: 'book',
    image: current?.image ?? data.copies.find((c) => c.id === copy)?.spine,
    colour: current?.colour,
    shelf: shelfId,
    order: last + 1,
    where: {
      room: data.rooms.find((r) => r.id === unit.room)?.name ?? '',
      unit: unit.name,
      shelf: shelf.name,
      spot: '',
      label: shelf.label,
    },
    // As thick and as tall as it was. Of a book with its cover to the room we don't know how thick it is.
    size: current && (current.size ?? (current.box && !current.front ? (sizeOf(current).map(Math.round) as [number, number]) : undefined)),
    flat: current?.flat,
  };
  return { ...data, items: [...data.items.filter((i) => i !== current), item] };
}

/** The time here, with how far that is from UTC: a book lent just after midnight was lent today. */
export function now(date = new Date()): string {
  const ahead = -date.getTimezoneOffset();
  const two = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const here = new Date(date.getTime() + ahead * 60_000).toISOString().slice(0, -1);
  return `${here}${ahead < 0 ? '-' : '+'}${two(ahead / 60)}:${two(ahead % 60)}`;
}

const OUT = 3;
/** Whether another slip of paper may come to stick out of a book: three in the whole house, one a day. */
export function mayComeOut({ slips = [], copies }: Snapshot, today: string): boolean {
  const here = new Set(copies.map((c) => c.id));
  const came = slips.filter((s) => s.out && here.has(s.copy));
  return came.filter((s) => s.state === 'out').length < OUT && !came.some((s) => s.out! >= today);
}

export function apply(data: Snapshot, op: Op): Snapshot {
  switch (op.kind) {
    case 'take_out':
      return onCopy(data, op.copy, (c) => ({ ...c, status: 'out' }));
    case 'lend':
      return onCopy(data, op.copy, (c) => ({
        ...c,
        status: 'lent',
        loan: { to: op.to, since: op.since ?? op.at.slice(0, 10), due: op.due },
      }));
    case 'put_back': {
      const returned = onCopy(data, op.copy, back);
      return op.shelf ? place(returned, op.copy, op.shelf) : returned;
    }
    case 'move':
      // Who has it, still has it: only its place is another one.
      return place(onCopy(data, op.copy, (c) => (c.status === 'lent' ? c : back(c))), op.copy, op.shelf);
    case 'remove':
      return {
        ...data,
        copies: data.copies.filter((c) => c.id !== op.copy),
        items: data.items.filter((i) => i.copy !== op.copy),
      };
    case 'copy_notes':
      return onCopy(data, op.copy, (c) => ({ ...c, notes: op.notes || undefined }));
    case 'reading': {
      const mine = (s: { user: Id; work: Id }) => s.user === data.me && s.work === op.work;
      const before = data.states.find(mine) ?? { user: data.me, work: op.work };
      const state = {
        ...before,
        ...(op.status !== undefined && { status: op.status }),
        ...(op.rating !== undefined && { rating: op.rating || undefined }),
        ...(op.notes !== undefined && { notes: op.notes || undefined }),
      };
      return { ...data, states: [...data.states.filter((s) => !mine(s)), state] };
    }
    case 'wish':
      return {
        ...data,
        wishlist: [
          { id: op.id, title: op.title, authors: op.authors, series: op.series, note: op.note, by: data.me, added: op.at.slice(0, 10) },
          ...data.wishlist.filter((w) => w.id !== op.id),
        ],
      };
    case 'unwish':
      return { ...data, wishlist: data.wishlist.filter((w) => w.id !== op.wish) };
    case 'rename_room':
      return {
        ...data,
        rooms: swap(data.rooms, (r) => r.id === op.room, (r) => ({ ...r, name: op.name })),
        items: reword(data, (u) => u.room === op.room, { room: op.name }),
      };
    case 'rename_unit':
      return {
        ...data,
        units: swap(data.units, (u) => u.id === op.unit, (u) => ({ ...u, name: op.name })),
        items: reword(data, (u) => u.id === op.unit, { unit: op.name }),
      };
    case 'reopen': // of a book only the server knows what it was before
      return { ...data, items: swap(data.items, (i) => i.id === op.item && i.kind === 'prop', (i) => ({ ...i, kind: 'book', is: undefined })) };
    case 'name_item':
      return { ...data, items: swap(data.items, (i) => i.id === op.item && i.kind === 'prop', (i) => ({ ...i, label: op.label, is: op.is })) };
    case 'slip':
      if (op.state === 'out' && (!mayComeOut(data, op.at.slice(0, 10)) || !data.slips?.some((s) => s.id === op.slip && s.state === 'waiting'))) return data;
      return {
        ...data,
        slips: swap(data.slips ?? [], (s) => s.id === op.slip, (s) => ({ ...s, state: op.state, ...(op.state === 'out' && { out: op.at.slice(0, 10) }) })),
      };
    case 'keep_talk': {
      const slips = data.slips ?? [];
      const there = slips.find((s) => s.copy === op.copy && s.talk && s.state !== 'away');
      const slip: Slip = { ...there, made: op.at.slice(0, 10), id: there?.id ?? op.id, copy: op.copy, who: op.who, text: op.text, talk: op.talk, state: 'read' };
      return { ...data, slips: there ? swap(slips, (s) => s === there, () => slip) : [...slips, slip] };
    }
    case 'restore':
    case 'correct':
    case 'add_book':
    case 'measure_unit':
      return data; // the server works these out
  }
}
