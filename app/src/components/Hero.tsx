/** The first thing on the first screen: a whole bookcase in its room. A picture at once, and the room itself when the phone has time for it. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { api, picture } from '../api';
import { useSharp, whenQuiet } from '../lib/sharp';
import type { Library } from '../data/library';
import type { Unit } from '../data/types';
import { broke, factsOf, missed, note } from '../lib/diary';
import { project } from '../lib/geometry';
import { atRest, typing, useSize } from '../lib/hooks';
import { ahead, loadExplore } from '../lib/parts';
import { reducedMotion } from '../lib/router';
import { contents, covered, lay, nowIs, roomName, seenIn, stillOf, type Frame } from '../lib/view';
import { lately, leave, room, showUnit, standsThere, take, wake, type Kept } from '../twin/kept';
import type { Time } from '../twin/light';
import type { Hooks, Stage } from '../twin/stage';
import { Link } from './Bits';
import { UnitDrawing } from './Pickers';

const PREVIEW = import.meta.env.MODE === 'demo';
const LEANS = 34; // seconds, and then it is a picture again until somebody comes back to it
const NOTHING: Hooks = { pick: () => {}, open: () => {}, touched: () => {}, say: () => {}, met: () => {}, table: () => {}, speak: () => {}, light: () => {}, at: () => {} };

/** Whether something may move here by itself, and fetch what it needs for that. */
const mayMove = () => !reducedMotion() && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

