/** Scans that are read while somebody does something else. When one is ready they hear so, and it is on the way until they open it. */
import { useSyncExternalStore } from 'react';
import { api, type Scan } from '../api';
import { toast } from '../components/Toasts';
import type { Id } from '../data/types';
import { address, go } from './router';
import { plural } from './text';

const EVERY = import.meta.env.MODE === 'demo' ? 1500 : 4000;
const followed = new Set<Id>();
const listeners = new Set<() => void>();
/** Finished while nobody was looking. */
let ready: Scan | undefined;
const set = (scan?: Scan) => {
  ready = scan;
  listeners.forEach((l) => l());
};

export const useReady = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => ready);

/** Its page was opened: there is nothing left to say about it. */
export const opened = (id: Id) => void (ready?.id === id && set());

/** How it ended, in a few words. */
export function outcome(scan: Scan): string {
  if (scan.status !== 'done') return 'Your scan couldn’t be finished';
  return scan.lost ? `${plural(scan.lost, 'photo')} ${scan.lost === 1 ? 'needs' : 'need'} your help` : 'Your scan is ready';
}

/** Waits for this scan, wherever they go in the app. */
export function follow(id: Id) {
  if (followed.has(id)) return;
  followed.add(id);
  const page = `/scan/${id}`;
  const look = async () => {
    const scan = await api.scan(id).catch(() => undefined);
    if (scan && scan.status !== 'processing') {
      followed.delete(id);
      if (scan.status === 'open' || address() === page) return;
      if (scan.status === 'undone') return; // somebody threw it away
      set(scan);
      // On these pages it stands at the top.
      if (!['/', '/scan'].includes(address())) toast(outcome(scan), { news: page, action: { label: 'See it', run: () => go(page) } });
    } else setTimeout(() => void look(), EVERY);
  };
  setTimeout(() => void look(), EVERY);
}
