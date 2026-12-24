/** Short messages at the bottom of the screen, with an optional way back. */
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  /** What else can be done about it, before the way back. */
  also?: { label: string; run: () => void };
  bad?: boolean;
  /** It came by itself, while they were busy with something else: that needs a longer look. This is the page it is about. */
  news?: string;
}

let toasts: Toast[] = [];
let last = 0;
/** The open sheets, the top one last. A sheet makes everything outside it deaf, so the messages have to be in it. */
let sheets: HTMLElement[] = [];
const listeners = new Set<() => void>();
const tellAll = () => listeners.forEach((l) => l());
const update = (next: Toast[]) => {
  toasts = next;
  tellAll();
};
const listen = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

const isUndo = (t: Toast) => t.action?.label === 'Undo';

/**
 * Says something, one thing at a time: a pile of messages covers what somebody is doing. Only an Undo
 * keeps its place until its time is over, or until there is something newer to undo. Gives what takes the message away.
 */
export function toast(text: string, options: Omit<Toast, 'id' | 'text'> = {}): () => void {
  const id = ++last;
  const next = { id, text, ...options };
  update([...(isUndo(next) ? [] : toasts.filter(isUndo)), next]);
  const away = () => toasts.some((t) => t.id === id) && update(toasts.filter((t) => t.id !== id));
  setTimeout(away, options.news ? 15_000 : options.action || options.bad ? 6000 : 3000);
  return () => void away();
}

/** On another screen a complaint is out of place, and so is news on the page it is about; the way back from something done is not. */
export const leaveToasts = (here: string) => {
  const stale = (t: Toast) => t.bad || t.news === here;
  if (toasts.some(stale)) update(toasts.filter((t) => !stale(t)));
};

/** A sheet opened: messages are shown in it. Gives what to call when it closes. */
export function showIn(sheet: HTMLElement): () => void {
  sheets = [...sheets, sheet];
  tellAll();
  return () => {
    sheets = sheets.filter((s) => s !== sheet);
    tellAll();
  };
}

/** What is there to see now; for the tests. */
export const shown = () => toasts;

export function Toasts() {
  const list = useSyncExternalStore(listen, shown);
  const sheet = useSyncExternalStore(listen, () => sheets.at(-1));
  // On top of everything: the last one to come into the top layer is in front.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const here = box.current!;
    if (!here.isConnected) return; // its sheet has just gone: this runs again as soon as it stands on the page
    if (Boolean(list.length) !== here.matches(':popover-open')) here.togglePopover();
  }, [list, sheet]);
  const messages = (
    <div ref={box} popover="manual" className="toasts" role="status">
      {list.map((t) => (
        <div key={t.id} className={`toast${t.bad ? ' toast--bad' : ''}`}>
          {t.text}
          {[t.also, t.action].map(
            (action) =>
              action && (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => {
                    action.run();
                    update(toasts.filter((x) => x.id !== t.id));
                  }}
                >
                  {action.label}
                </button>
              ),
          )}
        </div>
      ))}
    </div>
  );
  return sheet ? createPortal(messages, sheet) : messages;
}
