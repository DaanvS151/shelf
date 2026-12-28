/** A small router: the History API, native view transitions, and scroll positions kept. */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export interface Route {
  name: string;
  params: Record<string, string>;
  query: URLSearchParams;
  hash: string;
}

export const PATHS: [pattern: string, name: string][] = [
  ['/', 'home'],
  ['/books', 'books'],
  ['/book/:id', 'book'],
  ['/popup/:id', 'popup'],
  ['/popups', 'popups'],
  ['/genres', 'genres'],
  ['/genre/:id', 'genre'],
  ['/surprise', 'surprise'],
  ['/blind', 'blind'],
  ['/colours', 'colours'],
  ['/years', 'years'],
  ['/bookcases', 'bookcases'],
  ['/series', 'all-series'],
  ['/series/:id', 'series'],
  ['/author/:id', 'author'],
  ['/unit/:id', 'unit'],
  ['/shelf/:id', 'shelf'],
  ['/item/:id', 'item'],
  ['/explore', 'explore'],
  ['/scan', 'scan'],
  ['/scan/:id', 'scan-session'],
  ['/review', 'review'],
  ['/unnamed', 'unnamed'],
  ['/taste', 'taste'],
  ['/next', 'next'],
  ['/find', 'find'],
  ['/lens', 'lens'],
  ['/lens/type', 'typed'],
  ['/ask', 'ask'],
  ['/chats', 'chats'],
  ['/librarians', 'librarians'],
  ['/more', 'more'],
  ['/wishes', 'wishes'],
  ['/history', 'history'],
  ['/you', 'you'],
  ['/lent', 'lent'],
  ['/people', 'people'],
  ['/problems', 'problems'],
  ['/places/new', 'new-place'],
  ['/join', 'join'],
];

/** The preview on claude.ai runs in a frame without its own address; paths live in history state. */
const FRAMED = import.meta.env.MODE === 'demo';

/** Somebody may have cut an address off halfway a code. */
const decoded = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

export function parse(path: string): Route {
  const url = new URL(path, 'http://shelf');
  const parts = url.pathname.split('/').filter(Boolean).map(decoded);
  for (const [pattern, name] of PATHS) {
    const wanted = pattern.split('/').filter(Boolean);
    if (wanted.length !== parts.length) continue;
    const params: Record<string, string> = {};
    if (wanted.every((w, i) => (w[0] === ':' ? (params[w.slice(1)] = parts[i]) : w === parts[i]))) {
      return { name, params, query: url.searchParams, hash: url.hash.slice(1) };
    }
  }
  return { name: 'lost', params: {}, query: url.searchParams, hash: '' };
}

interface Entry {
  path: string;
  depth: number;
  scrollY?: number;
  /** The spine or cover that was tapped to leave this screen. */
  held?: string;
  /** Where back leads. */
  under?: string;
}

