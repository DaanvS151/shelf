/**
 * Photos of a scan on their way to the server. They go one by one while the person walks to the
 * next shelf, and go on when somebody leaves the camera; whoever opens the scan again sees them.
 * Until they have arrived they are also kept on the phone, for when the app is closed.
 */
import { useSyncExternalStore } from 'react';
import { api, HttpError, Offline } from '../api';
import { toast } from '../components/Toasts';
import { local } from '../data/local';
import type { Id } from '../data/types';
import { opens } from './files';
import { shrink } from './photo';

export interface Shot {
  key: string;
  url: string;
  photo: Blob;
  shelf?: Id;
  /** The shelf that came next when it was taken. Only this phone knows it: nobody chose it. */
  next?: Id;
  /** Its name on the server, once it has arrived there. */
  id?: Id;
  waiting?: boolean;
  /** The scan was finished before it got there, on another phone say. It is kept for a new scan. */
  late?: boolean;
  /** The server had trouble with it a few times. It is tried again when somebody asks, or next time. */
  stuck?: boolean;
}

/** From this size on it is one of 50 or 100 megapixels. The server keeps no more than `LONGEST` of it. */
const HEAVY = 12_000_000;
const LONGEST = 4096;
/** Answers that are about the photo itself; anything else is no fault of the photo, and it is kept. */
const REFUSED = [409, 413, 422];

const NONE: Shot[] = [];
const shots = new Map<Id, Shot[]>();
const underway = new Map<Id, Promise<void>>();
const listeners = new Set<() => void>();

const of = (scan: Id) => shots.get(scan) ?? NONE;
function set(scan: Id, list: Shot[]) {
  shots.set(scan, list);
  listeners.forEach((l) => l());
}
const patch = (scan: Id, key: string, change: Partial<Shot>) => set(scan, of(scan).map((s) => (s.key === key ? { ...s, ...change } : s)));

type Kept = Pick<Shot, 'key' | 'photo' | 'shelf' | 'late'> & { scan: Id };
const KEPT = 'photo/';
const keep = (scan: Id, { key, photo, shelf, late }: Shot) => void local.set(KEPT + key, { scan, key, photo, shelf, late } satisfies Kept);
const letGo = (key: string) => void local.remove(KEPT + key);

let count = 0;
/** In the order they were taken, also after a restart. */
const newKey = () => `${new Date().toISOString()} ${String(count++).padStart(6, '0')} ${crypto.randomUUID()}`;

const shotOf = (photo: Blob, shelf?: Id, next?: Id): Shot => ({ key: newKey(), url: URL.createObjectURL(photo), photo, shelf, next });

export const send = (scan: Id, photos: Blob[], shelf?: Id, next?: Id) => add(scan, photos.map((photo) => shotOf(photo, shelf, next)));

function add(scan: Id, added: Shot[]) {
  added.forEach((shot) => keep(scan, shot));
  set(scan, [...of(scan), ...added]);
  carryOn(scan);
}

/** Where photos wait that have no scan yet. */
export const NEXT = 'next';

/**
 * A scan begins, with these photos when they are there already. They stand on the phone before the
 * server is asked: when no scan can begin, or the app is closed before it does, they are kept for a
 * new one, like those that came too late for theirs.
 */
export async function begin(photos: Blob[] = [], shelf?: Id, next?: Id): Promise<Id> {
  const taken = photos.map((photo) => shotOf(photo, shelf, next));
  const waiting = taken.map((shot): Shot => ({ ...shot, late: true }));
  waiting.forEach((shot) => keep(NEXT, shot));
  try {
    const { id } = await api.startScan();
    if (taken.length) add(id, taken);
    return id;
  } catch (error) {
    set(NEXT, [...of(NEXT), ...waiting]);
    throw error;
  }
}

/** What was kept for a new scan goes to one. */
export async function beginAgain(scan: Id): Promise<Id> {
  const { id } = await api.startScan();
  moveTo(scan, id);
  return id;
}

/** Go on with the photos that hadn't arrived when the app was closed. */
export async function resume() {
  for (const { scan, key, photo, shelf, late } of await local.all<Kept>(KEPT)) {
    if (of(scan).some((s) => s.key === key)) continue;
    set(scan, [...of(scan), { key, url: URL.createObjectURL(photo), photo, shelf, late }]);
    carryOn(scan);
  }
}

/** Once more, for the photos that wouldn't go. */
export function sendAgain(scan: Id) {
  if (!of(scan).some((s) => s.stuck || s.late)) return;
  set(scan, of(scan).map((s) => ({ ...s, stuck: false, late: false })));
  carryOn(scan);
}

/** Nothing of these photos stays on the phone, or is still sent. */
export function forgetPhotos() {
  for (const scan of shots.keys()) drop(scan, () => true);
}

