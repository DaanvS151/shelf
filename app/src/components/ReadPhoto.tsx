/** A photo of a shelf with everything in it outlined as it was read, one after the other. */
import { useEffect, useState, type CSSProperties } from 'react';
import { picture, type Capture, type Outline } from '../api';
import { reducedMotion } from '../lib/router';

const EACH = 85; // milliseconds from one spine to the next
const line = ({ quad }: Outline) => `M${quad.map(([x, y]) => `${(x * 1000).toFixed(1)} ${(y * 1000).toFixed(1)}`).join('L')}Z`;

export const NAMES = { sure: 'named', unsure: 'to ask you about', unread: 'unreadable', object: 'not a book' } as const;

/** How many of each there are, in words. */
export function tally(spines: Outline[]): string {
  const count = (state: Outline['state']) => spines.filter((s) => s.state === state).length;
  return (['sure', 'unsure', 'unread', 'object'] as const).flatMap((s) => (count(s) ? `${count(s)} ${NAMES[s]}` : [])).join(', ');
}

/**
 * With `live` the outlines appear in reading order, and `onRead` tells when the last one is there.
 * Until there is something to show a light passes over the photo. Otherwise a spine can be tapped.
 */
export function ReadPhoto({ capture, live = false, onRead }: { capture: Capture; live?: boolean; onRead?: () => void }) {
  const spines = capture.spines ?? [];
  const reading = capture.status === 'queued' || capture.status === 'reading';
  const playing = live && !reading && !reducedMotion();
  const [upTo, setUpTo] = useState(0);
  const [picked, setPicked] = useState<number>();
  useEffect(() => {
    if (!live || reading) return;
    if (upTo >= spines.length || !playing) {
      const timer = setTimeout(() => onRead?.(), spines.length ? 1400 : 500);
      return () => clearTimeout(timer);
    }
    // A full shelf takes no longer than some eight seconds.
    const timer = setTimeout(() => setUpTo((n) => n + 1), Math.min(EACH * 2, 8000 / spines.length));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, reading, playing, upTo, spines.length]);
  const visible = playing ? spines.slice(0, upTo) : spines;
  const named = playing ? visible.findLast((s) => s.title && s.state !== 'unread') : picked === undefined ? undefined : spines[picked];
  return (
    <figure className={`reading${reading ? ' is-reading' : ''}`} style={{ '--shape': capture.width / capture.height } as CSSProperties}>
      <div className="reading__photo">
        <img src={picture(capture.image, 600)} alt="" />
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
          {visible.map((s, n) => (
            <path key={n} d={line(s)} className={`is-${s.state}${s === named ? ' is-named' : ''}`} onClick={live ? undefined : () => setPicked(n === picked ? undefined : n)} />
          ))}
        </svg>
      </div>
      <figcaption aria-live={live ? 'off' : 'polite'}>
        {named ? (
          <b key={spines.indexOf(named)}>{named.title || 'This one couldn’t be read'}</b>
        ) : reading ? (
          <span>{capture.waiting ? 'Waiting for the model at home to wake up' : 'Reading the spines'}</span>
        ) : (
          <span>{live || !spines.length ? '' : 'Tap a spine to see how it was read'}</span>
        )}
      </figcaption>
    </figure>
  );
}
