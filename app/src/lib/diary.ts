/**
 * A small log of what goes wrong on this phone, for whoever repairs the app.
 *
 * There are no titles in it, no questions or answers, no names, notes, photos or addresses. So a line is never made of
 * a text somebody else wrote: what an error says is only kept where it is one of the sentences browsers have for it
 * (`saysOf`), and otherwise just the place in the code. Whoever adds a line gives words of their own and numbers.
 *
 * It costs nothing anybody can feel: a line is a few words in memory, and it is written when no finger is on the
 * screen, with a pause between two writes. It never throws, and what goes wrong in here is not in it.
 */
import { useSyncExternalStore } from 'react';
import { keep } from './keep';

export type Kind =
  /** Once per start: what phone this is, and what the page may do on it. */
  | 'phone'
  | 'scan'
  /** A visit to the 3D room. */
  | 'room'
  | 'error'
  /** A part of the app that didn't load. */
  | 'part'
  /** An answer that failed, or took long. */
  | 'answer'
  /** A change the library didn't take, or that couldn't be kept. */
  | 'change'
  | 'photo'
  | 'barcode'
  /** The camera, the microphone or the sound didn't work. */
  | 'refused'
  /** The phone took the drawing board of the 3D room away. */
  | 'lost'
  /** The phone wouldn't draw something as it should be. */
  | 'plainer'
  | 'start'
  | 'freeze'
  | 'zoom'
  | 'sideways'
  | 'tap'
  | 'reload';

export type Facts = Record<string, string | number | undefined>;

export interface Line {
  id: string;
  at: string;
  /** How often, when it was more than once, and when for the last time. */
  n?: number;
  last?: string;
  /** Which phone: the line about the phone has the same. */
  on: string;
  /** The version of the app. */
  app: string;
  /** The screen. */
  where: string;
  kind: Kind;
  facts: Facts;
}

/** The log as it is kept. */
export interface Kept {
  lines: Line[];
  /** Everything up to here was cleared. */
  cleared?: string;
}

/** Where it is kept: on this phone, or with the account. */
export interface Home {
  read: () => Promise<Kept | undefined>;
  write: (log: Kept) => Promise<unknown>;
  /** Also gone from wherever it was sent. */
  clear?: () => Promise<unknown>;
}

export const MOST = 250; // lines
export const LARGEST = 56_000; // characters
const SOON = 300; // ms after something happened; the page may be gone the next moment
const REST = 20_000; // ms between two writes
const LATER = 100_000; // ms longer when one failed
const DAY = 24 * 3600_000; // the same thing again within a day is one line
const LONG = 120; // characters in one fact
/** Each of these is a story of its own, also when it went the same way as the last time. */
const SINGLE: Kind[] = ['scan', 'room'];

let lines: Line[] = [];
let cleared: string | undefined;
let home: Home | undefined;
/** Lines of this visit that haven't been written yet. */
let fresh = new Set<string>();
let phone = '';
let version = '';
let where: () => string = () => '';
let down = false;
let waits = false; // a write, for the finger to go
let writing: Promise<void> | undefined;
let written = -Infinity;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const SWITCH = 'log';
const isOn = () => keep.get(SWITCH) !== 'off';

/** Nothing in here may ever trouble the app. */
const quietly = <T>(work: () => T): T | undefined => {
  try {
    return work();
  } catch {
    return undefined;
  }
};

// ---------------------------------------------------------------------------- what may be in it

/** A word for a fact: short, on one line, without an address, a number of somebody's, or a code. */
const tidy = (text: string) =>
  text
    .replace(/\b(?:blob:|data:|https?:\/\/)\S*/gi, '')
    .replace(/\S+@\S+/g, '')
    .replace(/\?\S*=\S*/g, '')
    .replace(/\b[0-9a-f]{8}-[0-9a-f-]{20,}\b/gi, '')
    .replace(/\d{7,}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LONG);

