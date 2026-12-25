/**
 * What was changed in the preview, kept for the next visit: with the artifact for this person
 * where that is possible, and on this phone otherwise. Only the differences are kept, so a newer
 * preview starts from the newer library.
 *
 * Nothing there is replaced before the account has been read, and every save is this visit's own changes
 * put on top of what the account holds at that moment. So it doesn't matter who was first: another
 * phone, another tab, or an answer that took its time.
 */
import { toast } from '../components/Toasts';
import { inOrderNoted } from '../data/changes';
import { local } from '../data/local';
import { missed, note, troubleOf } from '../lib/diary';
import { heldIn, type Id, type Series, type Snapshot, type Volume } from '../data/types';
import * as aside from './aside';
import { inParts, PART } from './aside';
import { use } from './claude';
import { keepPicture, namesIn, PAUSES, pictureData } from './packs';
import type { OpenScan, PastScan } from './scan';
import { inOrder, isTable, textOf, worded, type Table } from './shelf';
import * as unsent from './unsent';

const LISTS = ['people', 'rooms', 'units', 'authors', 'works', 'series', 'copies', 'items', 'states', 'wishlist', 'slips', 'memories', 'removed'] as const;
type List = (typeof LISTS)[number];
type Entry = { id?: string; user?: string; work?: string };

export interface Event {
  kind: string;
  at: string;
  shelf?: string;
  unit?: string;
  by?: string;
  note?: string;
}

export interface Changes {
  saved: string;
  /** The library these are changes of, by when it was published. */
  base?: string;
  /** What is new is kept whole; of what was there already only the fields that changed. Null: gone. */
  lists: Partial<Record<List, Table>>;
  scans: PastScan[];
  /** Scans that are not finished yet. */
  open?: OpenScan[];
  /** What the person decided, so it can be brought over to the real library later. */
  log: { at: string; path: string; body: unknown; /** The book or wish that came of it, for when the app asks once more. */ answer?: Record<string, unknown> }[];
  /** What happened to a book here, the newest first. */
  events?: Record<Id, Event[]>;
  /** The small pictures the account has: which document holds which. */
  pictures?: Record<string, string[]>;
}

const nothing = (): Changes => ({ saved: new Date().toISOString(), lists: {}, scans: [], log: [] });
const nameOf = (e: Entry) => e.id ?? `${e.user}/${e.work}`;
/** Something new, or a whole one from the first version of this preview, says itself what it is. */
export const isWhole = (name: string, e: unknown): e is Entry & Table => isTable(e) && nameOf(e) === name;

/** Where an item stands is also written on it in words. Those follow from its shelf, except the spot. */
const contentOf = (e: Table, field: string) => textOf(field === 'where' ? (e.where as { spot?: string } | undefined)?.spot : e[field]);
const fieldsOf = (...all: Table[]) => new Set(all.flatMap((e) => Object.keys(e)));

/** Of a series only the volumes that changed, so what a newer library knows about the rest counts. */
function others(before: Volume[], now: Volume[]): Volume[] {
  const same = new Set(before.map(textOf));
  return now.filter((v) => !same.has(textOf(v)));
}

export function difference(base: Snapshot, now: Snapshot): Changes['lists'] {
  const out: Changes['lists'] = {};
  for (const list of LISTS) {
    if (base[list] === now[list]) continue;
    const before = new Map(((base[list] ?? []) as Entry[]).map((e) => [nameOf(e), e as Table]));
    const changed: Table = {};
    for (const e of (now[list] ?? []) as (Entry & Table)[]) {
      const was = before.get(nameOf(e));
      before.delete(nameOf(e));
      if (!was) changed[nameOf(e)] = e;
      else if (was !== e) {
        const fields = [...fieldsOf(was, e)].filter((f) => contentOf(was, f) !== contentOf(e, f));
        const change = Object.fromEntries(fields.map((f) => [f, f === 'volumes' ? others(was.volumes as Volume[], e.volumes as Volume[]) : (e[f] ?? null)]));
        if ((change.volumes as Volume[] | undefined)?.length === 0) delete change.volumes;
        if (Object.keys(change).length) changed[nameOf(e)] = change;
      }
    }
    for (const name of before.keys()) changed[name] = null;
    if (Object.keys(changed).length) out[list] = changed;
  }
  return out;
}

/** Somebody has said what this spine is. A newer library may ask it, and that is no question any more. */
const answers = (change: Table) => Boolean(change.copy) || 'kind' in change;

