/** Short messages at the bottom of the screen, with an optional way back. */
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  bad?: boolean;
}

let toasts: Toast[] = [];
let last = 0;
const listeners = new Set<() => void>();
const update = (next: Toast[]) => {
  toasts = next;
  listeners.forEach((l) => l());
};

export function toast(text: string, options: Omit<Toast, 'id' | 'text'> = {}) {
  const id = ++last;
  update([{ id, text, ...options }]); // one at a time: a pile of them covers what somebody is doing
  setTimeout(() => update(toasts.filter((t) => t.id !== id)), options.action || options.bad ? 6000 : 3000);
}

/** On another screen a complaint is out of place; the way back from something done is not. */
export const leaveToasts = () => toasts.some((t) => t.bad) && update(toasts.filter((t) => !t.bad));

export function Toasts() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
  // On top of everything, an open sheet too: the last one to come into the top layer is in front.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    box.current?.hidePopover();
    if (list.length) box.current?.showPopover();
  }, [list]);
  return (
    <div ref={box} popover="manual" className="toasts" role="status">
      {list.map((t) => (
        <div key={t.id} className={`toast${t.bad ? ' toast--bad' : ''}`}>
          {t.text}
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action!.run();
                update(toasts.filter((x) => x.id !== t.id));
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
