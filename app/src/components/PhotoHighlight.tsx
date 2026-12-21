import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import type { Box, Photo } from '../data/types';
import { useMeasure } from '../lib/hooks';

interface View {
  s: number;
  tx: number;
  ty: number;
}

/** Axis-aligned bounds of a box rotated by `angle` degrees about its centre. */
function bounds(box: Box, angle = 0): Box {
  if (!angle) return box;
  const [x0, y0, x1, y1] = box;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const a = (angle * Math.PI) / 180;
  const hw = (x1 - x0) / 2;
  const hh = (y1 - y0) / 2;
  const ex = Math.abs(hw * Math.cos(a)) + Math.abs(hh * Math.sin(a));
  const ey = Math.abs(hw * Math.sin(a)) + Math.abs(hh * Math.cos(a));
  return [cx - ex, cy - ey, cx + ex, cy + ey];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function clampView(v: View, W: number, H: number, iw: number, ih: number): View {
  const sw = iw * v.s;
  const sh = ih * v.s;
  return {
    s: v.s,
    tx: sw <= W ? (W - sw) / 2 : clamp(v.tx, W - sw, 0),
    ty: sh <= H ? (H - sh) / 2 : clamp(v.ty, H - sh, 0),
  };
}

function centredOn(s: number, b: Box, W: number, H: number, iw: number, ih: number): View {
  const cx = (b[0] + b[2]) / 2;
  const cy = (b[1] + b[3]) / 2;
  return clampView({ s, tx: W / 2 - cx * s, ty: H / 2 - cy * s }, W, H, iw, ih);
}

/**
 * A photo with one region highlighted: the rest is dimmed and the region gets a
 * pulsing brass outline. Coordinates stay in photo pixels; the whole stage is
 * positioned with a single transform so zooming is compositor-only.
 *
 * - Not zoomed: the photo covers the frame, centred on the region.
 * - Zoomed: the region fills most of the frame; drag to pan, pinch to zoom.
 * - Double-tap toggles zoom.
 */
export function PhotoHighlight({
  photo,
  box,
  angle,
  zoomed,
  onZoomedChange,
  ratio = 0.78,
  fill = false,
  dim = 0.62,
  badge,
  tools,
  alt,
  priority = false,
}: {
  photo: Photo;
  box: Box;
  angle?: number;
  zoomed: boolean;
  onZoomedChange?: (zoomed: boolean) => void;
  /** frame height / width (ignored when `fill`) */
  ratio?: number;
  /** fill the parent instead of using `ratio` */
  fill?: boolean;
  dim?: number;
  badge?: ReactNode;
  tools?: ReactNode;
  alt: string;
  priority?: boolean;
}) {
  const [frameRef, { width: W, height: H }] = useMeasure<HTMLDivElement>();
  const [loaded, setLoaded] = useState(false);
  const [custom, setCustom] = useState<View | null>(null);
  const [dragging, setDragging] = useState(false);
  const iw = photo.width;
  const ih = photo.height;

  const { fitView, zoomView } = useMemo(() => {
    if (!W || !H) return { fitView: null, zoomView: null };
    const b = bounds(box, angle);
    const sCover = Math.max(W / iw, H / ih);
    const bw = b[2] - b[0];
    const bh = b[3] - b[1];
    const sZoom = clamp(Math.min((0.86 * W) / bw, (0.72 * H) / bh), sCover, 1.6);
    return {
      fitView: centredOn(sCover, b, W, H, iw, ih),
      zoomView: centredOn(sZoom, b, W, H, iw, ih),
    };
  }, [W, H, iw, ih, box, angle]);

  // A new zoom state (or a resize) discards any manual pan/pinch.
  useEffect(() => setCustom(null), [zoomed, W, H]);

  const view = custom ?? (zoomed ? zoomView : fitView);

  // ---- gestures ---------------------------------------------------------
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ start: View; x: number; y: number; dist: number; mx: number; my: number } | null>(null);
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const downAt = useRef({ t: 0, x: 0, y: 0 });

  const local = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const beginGesture = () => {
    if (!view) return;
    const pts = [...pointers.current.values()];
    const [a, b] = pts;
    gesture.current = {
      start: view,
      x: a.x,
      y: a.y,
      dist: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0,
      mx: b ? (a.x + b.x) / 2 : a.x,
      my: b ? (a.y + b.y) / 2 : a.y,
    };
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const p = local(e);
    downAt.current = { t: e.timeStamp, ...p };
    if (!zoomed) return; // let the page scroll
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, p);
    beginGesture();
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!zoomed || !pointers.current.has(e.pointerId) || !gesture.current || !view) return;
    pointers.current.set(e.pointerId, local(e));
    const g = gesture.current;
    const pts = [...pointers.current.values()];
    let next: View;
    if (pts.length >= 2 && g.dist > 0) {
      const [a, b] = pts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const s = clamp(g.start.s * (dist / g.dist), fitView!.s, 2.2);
      const k = s / g.start.s;
      next = { s, tx: mx - (g.mx - g.start.tx) * k, ty: my - (g.my - g.start.ty) * k };
    } else {
      const a = pts[0];
      next = { s: g.start.s, tx: g.start.tx + (a.x - g.x), ty: g.start.ty + (a.y - g.y) };
    }
    if (!dragging) setDragging(true);
    setCustom(clampView(next, W, H, iw, ih));
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const p = local(e);
    const wasTap = e.timeStamp - downAt.current.t < 280 && Math.hypot(p.x - downAt.current.x, p.y - downAt.current.y) < 10;
    if (pointers.current.delete(e.pointerId)) {
      if (pointers.current.size > 0) beginGesture();
      else {
        gesture.current = null;
        setDragging(false);
        // pinched all the way out: fall back to the normal view
        if (custom && fitView && custom.s <= fitView.s * 1.02) onZoomedChange?.(false);
      }
    }
    if (!wasTap || e.pointerType === 'mouse') return;
    const last = lastTap.current;
    if (e.timeStamp - last.t < 320 && Math.hypot(p.x - last.x, p.y - last.y) < 40) {
      lastTap.current = { t: 0, x: 0, y: 0 };
      onZoomedChange?.(!zoomed);
    } else {
      lastTap.current = { t: e.timeStamp, ...p };
    }
  };

  const [x0, y0, x1, y1] = box;
  const bw = x1 - x0;
  const bh = y1 - y0;
  const s = view?.s ?? 1;

  const frameStyle: CSSProperties = fill ? { flex: 1 } : { aspectRatio: `${1} / ${ratio}` };
  const stageStyle = view
    ? ({
        width: iw,
        height: ih,
        transform: `translate3d(${view.tx}px, ${view.ty}px, 0) scale(${view.s})`,
        '--s': s,
      } as CSSProperties)
    : undefined;
  const hlStyle = {
    left: x0,
    top: y0,
    width: bw,
    height: bh,
    transform: angle ? `rotate(${angle}deg)` : undefined,
    '--dim': dim,
    // pulse grows ~10 screen px on every side, whatever the box shape
    '--pulse-scale': `${1 + 20 / Math.max(1, bw * s)}, ${1 + 20 / Math.max(1, bh * s)}`,
  } as CSSProperties;

  return (
    <div
      ref={frameRef}
      className={`photo-frame${zoomed ? ' is-zoomed' : ''}`}
      style={frameStyle}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => onZoomedChange?.(!zoomed)}
      role="img"
      aria-label={alt}
    >
      {!loaded && <div className="photo-frame__shimmer" />}
      {view && (
        <div className={`photo-stage${dragging ? ' is-dragging' : ''}`} style={stageStyle}>
          <img
            src={photo.src}
            width={iw}
            height={ih}
            alt=""
            draggable={false}
            decoding="async"
            fetchPriority={priority ? 'high' : 'auto'}
            className={loaded ? 'is-loaded' : undefined}
            ref={(el) => {
              if (el?.complete && el.naturalWidth > 0) setLoaded(true);
            }}
            onLoad={() => setLoaded(true)}
          />
          <div className="hl" style={hlStyle} />
        </div>
      )}
      {badge && <div className="photo-frame__badge">{badge}</div>}
      {tools && <div className="photo-frame__tools">{tools}</div>}
    </div>
  );
}
