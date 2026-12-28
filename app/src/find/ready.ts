/** Everything for finding a book with the camera, kept from one book to the next: it takes a moment to learn what a bookcase looks like. */
import { bytes, picture } from '../api';
import type { Library } from '../data/library';
import type { Copy, Id, Item, Unit } from '../data/types';
import { pictureData } from '../demo/packs';
import { missed } from '../lib/diary';
import { whenQuiet } from '../lib/sharp';
import { Eye } from './eye';
import { frontOf, shapeOf } from './front';
import type { Wanted } from './work';

const PREVIEW = import.meta.env.MODE === 'demo';
const SMALL = 40; // points on the screen; more than that is lost on so small a picture

async function load(item: Item): Promise<ImageBitmap | undefined> {
  if (!item.image) return undefined;
  const data = PREVIEW ? pictureData(item.image) : await bytes(picture(item.image, SMALL));
  return data && createImageBitmap(data);
}

/** What the front of a bookcase looks like now. When a book is moved this is another one. */
const looksOf = (library: Library, unit: Unit) =>
  JSON.stringify([unit.width, unit.height, unit.compartments.map((c) => [c.polygon, library.itemsOn(c.id).map((i) => [i.box, i.lean, i.image])])]);

let kept: { eye: Eye; looks: Map<Id, string>; coming: Map<Id, Promise<void>> } | undefined;

/** What the bookcases look like now: when this is another one, they have to be learnt again. */
export const looksOfAll = (library: Library) => [...library.units.values()].map((u) => looksOf(library, u)).join();

/** Where the copies stand that somebody could take, by bookcase. The one that was asked for first. */
export function placesOf(library: Library, copies: Copy[], asked?: Id): { copy: Copy; item: Item; unit: Unit }[] {
  const all = copies.flatMap((copy) => {
    const item = library.placeOf(copy);
    const unit = item && library.shelves.get(item.shelf)?.unit;
    return item?.box && unit ? [{ copy, item, unit }] : [];
  });
  const here = all.filter((p) => p.copy.status === 'on_shelf');
  const rank = (p: { copy: Copy }) => Number(p.copy.id !== asked);
  // One that is missing is looked for where it was; one that is lent isn't there.
  return (here.length ? [...here, ...all.filter((p) => p.copy.id === asked && p.copy.status === 'missing')] : all).sort((a, b) => rank(a) - rank(b));
}

/**
 * The one who looks, with the bookcase that matters most learnt as soon as `first` is there. `others` learns the rest: while it
 * does, nothing is looked at, so only when the first one isn't in sight.
 */
export function eyeFor(library: Library, places: { item: Item; unit: Unit }[]): { eye: Eye; first: Promise<void>; others: () => Promise<void> } {
  const units = [...new Set([...places.map((p) => p.unit), ...library.units.values()])].filter((u) => u.width && u.height && u.compartments.length);
  const looks = new Map(units.map((u) => [u.id, looksOf(library, u)]));
  const broken = Boolean(kept?.eye.broken);
  if (kept && (broken || looks.size !== kept.looks.size || [...kept.looks].some(([id, was]) => looks.get(id) !== was))) {
    kept.eye.leave();
    kept = undefined;
  }
  const { eye, coming } = (kept ??= { eye: new Eye(broken), looks, coming: new Map() });
  const learn = (unit: Unit) => {
    const known = coming.get(unit.id);
    if (known) return known;
    const work = whenQuiet()
      .then(() => frontOf(library, unit, load))
      .then((front) => eye.learn(front));
    work.catch((error) => (coming.delete(unit.id), missed('the front of a bookcase')(error)));
    coming.set(unit.id, work);
    return work;
  };
  const first = units.length ? learn(units[0]) : Promise.resolve();
  const others = () => units.slice(1).reduce<Promise<void>>((before, unit) => before.then(() => learn(unit)), first).catch(() => undefined);
  const wanted: Wanted = {};
  for (const { item, unit } of places) {
    const shape = shapeOf(item);
    if (shape) (wanted[unit.id] ??= []).push(shape);
  }
  eye.want(wanted);
  eye.forget();
  return { eye, first, others };
}
