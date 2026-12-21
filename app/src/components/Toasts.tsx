/** Short messages at the bottom of the screen, with an optional way back. */
import { useSyncExternalStore } from 'react';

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
  update([...toasts.slice(-1), { id, text, ...options }]);
  setTimeout(() => update(toasts.filter((t) => t.id !== id)), options.action || options.bad ? 6000 : 3000);
}

export function Toasts() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
  return (
    <div className="toasts" role="status">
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
