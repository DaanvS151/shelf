/**
 * Keeps the library in step with the server.
 *
 * Reading never waits for the network: the last snapshot is on the phone. Changes show at
 * once, wait in an outbox, and are sent when there is a connection; every change has its own
 * id, so sending one twice does no harm. A change that is taken back before its answer came may
 * have arrived all the same: then it stays in the outbox, unseen, and is undone once it is answered.
 */
import { useSyncExternalStore } from 'react';
import { api, HttpError, Offline } from '../api';
import { whenBack } from '../lib/again';
import { note } from '../lib/diary';
import { forgetPerson } from '../lib/keep';
import { apply, now } from './changes';
import { Library } from './library';
import { local } from './local';
import type { Change, Copy, Op, Snapshot } from './types';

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

/** A change without an answer. `undone`: somebody took it back since. */
type Waiting = Op & { undone?: true };
/** What the server said to a change: whether it took it, and which book or wish came of it. */
export type Answer = Record<string, unknown>;
/** The changes that can be undone. */
type Undoable = Extract<Change, { kind: 'add_book' | 'wish' | 'remove' | 'move' }>;

let state: State = { phase: 'starting', online: true, waiting: 0 };
let kept: Kept | undefined;
let outbox: Waiting[] = [];
/** The changes the server may have, because they were sent at least once. */
const tried = new Set<string>();
const answers = new Map<string, Answer>();
/** Who wants to know what became of a change. */
const askers = new Map<string, (answer: Answer) => void>();
let sent = 0; // changes the server has taken, to know which snapshots are from before them
let refreshing: Promise<void> | undefined;
let sending: Promise<void> | undefined;
let failed = 0; // how often waiting a while didn't help since the last time the server could be reached
let callOff = () => {};
const listeners = new Set<() => void>();
const complaints = new Set<(message: string) => void>();

function set(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
}

function show() {
  if (!kept) return;
  set({ phase: 'ready', library: new Library(outbox.filter((op) => !op.undone).reduce(apply, kept.snapshot)), waiting: outbox.length });
}

function keep(changes: Waiting[]) {
  outbox = changes;
  show();
  void local.set('outbox', outbox);
}

/** Show the library again, because its pictures have arrived. */
export const redraw = show;

/** Called when the server refuses a change, with its reason. */
export function onRefusal(listener: (message: string) => void) {
  complaints.add(listener);
  return () => void complaints.delete(listener);
}

export async function start() {
  const [snapshot, waiting] = await Promise.all([local.get<Kept>('snapshot'), local.get<Waiting[]>('outbox')]);
  kept = snapshot?.snapshot.format === 1 ? snapshot : undefined;
  outbox = waiting ?? [];
  outbox.forEach((op) => tried.add(op.id)); // perhaps: the app was closed before it knew
  show();
  await sync();
  const lookAgain = () => {
    failed = 0;
    void sync();
  };
  window.addEventListener('online', lookAgain);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') lookAgain();
  });
}

/** Leave nothing of the library on this phone. */
export function forget() {
  callOff();
  kept = undefined;
  outbox = [];
  void local.clear();
  forgetPerson();
  set({ phase: 'signed-out', library: undefined, waiting: 0 });
}