export function applied(base: Snapshot, lists: Changes['lists']): Snapshot {
  const next = { ...base } as Snapshot;
  const without = (e: Table) => Object.fromEntries(Object.entries(e).filter(([, v]) => v !== null));
  for (const list of LISTS) {
    const changed = lists[list];
    if (!changed) continue;
    const there = (base[list] ?? []) as Entry[]; // a library published earlier has no slips, and no library that is published has memories
    const known = new Set(there.map(nameOf));
    const kept = there.flatMap((e) => {
      const change = changed[nameOf(e)] as Table | null | undefined;
      if (change === undefined) return [e];
      return change ? [without(isWhole(nameOf(e), change) ? change : { ...e, ...(list === 'items' && answers(change) && { question: null }), ...change })] : [];
    });
    const fresh = Object.entries(changed).flatMap(([name, e]) => (!known.has(name) && isWhole(name, e) ? (without(e) as Entry) : []));
    (next as unknown as Record<string, unknown[]>)[list] = [...kept, ...fresh];
  }
  if (next.memories) next.memories = inOrderNoted(next.memories);
  // A newer library may know a book better by now, or have lost it.
  const works = new Set(next.works.map((w) => w.id));
  const home = new Map(base.copies.map((c) => [c.id, c.work]));
  if (lists.copies) next.copies = next.copies.flatMap((c) => (works.has(c.work) ? c : works.has(home.get(c.id) ?? '') ? { ...c, work: home.get(c.id)! } : []));
  const held = new Set(next.copies.flatMap((c) => [c.work, ...(c.contents ?? [])]));
  const ours = (v: Volume): Volume => (!heldIn(v) || held.has(heldIn(v)!) ? v : { ...v, work: undefined, inside: undefined });
  const before = new Map(base.series.map((s) => [s.id, s.volumes]));
  next.series = next.series.map((s) => {
    const changed = (lists.series?.[s.id] as Partial<Series> | undefined)?.volumes;
    return changed && before.has(s.id) ? { ...s, volumes: together(before.get(s.id)!.map(ours), changed.map(ours)) } : s;
  });
  // A book stands in one place, on a shelf that exists.
  const shelves = new Set(next.units.flatMap((u) => u.compartments.map((c) => c.id)));
  const copies = new Set(next.copies.map((c) => c.id));
  const standing = next.items.filter((i) => shelves.has(i.shelf) && (!i.copy || copies.has(i.copy)));
  const last = new Map(standing.map((i) => [i.copy, i]));
  next.items = standing.filter((i) => !i.copy || last.get(i.copy) === i);
  // Books keep their order on the shelf, also where some were replaced and others are new.
  next.items = inOrder(worded(next));
  return next;
}

// ------------------------------------------------------------------------------ merging

/** A book that one of two versions of a series knows to be here counts for both. */
function together(mine: Volume[], theirs: Volume[]): Volume[] {
  const is = (a: Volume, b: Volume) => a.number === b.number && a.title === b.title;
  const rest = [...theirs];
  const all = mine.map((v) => {
    let at = rest.findIndex((o) => is(o, v));
    // The next library may call it something else, but it is the same number.
    if (at < 0 && v.number !== undefined && !v.extra) at = rest.findIndex((o) => o.number === v.number && !o.extra && !mine.some((m) => is(m, o)));
    const [same] = at < 0 ? [] : rest.splice(at, 1);
    return heldIn(v) || !same ? v : { ...v, work: same.work, inside: same.inside };
  });
  return [...all, ...rest].sort((a, b) => (a.number ?? 1e6) - (b.number ?? 1e6));
}

/** What changed from `before` to `mine`, put on `theirs`: per thing, and in a thing per field. `older`: what they changed too stays theirs. */
function onto(theirs: Table, before: Table, mine: Table, things = false, older = false): Table {
  const out = { ...theirs };
  for (const name of fieldsOf(before, mine)) {
    const [was, is, other] = [before[name], mine[name], theirs[name]];
    if (was === is || textOf(was) === textOf(is)) continue;
    if (things && isTable(is) && isTable(other)) out[name] = onto(other, isTable(was) ? was : {}, is, false, older);
    else if (older && textOf(other) !== textOf(was)) continue;
    else if (is === undefined) delete out[name];
    else if (name === 'volumes' && Array.isArray(is) && Array.isArray(other)) out[name] = together(is as Series['volumes'], other as Series['volumes']);
    else out[name] = is;
  }
  return out;
}

const byId = (list: { id: Id }[] = []): Table => Object.fromEntries(list.map((e) => [e.id, e]));
const union = <T extends { at: string }>(a: T[] = [], b: T[] = []): T[] => [...new Map([...a, ...b].map((e) => [textOf(e), e])).values()];
/** Two lists that only grow. What this page knew before and is gone there has been erased, by somebody who started again. */
function grown<T extends { at: string }>(theirs: T[] = [], before: T[] = [], mine: T[] = []): T[] {
  const known = new Set(before.map(textOf));
  return union(theirs, mine.filter((e) => !known.has(textOf(e))));
}

