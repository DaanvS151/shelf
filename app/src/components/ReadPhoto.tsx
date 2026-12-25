/** A photo of a shelf with everything in it outlined as it was read, one after the other. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { picture, type Capture, type Outline } from '../api';
import { useSharp } from '../lib/sharp';
import type { Point } from '../data/types';
import { reducedMotion } from '../lib/router';

const EACH = 170; // milliseconds from one spine to the next
const line = ({ quad }: Outline) => `M${quad.map(([x, y]) => `${(x * 1000).toFixed(1)} ${(y * 1000).toFixed(1)}`).join('L')}Z`;

/** The preview needs the internet, the real app the computer that reads the photos. */
export const WAITING = import.meta.env.MODE === 'demo' ? 'No connection. I’ll continue when you are online again' : 'Waiting for the computer at home to wake up';

export const NAMES = { sure: 'recognised', unsure: 'to check', unread: 'unreadable', object: 'not a book' } as const;

/** How many of each there are, in words. */
export function tally(spines: Outline[]): string {
  const count = (state: Outline['state']) => spines.filter((s) => s.state === state).length;
  return (['sure', 'unsure', 'unread', 'object'] as const).flatMap((s) => (count(s) ? `${count(s)} ${NAMES[s]}` : [])).join(', ') || 'Nothing was found in it';
}

/**
 * With `live` the outlines appear in reading order while the books take their place on a shelf below,
 * also those that are read while the rest still has to be, and `onRead` tells when the last one is
 * there. As long as it is being read a light passes over the photo. Otherwise a spine can be tapped.
 */
export function ReadPhoto({ capture, live = false, onRead }: { capture: Capture; live?: boolean; onRead?: () => void }) {
  const spines = capture.spines ?? [];
  const reading = capture.status === 'queued' || capture.status === 'reading';
  const playing = live && !reducedMotion();
  const [upTo, setUpTo] = useState(0);
  const [picked, setPicked] = useState<number>();
  useEffect(() => {
    if (!live) return;
    if (upTo >= spines.length || !playing) {
      if (reading) return; // there is more to come
      const timer = setTimeout(() => onRead?.(), spines.length ? 1800 : 500);
      return () => clearTimeout(timer);
    }
    // A full shelf takes no longer than some eight seconds.
    const timer = setTimeout(() => setUpTo((n) => n + 1), reading ? EACH : Math.min(EACH, 8000 / spines.length));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, reading, playing, upTo, spines.length]);
  const visible = playing ? spines.slice(0, upTo) : spines;
  const named = playing ? visible.findLast((s) => s.title && s.state !== 'unread') : picked === undefined ? undefined : spines[picked];
  useSharp(600, [capture.image]);
  const image = picture(capture.image, 600);
  return (
    <figure className={`reading${reading ? ' is-reading' : ''}${live ? ' is-live' : ''}`} style={{ '--shape': capture.width / capture.height } as CSSProperties}>
      <div className="reading__photo">
        <img src={image} alt="" />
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
          <span>{capture.waiting ? WAITING : 'Reading the spines'}</span>
        ) : (
          <span>{live ? '' : spines.length ? 'Tap a spine to see how it was read' : ''}</span>
        )}
      </figcaption>
      {live && <Row spines={visible} image={image} size={[capture.width, capture.height]} />}
    </figure>
  );
}

/** The books that have been read so far, upright on a shelf, each cut out of the photo. */
function Row({ spines, image, size }: { spines: Outline[]; image: string; size: Point }) {
  const row = useRef<HTMLDivElement>(null);
  const books = spines.filter((s) => s.state !== 'object');
  useEffect(() => void row.current?.scrollTo({ left: 1e5, behavior: reducedMotion() ? 'auto' : 'smooth' }), [books.length]);
  // Each as long as it is compared with the longest.
  const longest = Math.max(1, ...books.map((s) => Math.max(...sides(s, size))));
  return (
    <div className="reading__row" ref={row} aria-hidden>
      {books.map((s, n) => (
        <Standing key={n} spine={s} image={image} size={size} longest={longest} />
      ))}
    </div>
  );
}

const inPixels = ({ quad }: Outline, [w, h]: Point) => quad.map(([x, y]): Point => [x * w, y * h]);
function sides(spine: Outline, size: Point): Point {
  const [a, b, , d] = inPixels(spine, size);
  return [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - a[0], d[1] - a[1])];
}

function Standing({ spine, image, size, longest }: { spine: Outline; image: string; size: Point; longest: number }) {
  const [[ax, ay], [bx, by], , [dx, dy]] = inPixels(spine, size);
  const [w, h] = sides(spine, size);
  const [ux, uy, vx, vy] = [(bx - ax) / w, (by - ay) / w, (dx - ax) / h, (dy - ay) / h];
  // Out of the photo and straight; one that lies on its side is put upright, its title reading down.
  const flat = w > h;
  const m = flat ? [-vx, ux, -vy, uy, h + ax * vx + ay * vy, -ax * ux - ay * uy] : [ux, vx, uy, vy, -ax * ux - ay * uy, -ax * vx - ay * vy];
  const [thick, long] = flat ? [h, w] : [w, h];
  return (
    <svg viewBox={`0 0 ${thick} ${long}`} style={{ '--long': Math.max(0.55, long / longest), '--thick': thick / long } as CSSProperties}>
      <image href={image} width={size[0]} height={size[1]} preserveAspectRatio="none" transform={`matrix(${m.map((v) => v.toFixed(4)).join(' ')})`} />
    </svg>
  );
}
