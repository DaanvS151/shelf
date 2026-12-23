/**
 * A new place for books. With a photo of the whole front the app knows where every shelf is,
 * and a first look from a distance starts at once; without one a drawing does until later.
 * A better photo of a place that is there already is taken here too.
 */
import { ArrowRight, Camera, Images, Minus, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, Offline } from '../api';
import { TopBar } from '../components/Bits';
import { NoCamera, PhotoButton } from '../components/Camera';
import { clamp, DOUBT, Foot, FrontHint, MarkCorners, START, useDoubt, usePicture, useStage, type Picture } from '../components/Front';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { sync } from '../data/store';
import type { Point, Unit } from '../data/types';
import { corners as cornersOf, fromSquare, inverse, isFront, project } from '../lib/geometry';
import { tick } from '../lib/hooks';
import { centimetres, LIKE_THIS } from '../lib/measure';
import { finish, go, useRoute } from '../lib/router';
import { capital, ordinal, plural } from '../lib/text';
import { Lost } from './BrowseScreens';

const PREVIEW = import.meta.env.MODE === 'demo';

type Step = 'photo' | 'corners' | 'shelves' | 'name';

/** What somebody typed about it. */
interface Named {
  name: string;
  room: string;
  /** The room is not one of those that are there. */
  other: boolean;
  width: string;
}

const evenly = (shelves: number) => Array.from({ length: shelves - 1 }, (_, n) => (n + 1) / shelves);

const NO_CONNECTION = 'No connection to the library at home. Try again when there is.';
const said = (error: unknown) => (error instanceof Offline ? NO_CONNECTION : (error as Error).message);

export default function NewPlaceScreen({ library, wanted }: { library: Library; wanted: string | null }) {
  const id = useRoute().query.get('unit');
  const unit = library.units.get(id ?? '');
  if (id && !unit) return <Lost />;
  return unit ? <BetterPhoto key={unit.id} unit={unit} wanted={wanted} /> : <NewPlace library={library} wanted={wanted} />;
}

/** How many steps back the first one is, or nothing when somebody has left. */
function useDeep(steps: string[], step: string) {
  const deep = useRef<number>(undefined);
  const at = steps.indexOf(step);
  useEffect(() => {
    deep.current = at;
    return () => void (deep.current = undefined);
  }, [at]);
  return deep;
}

/** The steps are done: this screen takes their place, and back leads to where they began. */
const leave = (to: string, deep: number) => (deep ? finish(to, deep) : go(to, { replace: true }));

/** Where its corners were in the photo before: people mostly stand in the same spot again. */
function cornersBefore({ photo, width, height }: Unit): Point[] {
  const were = photo && cornersOf([0, 0, width, height]).map((p): Point => {
    const [x, y] = project(photo.fromFace, p);
    return [clamp(x / photo.width, 0.02, 0.98), clamp(y / photo.height, 0.02, 0.98)];
  });
  return were && isFront(were) ? were : START;
}

