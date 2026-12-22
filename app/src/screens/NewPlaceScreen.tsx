/**
 * A new place for books. With a photo of the whole front the app knows where every shelf is,
 * and a first look from a distance starts at once; without one a drawing does until later.
 */
import { ArrowRight, Camera, ChevronLeft, Images, Minus, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { api, Offline } from '../api';
import { PhotoButton } from '../components/Camera';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { sync } from '../data/store';
import type { Point } from '../data/types';
import { fromSquare, inverse, isFront, project } from '../lib/geometry';
import { tick, useSize } from '../lib/hooks';
import { shrink } from '../lib/photo';
import { go, goBack } from '../lib/router';
import { ordinal, plural } from '../lib/text';

type Step = 'photo' | 'corners' | 'shelves' | 'name';

interface Picture {
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

const START: Point[] = [
  [0.14, 0.12],
  [0.86, 0.12],
  [0.86, 0.88],
  [0.14, 0.88],
];
const CORNERS = ['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner'];
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const evenly = (shelves: number) => Array.from({ length: shelves - 1 }, (_, n) => (n + 1) / shelves);

export default function NewPlaceScreen({ library, wanted }: { library: Library; wanted: string | null }) {
  const [picture, setPicture] = useState<Picture>();
  // The step is in the address, so the phone's back button goes one step back and nothing is lost.
  const step: Step = wanted === 'shelves' || wanted === 'name' || (wanted === 'corners' && picture) ? wanted : 'photo';
  const setStep = (next: Step) => go(`/places/new?step=${next}`);
  const [corners, setCorners] = useState(START);
  const [rows, setRows] = useState<number[]>([1, 1, 1, 1, 1]);
  const [boards, setBoards] = useState(evenly(5));
  const [busy, setBusy] = useState(false);

  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture]);
  const choose = async (file: File) => {
    const blob = await shrink(file, 4000, 0.92); // every book in it is read once, so keep it sharp
    try {
      const size = await createImageBitmap(blob);
      setPicture({ blob, url: URL.createObjectURL(blob), width: size.width, height: size.height });
      size.close();
      setCorners(START);
      setStep('corners');
    } catch {
      toast("That file isn't a photo I can open", { bad: true });
    }
  };
  const back = () => goBack('/scan');
  const save = async (name: string, room: string, width?: number) => {
    setBusy(true);
    try {
      const made = await api.addPlace({ name, room, rows, boards, width_mm: width }, picture?.blob, picture && corners);
      tick([18, 60, 18]);
      await sync();
      toast(`${name} is in the library`);
      go(made.scan ? `/scan/${made.scan}` : `/unit/${made.unit}`, { replace: true });
    } catch (error) {
      toast(error instanceof Offline ? 'No connection to the library at home. Try again when there is.' : (error as Error).message, { bad: true });
      setBusy(false);
    }
  };

  const title = { photo: 'A new place', corners: 'Mark the four corners', shelves: 'How many shelves?', name: 'What is it called?' }[step];
  return (
    <main className="place-new">
      <div className="topbar">
        <button type="button" className="round" aria-label="Back" onClick={back}>
          <ChevronLeft />
        </button>
        <h1 className="topbar__title">{title}</h1>
      </div>
      {step === 'photo' && (
        <div className="page">
          <p className="lead">A bookcase, a shelf above a bed, a box in the garage: any place that holds books.</p>
          <FrontHint />
          <p>Stand straight in front of it, with all four corners in the picture and the light behind you.</p>
          <div className="stack">
            <PhotoButton from="camera" onPhotos={([p]) => void choose(p)}>
              <Camera aria-hidden /> Take a photo
            </PhotoButton>
            <PhotoButton onPhotos={([p]) => void choose(p)} className="button button--soft">
              <Images aria-hidden /> Choose a photo
            </PhotoButton>
            <button type="button" className="textlink" onClick={() => setStep('shelves')}>
              Go on without a photo
            </button>
          </div>
        </div>
      )}
      {step === 'corners' && picture && (
        <>
          <Corners picture={picture} corners={corners} onChange={setCorners} />
          <Foot>
            <p>Drag each corner to the outside edge of the bookcase.</p>
            <button type="button" className="button" disabled={!isFront(corners)} onClick={() => setStep('shelves')}>
              Next <ArrowRight aria-hidden />
            </button>
          </Foot>
        </>
      )}
      {step === 'shelves' && (
        <Shelves picture={picture} corners={corners} rows={rows} boards={boards} onChange={(r, b) => (setRows(r), setBoards(b))} onNext={() => setStep('name')} />
      )}
      {step === 'name' && <Name library={library} photographed={Boolean(picture)} busy={busy} onSave={save} />}
    </main>
  );
}

