/**
 * What was changed and isn't with the account yet. A save takes several messages, as it looks first at what is there,
 * and a page can be gone before the last of them. So whatever was changed also goes in a note at once, alone and in one
 * message: with the account, and on this phone where it may keep something. Every page has a note of its own. Whoever
 * opens the app next puts it on top of what was kept, and every save says which notes are in it.
 */
import { isTable, textOf, type Table } from './shelf';
import { PART } from './aside';
import type { Account, Changes } from './changes';

export interface Note {
  page: string;
  /** Counts up within the page. */
  n: number;
  /** Only what differs between the two: how it was in the account, and how it is now. */
  before: Changes;
  mine: Changes;
}
/** Of every page the last note that is in it. */
export type Seen = Record<string, number>;

const LIST = 'lists/unsent';
const HERE = 'unsent-';
const PAGES = 50;

const page = crypto.randomUUID().slice(0, 8);
let count = 0;
let waiting: { n: number; text: string } | undefined;
let sending = false;

export const isIn = ({ page, n }: Pick<Note, 'page' | 'n'>, seen: Seen) => n <= (seen[page] ?? 0);
/** Both together; the pages that wrote last stay in it. */
export function both(a: Seen, b: Seen): Seen {
  const all = new Map(Object.entries(a));
  for (const [page, n] of Object.entries(b)) {
    const most = Math.max(n, all.get(page) ?? 0);
    all.delete(page);
    all.set(page, most);
  }
  return Object.fromEntries([...all].slice(-PAGES));
}

/** Of two tables what isn't the same in both. */
function unlike(a: Table = {}, b: Table = {}): [Table, Table] {
  const [was, is]: [Table, Table] = [{}, {}];
  for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[name] === b[name] || textOf(a[name]) === textOf(b[name])) continue;
    if (name in a) was[name] = a[name];
    if (name in b) is[name] = b[name];
  }
  return [was, is];
}
const named = (list: { id: string }[] = []): Table => Object.fromEntries(list.map((one) => [one.id, one]));

/** What came to a list. Mostly the rest is the very same, and then its thousands of lines needn't be compared. */
function added<T>(before: T[], now: T[]): T[] {
  const [had, has] = [new Set(before), new Set(now)];
  const gone = new Set(before.filter((one) => !has.has(one)).map(textOf));
  return now.filter((one) => !had.has(one) && !(gone.size && gone.has(textOf(one))));
}

/** Two states of everything, with only what isn't the same in both. That puts the same on a third as the whole would. */
export function apart(before: Changes, mine: Changes): Pick<Note, 'before' | 'mine'> {
  const [was, is]: [Changes, Changes] = [before, mine].map(({ saved, base }): Changes => ({ saved, base, lists: {}, scans: [], log: [] })) as [Changes, Changes];
  for (const list of new Set([...Object.keys(before.lists), ...Object.keys(mine.lists)]) as Set<keyof Changes['lists']>) {
    const [a, b] = unlike(before.lists[list], mine.lists[list]);
    if (Object.keys(a).length) was.lists[list] = a;
    if (Object.keys(b).length) is.lists[list] = b;
  }
  for (const key of ['scans', 'open'] as const) [was[key], is[key]] = unlike(named(before[key]), named(mine[key])).map((t) => Object.values(t)) as [never, never];
  is.log = added(before.log, mine.log);
  is.events = unlike(before.events, mine.events)[1] as Changes['events'];
  was.events = Object.fromEntries(Object.entries(before.events ?? {}).filter(([copy]) => is.events![copy]));
  return { before: was, mine: is };
}

function store(key: string, text?: string) {
  try {
    if (text === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, text);
  } catch {
    /* a page inside claude.ai may have no storage */
  }
}

/** Something was changed. Gives what is in this note from now on. */
export function put(before: Changes, mine: Changes, account: () => Promise<Account | undefined>): Seen {
  const n = ++count;
  const text = JSON.stringify({ page, n, ...apart(before, mine) } satisfies Note);
  store(HERE + page, text);
  waiting = text.length > PART ? undefined : { n, text };
  void send(account);
  return { [page]: n };
}

/** One at a time, unless the page is about to go. */
export async function send(account: () => Promise<Account | undefined>, now = false) {
  if (!waiting || (sending && !now)) return;
  const { n, text } = waiting;
  waiting = undefined;
  sending = true;
  // What doesn't arrive goes along with the next one, or with the save that is tried again.
  await account().then((mine) => mine?.write(`${LIST}/${page}`, { n, text })).catch(() => undefined);
  sending = false;
  void send(account);
}

/** It is all in the account. */
export function done() {
  waiting = undefined;
  store(HERE + page);
}

const onPhone = (): string[] => {
  try {
    return Array.from({ length: localStorage.length }, (_, n) => localStorage.key(n)!).filter((key) => key.startsWith(HERE));
  } catch {
    return [];
  }
};
const read = (text: unknown): Note[] => {
  try {
    const note = JSON.parse(String(text)) as Note;
    return isTable(note?.before) && isTable(note.mine) ? [note] : [];
  } catch {
    return [];
  }
};

const here = () => onPhone().flatMap((key) => read(localStorage.getItem(key)));
/** This phone has a note that isn't in it. */
export const isLeft = (seen: Seen) => here().some((note) => !isIn(note, seen));

/** The notes of pages that are gone, the oldest first, each as it was last. */
export async function left({ list }: Account): Promise<Note[]> {
  const notes = here();
  for (let n = 1; n <= 3; n++) {
    const found = await list(LIST).catch(() => undefined);
    notes.push(...(found?.docs ?? []).flatMap(([, { text }]) => read(text)));
    if (!found || found.sure || n === 3) break;
    await new Promise((next) => setTimeout(next, n * 1000)); // an old answer: the real one comes a little later
  }
  const last = new Map<string, Note>();
  for (const note of notes) if (note.page !== page && note.n > (last.get(note.page)?.n ?? 0)) last.set(note.page, note);
  return [...last.values()].sort((a, b) => a.mine.saved.localeCompare(b.mine.saved));
}

/** Away with these; without any, away with all of them, also what this page still has. */
export async function forget({ list, remove }: Account, notes?: Note[]) {
  if (!notes) waiting = undefined;
  const pages = notes?.map((note) => note.page);
  for (const key of onPhone()) if (!pages || pages.includes(key.slice(HERE.length))) store(key);
  const names = pages ?? (await list(LIST).catch(() => undefined))?.docs.map(([id]) => id) ?? [];
  await Promise.all(names.map((id) => remove(`${LIST}/${id}`))).catch(() => undefined);
}
