/**
 * The book as you would hold it: the cover, its own spine from the shelf (that is what to look
 * for), and what it is about on the back. Arrives spine first, as it stood, and turns round.
 * Drag to turn it, tap to see the other side.
 */
import { useEffect, useRef, type PointerEvent } from 'react';
import type { Book } from '../data/library';
import type { Item } from '../data/types';
import { carriedAs, reducedMotion } from '../lib/router';
import { prose } from '../lib/text';
import { BookCover, clothFor, inkOn } from './Cover';
import { Spine } from './Spine';
import { sizeOf } from '../lib/geometry';

// Degrees round the upright axis. At 0 you look straight at the cover.
const FRONT = 28;
const SPINE = 90;
const BACK = 152;
const RESTS = [FRONT, SPINE, BACK, 360 - FRONT];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Seconds since the last frame. On a busy phone a frame can carry an earlier time than the moment
 * the spring was started; time that runs backwards would throw the book round.
 */
export const stepOf = (last: number, now: number) => clamp((now - last) / 1000, 0, 0.032);

/** The nearest way to hold it still, from an angle that may have gone round several times. */
export function restNear(angle: number): number {
  const round = Math.floor(angle / 360) * 360;
  const all = [-360, 0, 360].flatMap((turn) => RESTS.map((r) => round + turn + r));
  return all.reduce((best, r) => (Math.abs(r - angle) < Math.abs(best - angle) ? r : best));
}

export function Held({ book, item }: { book: Book; item?: Item }) {
  const { work } = book;
  const [thick, tall] = item?.box || item?.size ? sizeOf(item) : [24, 200];
  // On a low screen the buttons under it have to be in sight too.
  const height = innerHeight < 700 ? clamp(tall * 0.8, 144, 176) : clamp(tall * 0.98, 172, 224);
  const width = Math.round((height * 2) / 3);
  const depth = clamp((thick / tall) * height, 9, 66);
  const cloth = item?.colour ?? clothFor(work.title);

  const box = useRef<HTMLButtonElement>(null);
  const move = useRef({ turn: carriedAs() === 'cover' ? 0 : SPINE, speed: 0, to: FRONT, frame: 0, last: 0 });
  const finger = useRef<{ x: number; turn: number; at: number; far: boolean }>(undefined);

  const draw = () => {
    const el = box.current;
    if (!el) return;
    const { turn } = move.current;
    const a = (turn * Math.PI) / 180;
    // The light comes from above the reader's left shoulder.
    const lit = (x: number, z: number) => 0.5 + 0.5 * Math.max(0, (x * Math.cos(a) + z * Math.sin(a)) * -0.42 + (z * Math.cos(a) - x * Math.sin(a)) * 0.9);
    el.style.setProperty('--turn', `${turn.toFixed(2)}deg`);
    el.style.setProperty('--gleam', `${(((turn - FRONT) % 360) * 2.6).toFixed(1)}%`);
    el.style.setProperty('--dim-front', (1 - lit(0, 1)).toFixed(3));
    el.style.setProperty('--dim-spine', (1 - lit(-1, 0)).toFixed(3));
    el.style.setProperty('--dim-back', (1 - lit(0, -1)).toFixed(3));
    el.style.setProperty('--dim-pages', (1 - lit(1, 0)).toFixed(3));
    el.style.setProperty('--wide', String((Math.abs(Math.cos(a)) * width + Math.abs(Math.sin(a)) * depth) / width));
  };

  /** A spring towards where it should rest; stops asking for frames once it is there. */
  const run = () => {
    const m = move.current;
    cancelAnimationFrame(m.frame);
    m.last = performance.now();
    const step = (now: number) => {
      const dt = stepOf(m.last, now);
      m.last = now;
      if (!finger.current) {
        m.speed += (70 * (m.to - m.turn) - 13.5 * m.speed) * dt;
        m.turn += m.speed * dt;
      }
      draw();
      if (Math.abs(m.to - m.turn) > 0.05 || Math.abs(m.speed) > 0.5) m.frame = requestAnimationFrame(step);
    };
    m.frame = requestAnimationFrame(step);
  };

  useEffect(() => {
    const m = move.current;
    if (reducedMotion()) m.turn = m.to;
    draw();
    const timer = setTimeout(run, 260); // first it lands, then it turns
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(m.frame);
    };
    // Only when it arrives: later sizes and colours are drawn by React.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const turnTo = (angle: number) => {
    move.current.to = angle;
    if (reducedMotion()) {
      move.current.turn = angle;
      draw();
    } else run();
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnimationFrame(move.current.frame);
    Object.assign(move.current, { speed: 0, last: e.timeStamp });
    finger.current = { x: e.clientX, turn: move.current.turn, at: e.timeStamp, far: false };
  };
  const drag = (e: PointerEvent<HTMLButtonElement>) => {
    const f = finger.current;
    if (!f) return;
    const m = move.current;
    if (Math.abs(e.clientX - f.x) > 6) f.far = true;
    if (!f.far) return;
    const turn = f.turn + (e.clientX - f.x) * 0.72;
    const dt = Math.max(1, e.timeStamp - m.last) / 1000;
    m.speed = m.speed * 0.4 + ((turn - m.turn) / dt) * 0.6;
    m.last = e.timeStamp;
    m.turn = turn;
    draw();
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const f = finger.current;
    finger.current = undefined;
    if (!f?.far) return;
    const m = move.current;
    if (e.timeStamp - m.last > 90) m.speed = 0; // it was held still before letting go
    m.speed = clamp(m.speed, -900, 900);
    turnTo(restNear(m.turn + m.speed * 0.22));
    e.preventDefault();
  };
  const flip = (e: { detail: number }) => {
    const m = move.current;
    if (e.detail && Math.abs(m.speed) > 1) return; // the click that ends a drag
    const now = ((restNear(m.to) % 360) + 360) % 360;
    const whole = restNear(m.to) - now;
    turnTo(whole + (now === BACK ? FRONT : BACK));
  };

  return (
    <button
      ref={box}
      type="button"
      className="held"
      aria-label="Turn the book over"
      style={{ width, height, '--w': `${width}px`, '--h': `${height}px`, '--t': `${depth}px`, '--cloth': cloth, '--on-cloth': inkOn(cloth) } as React.CSSProperties}
      onPointerDown={down}
      onPointerMove={drag}
      onPointerUp={up}
      onPointerCancel={up}
      onClick={flip}
    >
      <span className="held__shadow" aria-hidden />
      <span className="held__body" aria-hidden>
        <span className="held__top" />
        <span className="held__pages" />
        <span className="held__spine">{item ? <Spine item={item} title={work.title} scale={height / tall} style={{ width: depth, height }} eager /> : <i>{work.title}</i>}</span>
        <span className="held__back">
          <b>{work.title}</b>
          {work.about ? <span>{prose(work.about).map((part) => part.text)}</span> : <span>{book.byline}</span>}
        </span>
        <span className="held__front">
          <BookCover book={book} width={width} copy={item?.copy} />
        </span>
      </span>
    </button>
  );
}
