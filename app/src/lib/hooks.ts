import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject, type UIEvent } from 'react';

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

/** The height of the screen as it is without a keyboard over it, so nothing jumps when that comes up. */
export function useTall() {
  const [size, setSize] = useState({ wide: innerWidth, tall: innerHeight });
  useEffect(() => {
    const measure = () => setSize((s) => (innerWidth !== s.wide || innerHeight > s.tall ? { wide: innerWidth, tall: innerHeight } : s));
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, []);
  return size.tall;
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

/**
 * What a tap changes can put another button under the finger, and the second half of a double tap isn't
 * meant for that one. Returns what the screen listens with (onClickCapture).
 */
export function useOnce() {
  const last = useRef<{ x: number; y: number; at: number; on: Element | null }>(undefined);
  return (e: MouseEvent) => {
    const { clientX: x, clientY: y, timeStamp: at } = e;
    const [before, on] = [last.current, (e.target as Element).closest('button, a, label')];
    if (e.detail && before && before.on !== on && at - before.at < 350 && Math.hypot(x - before.x, y - before.y) < 24) {
      e.preventDefault();
      e.stopPropagation();
    } else last.current = { x, y, at, on };
  };
}

/** A light tick under the thumb, where the phone supports it. */
export function tick(pattern: number | number[] = 12) {
  navigator.vibrate?.(pattern);
}

/** Does it once the phone has been left alone for a moment: nobody touches it or types, and nothing else is going on. Gives what calls it off. */
export function atRest(run: () => void, wait = 1200): () => void {
  const signs = ['pointerdown', 'pointermove', 'touchmove', 'keydown', 'input', 'scroll'];
  let timer: ReturnType<typeof setTimeout>;
  const stop = () => {
    clearTimeout(timer);
    signs.forEach((s) => removeEventListener(s, again, true));
  };
  const again = () => {
    clearTimeout(timer);
    timer = setTimeout(() => (document.hidden || typing() ? again() : (stop(), run())), wait);
  };
  signs.forEach((s) => addEventListener(s, again, { capture: true, passive: true }));
  again();
  return stop;
}

/** Whether somebody is busy with the keyboard. */
export const typing = () => Boolean(document.activeElement?.matches('input, textarea'));

/** Whether something takes longer than it should, in seconds that the screen was awake. It counts again when `progress` changes. */
export function useSlow(after: number, progress?: unknown): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    const timer = setTimeout(() => setSlow(true), after * 1000);
    return () => clearTimeout(timer);
  }, [after, progress]);
  return slow;
}