function carryOn(scan: Id) {
  if (!underway.has(scan)) underway.set(scan, drain(scan).finally(() => underway.delete(scan)));
}

/** Resolves when every photo has arrived, or can't. */
export const allSent = async (scan: Id) => underway.get(scan);

async function drain(scan: Id) {
  let failed = 0; // times in a row
  for (let shot; (shot = of(scan).find((s) => !s.id && !s.late && !s.stuck)); ) {
    const { key, shelf } = shot;
    try {
      const photo = shot.photo.size < HEAVY ? shot.photo : await smaller(scan, shot);
      const capture = await api.addPhoto(scan, photo, shelf);
      failed = 0;
      letGo(key);
      patch(scan, key, { id: capture.id, waiting: false });
      if (!listeners.size) tidy(scan);
      if (capture.quality?.verdict === 'retake') toast(`${capture.quality.reasons[0]}. Take that one again.`, { bad: true });
    } catch (error) {
      let trouble = error as Error;
      // Refused: because of the photo, or because the scan is over? Asking that can go wrong as well.
      const now = trouble instanceof HttpError && trouble.status === 409 ? await api.scan(scan).catch((e: Error) => void (trouble = e)) : undefined;
      const status = trouble instanceof HttpError ? trouble.status : 0;
      // Signed out: it may only be sent again by somebody who is let in.
      if (status === 401) return;
      if (status === 404 || (now && now.status !== 'open')) tooLate(scan, key);
      else if (trouble instanceof Offline) {
        patch(scan, key, { waiting: true });
        await pause(4);
      } else if (REFUSED.includes(status) || (status === 400 && !(await opens(shot.photo)))) {
        drop(scan, (s) => s.key === key);
        toast(trouble.message, { bad: true });
      } else if (++failed < 3) await pause(failed * 3);
      else {
        patch(scan, key, { stuck: true, waiting: false });
        if (failed === 3) toast(`${trouble.message.replace(/\.$/, '')}. The photo is kept, and you can send it again.`, { bad: true });
      }
    }
  }
}

const pause = (seconds: number) => new Promise((next) => setTimeout(next, seconds * 1000));

/** A very large photo is made smaller, once, before it is sent. */
async function smaller(scan: Id, shot: Shot): Promise<Blob> {
  const photo = await shrink(shot.photo, LONGEST, 0.92);
  if (photo === shot.photo || !of(scan).some((s) => s.key === shot.key)) return photo;
  const small = { ...shot, photo, url: URL.createObjectURL(photo) };
  URL.revokeObjectURL(shot.url);
  patch(scan, shot.key, small);
  keep(scan, small);
  return photo;
}

/** The scan went on without what hadn't arrived: this photo, or all of them. They are kept for a new one. */
export function tooLate(scan: Id, key?: string) {
  const isLate = (s: Shot) => !s.id && (!key || s.key === key);
  set(scan, of(scan).map((s) => (isLate(s) ? { ...s, late: true, stuck: false, waiting: false } : s)));
  of(scan).filter(isLate).forEach((s) => keep(scan, s));
}

function drop(scan: Id, which: (shot: Shot) => boolean) {
  of(scan).filter(which).forEach((s) => (URL.revokeObjectURL(s.url), letGo(s.key)));
  set(scan, of(scan).filter((s) => !which(s)));
}

/** What has arrived needn't be kept here once nobody looks at it. */
export const tidy = (scan: Id) => drop(scan, (s) => Boolean(s.id));

/** Somebody left this photo out of the scan. */
export const forget = (scan: Id, capture: Id) => drop(scan, (s) => s.id === capture);

/** Nothing of this scan is kept, so its photos aren't either. */
export const throwAway = (scan: Id) => drop(scan, () => true);

/** The photos that came too late aren't needed any more. */
export const leaveOut = (scan: Id) => drop(scan, (s) => Boolean(s.late));

/** The photos that came too late for one scan go to another. */
export function moveTo(scan: Id, next: Id) {
  const late = of(scan).filter((s) => s.late).map((s) => ({ ...s, late: false }));
  set(scan, of(scan).filter((s) => !s.late));
  late.forEach((shot) => keep(next, shot));
  set(next, [...of(next), ...late]);
  carryOn(next);
}

export function useShots(scan: Id): Shot[] {
  return useSyncExternalStore(subscribe, () => of(scan));
}
/** The scan that photos are still being sent to, when nobody stands at its camera any more. */
export const useSending = () => useScanWith((s) => !s.id && !s.late);
/** A scan that was over before all its photos got there. */
export const useLate = () => useScanWith((s) => Boolean(s.late));
const useScanWith = (which: (shot: Shot) => boolean): Id | undefined => useSyncExternalStore(subscribe, () => [...shots].find(([, list]) => list.some(which))?.[0]);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