/** This visit's own changes, on top of what is kept now. `older`: where both changed the same, theirs is the newer. */
export function merge(before: Changes, mine: Changes, theirs: Changes, older = false): Changes {
  const lists: Changes['lists'] = {};
  for (const list of LISTS) {
    const all = onto(theirs.lists[list] ?? {}, before.lists[list] ?? {}, mine.lists[list] ?? {}, true, older);
    if (Object.keys(all).length) lists[list] = all;
  }
  const scans = Object.values(onto(byId(theirs.scans), byId(before.scans), byId(mine.scans), false, older)) as PastScan[];
  const open = Object.values(onto(byId(theirs.open), byId(before.open), byId(mine.open), false, older)) as OpenScan[];
  const events = Object.fromEntries(
    [...fieldsOf(theirs.events ?? {}, mine.events ?? {})].flatMap((copy) => {
      const all = grown(theirs.events?.[copy], before.events?.[copy], mine.events?.[copy]);
      return all.length ? [[copy, all.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))]] : [];
    }),
  );
  const pictures = onto(theirs.pictures ?? {}, before.pictures ?? {}, mine.pictures ?? {}) as Changes['pictures'];
  return {
    saved: mine.saved > theirs.saved ? mine.saved : theirs.saved,
    base: mine.base ?? theirs.base,
    lists,
    scans: scans.sort((a, b) => b.started.localeCompare(a.started)),
    open: open.filter((o) => !scans.some((s) => s.id === o.id)),
    log: grown(theirs.log, before.log, mine.log).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    events,
    pictures,
  };
}

const alike = (a: Changes, b: Changes) => {
  const content = ({ lists, scans, log, open = [], events = {}, pictures = {} }: Changes) => textOf([lists, scans, log, open, events, pictures]);
  return a === b || content(a) === content(b);
};

// ------------------------------------------------------------------------------ the account

interface Db {
  collection?: (path: string) => { limit: (n: number) => { get: () => Promise<{ docs: { id: string; data: () => Record<string, unknown> | undefined }[]; metadata?: { fromCache: boolean } }> } };
  doc: (path: string) => {
    get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined; metadata?: { fromCache: boolean } }>;
    set: (data: Record<string, unknown>) => Promise<unknown>;
    delete: () => Promise<unknown>;
    /** Only one page at a time holds a document. It lets go by itself. */
    acquire?: (options: { holder: string; ttlMs: number }) => Promise<{ acquired: boolean }>;
  };
}
export interface Account {
  read: <T>(name: string) => Promise<T | undefined>;
  write: (name: string, data: object) => Promise<unknown>;
  remove: (name: string) => Promise<unknown>;
  /** All documents in a list. `sure`: these are all there are. */
  list: (name: string) => Promise<{ docs: [id: string, data: Record<string, unknown>][]; sure: boolean } | undefined>;
  /** False: another page has it. */
  hold: (name: string) => Promise<boolean>;
}

/** Where one save is: in the head itself when it is small, otherwise in a set of documents. */
interface Save {
  id: string;
  text?: string;
  set?: string;
  parts?: number;
}
interface Head extends Save {
  saved: string;
  /** The saves this one was built on, the latest first. */
  past: string[];
  /** The one before, for when this one turns out to be damaged. */
  before?: Save;
  /** The save of the first version of this preview that has been taken along. */
  old?: string;
  /** Which notes of what wasn't sent yet are in it (unsent.ts). */
  notes?: unsent.Seen;
}

const HEAD = 'kept';
const PAST = 1000; // saves a phone may be behind
const SMALL = 20_000; // characters that still fit in the head
const SETS = [...'abcdefghijkl']; // enough that two who save at the same moment seldom choose the same

export const soon = <T>(work: Promise<T>, ms: number) => Promise.race([work, new Promise<undefined>((done) => setTimeout(() => done(undefined), ms))]);
const within = <T>(work: Promise<T>, ms = 60_000) =>
  new Promise<T>((done, fail) => {
    const timer = setTimeout(() => fail(new Error('No answer')), ms);
    work.then(done, fail).finally(() => clearTimeout(timer));
  });

const me = crypto.randomUUID();
let place: Account | undefined;