/** A sharper photo of a bookcase that is in the library. The server finds the bookcase in it, or asks for its corners. */
function BetterPhoto({ unit, wanted }: { unit: Unit; wanted: string | null }) {
  const { picture, choose } = usePicture();
  const step = wanted === 'corners' && picture ? wanted : 'photo';
  const here = `/places/new?unit=${unit.id}`;
  const [corners, setCorners] = useState(() => cornersBefore(unit));
  const [busy, setBusy] = useState(false);
  const [unsent, setUnsent] = useState(false);
  const doubt = useDoubt(picture);
  const deep = useDeep(['photo', 'corners'], step);
  const name = capital(unit.name);
  const send = async (photo: Picture, marked?: Point[]) => {
    setBusy(true);
    setUnsent(false);
    try {
      const { scan } = await api.wholePhoto(unit.id, photo.sharp, marked);
      const gone = deep.current === undefined;
      if (scan) {
        const to = `/scan/${scan}`;
        tick([18, 60, 18]);
        if (gone) return void toast(`The photo of ${name} is being read`, { news: to, action: { label: 'Show it', run: () => go(to) } });
        return leave(to, deep.current!);
      }
      if (gone) return void toast(`I couldn't find ${name} in your photo. Take it again, and I'll ask where it is`, { news: here, action: { label: 'Take it', run: () => go(here) } });
      go(`${here}&step=corners`);
    } catch (error) {
      if (deep.current === undefined) return void toast(`The photo of ${name} hasn't arrived. ${said(error)}`, { news: here, action: { label: 'Send it again', run: () => void send(photo, marked) } });
      toast(said(error), { bad: true });
      setUnsent(true);
    }
    setBusy(false);
  };
  const take = async (file: File) => {
    setBusy(true);
    const photo = await choose(file);
    setCorners(cornersBefore(unit));
    if (photo) return send(photo); // also when they have left by now
    setBusy(false);
  };

  if (busy) {
    return (
      <main className="place-new">
        <div className="page saving" role="status">
          {picture && <img src={picture.url} alt="" />}
          <h1>{PREVIEW ? 'Getting the photo ready' : 'Sending the photo'}</h1>
          <p>{PREVIEW ? 'This takes a few seconds.' : 'It goes in full size, so this can take a minute. Keep the app open until it has arrived.'}</p>
        </div>
      </main>
    );
  }
  if (step === 'corners') {
    return (
      <main className="place-new">
        <TopBar title="Mark the four corners" back={here} />
        <MarkCorners
          picture={picture!}
          corners={corners}
          onChange={setCorners}
          unit={unit}
          doubt={doubt}
          how={`I can't tell where ${name} is in this photo. Drag the corners until the lines lie on its shelves.`}
          next="Read this photo"
          onNext={() => void send(picture!, corners)}
          onOther={(p) => void take(p)}
        />
      </main>
    );
  }
  return (
    <main className="place-new">
      <TopBar title="A better photo" back={`/unit/${unit.id}`} />
      <div className="page">
        {unsent && picture ? (
          <div className="stack">
            <img className="place-new__unsent" src={picture.url} alt="Your photo" />
            <p className="lead">This photo hasn't arrived yet.</p>
            <button type="button" className="button" onClick={() => void send(picture)}>
              Send it again
            </button>
          </div>
        ) : (
          <>
            <p className="lead">With a sharper photo of the whole of {name}, I can read more of its books. The books you scanned from close by stay as they are.</p>
            <FrontHint />
            <p>Stand straight in front of it in daylight, with all four corners in the picture, and set your camera to its highest resolution.</p>
            {PREVIEW && <p className="hint">This preview only reads the shelves you haven't scanned from close by yet.</p>}
          </>
        )}
        <TakePhoto onPhoto={(p) => void take(p)} soft={unsent} />
      </div>
    </main>
  );
}

/** With the camera, or one that was taken before. */
const TakePhoto = ({ onPhoto, soft = false }: { onPhoto: (photo: File) => void; soft?: boolean }) => (
  <div className="stack">
    <PhotoButton from="camera" onPhotos={([p]) => onPhoto(p)} className={`button${soft ? ' button--soft' : ''}`}>
      <Camera aria-hidden /> Take a photo
    </PhotoButton>
    <PhotoButton onPhotos={([p]) => onPhoto(p)} className="button button--soft">
      <Images aria-hidden /> Choose a photo
    </PhotoButton>
    <NoCamera />
  </div>
);

function NewPlace({ library, wanted }: { library: Library; wanted: string | null }) {
  const { picture, choose: open, forget } = usePicture();
  // The step is in the address, so the phone's back button goes one step back and nothing is lost.
  const step: Step = wanted === 'shelves' || wanted === 'name' || (wanted === 'corners' && picture) ? wanted : 'photo';
  const setStep = (next: Step) => go(`/places/new?step=${next}`);
  const [corners, setCorners] = useState(START);
  const [rows, setRows] = useState<number[]>([1, 1, 1, 1, 1]);
  const [boards, setBoards] = useState(evenly(5));
  const [busy, setBusy] = useState(false);
  const rooms = library.data.rooms.map((r) => r.name);
  const [named, setNamed] = useState<Named>({ name: '', room: rooms.length === 1 ? rooms[0] : '', other: !rooms.length, width: '' });
  const counted = useRef(false); // somebody said themselves how many shelves there are
  const doubt = useDoubt(picture, (shelves) => {
    if (!counted.current) (setRows(Array<number>(shelves).fill(1)), setBoards(evenly(shelves)));
  });
  const choose = async (file: File) => {
    if (!(await open(file)) || deep.current === undefined) return;
    setCorners(START);
    setStep('corners');
  };
  const deep = useDeep(picture ? ['photo', 'corners', 'shelves', 'name'] : ['photo', 'shelves', 'name'], step);
  const save = async () => {
    const name = capital(named.name.trim());
    const room = named.room.trim();
    const known = rooms.find((r) => r.toLowerCase() === room.toLowerCase());
    const cm = centimetres(named.width);
    setBusy(true);
    try {
      const made = await api.addPlace({ name, room: known ?? capital(room), rows, boards, width_mm: cm && cm * 10 }, picture?.sharp, picture && corners);
      tick([18, 60, 18]);
      await sync();
      const to = made.scan ? `/scan/${made.scan}` : `/unit/${made.unit}`;
      if (deep.current === undefined) return void toast(`${name} is in the library`, { news: to, action: { label: 'Show it', run: () => go(to) } });
      toast(`${name} is in the library`);
      leave(to, deep.current);
    } catch (error) {
      toast(said(error), { bad: true });
      setBusy(false);
    }
  };

  if (busy) {
    // Whatever step the phone's back button leads to: it is being made now, and it is made once.
    return (
      <main className="place-new">
        <div className="page saving" role="status">
          {picture && <img src={picture.url} alt="" />}
          <h1>Saving {capital(named.name.trim())}</h1>
          <p>{picture ? 'The photo is cut into shelves. This takes a few seconds.' : 'This takes a moment.'}</p>
        </div>
      </main>
    );
  }
  const title = { photo: 'A new place', corners: 'Mark the four corners', shelves: 'How many shelves?', name: 'What is it called?' }[step];
  return (
    <main className="place-new">
      <TopBar title={title} back="/scan" />
      {step === 'photo' && (
        <div className="page">
          <p className="lead">A bookcase, a shelf above a bed, a box in the garage: any place that holds books.</p>
          <FrontHint />
          <p>Stand straight in front of it, with all four corners in the picture and the light behind you.</p>
          <div className="stack">
            <TakePhoto onPhoto={(p) => void choose(p)} />
            <button type="button" className="textlink" onClick={() => (forget(), setStep('shelves'))}>
              Continue without a photo
            </button>
          </div>
        </div>
      )}
      {step === 'corners' && picture && (
        <MarkCorners
          picture={picture}
          corners={corners}
          onChange={setCorners}
          doubt={doubt}
          how="Drag each corner to the outside edge of the bookcase."
          next={
            <>
              Next <ArrowRight aria-hidden />
            </>
          }
          onNext={() => setStep('shelves')}
          onOther={(p) => void choose(p)}
        />
      )}
      {step === 'shelves' && (
        <Shelves doubt={doubt} picture={picture} corners={corners} rows={rows} boards={boards} onChange={(r, b) => ((counted.current = true), setRows(r), setBoards(b))} onNext={() => setStep('name')} />
      )}
      {step === 'name' && <Name doubt={doubt} rooms={rooms} named={named} onChange={setNamed} photographed={Boolean(picture)} onSave={() => void save()} />}
    </main>
  );
}

interface ShelvesProps {
  doubt: boolean;
  picture?: Picture;
  corners: Point[];
  rows: number[];
  boards: number[];
  onChange: (rows: number[], boards: number[]) => void;
  onNext: () => void;
}

function Shelves({ doubt, picture, corners, rows, boards, onChange, onNext }: ShelvesProps) {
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
        {doubt && <p role="status">{DOUBT}</p>}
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

interface NameProps {
  doubt: boolean;
  rooms: string[];
  named: Named;
  photographed: boolean;
  onChange: (named: Named) => void;
  onSave: () => void;
}

function Name({ doubt, rooms, named, photographed, onChange, onSave }: NameProps) {
  const { name, room, other, width } = named;
  const [told, setTold] = useState(false); // not while somebody is still typing
  const say = (more: Partial<Named>) => onChange({ ...named, ...more });
  const wrong = width.trim() !== '' && centimetres(width) === undefined;
  const missing = !name.trim() ? 'Give it a name first' : room.trim() ? undefined : other ? 'Name the room too' : 'Choose the room first';
  return (
    <form
      className="page stack"
      onSubmit={(e) => {
        e.preventDefault();
        setTold(true);
        if (!missing && !wrong) onSave();
      }}
    >
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(e) => say({ name: e.target.value })} placeholder="White bookcase" autoFocus={!name} autoCapitalize="sentences" autoComplete="off" enterKeyHint="next" maxLength={80} />
      </label>
      <fieldset className="field">
        <legend>Room</legend>
        <div className="chips">
          {rooms.map((r) => (
            <button key={r} type="button" className="chip" aria-pressed={!other && r === room} onClick={() => say({ room: r, other: false })}>
              {r}
            </button>
          ))}
          <button type="button" className="chip" aria-pressed={other} onClick={() => !other && say({ room: '', other: true })}>
            <Plus aria-hidden /> Another room
          </button>
        </div>
        {other && <input value={room} onChange={(e) => say({ room: e.target.value })} placeholder="Kids' room" aria-label="Name of the room" autoFocus={rooms.length > 0 && !room} autoCapitalize="sentences" autoComplete="off" maxLength={80} />}
      </fieldset>
      <label className="field">
        <span>Width in centimetres, if you have a tape measure at hand</span>
        <input
          value={width}
          onChange={(e) => (setTold(false), say({ width: e.target.value }))}
          onBlur={() => setTold(true)}
          inputMode="decimal"
          autoComplete="off"
          placeholder="80"
          aria-invalid={told && wrong}
        />
        {told && wrong ? (
          <small className="is-bad">{LIKE_THIS}. You can also leave it empty.</small>
        ) : (
          <small>{photographed ? 'Measure from outside edge to outside edge. I work out the height from the photo. You can add this later.' : 'Measure from outside edge to outside edge. You can add this later.'}</small>
        )}
      </label>
      {doubt && <p role="status">{DOUBT}</p>}
      <button type="submit" className="button" disabled={Boolean(missing)}>
        {missing ?? (photographed ? 'Add it and read the photo' : 'Add it')}
      </button>
    </form>
  );
}
