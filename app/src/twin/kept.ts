/**
 * The one 3D room there is. The first screen shows it as a picture and the 3D view is where you
 * walk in it, so going from one to the other is only another place on the page for the same canvas.
 *
 * This file is small and doesn't bring the 3D along: whoever wants the room made hands over `Stage`.
 */
import { api, HttpError, picture } from '../api';
import { refresh } from '../data/store';
import type { Library } from '../data/library';
import type { Id, Item, Unit } from '../data/types';
import { clock, here, missed, note } from '../lib/diary';
import { hurry } from '../lib/sharp';
import { contents, markOf, STILL } from '../lib/view';
import type { Hooks, Shown, Stage } from './stage';

/** A bookcase that is put in its room for the first time. Resolves to whether it came to that. */
interface Making {
  stands: Promise<boolean>;
}

export interface Kept {
  stage: Stage;
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  /** What is drawn, or being drawn. */
  shows?: { library: Library; unit: Unit; holds: string; there: boolean; whole: boolean; done: Promise<boolean>; making: Making };
  letGo?: ReturnType<typeof setTimeout>;
  /** The screen it is on, which is gone when there is something to say about it. */
  on?: string;
  /** Seconds until the first room stood there, for the log. */
  stood?: number;
}

let kept: Kept | undefined;
/** It stays for a while after you leave it, so back from a book you are where you were. */
const KEEP = 120_000;

/** Remembered while the app is open: the bookcase you were at. */
export const lately: { unit?: Id } = {};

/** The room, if it is there and still can be drawn. */
export function room(): Kept | undefined {
  if (kept?.stage.lost) throwAway(kept);
  return kept;
}

/** Whether this bookcase stands in it, ready to be seen. */
export const standsThere = (unit?: Id) => Boolean(room()?.shows?.there && kept!.shows!.unit.id === unit);

function throwAway(room: Kept) {
  clearTimeout(room.letGo);
  room.stage.dispose();
  if (kept === room) kept = undefined;
}

/** Takes the room for this screen; `Made` makes it when it isn't there. Throws where 3D can't be drawn. */
export function take(hooks: Hooks, Made?: typeof Stage): Kept {
  const mine = room() ?? (kept = build(hooks, Made!));
  clearTimeout(mine.letGo);
  wake(mine, hooks);
  return mine;
}

/** On the screen again. While another bookcase is on its way it is still the one before that rests there. */
export const wake = (mine: Kept, hooks: Hooks) =>
  mine.stage.resume({
    ...hooks,
    rests: () => {
      if (!mine.shows?.there) return;
      keepStill(mine);
      hooks.rests?.();
    },
  });

/** What this visit was like, in the log: only when something moved long enough to say, or it was new. */
function tellHow(mine: Kept) {
  const { pictures, fps, longest, ...rest } = mine.stage.told();
  const moved = pictures >= 30;
  if (mine.stood === undefined && !moved) return;
  note('room', { stood: mine.stood, ...(moved && { fps, longest }), ...rest, whole: mine.shows?.whole ? 'yes' : 'no' }, mine.on);
  mine.stood = undefined;
}
// The phone is put away: nobody may ever come back to it. Before the log is written, which waits for the same.
globalThis.addEventListener?.('visibilitychange', () => document.hidden && kept?.canvas.isConnected && tellHow(kept), true);

/** Leaves the room to whoever comes next. */
export function leave(mine: Kept) {
  tellHow(mine);
  mine.stage.sleep();
  mine.canvas.remove();
  mine.labels.remove();
  mine.letGo = setTimeout(() => throwAway(mine), KEEP);
}

function build(hooks: Hooks, Made: typeof Stage): Kept {
  const canvas = document.createElement('canvas');
  const labels = document.createElement('div');
  labels.className = 'twin__plates';
  labels.ariaHidden = 'true';
  return { stage: new Made(canvas, labels, hooks), canvas, labels };
}

export const pictureOf = ({ item }: { item: Item }) => {
  const name = item.art?.spine ?? item.image;
  return name && picture(name);
};

/**
 * Has this bookcase drawn, in the room that is there already or in its own. Resolves to false when
 * another one was asked for meanwhile. What is being drawn goes on when a screen makes way for
 * another. `still`: its picture is on the screen while you wait.
 */
export function showUnit(mine: Kept, library: Library, unit: Unit, still: boolean): Promise<boolean> {
  const before = mine.shows;
  const same = before?.unit.id === unit.id;
  const holds = contents(library, unit);
  if (same && before.holds === holds) return before.done;
  lately.unit = unit.id;
  // While the pictures of the books arrive it holds something else every moment. So a room that is being made is finished, and only then gets its new books.
  const waits = same && !before.there;
  const making: Making = waits ? before.making : { stands: Promise.resolve(false) };
  const shows: Kept['shows'] = { library, unit, holds, there: same && before.there, whole: false, done: Promise.resolve(false), making };
  const current = () => mine.shows === shows;
  const wanted = () => mine.shows?.making === making;
  const took = clock();
  mine.on = here();
  const make = () => {
    const work = draw(mine.stage, library, unit, false, still, wanted);
    making.stands = work.then(
      () => {
        if (wanted()) mine.stood = took();
        return wanted();
      },
      () => false,
    );
    return work;
  };
  const renew = () => draw(mine.stage, library, unit, true, still, current);
  const drawing = waits ? making.stands.then((there) => current() && ((shows.there = there) ? renew() : make())) : shows.there ? renew() : make();
  shows.done = drawing.then(
    (whole) => {
      if (!current()) return false;
      Object.assign(shows, { there: true, whole, ...(!whole && { holds: '' }) }); // without all pictures we try again the next time
      return true;
    },
    (error: unknown) => {
      if (!current()) return false;
      mine.shows = undefined;
      throw error;
    },
  );
  mine.shows = shows;
  return shows.done;
}

/** False when it has to do without the pictures of its spines. */
async function draw(on: Stage, library: Library, unit: Unit, same: boolean, still: boolean, current: () => boolean): Promise<boolean> {
  const scene = unit.appearance?.scene;
  if (!same) on.expect({ library, unit, scene });
  const sheet = await api.spines(unit.id).catch(missed('the spines of a bookcase'));
  if (!current()) return false;
  const known = sheet && Object.keys(sheet.at).length > 0;
  const shown: Shown = { library, unit, scene, atlas: known ? sheet : undefined, sheet: known ? picture(sheet.image) : undefined, spine: pictureOf, still };
  return (await hurry(same ? on.refresh(shown) : on.show(shown))) && Boolean(sheet);
}

// ------------------------------------------------------------- the pictures of the first screen

/** What was sent last for each: a book that goes and comes back makes a new picture both times. */
const sent = new Map<string, string>();

/** When something else stands there than in the picture we have, a new one is made and kept. */
function keepStill({ stage, shows }: Kept) {
  if (!shows?.whole) return;
  const { library, unit } = shows;
  const [time, of] = [stage.time, markOf(library, unit, stage.seen)];
  const key = unit.id + time;
  if ((sent.get(key) ?? unit.view?.[time]?.of) === of) return;
  sent.set(key, of);
  stage.portrait(STILL).toBlob(
    (photo) =>
      photo &&
      api.keepView(unit.id, time, photo, of).then(refresh, (error: unknown) => {
        if (!(error instanceof HttpError)) sent.delete(key); // no connection: another time
      }),
    'image/webp',
    0.8,
  );
}
