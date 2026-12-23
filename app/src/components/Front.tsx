/** The front of a bookcase in a photo: taking that photo, and pointing out where its corners are. */
import { Images } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Point, Unit } from '../data/types';
import { fromSquare, isFront, project } from '../lib/geometry';
import { tick, useSize } from '../lib/hooks';
import { shrink } from '../lib/photo';
import { PhotoButton } from './Camera';
import { toast } from './Toasts';

const PREVIEW = import.meta.env.MODE === 'demo';
/** The server takes no larger file than this. */
const MOST = 38_000_000;
/** The photo seems to be of something else. Whoever took it knows better. */
export const DOUBT = "I don't see a bookcase or a shelf in this photo. If it is one, just continue.";

export interface Picture {
  /** To show here. */
  blob: Blob;
  /** To read the books from. */
  sharp: Blob;
  url: string;
  width: number;
  height: number;
}

/** A photo of a whole bookcase that somebody took or chose. */
export function usePicture() {
  const [picture, setPicture] = useState<Picture>();
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture]);
  /** Gives nothing when it can't be opened; then it has said so. */
  const choose = async (file: File): Promise<Picture | undefined> => {
    const blob = await shrink(file, 4000, 0.92);
    // Every book in it is read from this one photo. On a whole bookcase each pixel counts, so it goes as it is.
    const sharp = PREVIEW ? blob : file.size < MOST ? file : await shrink(file, 12_000, 0.92);
    try {
      const size = await createImageBitmap(blob);
      const next = { blob, sharp, url: URL.createObjectURL(blob), width: size.width, height: size.height };
      size.close();
      setPicture(next);
      return next;
    } catch {
      toast("That file isn't a photo I can open", { bad: true });
    }
  };
  return { picture, choose, forget: () => setPicture(undefined) };
}

/** In the preview: does it look like a photo of something else? `count` hears how many shelves there are, if that could be seen. */
export function useDoubt(picture?: Picture, count?: (shelves: number) => void): boolean {
  const [doubt, setDoubt] = useState(false);
  useEffect(() => {
    setDoubt(false);
    if (!PREVIEW || !picture) return;
    const stop = new AbortController();
    void import('../demo/glance')
      .then(({ glance }) => glance(picture.blob, stop.signal))
      .then((seen) => {
        if (!seen || stop.signal.aborted) return;
        setDoubt(!seen.place);
        if (seen.shelves) count?.(seen.shelves);
      });
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picture]);
  return doubt;
}

export const START: Point[] = [
  [0.14, 0.12],
  [0.86, 0.12],
  [0.86, 0.88],
  [0.14, 0.88],
];
const CORNERS = ['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner'];
export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

export const Foot = ({ children }: { children: ReactNode }) => <div className="place-new__foot">{children}</div>;

/** What a good photo of a bookcase looks like. */
export function FrontHint() {
  return (
    <svg className="fronthint" viewBox="0 0 220 150" aria-hidden>
      <rect x="2" y="2" width="216" height="146" rx="14" className="fronthint__screen" />
      <rect x="62" y="16" width="96" height="118" className="fronthint__case" />
      {[0, 1, 2, 3].map((n) => (
        <rect key={n} x="67" y={21 + n * 28} width="86" height="24" className="fronthint__shelf" />
      ))}
      {[0, 1, 2, 3].flatMap((row) =>
        Array.from({ length: 9 - row }, (_, n) => (
          <rect key={`${row}-${n}`} x={69 + n * 8.4} y={45 - 16 - ((n * 7 + row * 3) % 5) + row * 28} width="6.6" height={16 + ((n * 7 + row * 3) % 5)} fill={['#7a2e2b', '#2f5069', '#c9b98a', '#5d6b45', '#8a5a34', '#d8d2c4'][(n * 5 + row * 2) % 6]} />
        )),
      )}
      {START.map((_, n) => (
        <circle key={n} cx={n === 0 || n === 3 ? 62 : 158} cy={n < 2 ? 16 : 134} r="5" className="fronthint__corner" />
      ))}
    </svg>
  );
}