export function Hero({ library }: { library: Library }) {
  const { units } = library.data;
  const [strip, { width, height }, row] = useSize<HTMLDivElement>();
  const [at, setAt] = useState(() => Math.max(0, units.findIndex((u) => u.id === lately.unit)));
  const [near, setNear] = useState(at); // under a finger, it can be the next one already
  const time = useHour();
  const unit = units[at] ?? units[0];
  const several = units.length > 1;
  // On a wide screen the words stand beside the picture, and nothing lies over it (screens.css).
  const beside = width < innerWidth - 100;
  const frame = useMemo<Frame>(() => {
    const foot = several ? 44 : 0;
    return beside ? { width, height, top: 24, bottom: 20 + foot, side: 24 } : { width, height, top: 48, bottom: 28 + foot, side: 10 };
  }, [width, height, beside, several]);
  const slots = useRef<(HTMLElement | null)[]>([]);
  const seat = useMemo(() => covered(seenIn(unit, time), frame), [unit.width, unit.height, unit.view, time, frame]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = useLive(library, unit, seat, () => slots.current[at]);

  useLayoutEffect(() => {
    if (width && row.current) row.current.scrollLeft = at * width;
    // Only where it stands when the size of the screen changes; a finger does the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);
  const passed = useRef<ReturnType<typeof setTimeout>>(undefined);
  const scrolled = ({ currentTarget: { scrollLeft, clientWidth } }: UIEvent<HTMLElement>) => {
    const next = Math.round(scrollLeft / clientWidth);
    setNear(next);
    clearTimeout(passed.current);
    passed.current = setTimeout(() => units[next] && setAt(next), 90); // the one it comes to rest at
  };
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tab = tabs.current?.children[near] as HTMLElement | undefined;
    if (tab) tabs.current!.scrollTo({ left: tab.offsetLeft - (tabs.current!.clientWidth - tab.offsetWidth) / 2 }); // with more rooms than fit
  }, [near]);
  const choose = (n: number) => row.current?.scrollTo({ left: n * width, behavior: reducedMotion() ? 'instant' : 'smooth' });

  return (
    <section className="hero" aria-label="The rooms">
      <div className="hero__rooms" ref={strip} onScroll={scrolled}>
        {units.map((u, n) => (
          <Link key={u.id} to={`/explore?unit=${u.id}`} className="hero__room" aria-label={`Step into the ${roomName(library, u).toLowerCase()}`} tabIndex={n === at ? undefined : -1} draggable={false} onPointerDown={() => ahead(loadExplore)}>
            {width > 0 && <Picture unit={u} time={time} frame={frame} />}
            <span ref={(el) => void (slots.current[n] = el)} className={`hero__live${live === u.id ? ' is-ready' : ''}`} aria-hidden />
          </Link>
        ))}
      </div>
      {several && (
        <div className="hero__choice" ref={tabs} role="tablist" aria-label="Rooms">
          {units.map((u, n) => (
            <button key={u.id} type="button" role="tab" aria-selected={n === near} onClick={() => choose(n)}>
              {roomName(library, u)}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Day or evening: as somebody chose in the 3D view, and as it is now when they come back to the app hours later. */
function useHour(): Time {
  const [time, setTime] = useState<Time>(() => room()?.stage.time ?? nowIs());
  useEffect(() => {
    let was = nowIs();
    const look = () => {
      if (document.hidden || was === nowIs()) return;
      setTime((was = nowIs()));
    };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  return time;
}

/** When the line is free, and then the phone too. Gives what calls it off. */
function whenFree(work: () => void): () => void {
  let off = false;
  let callOff = (): void => void (off = true);
  void whenQuiet().then(() => off || (callOff = atRest(work)));
  return () => callOff();
}

/** Puts the room itself in the place of its picture. Gives the bookcase that can be seen like that. */
function useLive(library: Library, unit: Unit, frame: Frame, slot: () => HTMLElement | null | undefined) {
  const [live, setLive] = useState(() => (mayMove() && standsThere(unit.id) ? unit.id : undefined));
  const mine = useRef<Kept>(undefined);
  const latest = useRef(frame);
  latest.current = frame;
  const holds = contents(library, unit);
  const known = frame.width > 0;

  useLayoutEffect(() => {
    const place = slot();
    if (!known || !place || !mayMove()) return;
    let wanted = false;
    let leaned = false;
    let sees = false;
    let callOff = () => {};
    const hooks: Hooks = {
      ...NOTHING,
      rests: () => {
        setLive(unit.id); // only now it is the same as its picture
        if (leaned) return;
        leaned = true;
        setTimeout(() => wanted && mine.current?.stage.lean(LEANS), 900);
      },
    };
    const look = () => {
      if (!mine.current) return;
      if (sees && !typing()) return wake(mine.current, hooks);
      mine.current.stage.sleep();
      leaned = false;
    };
    const watch = new IntersectionObserver(
      (seen) => {
        sees = seen.at(-1)!.intersectionRatio > 0.2;
        callOff();
        if (mine.current) look();
        else if (sees) callOff = whenFree(fetch); // nobody waits for it while they are further down
      },
      { threshold: 0.2 },
    );
    const dark = () => setLive(undefined); // the browser took the drawing board away: its picture, until it is back
    const start = (Made?: typeof Stage) => {
      if (!wanted || mine.current) return;
      try {
        mine.current = take(hooks, Made);
      } catch (error) {
        note('refused', { what: '3D', why: factsOf(error).says ?? factsOf(error).what });
        return; // no 3D here: the picture does
      }
      const { stage, canvas } = mine.current;
      canvas.tabIndex = -1;
      canvas.addEventListener('webglcontextlost', dark);
      place.append(canvas);
      stage.asPicture(latest.current);
      showUnit(mine.current, library, unit, true).catch((error: unknown) => (console.warn(error), broke(error, 'the room at home')));
      if (Made) look(); // it took a moment to come, and they may have scrolled on
    };
    const begin = () => {
      wanted = true;
      if (standsThere(unit.id)) start();
      else setLive(undefined);
      watch.observe(place);
    };
    const fetch = () => {
      ahead(loadExplore);
      void import('../twin/stage').then(({ Stage }) => start(Stage), missed('the 3D part'));
    };
    const end = () => {
      wanted = leaned = false;
      callOff();
      watch.disconnect();
      mine.current?.canvas.removeEventListener('webglcontextlost', dark);
      if (mine.current) leave(mine.current);
      mine.current = undefined;
    };
    // With another app in front it is left alone like when somebody goes to another screen, and after a while it goes.
    const seen = () => (end(), document.hidden || begin());
    begin();
    document.addEventListener('visibilitychange', seen);
    for (const event of ['focusin', 'focusout']) document.addEventListener(event, look);
    return () => {
      end();
      document.removeEventListener('visibilitychange', seen);
      for (const event of ['focusin', 'focusout']) document.removeEventListener(event, look);
    };
    // The library is new after every change; only what stands on this bookcase matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit.id, holds, known]);

  useEffect(() => {
    mine.current?.stage.asPicture(frame);
  }, [frame]);
  return live;
}

/** What there is of it: its room as the 3D view drew it, or its photo, or a drawing of its shelves. */
function Picture({ unit, time, frame }: { unit: Unit; time: Time; frame: Frame }) {
  const [lost, setLost] = useState<string>();
  const still = stillOf(unit, time);
  useSharp(800, [still ? undefined : unit.photo?.image]);
  if (still && still !== lost) return <img src={picture(still)} alt="" style={lay(seenIn(unit, time), covered(seenIn(unit, time), frame))} decoding="sync" fetchPriority="high" draggable={false} onError={() => setLost(still)} />;
  if (!unit.photo) return <UnitDrawing unit={unit} />;
  const { image, width, height, fromFace } = unit.photo;
  const [x, y] = project(fromFace, [unit.width / 2, unit.height / 2]);
  return <img className="hero__photo" src={picture(image, 800)} alt="" style={{ objectPosition: `${(x / width) * 100}% ${(y / height) * 100}%` }} draggable={false} />;
}

/** The same picture while the 3D view gets ready, where that will have the bookcase. `top` and `bottom`: what lies over it. */
export function StillRoom({ unit, time, top, bottom }: { unit: Unit; time: Time; top: number; bottom: number }) {
  const [box, { width, height }] = useSize<HTMLDivElement>();
  // Not a newer one: the room can make that while this goes away over it.
  const [still, seen] = useMemo(() => [stillOf(unit, time), seenIn(unit, time)] as const, [unit.id, time]); // eslint-disable-line react-hooks/exhaustive-deps
  const free = { width, height, top: top + 8, bottom: bottom + 8, side: 8 }; // as `firstView` in twin/place.ts leaves it
  return (
    <div className="twin__still" ref={box}>
      {!still ? <UnitDrawing unit={unit} /> : width > 0 && <img src={picture(still)} alt="" style={lay(seen, free)} />}
    </div>
  );
}

/** The 3D view while its own part of the app is still on its way: the same picture, between bars as high as they will be (twin.css). */
export function RoomAhead({ library, query }: { library: Library; query: URLSearchParams }) {
  const { units } = library.data;
  const holds = library.shelves.get(library.items.get(query.get('item') ?? '')?.shelf ?? '')?.unit.id;
  const unit = library.units.get(holds ?? query.get('unit') ?? lately.unit ?? '') ?? units[0];
  const top = units.length > 1 && innerHeight > 480 ? 108 : 60;
  useEffect(() => {
    if (PREVIEW && unit) ahead(() => api.spines(unit.id)); // the largest file it needs comes along with the 3D itself
  }, [unit?.id]);
  return (
    <main className="twin" aria-busy>
      {unit && (
        <div className="twin__wait">
          <StillRoom unit={unit} time={room()?.stage.time ?? nowIs()} top={top} bottom={58} />
        </div>
      )}
    </main>
  );
}
