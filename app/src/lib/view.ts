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

/** The pictures that are kept: ample round the bookcase, so that every screen finds its own part in them. */
export const STILL: Frame = { width: 1440, height: 1280, top: 280, bottom: 325, side: 170 };
/** Raise this when the rooms are drawn in another way, and every picture is made again. */
const LOOK = 3;

/** How large a millimetre on the front is in a frame. */
export const fit = ({ width, height }: Pick<Unit, 'width' | 'height'>, f: Frame) => Math.min((f.width - 2 * f.side) / width, (f.height - f.top - f.bottom) / height);

const middle = (f: Frame) => (f.height + f.top - f.bottom) / 2;

/** Where a kept picture goes in a frame, to have the bookcase where the live room has it. */
export function lay(unit: Unit, f: Frame): { width: number; height: number; left: number; top: number } {
  const k = fit(unit, f) / fit(unit, STILL);
  const width = STILL.width * k;
  return { width, height: STILL.height * k, left: (f.width - width) / 2, top: middle(f) - middle(STILL) * k };
}

/** The same frame with the bookcase a little nearer or higher, where a kept picture would leave an edge bare. The live room keeps to it as well. */
export function covered(unit: Unit, f: Frame): Frame {
  const k = Math.max(fit(unit, f) / fit(unit, STILL), f.width / STILL.width, f.height / STILL.height);
  const at = Math.min(middle(STILL) * k, Math.max(f.height - (STILL.height - middle(STILL)) * k, middle(f)));
  const [wide, high] = [unit.width, unit.height].map((mm) => mm * fit(unit, STILL) * k);
  return { ...f, top: at - high / 2, bottom: f.height - at - high / 2, side: (f.width - wide) / 2 };
}

export const nowIs = (hour = new Date().getHours()): Time => (hour >= 7 && hour < 18 ? 'day' : 'evening');

/** The kept picture for this time of day, or else the other one. */
export const stillOf = ({ view }: Unit, time: Time) => (view?.[time] ?? view?.[time === 'day' ? 'evening' : 'day'])?.image;

/** What the 3D view of a bookcase depends on. */
export const contents = (library: Library, unit: Unit) =>
  unit.width + unit.compartments.flatMap((c) => library.itemsOn(c.id).map((i: Item) => `${i.id}${i.art?.spine ?? i.image ?? library.titleOf(i)}${i.copy}${i.box}${i.shelf}`)).join();

/** The same in a few letters, to know whether a kept picture is of what stands there now. */
export function markOf(library: Library, unit: Unit): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (const letter of `${LOOK}${unit.appearance?.scene}${unit.height}${contents(library, unit)}`) {
    a = Math.imul(a ^ letter.charCodeAt(0), 2654435761);
    b = Math.imul(b ^ letter.charCodeAt(0), 1597334677);
  }
  return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

/** What a bookcase is called where you choose one: its room, unless there are more of them in it. */
export function roomName(library: Library, unit: Unit): string {
  const room = library.rooms.get(unit.room);
  const alone = library.data.units.filter((u) => u.room === unit.room).length === 1;
  return alone && room ? room.name : unit.name;
}