const Foot = ({ children }: { children: ReactNode }) => <div className="place-new__foot">{children}</div>;

/** What a good photo of a bookcase looks like. */
function FrontHint() {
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
function useStage(width: number, height: number) {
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

function Corners({ picture, corners, onChange }: { picture: Picture; corners: Point[]; onChange: (corners: Point[]) => void }) {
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
  const line = corners.map(([x, y]) => `${x * box.width},${y * box.height}`).join(' ');
  return (
    <div className="stage" ref={ref}>
      {ready && (
        <div className="stage__picture" style={box}>
          <img src={picture.url} alt="The bookcase" draggable={false} />
          <svg width={box.width} height={box.height} aria-hidden>
            <path className="stage__shade" d={`M0 0H${box.width}V${box.height}H0Z M${line.replaceAll(' ', 'L')}Z`} fillRule="evenodd" />
            <polygon points={line} className={isFront(corners) ? 'stage__front' : 'stage__front is-bad'} />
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

interface ShelvesProps {
  picture?: Picture;
  corners: Point[];
  rows: number[];
  boards: number[];
  onChange: (rows: number[], boards: number[]) => void;
  onNext: () => void;
}

function Shelves({ picture, corners, rows, boards, onChange, onNext }: ShelvesProps) {
  const plain = { width: 300, height: clamp(rows.length * 74 + 40, 160, 520) };
  const { ref, box, at, ready } = useStage(picture?.width ?? plain.width, picture?.height ?? plain.height);
  const front: Point[] = useMemo(() => (picture ? corners : [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]]), [picture, corners]);
  const [to, from] = useMemo(() => {
    const m = fromSquare(front);
    return [m, inverse(m)];
  }, [front]);
  const [picked, setPicked] = useState<number>();
  const [held, setHeld] = useState<number>();
  const px = (x: number, y: number) => {
    const [a, b] = project(to, [x, y]);
    return `${a * box.width},${b * box.height}`;
  };
  const edges = [0, ...boards, 1];
  const setCount = (n: number) => {
    const count = clamp(n, 1, 15);
    onChange(
      Array.from({ length: count }, (_, i) => rows[i] ?? rows.at(-1) ?? 1),
      evenly(count),
    );
    setPicked(undefined);
    tick(8);
  };
  const setSections = (n: number) => {
    const sections = clamp(n, 1, 8);
    onChange(rows.map((r, i) => (picked === undefined || i === picked ? sections : r)), boards);
    tick(8);
  };
  const slide = (n: number, y: number) => {
    const [low, high] = [edges[n] + 0.03, edges[n + 2] - 0.03];
    onChange(rows, boards.map((b, i) => (i === n ? clamp(y, low, high) : b)));
  };
  const shown = picked === undefined ? (rows.every((r) => r === rows[0]) ? rows[0] : undefined) : rows[picked];
  return (
    <>
      <div className={`stage${picture ? '' : ' stage--plain'}`} ref={ref}>
        {ready && (
          <div className="stage__picture" style={box}>
            {picture && <img src={picture.url} alt="The bookcase" draggable={false} />}
            <svg width={box.width} height={box.height}>
              {rows.map((sections, r) => (
                <polygon
                  key={r}
                  className={`stage__shelf${picked === r ? ' is-picked' : ''}`}
                  points={[px(0, edges[r]), px(1, edges[r]), px(1, edges[r + 1]), px(0, edges[r + 1])].join(' ')}
                  onClick={() => setPicked(picked === r ? undefined : r)}
                  role="button"
                  aria-label={`${ordinal(r + 1)} shelf, ${plural(sections, 'section')}`}
                />
              ))}
              {rows.flatMap((sections, r) =>
                Array.from({ length: sections - 1 }, (_, s) => {
                  const [x1, y1] = px((s + 1) / sections, edges[r]).split(',');
                  const [x2, y2] = px((s + 1) / sections, edges[r + 1]).split(',');
                  return <line key={`${r}-${s}`} x1={x1} y1={y1} x2={x2} y2={y2} className="stage__board" />;
                }),
              )}
              <polygon points={[px(0, 0), px(1, 0), px(1, 1), px(0, 1)].join(' ')} className="stage__front" />
            </svg>
            {boards.map((y, n) => {
              const [ax, ay] = px(0, y).split(',').map(Number);
              const [bx, by] = px(1, y).split(',').map(Number);
              return (
                <button
                  key={n}
                  type="button"
                  className="boardline"
                  aria-label={`Board under the ${ordinal(n + 1)} shelf. Move it with the arrow keys`}
                  style={{ left: ax, top: ay, width: Math.hypot(bx - ax, by - ay), rotate: `${(Math.atan2(by - ay, bx - ax) * 180) / Math.PI}deg` }}
                  onKeyDown={(e) => {
                    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
                    if (step) (e.preventDefault(), slide(n, y + step * 0.004));
                  }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setHeld(n);
                    tick(8);
                  }}
                  onPointerMove={(e) => held === n && slide(n, project(from, at(e, e.currentTarget))[1])}
                  onPointerUp={() => setHeld(undefined)}
                  onPointerCancel={() => setHeld(undefined)}
                />
              );
            })}
          </div>
        )}
      </div>
      <Foot>
        <Stepper label="Shelves" value={rows.length} onChange={setCount} />
        <Stepper label={picked === undefined ? 'Sections side by side' : `Sections in the ${ordinal(picked + 1)} shelf`} value={shown} onChange={(n) => setSections(n)} />
        <p className="hint">{picture ? 'Drag the lines onto the boards. Tap a shelf to give it its own number of sections.' : 'Tap a shelf to give it its own number of sections.'}</p>
        <button type="button" className="button" onClick={onNext}>
          Next <ArrowRight aria-hidden />
        </button>
      </Foot>
    </>
  );
}

function Stepper({ label, value, onChange }: { label: string; value?: number; onChange: (value: number) => void }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" className="round" aria-label={`Fewer: ${label}`} onClick={() => onChange((value ?? 2) - 1)}>
        <Minus />
      </button>
      <output>{value ?? '–'}</output>
      <button type="button" className="round" aria-label={`More: ${label}`} onClick={() => onChange((value ?? 1) + 1)}>
        <Plus />
      </button>
    </div>
  );
}

function Name({ library, photographed, busy, onSave }: { library: Library; photographed: boolean; busy: boolean; onSave: (name: string, room: string, width?: number) => void }) {
  const rooms = library.data.rooms.map((r) => r.name);
  const [name, setName] = useState('');
  const [room, setRoom] = useState(rooms[0] ?? '');
  const [other, setOther] = useState(!rooms.length);
  const [width, setWidth] = useState('');
  const cm = Number(width.replace(',', '.'));
  const bad = width.trim() !== '' && !(cm >= 15 && cm <= 1500);
  return (
    <form
      className="page stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && room.trim() && !bad) onSave(name.trim(), room.trim(), width.trim() ? cm * 10 : undefined);
      }}
    >
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="White bookcase" autoFocus enterKeyHint="next" maxLength={80} />
      </label>
      <fieldset className="field">
        <legend>Room</legend>
        <div className="chips">
          {rooms.map((r) => (
            <button key={r} type="button" className="chip" aria-pressed={!other && r === room} onClick={() => (setRoom(r), setOther(false))}>
              {r}
            </button>
          ))}
          <button type="button" className="chip" aria-pressed={other} onClick={() => (setOther(true), setRoom(''))}>
            <Plus aria-hidden /> Another room
          </button>
        </div>
        {other && <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="Kids' room" aria-label="Name of the room" maxLength={80} />}
      </fieldset>
      <label className="field">
        <span>Width in centimetres, if you have a tape measure at hand</span>
        <input value={width} onChange={(e) => setWidth(e.target.value)} inputMode="decimal" placeholder="80" aria-invalid={bad} />
        <small>{photographed ? 'Outside edge to outside edge. The height follows from the photo. You can add this later.' : 'Outside edge to outside edge. You can add this later.'}</small>
      </label>
      <button type="submit" className="button" disabled={busy || !name.trim() || !room.trim() || bad}>
        {busy ? 'Saving' : photographed ? 'Add it and read the photo' : 'Add it'}
      </button>
    </form>
  );
}
