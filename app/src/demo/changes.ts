/**
 * What was changed in the preview, kept for the next visit: with the artifact for this person
 * where that is possible, and on this phone otherwise. Only the differences are kept, so a newer
 * preview starts from the newer library.
 */
import type { Scan } from '../api';
import { local } from '../data/local';
import type { Snapshot } from '../data/types';
import { use } from './claude';

const LISTS = ['rooms', 'units', 'authors', 'works', 'series', 'copies', 'items', 'states', 'wishlist'] as const;
type List = (typeof LISTS)[number];
type Entry = { id?: string; user?: string; work?: string };

export interface Changes {
  saved: string;
  lists: Partial<Record<List, Record<string, unknown>>>;
  scans: Scan[];
  /** What the person decided, so it can be brought over to the real library later. */
  log: { at: string; path: string; body: unknown }[];
}

const nameOf = (e: Entry) => e.id ?? `${e.user}/${e.work}`;

export function difference(base: Snapshot, now: Snapshot): Changes['lists'] {
  const out: Changes['lists'] = {};
  for (const list of LISTS) {
    if (base[list] === now[list]) continue;
    const before = new Map((base[list] as Entry[]).map((e) => [nameOf(e), e]));
    const changed: Record<string, unknown> = {};
    for (const e of now[list] as Entry[]) if (before.get(nameOf(e)) !== e) changed[nameOf(e)] = e;
    const left = new Set((now[list] as Entry[]).map(nameOf));
    for (const name of before.keys()) if (!left.has(name)) changed[name] = null;
    if (Object.keys(changed).length) out[list] = changed;
  }
  return out;
}

export function applied(base: Snapshot, lists: Changes['lists']): Snapshot {
  const next = { ...base } as Snapshot;
  for (const list of LISTS) {
    const changed = lists[list];
    if (!changed) continue;
    const known = new Set((base[list] as Entry[]).map(nameOf));
    const kept = (base[list] as Entry[]).flatMap((e) => (nameOf(e) in changed ? ((changed[nameOf(e)] as Entry | null) ?? []) : e));
    const fresh = Object.entries(changed).flatMap(([name, e]) => (!known.has(name) && e ? [e as Entry] : []));
    (next as unknown as Record<string, Entry[]>)[list] = [...kept, ...fresh];
  }
  // Books keep their order on the shelf, also where some were replaced and others are new.
  const shelves = new Set(next.units.flatMap((u) => u.compartments.map((c) => c.id)));
  next.items = next.items.filter((i) => shelves.has(i.shelf)).sort((a, b) => a.where.label.localeCompare(b.where.label) || (a.order ?? 0) - (b.order ?? 0));
  return next;
}

// ------------------------------------------------------------------------------ keeping

interface Db {
  doc: (path: string) => {
    get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
    set: (data: Record<string, unknown>) => Promise<unknown>;
  };
}

const PART = 180_000; // characters in one document
const soon = <T>(work: Promise<T>, ms: number) => Promise.race([work, new Promise<undefined>((done) => setTimeout(() => done(undefined), ms))]);

let place: { db: Db; at: string } | null | undefined;

async function account(): Promise<{ db: Db; at: string } | null> {
  if (place !== undefined) return place;
  const [db, user] = await Promise.all([use<Db>('db'), use<{ id: () => Promise<string | null> }>('user')]);
  const id = await user?.id().catch(() => null);
  place = db && id ? { db, at: `data/users/${id}` } : null;
  return place;
}

async function download(): Promise<Changes | undefined> {
  const mine = await account();
  if (!mine) return undefined;
  const first = await mine.db.doc(`${mine.at}/changes`).get();
  const head = first.exists ? first.data() : undefined;
  if (!head) return undefined;
  let text = String(head.text ?? '');
  for (let n = 1; n < Number(head.parts ?? 1); n++) text += String((await mine.db.doc(`${mine.at}/changes-${n}`).get()).data()?.text ?? '');
  try {
    return JSON.parse(text) as Changes;
  } catch {
    return undefined; // cut off while it was being saved
  }
}

/** From the phone at once; `later` brings what the account has, if that is newer. */
export async function recall(later: (newer: Changes) => void): Promise<Changes | undefined> {
  const here = await soon(local.get<Changes>('changes'), 1500);
  void soon(download().catch(() => undefined), 20_000).then((there) => {
    answered = true;
    if (there && (!here || there.saved > here.saved)) later(there);
  });
  return here;
}

let answered = false;
let next: Changes | undefined;
let saving: Promise<void> | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

async function flush() {
  while (next) {
    const now = next;
    next = undefined;
    await local.set('changes', now);
    if (!answered) continue; // never write over something that hasn't been read
    const mine = await account();
    if (!mine) continue;
    const text = JSON.stringify(now);
    const parts = Math.max(1, Math.ceil(text.length / PART));
    try {
      for (let n = parts - 1; n >= 0; n--) {
        await mine.db.doc(`${mine.at}/changes${n ? `-${n}` : ''}`).set({ text: text.slice(n * PART, (n + 1) * PART), parts, saved: now.saved });
      }
    } catch {
      /* it is on the phone; the next change tries again */
    }
  }
}

export function remember(changes: Changes) {
  next = changes;
  clearTimeout(timer);
  timer = setTimeout(() => (saving ??= flush().finally(() => (saving = undefined))), 800);
}

export async function clear() {
  const nothing: Changes = { saved: new Date().toISOString(), lists: {}, scans: [], log: [] };
  answered = true;
  next = nothing;
  await soon(flush(), 5000);
}

// ----------------------------------------------------------------------------- pictures

/** Pictures made here (spines cut from new photos) stay on this phone. */
export const pictures = {
  async all(): Promise<[string, Blob][]> {
    const names = (await soon(local.get<string[]>('pictures'), 1500)) ?? [];
    const found = await Promise.all(names.map(async (name) => [name, await local.get<Blob>(`picture:${name}`)] as const));
    return found.filter((p): p is [string, Blob] => p[1] instanceof Blob);
  },
  add(name: string, picture: Blob) {
    void local.set(`picture:${name}`, picture);
    names = names.then(async (known) => {
      const more = [...known, name];
      await local.set('pictures', more);
      return more;
    });
  },
};
let names: Promise<string[]> = local.get<string[]>('pictures').then((found) => found ?? []);
