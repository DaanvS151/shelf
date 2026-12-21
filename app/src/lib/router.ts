/**
 * A ~100-line router: History API + useSyncExternalStore, with native
 * View Transitions (Chrome/Android) for screen changes when available.
 * Enough for a handful of screens; swap for a library if routing grows.
 */
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export type Route =
  | { name: 'search'; q: string }
  | { name: 'review' }
  | { name: 'scan' }
  | { name: 'stats' }
  | { name: 'book'; id: string }
  | { name: 'notfound' };

export type NavDirection = 'forward' | 'back' | 'tab';

function parse(): Route {
  const { pathname, search } = window.location;
  const parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0) return { name: 'search', q: new URLSearchParams(search).get('q') ?? '' };
  if (parts[0] === 'review') return { name: 'review' };
  if (parts[0] === 'scan') return { name: 'scan' };
  if (parts[0] === 'stats') return { name: 'stats' };
  if (parts[0] === 'book' && parts[1]) return { name: 'book', id: parts[1] };
  return { name: 'notfound' };
}

let current: Route = parse();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof history !== 'undefined') history.scrollRestoration = 'manual';

export const prefersReducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Run a DOM-changing update inside a view transition when the platform supports it. */
export function withViewTransition(update: () => void, direction: NavDirection) {
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (!doc.startViewTransition || prefersReducedMotion() || document.visibilityState !== 'visible') {
    update();
    return;
  }
  document.documentElement.dataset.nav = direction;
  const t = doc.startViewTransition(() => flushSync(update));
  t.finished.finally(() => {
    delete document.documentElement.dataset.nav;
  });
}

function rememberScroll() {
  history.replaceState({ ...(history.state ?? {}), scrollY: window.scrollY }, '');
}

export function navigate(to: string, opts: { replace?: boolean; direction?: NavDirection } = {}) {
  const direction = opts.direction ?? 'forward';
  const target = new URL(to, window.location.href);
  if (target.pathname + target.search === window.location.pathname + window.location.search) return;
  rememberScroll();
  withViewTransition(() => {
    if (opts.replace) history.replaceState({}, '', to);
    else history.pushState({}, '', to);
    current = parse();
    emit();
    window.scrollTo(0, 0);
  }, direction);
}

/** Update the URL without a navigation (e.g. the search query while typing). */
export function replaceQuery(path: string) {
  history.replaceState(history.state, '', path);
  current = parse();
  // no emit: the screen that called this already has the value in state
}

export function back(fallback = '/') {
  // Entries pushed by navigate() carry a state object; a deep link does not.
  if (history.state) {
    history.back();
  } else {
    navigate(fallback, { replace: true, direction: 'back' });
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    const y = (e.state as { scrollY?: number } | null)?.scrollY ?? 0;
    withViewTransition(() => {
      current = parse();
      emit();
      window.scrollTo(0, y);
    }, 'back');
  });
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