/** What browsers and the parts of this app say when something breaks. Anything else may quote what somebody typed. */
const SENTENCES = [
  /Cannot (?:read|set) properties of (?:undefined|null)(?: \((?:reading|setting) '[a-z_$][\w$]{0,30}'\))?/,
  /[\w$.()]{1,40} is not (?:a function|a constructor|defined|iterable)(?= |$|\.)/,
  /Cannot access '[\w$]{1,30}' before initialization/,
  /Maximum call stack size exceeded/,
  /Invalid (?:array length|time value|typed array length)/,
  /Array buffer allocation failed|out of memory/i,
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i,
  /Failed to fetch|Load failed|network error|NetworkError when attempting to fetch resource/i,
  /Failed to (?:execute|set|read|construct) '\w{1,40}'(?: property)?(?: (?:on|from) '\w{1,40}')?/,
  /Minified React error #\d{1,4}/,
  /Error creating WebGL context/,
];

const saysOf = (message: string) => SENTENCES.map((s) => s.exec(message)?.[0]).find(Boolean);

/** Where in the code it happened: file, line and column, the nearest first. */
function placesOf(stack = ''): string | undefined {
  const calls = stack.split('\n').filter((line) => /^\s*at |@/.test(line));
  const places = calls.flatMap((line) => /([\w.-]{1,60}\.(?:m?js|tsx?))(?:\?[^:\s)]*)?:(\d+):(\d+)\)?\s*$/.exec(line)?.slice(1, 4).join(':') ?? []);
  return places.slice(0, 3).join(' ') || undefined;
}

/** An error, as far as it can be told without what it was about. */
export function factsOf(error: unknown): Facts {
  const { name, message, stack, code } = (error ?? {}) as { name?: unknown; message?: unknown; stack?: unknown; code?: unknown };
  const word = (it: unknown) => (typeof it === 'string' && /^[A-Za-z][\w-]{0,39}$/.test(it) ? it : undefined);
  return {
    what: word(name) ?? word(code) ?? (error instanceof Error ? 'Error' : 'something else'),
    says: typeof message === 'string' ? saysOf(message) : undefined,
    at: typeof stack === 'string' ? placesOf(stack) : undefined,
  };
}

// --------------------------------------------------------------------------------- writing it down

/** The same thing again: all but how much of it. */
const sameness = ({ id, on, app, where, kind, facts }: Line) =>
  JSON.stringify([SINGLE.includes(kind) && id, on, app, where, kind, Object.entries(facts).map(([name, fact]) => (typeof fact === 'number' ? name : [name, fact]))]);

/** Of the numbers the worst one counts. */
const worst = (a: Facts, b: Facts): Facts =>
  Object.fromEntries(Object.entries({ ...a, ...b }).map(([name, fact]) => [name, typeof fact === 'number' && typeof a[name] === 'number' ? (name === 'fps' ? Math.min : Math.max)(fact, a[name]) : fact]));

const lastOf = (line: Line) => line.last ?? line.at;
const isAgain = (line: Line, before?: Line) => before !== undefined && Date.parse(line.at) - Date.parse(before.at) < DAY;
const both = (a: Line, b: Line): Line => ({ ...a, n: (a.n ?? 1) + (b.n ?? 1), last: lastOf(a) > lastOf(b) ? lastOf(a) : lastOf(b), facts: worst(a.facts, b.facts) });

/** No more than there is room for. What there is most of makes way, so one thing that goes on and on doesn't push out the rest. */
export function trimmed(all: Line[]): Line[] {
  let size = all.reduce((sum, line) => sum + JSON.stringify(line).length + 1, 0);
  const rest = [...all];
  while (rest.length > MOST || size > LARGEST) {
    const count = new Map<Kind, number>();
    for (const { kind } of rest) count.set(kind, (count.get(kind) ?? 0) + 1);
    const most = [...count].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    const [gone] = rest.splice(rest.findIndex((line) => line.kind === most), 1);
    size -= JSON.stringify(gone).length + 1;
  }
  return rest;
}