/** The photo as large as fits, with the rest drawn over it in the photo's own 0..1 coordinates. */
export function useStage(width: number, height: number) {
  const [ref, size] = useSize<HTMLDivElement>();
  const scale = Math.min(size.width / width, size.height / height) || 0;
  const [w, h] = [width * scale, height * scale];
  const box = { left: (size.width - w) / 2, top: (size.height - h) / 2, width: w, height: h };
  const at = (e: PointerEvent, target: Element): Point => {
    const r = target.closest('.stage__picture')!.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
  };
  return { ref, box, at, ready: scale > 0 };
}

const GLASS = 116;

interface CornersProps {
  picture: Picture;
  corners: Point[];
  onChange: (corners: Point[]) => void;
  /** Its shelves are drawn over the photo, to lay them on the real ones. */
  unit?: Unit;
}

function Corners({ picture, corners, onChange, unit }: CornersProps) {
  const { ref, box, at, ready } = useStage(picture.width, picture.height);
  const [held, setHeld] = useState<number>();
  const grab = useRef<Point>([0, 0]);
  const move = (n: number, to: Point) => onChange(corners.map((c, i) => (i === n ? [clamp(to[0], 0, 1), clamp(to[1], 0, 1)] : c)));
  const nudge = (e: KeyboardEvent, n: number) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(n, [corners[n][0] + step[0] / box.width, corners[n][1] + step[1] / box.height]);
  };
  const points = (at: Point[]) => at.map(([x, y]) => `${x * box.width},${y * box.height}`).join(' ');
  const line = points(corners);
  const onto = isFront(corners) ? fromSquare(corners) : undefined;
  return (
    <div className="stage" ref={ref}>
      {ready && (
        <div className="stage__picture" style={box}>
          <img src={picture.url} alt="The bookcase" draggable={false} />
          <svg width={box.width} height={box.height} aria-hidden>
            <path className="stage__shade" d={`M0 0H${box.width}V${box.height}H0Z M${line.replaceAll(' ', 'L')}Z`} fillRule="evenodd" />
            {onto && unit?.compartments.map((c) => <polygon key={c.id} className="stage__line" points={points(c.polygon.map(([x, y]) => project(onto, [x / unit.width, y / unit.height])))} />)}
            <polygon points={line} className={onto ? 'stage__front' : 'stage__front is-bad'} />
          </svg>
          {corners.map(([x, y], n) => (
            <button
              key={n}
              type="button"
              className="corner"
              aria-label={`${CORNERS[n]}. Move it with the arrow keys`}
              style={{ left: x * box.width, top: y * box.height }}
              onKeyDown={(e) => nudge(e, n)}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const p = at(e, e.currentTarget);
                grab.current = [x - p[0], y - p[1]]; // so it doesn't jump under the thumb
                setHeld(n);
                tick(8);
              }}
              onPointerMove={(e) => {
                if (held !== n) return;
                const p = at(e, e.currentTarget);
                move(n, [p[0] + grab.current[0], p[1] + grab.current[1]]);
              }}
              onPointerUp={() => setHeld(undefined)}
              onPointerCancel={() => setHeld(undefined)}
            />
          ))}
          {held !== undefined && (
            <span
              className="glass"
              aria-hidden
              style={{
                // Beside the thumb, never under it.
                left: clamp(corners[held][0] * box.width + (held === 0 || held === 3 ? 74 : -74 - GLASS), 0, box.width - GLASS),
                top: clamp(corners[held][1] * box.height - GLASS - 40, -box.top, box.height - GLASS),
                backgroundImage: `url(${picture.url})`,
                backgroundSize: `${box.width * 3}px ${box.height * 3}px`,
                backgroundPosition: `${GLASS / 2 - corners[held][0] * box.width * 3}px ${GLASS / 2 - corners[held][1] * box.height * 3}px`,
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** The step in which somebody drags the corners to where they belong. */
export function MarkCorners({ doubt, how, next, onNext, onOther, ...corners }: CornersProps & { doubt: boolean; how: string; next: ReactNode; onNext: () => void; onOther: (photo: File) => void }) {
  return (
    <>
      <Corners {...corners} />
      <Foot>
        {doubt ? (
          <>
            <p role="status">{DOUBT}</p>
            <PhotoButton onPhotos={([p]) => onOther(p)} className="button button--soft">
              <Images aria-hidden /> Choose another photo
            </PhotoButton>
          </>
        ) : (
          <p>{how}</p>
        )}
        <button type="button" className="button" disabled={!isFront(corners.corners)} onClick={onNext}>
          {next}
        </button>
      </Foot>
    </>
  );
}
