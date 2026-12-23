/**
 * The camera with one tap, from wherever there is something to photograph. Where the app shows the
 * camera itself, that is the screen of the scan. Elsewhere the tap opens the camera of the phone,
 * and the scan begins with the photo.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Id } from '../data/types';
import { stay } from '../demo/return';
import { ahead, loadScan } from '../lib/parts';
import { go } from '../lib/router';
import { begin } from '../lib/sending';
import { isLive, PhotoInput } from './Camera';
import { toast } from './Toasts';

const PREVIEW = import.meta.env.MODE === 'demo';

interface Aim {
  /** The shelf somebody chose. */
  shelf?: Id;
  /** Or only the one that comes next, as the app sees it. */
  next?: Id;
}

/** Says so when nothing has come over the page: some apps don't let a page open the camera. */
function whenNothingOpens(say: () => void) {
  const over = new AbortController();
  const timer = setTimeout(() => (over.abort(), document.visibilityState === 'visible' && document.hasFocus() && say()), 3000);
  for (const sign of ['blur', 'visibilitychange', 'change', 'cancel']) window.addEventListener(sign, () => (clearTimeout(timer), over.abort()), { capture: true, signal: over.signal });
}

/** `input` has to be on the screen, and `open` be called straight from a tap. */
export function useShelfCamera() {
  const input = useRef<HTMLInputElement>(null);
  const aim = useRef<Aim>({});
  const [busy, setBusy] = useState(false);
  const starting = useRef(false); // two quick taps are one scan
  useEffect(() => ahead(loadScan), []); // to have a place for the photo, also when the connection drops meanwhile
  const start = async ({ shelf, next }: Aim, photos?: File[]) => {
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    try {
      const scan = await begin(photos, shelf, next);
      const near = shelf ?? next;
      go(`/scan/${scan}${near ? `?${shelf && !photos ? 'shelf' : 'near'}=${near}` : ''}`);
    } catch (error) {
      toast(`${(error as Error).message.replace(/\.$/, '')}.${photos ? ' Your photo is kept: you find it under Scan.' : ''}`, { bad: true });
      starting.current = false;
      setBusy(false);
    }
  };
  return {
    busy,
    start,
    open: (to: Aim = {}) => {
      if (isLive()) return void start(to);
      aim.current = to;
      if (PREVIEW) stay(true); // a phone may begin this page anew while its camera is open
      whenNothingOpens(() => toast("Camera doesn't open? Tap again to choose a photo you took before."));
      input.current?.click();
    },
    input: <PhotoInput ref={input} from="camera" heicToo={!PREVIEW} onPhotos={(photos) => void start(aim.current, photos)} />,
  };
}

/** A button that photographs this shelf. */
export function ShelfCamera({ shelf, className = 'button', children }: { shelf: Id; className?: string; children: ReactNode }) {
  const camera = useShelfCamera();
  return (
    <>
      <button type="button" className={className} disabled={camera.busy} onClick={() => camera.open({ shelf })}>
        {children}
      </button>
      {camera.input}
    </>
  );
}
