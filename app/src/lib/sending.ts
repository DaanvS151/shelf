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

export interface Shot {
  key: string;
  url: string;
  photo: Blob;
  shelf?: Id;
  /** Its name on the server, once it has arrived there. */
  id?: Id;
  waiting?: boolean;
  /** The scan was finished before it got there, on another phone say. It is kept for a new scan. */
  late?: boolean;
}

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

export function send(scan: Id, photos: Blob[], shelf?: Id) {
  const added: Shot[] = photos.map((photo) => ({ key: newKey(), url: URL.createObjectURL(photo), photo, shelf }));
  added.forEach((shot) => keep(scan, shot));
  set(scan, [...of(scan), ...added]);
  carryOn(scan);
}

/** Go on with the photos that hadn't arrived when the app was closed. */
export async function resume() {
  for (const { scan, key, photo, shelf, late } of await local.all<Kept>(KEPT)) {
    if (of(scan).some((s) => s.key === key)) continue;
    set(scan, [...of(scan), { key, url: URL.createObjectURL(photo), photo, shelf, late }]);
    carryOn(scan);
  }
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
  for (let shot; (shot = of(scan).find((s) => !s.id && !s.late)); ) {
    const { key, photo, shelf } = shot;
    try {
      const capture = await api.addPhoto(scan, photo, shelf);
      letGo(key);
      patch(scan, key, { id: capture.id, waiting: false });
      if (!listeners.size) tidy(scan);
      if (capture.quality?.verdict === 'retake') toast(`${capture.quality.reasons[0]}. Take that one again.`, { bad: true });
    } catch (error) {
      if (error instanceof Offline) {
        patch(scan, key, { waiting: true });
        await new Promise((next) => setTimeout(next, 4000));
        continue;
      }
      const now = error instanceof HttpError && error.status === 409 ? await api.scan(scan).catch(() => undefined) : undefined;
      if (now && now.status !== 'open') {
        patch(scan, key, { late: true });
        const late = of(scan).find((s) => s.key === key);
        if (late) keep(scan, late);
        continue;
      }
      // Signed out: it may only be sent again by somebody who is let in.
      if (error instanceof HttpError && error.status === 401) return;
      drop(scan, (s) => s.key === key);
      toast((error as Error).message, { bad: true });
    }
  }
}

function drop(scan: Id, which: (shot: Shot) => boolean) {
  of(scan).filter(which).forEach((s) => (URL.revokeObjectURL(s.url), letGo(s.key)));
  set(scan, of(scan).filter((s) => !which(s)));
}

/** What has arrived needn't be kept here once nobody looks at it. */
export const tidy = (scan: Id) => drop(scan, (s) => Boolean(s.id));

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