export async function account(): Promise<Account | undefined> {
  if (place) return place;
  const [db, user] = await within(Promise.all([use<Db>('db'), use<{ id: () => Promise<string | null> }>('user')]));
  const id = user && (await within(user.id()));
  if (!db || !id) return undefined;
  const doc = (name: string) => db.doc(`data/users/${id}/${name}`);
  place = {
    read: async <T>(name: string) => {
      for (let n = 1; ; n++) {
        const found = await within(doc(name).get());
        // An answer from the cache may be old, or say that there is nothing where there is. The real one comes a little later.
        if (!found.metadata?.fromCache) return found.exists ? (found.data() as T) : undefined;
        if (n === 3) throw new Error('No answer but an old one');
        await new Promise((next) => setTimeout(next, n * 1000));
      }
    },
    write: (name, data) => within(doc(name).set(JSON.parse(JSON.stringify(data)) as Record<string, unknown>)),
    remove: (name) => within(doc(name).delete()),
    list: async (name) => {
      const found = await within(db.collection!(`data/users/${id}/${name}`).limit(1000).get());
      return { docs: found.docs.map((d) => [d.id, d.data() ?? {}]), sure: !found.metadata?.fromCache && found.docs.length < 1000 };
    },
    hold: async (name) => {
      try {
        return (await within(doc(name).acquire!({ holder: me, ttlMs: 90_000 }), 15_000)).acquired;
      } catch {
        return true; // nobody to ask
      }
    },
  };
  return place;
}

async function textIn(save: Save | undefined, { read }: Pick<Account, 'read'>): Promise<string | undefined> {
  if (!save?.set) return save?.text;
  let text = '';
  for (let n = 0; n < save.parts!; n++) {
    const part = await read<{ id: string; text: string }>(`kept-${save.set}-${n}`);
    if (part?.id !== save.id) return undefined; // somebody else is writing there, or broke off
    text += part.text;
  }
  return text;
}

/** A save that can be read, and the ones it was built on, itself first. */
interface Basis {
  save?: Save;
  past: string[];
}

const shortId = () => crypto.randomUUID().slice(0, 8);
const saveIn = ({ id, text, set, parts }: Save): Save => ({ id, text, set, parts });

/** What the account holds, and which save that is. */
async function download(head: Head | undefined, from: Account): Promise<{ there: Changes; on: Basis }> {
  if (!head) return { there: nothing(), on: { past: [] } };
  const text = await textIn(head, from);
  if (text !== undefined) return { there: JSON.parse(text) as Changes, on: { save: saveIn(head), past: [head.id, ...head.past] } };
  const before = await textIn(head.before, from);
  if (before === undefined) throw new Unreadable('Somebody is writing there, or broke off');
  return { there: JSON.parse(before) as Changes, on: { save: head.before, past: head.past } };
}

class Unreadable extends Error {}

/** When neither this save nor the one before it can be read any more: whatever is whole in their pieces. */
async function pieces(head: Head, { read }: Account): Promise<Changes> {
  let all = nothing();
  for (const save of [head.before, head]) {
    const texts = new Map<string, string>();
    for (let n = 0; save?.set && n < save.parts!; n++) {
      const part = await read<{ id: string; text: string }>(`kept-${save.set}-${n}`);
      if (part?.text) texts.set(part.id, (texts.get(part.id) ?? '') + part.text);
    }
    for (const text of [save?.text, ...texts.values()]) if (text) all = merge(nothing(), rescued(text), all);
  }
  return all;
}

/** Writes everything in documents nobody needs, and only then says where it is. False: somebody else was faster. */
async function upload(what: Changes, head: Head | undefined, on: Basis, notes: unsent.Seen, { read, write }: Account): Promise<Basis | undefined> {
  const id = shortId();
  const text = JSON.stringify(what);
  const next: Head = { id, saved: what.saved, past: on.past.slice(0, PAST), before: on.save, old, notes };
  if (text.length <= SMALL) next.text = text;
  else {
    const free = SETS.filter((s) => s !== head?.set && s !== on.save?.set);
    next.set = free[Math.floor(Math.random() * free.length)];
    const parts = inParts(text);
    next.parts = parts.length;
    for (const [n, part] of parts.entries()) await write(`kept-${next.set}-${n}`, { id, text: part });
    if ((await textIn(next, { read })) !== text || (await read<Head>(HEAD))?.id !== head?.id) return undefined;
  }
  await write(HEAD, next);
  return { save: saveIn(next), past: [id, ...next.past] };
}

// ------------------------------------------------------- what the first version of the preview kept

interface OldPart {
  text: string;
  parts: number;
  saved: string;
}

/** One text cut in pieces and written from the last to the first, so when it broke off two saves are mixed. */
async function fromBefore({ read }: Account, first: OldPart): Promise<Changes> {
  const saves: { saved: string; text: string }[] = [];
  let most = Number(first.parts ?? 1);
  for (let n = 0; n <= most; n++) {
    const part = n ? await read<OldPart>(`changes-${n}`) : first;
    if (!part || (n >= Number(first.parts ?? 1) && part.saved <= first.saved)) continue; // or left from a longer one
    most = Math.max(most, Number(part.parts) - 1);
    const last = saves.at(-1);
    if (last?.saved === part.saved) last.text += part.text;
    else saves.push({ saved: part.saved, text: part.text });
  }
  return saves
    .sort((a, b) => a.saved.localeCompare(b.saved))
    .map(({ saved, text }) => ({ ...rescued(text), saved }))
    .reduce((older, newer) => merge(nothing(), newer, older));
}