/** What is kept and what this page has, as one log. */
export function joined(theirs: Kept | undefined, mine: Kept): Kept {
  const since = [theirs?.cleared, mine.cleared].filter((at) => at !== undefined).sort().at(-1);
  const byId = new Map<string, Line>();
  for (const line of [...(theirs?.lines ?? []), ...mine.lines]) {
    const known = byId.get(line.id);
    if ((!since || line.at > since) && (!known || (line.n ?? 1) > (known.n ?? 1))) byId.set(line.id, line);
  }
  const all: Line[] = [];
  const at = new Map<string, number>();
  for (const line of [...byId.values()].sort((a, b) => a.at.localeCompare(b.at))) {
    const same = sameness(line);
    const before = at.get(same);
    if (before !== undefined && isAgain(line, all[before])) all[before] = both(all[before], line);
    else at.set(same, all.push(line) - 1);
  }
  return { lines: trimmed(all), ...(since && { cleared: since }) };
}

function show(now: Line[]) {
  lines = now;
  listeners.forEach((tell) => tell());
}

/** The screen that is open now. */
export const here = () => quietly(where) ?? '';

/** Writes a line. The facts are words of the app itself and numbers, never what somebody typed, reads or has. */
export function note(kind: Kind, facts: Facts = {}, on = here()): void {
  quietly(() => {
    if (!isOn()) return;
    const said = Object.entries(facts).flatMap(([name, fact]): [string, string | number][] => {
      const it = typeof fact === 'number' ? (Number.isFinite(fact) ? Math.round(fact * 100) / 100 : undefined) : fact && tidy(fact);
      return it === undefined || it === '' ? [] : [[name, it]];
    });
    const line: Line = { id: Math.random().toString(36).slice(2, 10), at: new Date().toISOString(), on: phone, app: version, where: on, kind, facts: Object.fromEntries(said) };
    const same = sameness(line);
    const before = lines.findLastIndex((l) => sameness(l) === same);
    if (isAgain(line, lines[before])) {
      fresh.add(lines[before].id);
      show(lines.map((l, n) => (n === before ? both(l, line) : l)));
    } else {
      fresh.add(line.id);
      show(trimmed([...lines, line]));
    }
    plan();
  });
}

const KINDS: [why: string, code: RegExp][] = [
  ['limit', /usage_limit|rate_limit|^429$/],
  ['permission', /not_granted|sampling_disabled|session_expired|not_declared|capability_|permission|unauthenticated|^40[13]$/],
  ['refused', /refused|image_rejected|images_unavailable|^4(?:09|13|22)$/],
  ['too much', /prompt_too_large/],
  ['nothing said', /empty_completion/],
  ['nobody there', /nobody|^50[234]$/],
  ['connection', /upstream_error|offline|unavailable|timeout|network/],
];

/** What kind of trouble an answer had. Nothing when it was only stopped. */
export function troubleOf(error: unknown): Facts | undefined {
  const { code, reason, kind, status, name } = (error ?? {}) as { code?: unknown; reason?: unknown; kind?: unknown; status?: unknown; name?: unknown };
  if (code === 'cancelled' || code === 'stopped' || name === 'AbortError') return undefined;
  const said = [reason, code, kind, status].flatMap((it) => (typeof it === 'number' && it > 99 ? String(it) : typeof it === 'string' && /^[a-z_]{2,40}$/.test(it) ? it : []));
  if (globalThis.navigator?.onLine === false) return { why: 'offline' };
  const why = KINDS.find(([, known]) => said.some((it) => known.test(it)))?.[0] ?? (name === 'TimeoutError' || isLine(error) ? 'connection' : 'something else');
  return { why, code: said[0], ...(!said.length && why === 'something else' && factsOf(error)) };
}

/** The connection broke; browsers call that a mistake in the code. */
const isLine = (error: unknown) => error instanceof TypeError && /fetch|network|load failed/i.test(error.message) && !/module/i.test(error.message);

/** What the server was asked for, without which one: "units/spines". */
export const askedFor = (path: string) =>
  path
    .split('?')[0]
    .split('/')
    .filter((part) => /^[a-z][a-z-]{0,15}$/.test(part) && part !== 'api')
    .join('/');

const seen = new WeakSet<object>();
/** This one is in the log already, or its reason is: whoever hears of it later needn't write it down. */
export const heardOf = <T>(error: T): T => (typeof error === 'object' && error && seen.add(error), error);

