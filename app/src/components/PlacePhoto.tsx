/**
 * Shows where a book stands: first the whole bookcase, then the camera moves in on the spot,
 * then (when there is one) the close-up photo. Tap to step back or closer; pinch and drag
 * when close. Of a book that was put on a shelf by hand it shows the shelf.
 * Everything moves with one transform, so it stays smooth on a phone.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { picture } from '../api';
import { useSharp } from '../lib/sharp';
import type { Item, Point, Unit } from '../data/types';
import { outlineOf } from '../demo/slant';
import { bounds, project } from '../lib/geometry';
import { useSize } from '../lib/hooks';
import { reducedMotion } from '../lib/router';

interface Shot {
  src: string;
  width: number;
  height: number;
  /** What is pointed out, and where the camera goes. */
  quad: Point[];
}

interface View {
  s: number;
  x: number;
  y: number;
}

type Step = 'whole' | 'spot' | 'close';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Keep the photo over the frame. */
function settle({ s, x, y }: View, W: number, H: number, shot: Shot): View {
  const [w, h] = [shot.width * s, shot.height * s];
  return { s, x: w <= W ? (W - w) / 2 : clamp(x, W - w, 0), y: h <= H ? (H - h) / 2 : clamp(y, H - h, 0) };
}

function frame(shot: Shot, W: number, H: number, near: boolean): View {
  const [x0, y0, x1, y1] = bounds(shot.quad);
  const cover = Math.max(W / shot.width, H / shot.height);
  const s = near ? clamp(Math.min((0.8 * W) / (x1 - x0), (0.72 * H) / (y1 - y0)), cover, cover * 7) : cover;
  return settle({ s, x: W / 2 - ((x0 + x1) / 2) * s, y: H / 2 - ((y0 + y1) / 2) * s }, W, H, shot);
}

export function PlacePhoto({ item, unit, alt, near = false }: { item: Item; unit: Unit; alt: string; /** Without the walk up to it. */ near?: boolean }) {
  const [ref, { width: W, height: H }] = useSize<HTMLDivElement>();
  const come = useSharp(1200, [unit.photo?.image, item.photo?.image]);
  const shots = useMemo(() => {
    const { photo } = unit;
    const own = item.photo?.quad.length === 4 ? item.photo : undefined;
    const close: Shot | undefined = own && own.image !== photo?.image ? { ...own, src: picture(own.image) } : undefined;
    const onPhoto = (points?: Point[]) => points?.map((p) => project(photo!.fromFace, p));
    const shelf = photo && onPhoto(unit.compartments.find((c) => c.id === item.shelf)?.polygon);
    // What was measured on another photo lies a few centimetres off on this one, and that is a neighbour.
    // So with a close photo the shelf is pointed out here, and the book in its own photo.
    const spot = photo && (own && !close ? own.quad : !close && item.box ? onPhoto(outlineOf(item)) : shelf);
    const whole: Shot | undefined = spot && { ...photo, src: picture(photo.image, 1200), quad: spot };
    return { whole, close };
  }, [item, unit, come]); // eslint-disable-line react-hooks/exhaustive-deps

  const first: Step = shots.whole ? 'whole' : 'close';
  const last: Step = shots.close ? 'close' : 'spot';
  const begin = near ? last : first;
  const [step, setStep] = useState<Step>(begin);
  const [ready, setReady] = useState(false);
  const [held, setHeld] = useState<View>();
  const [moving, setMoving] = useState(false);

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ view: View; x: number; y: number; spread: number; at: number; far: boolean }>(undefined);

  // Arrive like a person would: see the bookcase, walk up to it, look closer.
  useEffect(() => {
    if (!ready || begin === last) return;
    if (reducedMotion()) return setStep(last);
    const timers = [setTimeout(() => setStep('spot'), 700)];
    if (last === 'close') timers.push(setTimeout(() => setStep('close'), 2000));
    return () => timers.forEach(clearTimeout);
  }, [ready, begin, last]);
  useEffect(() => {
    setHeld(undefined);
    start.current = undefined; // a finger that was already down was on the photo before
  }, [step, W, H]);

  const shot = step === 'close' ? shots.close : shots.whole;
  const resting = shot && W ? frame(shot, W, H, step !== 'whole') : undefined;
  const view = held ?? resting;
  const close = Boolean(held && resting && held.s > resting.s * 1.04);

  // ------------------------------------------------------------------ touch
  const middle = () => {
    const [a, b = a] = [...fingers.current.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!view) return;
    const box = e.currentTarget.getBoundingClientRect();
    fingers.current.set(e.pointerId, { x: e.clientX - box.left, y: e.clientY - box.top });
    if (step !== 'whole') e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { view, ...middle(), at: e.timeStamp, far: false };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || !shot || !resting || !fingers.current.has(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    fingers.current.set(e.pointerId, { x: e.clientX - box.left, y: e.clientY - box.top });
    const now = middle();
    if (Math.hypot(now.x - s.x, now.y - s.y) > 8 || Math.abs(now.spread - s.spread) > 8) s.far = true;
    // One finger scrolls the page, until somebody has pinched to look closer.
    if (!s.far || step === 'whole' || (fingers.current.size < 2 && !close)) return;
    setMoving(true);
    const cover = Math.max(W / shot.width, H / shot.height);
    const zoom = clamp(s.spread ? s.view.s * (now.spread / s.spread) : s.view.s, cover, resting.s * 4);
    const k = zoom / s.view.s;
    setHeld(settle({ s: zoom, x: now.x - (s.x - s.view.x) * k, y: now.y - (s.y - s.view.y) * k }, W, H, shot));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    fingers.current.delete(e.pointerId);
    if (fingers.current.size) {
      if (view) start.current = { view, ...middle(), at: e.timeStamp, far: true };
      return;
    }
    setMoving(false);
    start.current = undefined;
    if (s && !s.far && e.type === 'pointerup' && e.timeStamp - s.at < 500) setStep(step === 'whole' ? last : first);
  };

  if (!shots.whole && !shots.close) return null;
  return (
    <div
      ref={ref}
      className={`place${step === 'whole' ? '' : ' is-near'}${close ? ' is-close' : ''}${moving ? ' is-held' : ''}${ready ? '' : ' is-waiting'}`}
      role="img"
      aria-label={alt}
      data-closer={close || undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {(['whole', 'close'] as const).map((which) => {
        const s = shots[which];
        if (!s || !W) return null;
        const shown = (which === 'close') === (step === 'close');
        // The hidden photo waits framed on the same spot, so the change reads as one movement.
        const v = shown && view ? view : frame(s, W, H, true);
        const path = `M${s.quad.map((p) => p.join(' ')).join('L')}Z`;
        return (
          <div
            key={which}
            className={`place__shot${shown ? ' is-shown' : ''}`}
            style={{ width: s.width, height: s.height, transform: `translate(${v.x}px, ${v.y}px) scale(${v.s})` }}
          >
            <img src={s.src} alt="" draggable={false} decoding="async" onLoad={(e) => (which === 'close') === (begin === 'close') && e.currentTarget.naturalWidth > 1 && setReady(true)} />
            <svg viewBox={`0 0 ${s.width} ${s.height}`} aria-hidden>
              <path className="place__dim" fillRule="evenodd" d={`M0 0H${s.width}V${s.height}H0Z${path}`} />
              <path className="place__line" d={path} strokeWidth={3 / v.s} />
            </svg>
          </div>
        );
      })}
    </div>
  );
}
