/**
 * Keeps the library in step with the server.
 *
 * Reading never waits for the network: the last snapshot is on the phone. Changes show at
 * once, wait in an outbox, and are sent when there is a connection; every change has its own
 * id, so sending one twice does no harm.
 */
import { useSyncExternalStore } from 'react';
import { api, HttpError, Offline } from '../api';
import { apply, now } from './changes';
import { Library } from './library';
import { local } from './local';
import type { Change, Op, Snapshot } from './types';

export interface State {
  phase: 'starting' | 'signed-out' | 'ready' | 'unreachable';
  library?: Library;
  online: boolean;
  /** Changes this phone still has to send. */
  waiting: number;
}

interface Kept {
  etag: string;
  snapshot: Snapshot;
}

let state: State = { phase: 'starting', online: true, waiting: 0 };
let kept: Kept | undefined;
let outbox: Op[] = [];
let sent = 0; // changes the server has taken, to know which snapshots are from before them
let refreshing: Promise<void> | undefined;
let sending: Promise<void> | undefined;
const listeners = new Set<() => void>();
const complaints = new Set<(message: string) => void>();

function set(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
}

function show() {
  if (!kept) return;
  set({ phase: 'ready', library: new Library(outbox.reduce(apply, kept.snapshot)), waiting: outbox.length });
}

/** Show the library again, because its pictures have arrived. */
export const redraw = show;

/** Called when the server refuses a change, with its reason. */
export function onRefusal(listener: (message: string) => void) {
  complaints.add(listener);
  return () => void complaints.delete(listener);
}

export async function start() {
  const [snapshot, waiting] = await Promise.all([local.get<Kept>('snapshot'), local.get<Op[]>('outbox')]);
  kept = snapshot?.snapshot.format === 1 ? snapshot : undefined;
  outbox = waiting ?? [];
  show();
  await sync();
  window.addEventListener('online', () => void sync());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sync();
  });
}

/** Leave nothing of the library on this phone. */
export function forget() {
  kept = undefined;
  outbox = [];
  void local.clear();
  set({ phase: 'signed-out', library: undefined, waiting: 0 });
}

export async function sync() {
  await send();
  await refresh();
}

export function refresh(): Promise<void> {
  refreshing ??= fetchSnapshot().finally(() => (refreshing = undefined));
  return refreshing;
}

async function fetchSnapshot() {
  try {
    let before: number;
    let fresh: Kept | null;
    do {
      before = sent;
      fresh = await api.snapshot(kept?.etag);
    } while (sent !== before);
    set({ online: true });
    if (!fresh) return;
    kept = fresh;
    show();
    void local.set('snapshot', fresh);
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) forget();
    else {
      set({ online: !(error instanceof Offline), phase: kept ? 'ready' : 'unreachable' });
    }
  }
}

/** Make a change: shown now, sent as soon as possible. Resolves to the server's answer. */
export async function change(what: Change, id: string = crypto.randomUUID()): Promise<Record<string, unknown> | undefined> {
  if (what.kind === 'restore') {
    // Not sent yet? Then the server never needs to know.
    await sending;
    if (withdraw(outbox.findLast((op) => (op.kind === 'remove' || op.kind === 'move') && op.copy === what.copy))) return undefined;
  }
  const op = { ...what, id, at: now() } as Op;
  outbox = [...outbox, op];
  show();
  void local.set('outbox', outbox);
  answers.delete(op.id);
  await send();
  await refresh();
  return answers.get(op.id);
}

const answers = new Map<string, Record<string, unknown>>();

/** Forgets a change that wasn't sent yet. */
function withdraw(op?: Op): boolean {
  if (!op) return false;
  outbox = outbox.filter((o) => o !== op);
  show();
  void local.set('outbox', outbox);
  return true;
}

/** Make a change that can be undone at once: `back` says how, from the server's answer. Gives what undoes it. */
export function changeWithUndo(what: Change, back: (answer: Record<string, unknown>) => Change): () => Promise<void> {
  const id = crypto.randomUUID();
  const done = change(what, id);
  return async () => {
    await sending;
    if (withdraw(outbox.find((op) => op.id === id))) return;
    const answer = await done;
    if (answer?.ok) await change(back(answer));
  };
}

function send(): Promise<void> {
  sending ??= flush().finally(() => (sending = undefined));
  return sending;
}

async function flush() {
  while (outbox.length) {
    const batch = outbox.slice(0, 100);
    const taken = new Set<string>();
    try {
      const results = await api.ops(batch);
      for (const result of results) {
        answers.set(String(result.id), result);
        if (result.ok) taken.add(String(result.id));
        else complaints.forEach((l) => l(String(result.error ?? 'That change could not be saved')));
      }
    } catch (error) {
      if (error instanceof Offline) set({ online: false });
      if (!(error instanceof HttpError) || error.status === 401 || error.status >= 500) return; // try again later
      complaints.forEach((l) => l('That change could not be saved'));
    }
    sent++;
    outbox = outbox.filter((op) => !batch.includes(op));
    // What was taken stays on the screen until a snapshot brings it; what was refused goes.
    if (kept) kept = { ...kept, snapshot: batch.filter((op) => taken.has(op.id)).reduce(apply, kept.snapshot) };
    void local.set('outbox', outbox);
    set({ online: true, waiting: outbox.length });
    show();
  }
}

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** The library, for screens that are only shown once there is one. */
export function useLibrary(): Library {
  const { library } = useStore();
  if (!library) throw new Error('no library yet');
  return library;
}