/** Where the object or list that starts here ends, or -1 when it was cut off. */
function endOf(text: string, start: number): number {
  let deep = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') deep++;
    else if ((c === '}' || c === ']') && --deep === 0) return i + 1;
  }
  return -1;
}

/** A piece may begin halfway a list. Then the thing itself has to tell what it is. */
const listOf = (e: Table): List | undefined =>
  'copy' in e && isTable(e.copy) ? 'removed' : 'who' in e ? 'slips' : 'volumes' in e ? 'series' : 'compartments' in e ? 'units' : 'where' in e ? 'items' : 'user' in e ? 'states' : 'status' in e ? 'copies' : 'text' in e && 'at' in e ? 'memories' : 'by' in e || 'added' in e ? 'wishlist' : 'title' in e ? 'works' : undefined;

/** Everything that is whole in a text of which the beginning or the end may be missing. */
function rescued(text: string): Changes {
  try {
    return JSON.parse(text) as Changes;
  } catch {
    /* piece by piece, then */
  }
  const found = nothing();
  let list: List | undefined;
  const starts = /"(\w+)":\{|"([^"\\]*[0-9a-f]{8}-[0-9a-f-]{27}[^"\\]*)":(?=\{|null)|(?=\{"at":"[^"]*","path":)|(?=\{"id":"[^"]*","status":"\w+","started":)/g;
  for (let at = starts.exec(text); at; at = starts.exec(text)) {
    const [all, heading, name] = at;
    if (heading) {
      if (LISTS.includes(heading as List)) list = heading as List;
      continue;
    }
    const start = at.index + all.length;
    const end = text.startsWith('null', start) ? start + 4 : endOf(text, start);
    starts.lastIndex = Math.max(end, start + 1);
    if (end < 0) continue;
    try {
      const thing = JSON.parse(text.slice(start, end)) as Table | null;
      const where = list ?? (thing && listOf(thing));
      if (name && where) (found.lists[where] ??= {})[name] = thing;
      else if (!name && thing && 'path' in thing) found.log.push(thing as unknown as Changes['log'][number]);
      else if (!name) found.scans.push(thing as unknown as PastScan);
    } catch {
      /* this one began in the middle of a word */
    }
  }
  return found;
}

// ------------------------------------------------------------------------------ keeping

interface Page {
  /** The page shows this from now on. */
  show: (changes: Changes) => void;
  /** The same changes as this page would write them down. */
  own?: (changes: Changes) => Changes;
  /** Pictures have come from the account. */
  pictures?: () => void;
}

let page: Page | undefined;
/** Everything as it is on the screen; undefined as long as nothing was changed or found. */
let now: Changes | undefined;
/**
 * What was in the account when we last looked or wrote, the latest first. Our own changes are what
 * differs from the latest of these that the account still builds on: a save of ours that another
 * tab wrote over isn't in there, so what was in it is put back.
 */
let known: { id: string; what: Changes }[] = [];
let last: string | undefined; // the save in the account that this page knows
let basis: Basis = { past: [] };
let looked = false;
let old: string | undefined;
/** Kept on this phone by the first version of this preview, which didn't write down what the account had. */
let unsure = false;
/** When to look whether a save is still there, or another tab was writing at the same time. */
let looks: number[] = [];
let onPhone = false;
/** The notes that are in what is on the screen. */
let seen: unsent.Seen = {};
/** What the account said before the library was here. The first screen begins with it; what is written builds on a newer answer. */
let early: ReturnType<typeof look> | undefined;
/** What pages that are gone couldn't send any more. `noted`: that has been taken along. */
let left: Promise<unsent.Note[]> | undefined;
let noted = false;
/** The account has been read since the library is here. */
let sure = false;
let hear = () => {};
/** What the account has is on the screen, or it can't be asked for now. */
const heard = new Promise<void>((done) => (hear = done));
const PATIENCE = 1500; // ms that the rest waits for these

const saved = () => Boolean(now && known[0] && alike(now, known[0].what));
const learn = (id: string, what: Changes) => void (known = [{ id, what }, ...known].slice(0, 6));

/** On this phone too, in one go with what it was based on: two tabs share this place. */
function keepHere() {
  if (now) aside.keep(now);
  return local.set('changes', { ...now, known, notes: seen });
}

async function look() {
  const mine = await account();
  if (!mine) throw new Error('Nothing can be kept here');
  const notes = unsent.left(mine);
  return { mine, notes, found: await Promise.all([mine.read<Head>(HEAD), mine.read<OldPart>('changes')]) };
}
/** Asks the account what it has, while the library is still on its way. */
export function ask() {
  early ??= look();
  early.catch(() => undefined); // it is asked again
}

/** Look what the account has, take over what is new there, and add what is new here. */
async function exchange() {
  const first = await early?.catch(() => undefined);
  early = undefined;
  if (first) {
    await catchUp(...first.found, await soon(first.notes, PATIENCE), first.mine);
    noted = false; // a page that was just closed may still be sending one
  }
  const mine = await account();
  if (!mine) throw new Error('Nothing can be kept here');
  left ??= unsent.left(mine);
  const coming = noted ? [] : soon(left, sure ? 0 : PATIENCE);
  const [head, before] = await Promise.all([mine.read<Head>(HEAD), looked ? undefined : mine.read<OldPart>('changes')]);
  const notes = await coming;
  if (!notes && !sure) void left.then(save); // they are taken along as soon as they are there
  sure = true;
  const isNew = notes?.some((note) => !unsent.isIn(note, seen));
  if (!looked || isNew || head?.id !== last || (looks.length && (await textIn(head, mine)) === undefined)) await catchUp(head, before, notes, mine);
  noted ||= Boolean(notes);
  if (now && !saved()) {
    const what = now;
    const notes = seen;
    const there = known[0]?.what;
    await aside.upload(what, there, mine);
    const on = await upload(what, head, basis, notes, mine);
    if (on) {
      [last, basis, looks] = [on.past[0], on, [3, 30]];
      learn(last, what);
      if (now === what) unsent.done();
      void keepHere();
      const names = new Set(aside.mentioned(what));
      if (there) void aside.remove(aside.mentioned(there).filter((name) => !names.has(name)), mine);
    } else waiting = true;
  }
  if (saved()) await pictures.exchange(mine).catch((error: unknown) => (missed('keeping pictures')(error), (timer ??= setTimeout(save, 30_000))));
  if (looks.length) timer ??= setTimeout(save, looks.shift()! * 1000);
}

/** `notes`: undefined when they aren't there yet. */
async function catchUp(head: Head | undefined, before: OldPart | undefined, notes: unsent.Note[] | undefined, mine: Account) {
  const own = (changes: Changes) => page?.own?.(changes) ?? changes;
  const found = await download(head, mine).catch((error: unknown) => {
    if (!head || !(error instanceof Unreadable) || failed < 3) throw error; // it may be there in a moment
    return undefined;
  });
  const on = found?.on ?? { past: head!.past };
  const kept = found ? own(found.there) : nothing(); // pieces have to be written again
  let there = found ? kept : own(merge(nothing(), known[0]?.what ?? nothing(), await pieces(head!, mine)));
  let taken = old;
  if (!looked) {
    taken = head?.old;
    if (before?.text && before.saved !== taken) {
      there = merge(nothing(), there, own(await fromBefore(mine, before)));
      taken = before.saved;
    }
  }
  // What a page that is gone couldn't send any more. When that was before the last save, that save is the newer of the two.
  const had = unsent.both(seen, head?.notes ?? {});
  const fresh = (notes ?? []).filter((note) => !unsent.isIn(note, had));
  for (const { before, mine: more } of fresh) there = own(merge(before, more, there, more.saved < there.saved));
  if (notes?.length) void unsent.forget(mine, notes.filter((note) => unsent.isIn(note, head?.notes ?? {})));
  await aside.download(there, mine);
  // Only the last so many saves are remembered. After a longer time what this phone knew last has to do.
  const base = known.find((k) => on.past.includes(k.id)) ?? (on.past.length >= PAST ? known[0] : undefined);
  const newer = unsure && now && there.saved >= now.saved;
  const all = !now ? there : newer ? merge(nothing(), there, now) : merge(base ? own(base.what) : nothing(), now, there, now.saved < there.saved);
  learn(on.past[0] ?? '', kept);
  [last, basis, old, looked, unsure] = [head?.id, on, taken, true, false];
  noted ||= Boolean(notes);
  seen = fresh.reduce((all, { page, n }) => unsent.both(all, { [page]: n }), unsent.both(had, seen));
  if (head || old || fresh.length) {
    if (!now || !alike(now, all)) {
      now = all;
      page?.show(all);
    }
    void keepHere();
  }
  hear();
}

let working: Promise<void> | undefined;
let waiting = false; // to go round once more
let stopped = false;
let failed = 0;
let told = false;
let timer: ReturnType<typeof setTimeout> | undefined;

async function work() {
  do {
    waiting = false;
    try {
      await exchange();
      failed = 0;
    } catch (error) {
      note('change', { why: 'not kept yet', ...troubleOf(error), times: failed + 1 });
      if (!noted) [left, sure] = [undefined, false]; // that may have failed as well
      hear();
      clearTimeout(timer);
      timer = setTimeout(save, (PAUSES[failed++] ?? PAUSES.at(-1)!) * 1000);
      if (failed > 1) tell();
      return;
    }
  } while (waiting && !stopped);
}

/** The page is put away, or is back: what wasn't sent goes first, in one message, as there may be no time for more. */
export function hurry() {
  if (!stopped) void unsent.send(account, true);
  save();
}

/** Bring the account and this page together, now. */
export function save() {
  clearTimeout(timer);
  timer = undefined;
  if (stopped) return;
  if (working) waiting = true;
  else working = work().finally(() => (working = undefined));
}

function tell() {
  if (told || onPhone) return;
  told = true;
  toast(looked ? 'Your changes can’t be saved right now. I’ll keep trying.' : 'What you changed here can’t be reached or saved right now. I’ll keep trying.', { action: { label: 'Try now', run: save } });
}

/**
 * May this page finish this scan? A scan that is open on two of them is finished once. Whatever the
 * answer, this page knows afterwards what the others did.
 */
export async function turn(scan: Id): Promise<boolean> {
  const mine = await soon(account().catch(() => undefined), 15_000);
  const first = !mine || (await mine.hold(`scan-${scan}`));
  save();
  if (working) await soon(working, 15_000);
  return first;
}

/** What a scan changed, to undo it. */
export const undoing = (scan: Id) => aside.find(aside.undoOf(scan), account);

const here = async () => {
  const found = await local.get<Changes & { known?: typeof known; notes?: unsent.Seen }>('changes');
  if (found?.scans) await aside.open(found);
  return found;
};

/**
 * What this phone has. What the account has is shown as soon as it answers. A phone that has nothing, or not all of it,
 * waits for that, but not longer than for `late`: nobody may think that their changes are gone.
 */
export async function recall(show: Page | Page['show'], late: Promise<unknown> = Promise.resolve()): Promise<Changes | undefined> {
  page = typeof show === 'function' ? { show } : show;
  const [found, works] = (await soon(Promise.all([here(), local.set('works', true)]), 1500)) ?? [];
  onPhone = works !== undefined;
  if (found && !now) {
    const { known: before, notes, ...mine } = found;
    now = page.own?.(mine) ?? mine;
    known = before ?? [];
    seen = unsent.both(notes ?? {}, seen);
    unsure = !before;
  }
  save();
  setTimeout(() => looked || tell(), 12_000);
  if (!now || unsent.isLeft(seen)) await Promise.race([heard, late]);
  return now;
}

/** When the account has been read, or can't be for now. */
export async function answered() {
  for (let n = 0; n < 40 && !looked && !failed; n++) await new Promise((next) => setTimeout(next, 250));
}

export function remember(changes: Changes) {
  now = { ...changes, pictures: now?.pictures };
  if (!stopped) seen = unsent.both(seen, unsent.put(known[0]?.what ?? nothing(), now, account));
  void keepHere();
  clearTimeout(timer);
  timer = setTimeout(save, 500);
}

/** Leaves nothing of what was changed, here or in the account. */
export async function clear() {
  stopped = true;
  clearTimeout(timer);
  try {
    await working;
    const mine = await within(account(), 15_000);
    if (mine) {
      const head = await mine.read<Head>(HEAD);
      const empty = nothing();
      const before = await mine.read<OldPart>('changes');
      if (before) await mine.write('changes', { text: JSON.stringify(empty), parts: 1, saved: empty.saved });
      const past = head ? [head.id, ...head.past].slice(0, PAST) : [];
      await mine.write(HEAD, { id: shortId(), saved: empty.saved, past, old: before && empty.saved, notes: unsent.both(head?.notes ?? {}, seen), text: JSON.stringify(empty) } satisfies Head);
      // From here on it is gone for good; what is left are documents nothing points at.
      const left = [head, head?.before].flatMap((s) => (s?.set ? Array.from({ length: s.parts! }, (_, n) => `kept-${s.set}-${n}`) : []));
      left.push(...Array.from({ length: Number(before?.parts ?? 1) - 1 }, (_, n) => `changes-${n + 1}`), ...Object.keys(now?.pictures ?? {}));
      await soon(Promise.all([...left.map(mine.remove), unsent.forget(mine), aside.remove(now ? aside.mentioned(now) : [], mine)]).catch(() => undefined), 5000);
    } else if ('claude' in window) throw new Error();
  } catch {
    stopped = false;
    told = true; // by what is said below
    save();
    throw new Error('I couldn’t reach what is kept, so nothing has been erased. Check your connection and try again.');
  }
  aside.keep(nothing());
  const cut = ((await soon(local.get<string[]>('pictures'), 1500)) ?? []).map((name) => local.set(`picture:${name}`, undefined));
  await soon(Promise.all([local.set('changes', nothing()), local.set('pictures', []), ...cut]), 5000);
}

// ----------------------------------------------------------------------------- pictures

const MOST = 60; // documents with pictures, some thirty spines in each: ten of the hundred MB there are
const SPINE = 5000; // characters, for one that isn't at hand
const small = new Map<string, string>();
const useless = new Set<string>(); // can't be opened, or doesn't fit
const fetched = new Set<string>();

/** Small enough to keep: a spine about 320 pixels long, or a photo twice that. */
export async function shrunk(picture: Blob, longest: number): Promise<string> {
  const image = await createImageBitmap(picture);
  const k = Math.min(1, longest / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * k)), Math.max(1, Math.round(image.height * k)));
  const pen = canvas.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.7 })).arrayBuffer());
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
}

