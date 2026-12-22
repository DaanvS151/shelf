import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject, type UIEvent } from 'react';

/** An element's size, kept up to date. */
export function useSize<T extends HTMLElement>() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const observer = useRef<ResizeObserver | null>(null);
  const element = useRef<T | null>(null);
  const ref = useCallback((el: T | null) => {
    element.current = el;
    observer.current?.disconnect();
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
    };
    measure();
    observer.current = new ResizeObserver(measure);
    observer.current.observe(el);
  }, []);
  return [ref, size, element] as const;
}

const far = new Map<string, number>();

/** A row that scrolls sideways is where it was when somebody comes back to it. Returns the scroll handler. */
export function useSideways(key: string, box: RefObject<HTMLElement | null>, ready = true) {
  useLayoutEffect(() => {
    if (ready && box.current) box.current.scrollLeft = far.get(key) ?? 0;
  }, [key, box, ready]);
  return (e: UIEvent<HTMLElement>) => void far.set(key, e.currentTarget.scrollLeft);
}

/** Load something when the screen opens; `reload` fetches it again. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let gone = false;
    load().then(
      (data) => !gone && setState({ data }),
      (error: Error) => !gone && setState((s) => ({ ...s, error: error.message })),
    );
    return () => void (gone = true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, turn]);
  return { ...state, reload: () => setTurn((t) => t + 1) };
}

/** A light tick under the thumb, where the phone supports it. */
export function tick(pattern: number | number[] = 12) {
  navigator.vibrate?.(pattern);
}
