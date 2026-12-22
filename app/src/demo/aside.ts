/**
 * What is too large to go along with every save: the photos that still have to be read, and what a
 * scan changed, to be able to undo it. Each is written once, on this phone and in a document of its
 * own with the account, and goes when nothing mentions it any more.
 */
import { local } from '../data/local';
import type { Id } from '../data/types';
import type { Account, Changes } from './changes';

export const PART = 180_000; // characters in one document
/** Never through the middle of a letter. */
export const inParts = (text: string) => text.match(new RegExp(`[^]{1,${PART}}`, 'gu')) ?? [''];

export const photoOf = (shot: Id) => `photo-${shot}`;
export const undoOf = (scan: Id) => `undo-${scan}`;

const texts = new Map<string, string>();
const here = new Set<string>(); // on this phone
const there = new Map<string, number>(); // with the account, in how many documents; 0 when that isn't known
const nameIn = (name: string, n: number) => (n ? `${name}-${n}` : name);

export const setAside = (name: string, text: string) => void texts.set(name, text);
export const peek = (name: string) => texts.get(name);

const photosIn = ({ open = [] }: Changes) => open.flatMap((scan) => scan.shots.flatMap((s) => (s.aside ? [photoOf(s.id)] : [])));
export const mentioned = (changes: Changes) => [...photosIn(changes), ...changes.scans.flatMap((s) => (s.undo ? [undoOf(s.id)] : []))];

async function fromAccount(name: string, { read }: Account): Promise<string | undefined> {
  const first = await read<{ text?: string; parts?: number }>(name);
  if (first?.text === undefined) return undefined;
  let { text } = first;
  for (let n = 1; n < (first.parts ?? 1); n++) {
    const part = await read<{ text?: string }>(nameIn(name, n));
    if (part?.text === undefined) return undefined;
    text += part.text;
  }
  there.set(name, first.parts ?? 1);
  return text;
}

/** Wherever it is. */
export async function find(name: string, account: () => Promise<Account | undefined>): Promise<string | undefined> {
  const text = texts.get(name) ?? (await local.get<string>(`aside:${name}`));
  if (text !== undefined) return text;
  const from = await account();
  return from && fromAccount(name, from);
}

/** What this phone has of these: the photos at once, the rest when somebody asks for it. */
export async function open(changes: Changes) {
  await Promise.all(
    mentioned(changes).map(async (name) => {
      const text = await local.get<string>(`aside:${name}`);
      if (text === undefined) return;
      here.add(name);
      if (name.startsWith('photo-')) texts.set(name, text);
    }),
  );
}

/** Those that only the account has. */
export async function download(changes: Changes, from: Account) {
  await Promise.all(
    photosIn(changes).map(async (name) => {
      if (texts.has(name)) return;
      const text = await fromAccount(name, from);
      if (text !== undefined) texts.set(name, text);
    }),
  );
}

/** On this phone: what is new, and no longer what nothing mentions. */
export function keep(changes: Changes) {
  const names = new Set(mentioned(changes));
  for (const name of names) {
    if (here.has(name) || !texts.has(name)) continue;
    here.add(name);
    void local.set(`aside:${name}`, texts.get(name));
  }
  for (const name of here) {
    if (names.has(name)) continue;
    here.delete(name);
    texts.delete(name);
    void local.set(`aside:${name}`, undefined);
  }
}

/** In the account, before a save mentions them. `known`: what the save before it mentions is there already. */
export async function upload(changes: Changes, known: Changes | undefined, { write }: Account) {
  for (const name of known ? mentioned(known) : []) if (!there.has(name)) there.set(name, 0);
  for (const name of mentioned(changes)) {
    if (there.has(name)) continue;
    const text = texts.get(name) ?? (await local.get<string>(`aside:${name}`));
    if (text === undefined) continue;
    const parts = inParts(text);
    for (let n = parts.length - 1; n >= 0; n--) await write(nameIn(name, n), { text: parts[n], parts: parts.length });
    there.set(name, parts.length);
  }
}

/** Out of the account. What can't be removed now stays there, without harm. */
export async function remove(names: string[], { read, remove: drop }: Account) {
  await Promise.all(
    names.map(async (name) => {
      const parts = there.get(name) || ((await read<{ parts?: number }>(name))?.parts ?? 1);
      there.delete(name);
      for (let n = 0; n < parts; n++) await drop(nameIn(name, n));
    }),
  ).catch(() => undefined);
}