/** Pictures made here (spines cut from new photos): large on this phone if it can, small with the account. */
export const pictures = {
  async all(): Promise<[string, Blob][]> {
    const names = (await soon(local.get<string[]>('pictures'), 1500)) ?? [];
    setTimeout(() => void pictures.sweep(names), 300_000);
    const found = await Promise.all(names.map(async (name) => [name, await local.get<Blob>(`picture:${name}`)] as const));
    return found.filter((p): p is [string, Blob] => p[1] instanceof Blob);
  },
  add(name: string, picture: Blob) {
    void local.set(`picture:${name}`, picture);
    list((known) => [...known, name]);
  },
  /** Not for ever on this phone: a book was photographed again since, or its scan was dropped. */
  async sweep(before: string[]) {
    if (!now || !looked) return;
    const used = new Set(namesIn({ ...now, pictures: undefined }));
    const gone = new Set(before.filter((name) => !used.has(name)));
    for (const name of gone) void local.set(`picture:${name}`, undefined);
    if (gone.size) list((known) => known.filter((name) => !gone.has(name)));
  },
  /** First what the account has, then one document with what it lacks. */
  async exchange({ read, write }: Account) {
    for (const [doc, inside] of Object.entries(now?.pictures ?? {})) {
      if (fetched.has(doc + inside.join()) || inside.every(pictureData)) continue;
      const { text = '{}' } = (await read<{ text?: string }>(doc)) ?? {};
      let any = false;
      for (const [name, data] of Object.entries(JSON.parse(text) as Record<string, string>)) {
        small.set(name, data);
        if (pictureData(name)) continue;
        keepPicture(name, new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/webp' }));
        any = true;
      }
      fetched.add(doc + inside.join());
      if (any) page?.pictures?.();
    }
    if (!now) return;
    const large = new Set([...namesIn(now.lists.units), ...(now.open ?? []).flatMap((scan) => scan.shots.map((s) => s.image))]);
    // Also of a scan that isn't finished: after a reload its books still have their own spines.
    const wanted = new Set([...large, ...namesIn(now.lists.items), ...namesIn(now.lists.copies), ...namesIn(now.open)]);
    const index = Object.fromEntries(Object.entries(now.pictures ?? {}).filter(([, inside]) => inside.some((name) => wanted.has(name))));
    const has = new Set(Object.values(index).flat());
    const missing = [...wanted].filter((name) => !has.has(name) && !useless.has(name) && (small.has(name) || pictureData(name)));
    const free = Array.from({ length: MOST }, (_, n) => `pictures-${n}`).filter((doc) => !(doc in index));
    if (!missing.length || !free.length) return;
    // A document that is half empty, or half full of what nobody needs any more, goes along in the new one.
    const size = (inside: string[]) => inside.reduce((sum, name) => sum + (wanted.has(name) ? (small.get(name)?.length ?? SPINE) : 0), 0);
    const [half] = Object.entries(index).filter(([, inside]) => size(inside) < PART / 2);
    if (half) delete index[half[0]];
    const next: Record<string, string> = {};
    let room = PART;
    for (const name of [...(half?.[1].filter((n) => wanted.has(n)) ?? []), ...missing]) {
      const data = small.get(name) ?? (await shrunk(pictureData(name)!, large.has(name) ? 640 : 320).catch(() => ''));
      small.set(name, data);
      if (!data || data.length > PART / 2) useless.add(name);
      else if (data.length + name.length + 6 > room) break;
      else {
        next[name] = data;
        room -= data.length + name.length + 6;
      }
    }
    if (!Object.keys(next).length) return;
    const doc = free[Math.floor(Math.random() * free.length)];
    await write(doc, { text: JSON.stringify(next) });
    fetched.add(doc + Object.keys(next).join());
    now = { ...now, pictures: { ...index, [doc]: Object.keys(next) } };
    waiting = true; // to write down where they are
  },
};
/** The names of the pictures on this phone; another tab may have added some. */
let listing: Promise<unknown> = Promise.resolve();
const list = (change: (known: string[]) => string[]) => void (listing = listing.then(async () => local.set('pictures', change((await local.get<string[]>('pictures')) ?? []))));
