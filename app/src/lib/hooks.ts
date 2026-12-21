import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Measure an element's content box; re-measures on resize. */
export function useMeasure<T extends HTMLElement>() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    ro.current?.disconnect();
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s.width === r.width && s.height === r.height ? s : { width: r.width, height: r.height }));
    };
    measure();
    ro.current = new ResizeObserver(measure);
    ro.current.observe(el);
  }, []);
  useEffect(() => () => ro.current?.disconnect(), []);
  return [ref, size] as const;
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useLayoutEffect(() => {
    const mq = matchMedia(query);
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return matches;
}

/** Light haptic tick where supported (Android Chrome); silently ignored elsewhere. */
export function haptic(pattern: number | number[] = 12) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not allowed (e.g. no user activation yet) */
  }
}

/** Warm the HTTP / SW cache for an image we are about to show. */
export function preloadImage(src: string) {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
}