export async function sync() {
  await send();
  await refresh();
  callOff();
  if (state.phase === 'signed-out' || (state.phase === 'ready' && state.online && !outbox.length)) return void (failed = 0);
  // Only trying again by itself takes ever longer: with a row of changes the first wait stays short.
  const again = () => {
    failed++;
    void sync();
  };
  callOff = whenBack(again, failed);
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
export async function change(what: Change, id: string = crypto.randomUUID()): Promise<Answer | undefined> {
  if (what.kind === 'restore') {
    const last = outbox.findLast((op) => (op.kind === 'remove' || op.kind === 'move') && op.copy === what.copy && !op.undone);
    if (last) return void (await takeBack(last.id));
  }
  keep([...outbox, stamped(what, id)]);
  await sync();
  return answers.get(id);
}

let rest: ReturnType<typeof setTimeout> | undefined;
/** Several changes at once, or many in a row: all are sent right away, but the library is only fetched again once they stop coming. */
export function changeAll(what: Change[]) {
  if (!what.length) return;
  keep([...outbox, ...what.map((one) => stamped(one))]);
  void send();
  clearTimeout(rest);
  rest = setTimeout(sync, 2500);
}

const stamped = (what: Change, id: string = crypto.randomUUID()) => ({ ...what, id, at: now() }) as Op;

/** What takes "It's back" back: somebody had the wrong book in their hand. */
export function awayAgain({ id: copy, status, loan }: Copy): Change | undefined {
  if (status === 'lent') return loan && { kind: 'lend', copy, to: loan.to, since: loan.since, due: loan.due };
  return status === 'out' ? { kind: 'take_out', copy } : undefined;
}

/** Make a change that can be undone at once. `answered` hears what the server said to it, unless it was undone. Gives what undoes it. */
export function changeWithUndo(what: Undoable, answered?: (answer: Answer) => unknown): () => Promise<void> {
  const id = crypto.randomUUID();
  if (answered) askers.set(id, answered);
  void change(what, id);
  return async () => {
    if (outbox.some((op) => op.id === id)) return takeBack(id);
    const answer = answers.get(id);
    if (answer?.ok) await change(reverse({ ...what, id }, answer));
  };
}

/** Takes back a change that has no answer yet. The server never needs to know, unless it may know already. */
async function takeBack(id: string) {
  keep(outbox.flatMap((op): Waiting[] => (op.id !== id ? [op] : tried.has(id) ? [{ ...op, undone: true }] : [])));
  await sync();
}

/** What undoes a change that the server has taken. */
function reverse(op: Undoable & { id: string }, answer: Answer): Change {
  if (op.kind === 'add_book') return { kind: 'remove', copy: String(answer.copy) };
  if (op.kind === 'wish') return { kind: 'unwish', wish: op.id };
  return { kind: 'restore', copy: op.copy };
}

function send(): Promise<void> {
  if (!sending && !outbox.length) return Promise.resolve();
  sending ??= flush();
  return sending;
}

/** Sends what waits. Whether nothing waits any more: what goes to the server by itself may not overtake a change. */
export async function caughtUp() {
  await send();
  return !outbox.length;
}

async function flush() {
  try {
    await emptied();
  } finally {
    sending = undefined; // at once: a change that comes a moment later would otherwise take this for its own
  }
}

async function emptied() {
  while (outbox.length) {
    // What was taken back is undone first; only then comes what was done after it.
    const back = outbox.findIndex((op) => op.undone);
    const batch = outbox.slice(0, Math.min(back < 0 ? Infinity : back + 1, 100));
    const ids = new Set(batch.map((op) => op.id));
    ids.forEach((id) => tried.add(id));
    let heard = new Map<string, Answer>();
    try {
      heard = new Map((await api.ops(batch.map(({ undone: _, ...op }) => op as Op))).map((answer) => [String(answer.id), answer]));
    } catch (error) {
      if (error instanceof Offline) set({ online: false });
      if (!(error instanceof HttpError) || error.status === 401 || error.status >= 500) return; // try again later
    }
    sent++;
    set({ online: true });
    // As they are now: one may have been taken back while it was under way.
    const answered = outbox.filter((op) => ids.has(op.id));
    const taken = answered.filter((op) => heard.get(op.id)?.ok);
    // What was taken stays on the screen until a snapshot brings it; what was refused goes.
    if (kept) kept = { ...kept, snapshot: taken.filter((op) => !op.undone).reduce(apply, kept.snapshot) };
    const undoing = taken.filter((op) => op.undone).map((op) => stamped(reverse(op as Undoable & Op, heard.get(op.id)!)));
    keep([...undoing, ...outbox.filter((op) => !ids.has(op.id))]);
    const reasons = new Set<string>();
    for (const { id, undone } of answered) {
      const answer = heard.get(id) ?? { id, ok: false };
      answers.set(id, answer);
      if (!undone) askers.get(id)?.(answer);
      askers.delete(id);
      if (!answer.ok && !undone) note('change', { why: 'not taken', what: answered.find((op) => op.id === id)?.kind });
      if (!answer.ok && !undone) reasons.add(String(answer.error ?? 'That change could not be saved'));
    }
    for (const reason of reasons) complaints.forEach((l) => l(reason));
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

/** Whether the server has let this phone in. */
export const signedIn = () => state.phase === 'ready' && state.online;

/** The library as it is now, if there is one. */
export const library = () => state.library;

/** The library, for screens that are only shown once there is one. */
export function useLibrary(): Library {
  const { library } = useStore();
  if (!library) throw new Error('no library yet');
  return library;
}
