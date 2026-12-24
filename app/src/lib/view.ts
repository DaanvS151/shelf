/** A bookcase in its room, as a picture: how that is laid out, and which one to show. */
import type { Library } from '../data/library';
import type { Item, Unit } from '../data/types';
import type { Time } from '../twin/light';

/** The size of a picture, and what stays free round the front of the bookcase in it. */
export interface Frame {
  width: number;
  height: number;
  top: number;
  bottom: number;
  side: number;
}

/** How far the bookcase reaches from the middle of what you see, as slopes. Only their proportions matter here. */
export interface Seen {
  left: number;
  right: number;
  low: number;
  high: number;
}

/** The pictures that are kept: ample round the bookcase, so that every screen finds its own part in them. */
export const STILL: Frame = { width: 1440, height: 1280, top: 280, bottom: 325, side: 170 };
/** Raise this when the rooms are drawn in another way, and every picture is made again. */
const LOOK = 10;

/** How large it is in a frame: pixels for a slope of 1. */
export const fit = ({ left, right, low, high }: Seen, f: Frame) => Math.min((f.width / 2 - f.side) / Math.max(-left, right), (f.height - f.top - f.bottom) / (high - low));

const middle = (f: Frame) => (f.height + f.top - f.bottom) / 2;

/** Where a kept picture goes in a frame, to have the bookcase where the live room has it. */
export function lay(seen: Seen, f: Frame): { width: number; height: number; left: number; top: number } {
  const k = fit(seen, f) / fit(seen, STILL);
  const width = STILL.width * k;
  return { width, height: STILL.height * k, left: (f.width - width) / 2, top: middle(f) - middle(STILL) * k };
}

/** The same frame with the bookcase a little nearer or higher, where a kept picture would leave an edge bare. The live room keeps to it as well. */
export function covered(seen: Seen, f: Frame): Frame {
  const k = Math.max(fit(seen, f) / fit(seen, STILL), f.width / STILL.width, f.height / STILL.height);
  const at = Math.min(middle(STILL) * k, Math.max(f.height - (STILL.height - middle(STILL)) * k, middle(f)));
  const large = fit(seen, STILL) * k;
  const high = (seen.high - seen.low) * large;
  return { ...f, top: at - high / 2, bottom: f.height - at - high / 2, side: f.width / 2 - Math.max(-seen.left, seen.right) * large };
}

export const nowIs = (hour = new Date().getHours()): Time => (hour >= 7 && hour < 18 ? 'day' : 'evening');

/** The kept picture for this time of day, or else the other one. One from another spot in the room is none: the live room can't come forward out of it. */
export const stillOf = ({ view }: Unit, time: Time) => [view?.[time], view?.[time === 'day' ? 'evening' : 'day']].find((v) => v?.of.endsWith(`,${LOOK}`))?.image;

/** How the bookcase is seen in its kept picture: that is in the mark. Older ones were made from straight before it. */
export function seenIn({ width, height, view }: Unit, time: Time): Seen {
  const of = (view?.[time] ?? view?.[time === 'day' ? 'evening' : 'day'])?.of.split('@')[1]?.split(',').map(Number);
  const [left, right, low, high] = of ?? [-width / 2, width / 2, -height / 2, height / 2];
  return { left, right, low, high };
}

/** What the 3D view of a bookcase depends on. */
export const contents = (library: Library, unit: Unit) =>
  unit.width + unit.compartments.flatMap((c) => library.itemsOn(c.id).map((i: Item) => `${i.id}${i.art?.spine ?? i.image ?? library.titleOf(i)}${i.copy}${i.box}${i.shelf}`)).join();

/** The same in a few letters, with how the bookcase is seen: to know whether a kept picture is of what stands there now. */
export function markOf(library: Library, unit: Unit, seen: Seen): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (const letter of `${LOOK}${unit.appearance?.scene}${unit.height}${contents(library, unit)}`) {
    a = Math.imul(a ^ letter.charCodeAt(0), 2654435761);
    b = Math.imul(b ^ letter.charCodeAt(0), 1597334677);
  }
  return `${[a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('')}@${[seen.left, seen.right, seen.low, seen.high].map((n) => n.toFixed(3)).join()},${LOOK}`;
}

/** What a bookcase is called where you choose one: its room, unless there are more of them in it. */
export function roomName(library: Library, unit: Unit): string {
  const room = library.rooms.get(unit.room);
  const alone = library.data.units.filter((u) => u.room === unit.room).length === 1;
  return alone && room ? room.name : unit.name;
}
