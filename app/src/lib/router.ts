/** A small router: the History API, native view transitions, and scroll positions kept. */
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export interface Route {
  name: string;
  params: Record<string, string>;
  query: URLSearchParams;
  hash: string;
}

const PATHS: [pattern: string, name: string][] = [
  ['/', 'home'],
  ['/books', 'books'],
  ['/book/:id', 'book'],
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
  ['/lens', 'lens'],
  ['/ask', 'ask'],
  ['/librarians', 'librarians'],
  ['/more', 'more'],
  ['/wishes', 'wishes'],
  ['/lent', 'lent'],
  ['/people', 'people'],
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
}

/** Allowing the camera or a new version reloads the frame, so it remembers where it was for a while. */
const STAY = 10 * 60_000;
function remembered(): string {
  try {
    const { path, at } = JSON.parse(sessionStorage.getItem('at') ?? '{}') as { path?: string; at?: number };
    return path && Date.now() - (at ?? 0) < STAY ? path : '/';
  } catch {
    return '/';
  }
}

const here = () => (FRAMED ? remembered() : location.pathname + location.search + location.hash);
let entry: Entry = (history.state as Entry | null)?.path ? (history.state as Entry) : { path: here(), depth: 0 };
let route = parse(entry.path);
const listeners = new Set<() => void>();

function write(how: 'pushState' | 'replaceState') {
  history[how](entry, '', FRAMED ? undefined : entry.path);
  if (!FRAMED) return;
  try {
    sessionStorage.setItem('at', JSON.stringify({ path: entry.path, at: Date.now() }));
  } catch {
    /* then it starts at the beginning */
  }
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
}

function show(direction: 'forward' | 'back' | 'tab', scrollY: number, { still, from, to }: Showing = {}) {
  const update = () => {
    route = parse(entry.path);
    listeners.forEach((l) => l());
  };
  const arrive = () => {
    flushSync(update);
    window.scrollTo(0, scrollY);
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
  void transition.finished.finally(() => {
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
}

export function go(path: string, { replace, tab, still, from }: Going = {}) {
  returned = false;
  if (path === entry.path) return void window.scrollTo({ top: 0, behavior: 'smooth' });
  if (replace) {
    entry = { path, depth: entry.depth };
    write('replaceState');
  } else {
    entry = { ...entry, scrollY: window.scrollY, held: from?.dataset.held };
    write('replaceState');
    entry = { path, depth: entry.depth + 1 };
    write('pushState');
  }
  carried = from?.dataset.held?.startsWith('cover') ? 'cover' : 'spine';
  show(tab ? 'tab' : 'forward', 0, { still, from, to: from ? '.held' : undefined });
}

export function goBack(otherwise = '/') {
  if (entry.depth > 0) history.back();
  else go(otherwise, { replace: true });
}

/** The same screen shows something new, and back leads to how it was. */
export function push(path: string) {
  entry = { ...entry, scrollY: window.scrollY };
  write('replaceState');
  entry = { path, depth: entry.depth + 1 };
  write('pushState');
}

/** Keep something in the address (a search text) without going anywhere. */
export function note(path: string) {
  entry = { ...entry, path };
  write('replaceState');
}

window.addEventListener('popstate', (e) => {
  const before = route.name;
  returned = true;
  entry = (e.state as Entry | null) ?? { path: here(), depth: 0 };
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