const here = () => (FRAMED ? '/' : location.pathname + location.search + location.hash);
/** The address of this screen, also inside a frame. */
export const address = () => entry.path.split(/[?#]/)[0];
let entry: Entry = (history.state as Entry | null)?.path ? (history.state as Entry) : { path: here(), depth: 0 };
let route = parse(entry.path);
const listeners = new Set<() => void>();

function write(how: 'pushState' | 'replaceState') {
  history[how](entry, '', FRAMED ? undefined : entry.path);
}

history.scrollRestoration = 'manual';
write('replaceState');

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How the book on this screen was picked up; the book page starts from there. */
let carried: 'spine' | 'cover' = 'spine';
export const carriedAs = () => carried;

/** Whether somebody returned to this screen, instead of opening it anew. */
let returned = false;
export const cameBack = () => returned;
/** How many screens lie under this one. */
export const depth = () => entry.depth;

const inView = (el: Element) => {
  const { top, bottom, left, right } = el.getBoundingClientRect();
  return bottom > 0 && top < innerHeight && right > 0 && left < innerWidth;
};

interface Showing {
  still?: boolean;
  /** Leaves this screen and travels to the next one… */
  from?: HTMLElement | null;
  /** …where it arrives at this place. */
  to?: string;
  /** Stays at this height on the screen: whoever tapped it can tap it again. */
  level?: string;
}

/** Stops waiting for the rest of a page. */
let settled: () => void = () => {};

/** Back to where somebody was. A page that is still being fetched is too short for that: then once it is there. */
function scrollBack(y: number) {
  settled();
  window.scrollTo(0, y);
  if (y < 1 || Math.abs(window.scrollY - y) < 2) return;
  const grown = new ResizeObserver(() => {
    if (document.documentElement.scrollHeight - innerHeight < y - 1) return;
    window.scrollTo(0, y);
    settled();
  });
  const touches = ['pointerdown', 'wheel', 'keydown'] as const;
  const late = setTimeout(() => settled(), 4000);
  const stop = () => {
    settled = () => {};
    clearTimeout(late);
    grown.disconnect();
    touches.forEach((t) => window.removeEventListener(t, stop, true));
  };
  settled = stop;
  touches.forEach((t) => window.addEventListener(t, stop, true));
  grown.observe(document.body);
}

function show(direction: 'forward' | 'back' | 'tab', scrollY: number, { still, from, to, level }: Showing = {}) {
  const next = parse(entry.path);
  const height = () => (level && document.querySelector(level)?.getBoundingClientRect().top) || 0;
  const was = height();
  // The same room is on both of these: nothing slides, you walk into it.
  if (route.name !== next.name && [route, next].every((r) => r.name === 'home' || r.name === 'explore')) direction = 'tab';
  const update = () => {
    route = next;
    listeners.forEach((l) => l());
  };
  const arrive = () => {
    flushSync(update);
    scrollBack(was ? height() - was + window.scrollY : scrollY);
  };
  if (still || !document.startViewTransition || reducedMotion() || document.visibilityState !== 'visible') return arrive();
  const travellers: HTMLElement[] = [];
  const travel = (el?: HTMLElement | null) => {
    if (!el || !inView(el)) return;
    el.style.viewTransitionName = 'held';
    travellers.push(el);
  };
  const settle = () => travellers.forEach((el) => (el.style.viewTransitionName = ''));
  document.documentElement.dataset.going = direction;
  travel(from);
  const transition = document.startViewTransition(() => {
    settle();
    arrive();
    if (to) travel(document.querySelector<HTMLElement>(to));
  });
  // Until that is over nothing on the page can be hit, so whoever puts a finger down has seen enough of it.
  const enough = ({ target }: Event) => target === document.documentElement && transition.skipTransition();
  window.addEventListener('pointerdown', enough);
  void transition.ready.catch(() => undefined); // it says so when it was cut short
  void transition.finished.finally(() => {
    window.removeEventListener('pointerdown', enough);
    settle();
    delete document.documentElement.dataset.going;
  });
}

interface Going {
  replace?: boolean;
  tab?: boolean;
  /** The screen itself shows the change, so nothing slides. */
  still?: boolean;
  /** The spine or cover that was tapped (it has `data-held`): it flies to the book page, and back later. */
  from?: HTMLElement | null;
  /** The part of both screens that stays where it is, for steps along a row. */
  level?: string;
}

// ---------------------------------------------------------------------------- over a screen

/**
 * What lies over a screen (a sheet, an answer in the lens) has a step of its own in the history, so
 * that the phone's back closes only that. `entry` stays that of the screen under it. A step is made
 * when something opens, never later: Chrome skips the ones that nobody's touch led to.
 */
const covers: (() => void)[] = [];
/** How many steps they have in the history, and how many of those are being taken back. */
let steps = 0;
let uncovering = 0;
const waiting: (() => void)[] = [];

/** Something opens over this screen; `close` is called when somebody goes back. Gives what to call when it has gone. */
export function cover(close: () => void): () => void {
  covers.push(close);
  if (!uncovering && !landing) stepUp(); // on the way to another place it would get its step here
  return () => {
    const at = covers.indexOf(close);
    if (at >= 0) covers.splice(at, 1);
    // One sheet often makes way for the next, or for another screen.
    setTimeout(() => {
      if (covers.length >= steps || uncovering) return;
      uncovering = steps - covers.length;
      history.go(-uncovering);
    });
  };
}

function stepUp() {
  if (!steps && covers.length) {
    entry = { ...entry, scrollY: window.scrollY };
    write('replaceState');
  }
  for (; steps < covers.length; steps++) write('pushState');
}

/** The same for a component: while `open`, back calls `close`. */
export function useCover(open: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => (open ? cover(() => latest.current()) : undefined), [open]);
}

/** The steps of what has closed are being taken back: then first those. */
const later = (what: () => void) => uncovering > 0 && waiting.push(what) > 0;

/** Another screen comes, and takes along what lay over this one. Gives how many steps that had. */
function uncover(): number {
  const were = steps;
  steps = 0;
  covers.length = 0;
  return were;
}

// ------------------------------------------------------------------------------------ going

export function go(path: string, { replace, tab, still, from, level }: Going = {}) {
  if (later(() => go(path, { replace, tab, still, from, level }))) return;
  returned = false;
  if (path === entry.path) return void window.scrollTo({ top: 0, behavior: 'smooth' });
  const over = uncover();
  if (over > (replace ? 0 : 1)) {
    landing = { path, still, further: !replace, from };
    return history.go(replace ? -over : 1 - over);
  }
  if (replace) {
    entry = { path, depth: entry.depth, under: entry.under };
    write('replaceState');
  } else if (over) {
    entry = { path, depth: entry.depth + 1, under: entry.path };
    write('replaceState');
  } else {
    entry = { ...entry, scrollY: window.scrollY, held: from?.dataset.held };
    write('replaceState');
    entry = { path, depth: entry.depth + 1, under: entry.path };
    write('pushState');
  }
  carried = from?.dataset.held?.startsWith('cover') ? 'cover' : 'spine';
  show(tab ? 'tab' : 'forward', 0, { still, from, to: from ? '.held' : undefined, level });
}

/** Screens that may have been left in the middle of something. */
const starts = new Set<() => boolean | void>();

/**
 * A tab in the menu leads to its start, also for somebody who is in it already. What a screen shows
 * without saying so in its address it puts away itself, and it says so when nothing else has to change.
 */
export function goToTab(path: string) {
  const stays = parse(path).name === route.name;
  const done = stays && [...starts].map((start) => start()).some(Boolean);
  if (!done) go(path);
}

/** What this screen does when its own tab is tapped. */
export function useTabAgain(start: () => boolean | void) {
  const latest = useRef(start);
  latest.current = start;
  useEffect(() => {
    const now = () => latest.current();
    starts.add(now);
    return () => void starts.delete(now);
  }, []);
}

export function goBack(otherwise = '/') {
  if (later(() => goBack(otherwise))) return;
  if (landing) return void waiting.push(() => goBack(otherwise)); // or the browser would forget one of the two steps
  if (entry.depth > 0) history.go(-1 - uncover());
  else go(otherwise, { replace: true });
}

/** The same as the phone's own back: first what lies over this screen, and only then the screen. */
export function stepBack(otherwise = '/') {
  if (later(() => stepBack(otherwise))) return;
  if (steps) history.back();
  else goBack(otherwise);
}

/** The name of the screen that back leads to. */
export const beneath = () => (entry.under ? parse(entry.under).name : undefined);

/** Where a row of steps that is done leads to. */
let landing: { path: string; still?: boolean; further?: boolean; from?: HTMLElement | null } | undefined;

/** The end of a row of steps: the first of them makes way for this screen, and back doesn't lead into them. */
export function finish(path: string, back: number) {
  if (later(() => finish(path, back))) return;
  if (entry.depth < back) return go(path, { replace: true });
  landing = { path };
  history.go(-back - uncover());
}

/** What this screen had opened on top of itself is closed again. Back then doesn't lead to the same screen once more. */
export function letGo(path: string) {
  if (later(() => letGo(path))) return;
  if (landing) landing.path = path; // pressed twice
  else if (entry.under && parse(entry.under).name === route.name) {
    landing = { path, still: true };
    history.go(-1 - uncover());
  } else go(path, { replace: true, still: true });
}

/** The same screen shows something new, and back leads to how it was. */
export function push(path: string) {
  if (later(() => push(path))) return;
  uncover();
  entry = { ...entry, scrollY: window.scrollY };
  write('replaceState');
  entry = { path, depth: entry.depth + 1, under: entry.path };
  write('pushState');
}

/** Keep something in the address (a search text) without going anywhere. */
export function note(path: string) {
  entry = { ...entry, path };
  write('replaceState');
}

window.addEventListener('popstate', (e) => {
  if (steps && !landing) {
    // Only what lies on top goes. What the screen under it noted meanwhile counts.
    const closed = uncovering > 0;
    steps -= uncovering || 1;
    uncovering = 0;
    write('replaceState');
    if (closed) stepUp();
    else covers.pop()?.();
    for (const next of waiting.splice(0)) next();
    return;
  }
  const before = route.name;
  const { path: left, depth: were } = entry;
  entry = (e.state as Entry | null) ?? { path: here(), depth: 0 };
  if (landing) {
    const { path, still, further, from } = landing;
    landing = undefined;
    returned = false;
    entry = further ? { path, depth: entry.depth + 1, under: entry.path } : { path, depth: entry.depth, under: entry.under };
    write('replaceState');
    stepUp();
    carried = from?.dataset.held?.startsWith('cover') ? 'cover' : 'spine';
    show('forward', 0, { still, from, to: from ? '.held' : undefined });
    for (const next of waiting.splice(0)) next();
    return;
  }
  returned = true;
  // A search that was emptied is the screen under it once more: back goes past both.
  if (entry.path === left && entry.depth && entry.depth < were) return history.go(-1);
  // Within the 3D view the camera makes the move.
  const still = before === 'explore' && parse(entry.path).name === 'explore';
  const { held } = entry;
  carried = 'cover';
  show('back', entry.scrollY ?? 0, { still, from: held ? document.querySelector<HTMLElement>('.held') : undefined, to: held && `[data-held="${held}"]` });
});

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => route,
  );
}