/** Something broke. The same error is often heard of in more than one place; it is one line. */
export function broke(error: unknown, by: string): void {
  quietly(() => {
    if (typeof error === 'object' && error && seen.has(error)) return;
    heardOf(error);
    const { message = '' } = (error ?? {}) as { message?: string };
    if (/ResizeObserver loop/.test(message) || (error as Error | undefined)?.name === 'AbortError') return; // no harm in those
    const file = /([\w.-]{1,60}\.(?:m?js|css))/.exec(message)?.[1];
    if (/dynamically imported module|module script|preload CSS/i.test(message)) note('part', { what: file, by });
    else if (isLine(error)) note('answer', { what: by, ...troubleOf(error) });
    else note('error', { ...factsOf(error), by });
  });
}

/** For a `catch` that goes on without it: not serious for whoever uses the app, but good to know. */
export const missed =
  <T = undefined>(what: string, instead?: T) =>
  (error: unknown): T => {
    broke(error, what);
    return instead as T;
  };

/** Runs it, and gives the seconds it took. */
export const clock = (since = performance.now()) => () => (performance.now() - since) / 1000;

// ----------------------------------------------------------------------------------------- keeping it

function plan() {
  if (!home || timer !== undefined || !fresh.size) return;
  timer = setTimeout(() => {
    timer = undefined;
    if (down) waits = true;
    else void save();
  }, Math.max(SOON, written + REST - Date.now()));
}

/** Writes what is new, on top of what is kept by now: another tab or phone may have written too. */
export function save(): Promise<void> {
  if (writing) return writing;
  if (!home || !fresh.size) return Promise.resolve();
  clearTimeout(timer);
  timer = undefined;
  const to = home;
  return (writing = (async () => {
    const now = fresh;
    try {
      const theirs = await to.read();
      if (!isOn()) {
        // It was switched off, also when that is only known now. What this visit wrote down goes.
        fresh = new Set();
        written = Date.now();
        return show(joined(theirs, { lines: [], cleared }).lines);
      }
      fresh = new Set();
      const all = joined(theirs, { lines, cleared });
      cleared = all.cleared;
      show(all.lines);
      await to.write(all);
      written = Date.now();
    } catch {
      now.forEach((id) => fresh.add(id));
      written = Date.now() + LATER;
    }
  })().finally(() => {
    writing = undefined;
    plan();
  }));
}

/** From now on it is kept here. What was there comes along. */
export async function keepIn(where: Home): Promise<void> {
  try {
    const all = joined(await where.read(), { lines, cleared });
    home = where;
    cleared = all.cleared;
    show(isOn() ? all.lines : all.lines.filter((line) => !fresh.has(line.id)));
    if (!isOn()) fresh.clear();
    plan();
  } catch {
    home = where; // it couldn't be read now; every write reads it again
    plan();
  }
}

/** Empties it, everywhere. Throws when that didn't work. */
export async function clear(): Promise<void> {
  await writing;
  await home?.clear?.();
  const now = new Date().toISOString();
  await home?.write({ lines: [], cleared: now });
  cleared = now;
  fresh.clear();
  show([]);
}

/** Whether a finger is on the screen; then nothing is written. */
export function finger(on: boolean) {
  down = on;
  if (on || !waits) return;
  waits = false;
  setTimeout(() => plan(), SOON);
}

/** Which phone and which version this is, and how to tell what is on the screen. */
export function begin(which: string, app: string, screen: () => string) {
  phone = which;
  version = app;
  where = screen;
}

// ----------------------------------------------------------------------------------- the page about it

export const log = {
  get on() {
    return isOn();
  },
  set on(yes: boolean) {
    keep.set(SWITCH, yes ? undefined : 'off');
    if (!yes) fresh.clear(); // what was already written down stays until somebody clears it
    listeners.forEach((tell) => tell());
  },
  get lines() {
    return lines;
  },
};

const subscribe = (tell: () => void) => (listeners.add(tell), () => void listeners.delete(tell));
export const useLog = () => useSyncExternalStore(subscribe, () => lines);
export const useLogOn = () => useSyncExternalStore(subscribe, isOn);
