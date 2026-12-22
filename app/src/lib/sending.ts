/**
 * Photos of a scan on their way to the server. They go one by one while the person walks to the
 * next shelf, and go on when somebody leaves the camera; whoever opens the scan again sees them.
 */
import { useSyncExternalStore } from 'react';
import { api, HttpError, Offline } from '../api';
import { toast } from '../components/Toasts';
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

export function send(scan: Id, photos: Blob[], shelf?: Id) {
  set(scan, [...of(scan), ...photos.map((photo) => ({ key: crypto.randomUUID(), url: URL.createObjectURL(photo), photo, shelf }))]);
  carryOn(scan);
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
        continue;
      }
      drop(scan, (s) => s.key === key);
      toast((error as Error).message, { bad: true });
    }
  }
}

function drop(scan: Id, which: (shot: Shot) => boolean) {
  of(scan).filter(which).forEach((s) => URL.revokeObjectURL(s.url));
  set(scan, of(scan).filter((s) => !which(s)));
}

/** What has arrived needn't be kept here once nobody looks at it. */
export const tidy = (scan: Id) => drop(scan, (s) => Boolean(s.id));

/** The photos that came too late for one scan go to another. */
export function moveTo(scan: Id, next: Id) {
  const late = of(scan).filter((s) => s.late).map((s) => ({ ...s, late: false }));
  set(scan, of(scan).filter((s) => !s.late));
  set(next, [...of(next), ...late]);
  carryOn(next);
}

export function useShots(scan: Id): Shot[] {
  return useSyncExternalStore(subscribe, () => of(scan));
}
/** The scan that photos are still being sent to, when nobody stands at its camera any more. */
export function useSending(): Id | undefined {
  return useSyncExternalStore(subscribe, () => [...shots].find(([, list]) => list.some((s) => !s.id && !s.late))?.[0]);
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
