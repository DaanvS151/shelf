/**
 * Finding one book: point the camera at the whole bookcase and it lights up, while you move. The phone does this itself: it
 * knows what the front of each bookcase looks like and where on it every book stands (find/). Where the camera can't be used
 * it is a photo that is looked at in the same way, and until there is one, the drawing says where to go.
 */
import { Camera as CameraIcon, Images, MoveRight, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Finder, isLive, NoCamera, PhotoButton, TorchButton, useCamera } from '../components/Camera';
import { Cover } from '../components/Cover';
import { UnitDrawing } from '../components/Pickers';
import { bringBack } from '../components/Seen';
import { SoundButton } from '../components/Talker';
import type { Library } from '../data/library';
import type { Copy, Id, Item, Unit } from '../data/types';
import { shapeOf } from '../find/front';
import { eyeFor, looksOfAll, placesOf } from '../find/ready';
import { hint, type Hint } from '../find/told';
import type { Seen } from '../find/work';
import { neighbours, whereToLook } from '../lib/finding';
import { tick } from '../lib/hooks';
import { takeOut } from '../lib/placing';
import { goBack, reducedMotion } from '../lib/router';
import { capital, shelfFirst } from '../lib/text';
import { hush, speak, warmUp } from '../lib/voice';
import { paint } from '../find/paint';
import '../styles/find.css';

/** The longest side of the picture that is looked at. More of it only takes longer. */
const LONG = 640;
const LONG_PHOTO = 800;
/** What was seen stays on the screen for a moment when a picture is missed, or the words would flicker. */
const STAYS = 700; // ms
const DOUBTS = 1500; // ms
/** When there is no answer at all for so long, the live picture comes back by itself. */
const LATE = 1200; // ms
/** Without the bookcase in sight for so long, it may be another one: then the others are learnt too. */
const ELSEWHERE = 1500; // ms
/** Until the pictures of the spines are asked for once more. */
const AGAIN = 4000; // ms
/** From here on the phone is too slow to show only the pictures that were looked at. */
const SLOW = 90; // ms
/** So many looks at a photo, each a little different, before it is given up. */
const LOOKS = 10;

const fitted = (w: number, h: number, long: number) => {
  const by = Math.min(1, long / Math.max(w, h));
  return { resizeWidth: Math.round((w * by) / 4) * 4, resizeHeight: Math.round((h * by) / 4) * 4, resizeQuality: 'medium' as const };
};

export default function FindScreen({ library, wanted, asked }: { library: Library; wanted: Id; asked?: Id }) {
  const book = library.book(wanted);
  // The library is another one after every sync. Only when something changed about these books or bookcases it starts afresh.
  const now = useMemo(() => placesOf(library, book?.copies ?? [], asked), [library, book, asked]);
  const places = useSame(now, JSON.stringify(now.map(({ copy, item, unit }) => [copy.id, copy.status, item.id, item.box, item.lean, unit.id])));
  const looks = useMemo(() => looksOfAll(library), [library]);
  const [tries, setTries] = useState(0);
  const broke = useRef(0);
  const { eye, first, others } = useMemo(() => eyeFor(library, places), [places, looks, tries]);
  const [known, setKnown] = useState<Promise<void>>();
  const knows = known === first;
  useEffect(() => {
    let on = true;
    let later: ReturnType<typeof setTimeout> | undefined;
    first.then(
      () => on && setKnown(first),
      () => on && (later = setTimeout(() => setTries((n) => n + 1), AGAIN)), // the spines couldn't be fetched
    );
    return () => {
      on = false;
      clearTimeout(later);
    };
  }, [first]);
  useEffect(() => hush, []);

  const camera = useCamera();
  const { state, video } = camera;
  const view = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<ImageBitmap>();
  const [told, setTold] = useState<Hint>({ is: 'nothing' });
  const [failed, setFailed] = useState(false);
  const said = useRef(new Set<string>());
  /** The picture on the canvas is the one to look at, and not the video under it. */
  const [held, setHeld] = useState(false);

  const certain = useRef({ at: -Infinity, of: '' });
  /** Nothing is seen, and nothing is left of what was. */
  const clear = useCallback(() => {
    certain.current = { at: -Infinity, of: '' };
    const canvas = view.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    delete canvas?.dataset.lit;
    setHeld(false);
    setTold((was) => (was.is === 'nothing' ? was : { is: 'nothing' }));
  }, []);
  const show = useCallback(
    (picture: ImageBitmap | undefined, size: { w: number; h: number }, seen: Seen, whole: boolean) => {
      const now = hint(seen, size, places[0]?.unit.id);
      // One picture in which it isn't certain is no reason to take it back, as long as it is about the same book.
      const of = 'n' in now ? `${now.on} ${now.n}` : '';
      if (now.is === 'there') certain.current = { at: performance.now(), of };
      else if (now.is === 'about' && certain.current.of === of && performance.now() - certain.current.at < DOUBTS) now.is = 'there';
      if (view.current) paint(view.current, picture, size, seen, now, whole);
      return now;
    },
    [places],
  );

  // ------------------------------------------------------------------------ live
  useEffect(() => {
    if (state !== 'on' || !knows || photo || !places.length) return;
    let on = true;
    let last = 0;
    let usual = 30;
    let missing = performance.now();
    let late: ReturnType<typeof setTimeout> | undefined;
    eye.forget();
    const next = () => new Promise<void>((done) => {
      const v = video.current;
      if (v && 'requestVideoFrameCallback' in v) v.requestVideoFrameCallback(() => done());
      else requestAnimationFrame(() => done());
      setTimeout(done, 250); // a picture that doesn't come may not stop it
    });
    const run = async () => {
      while (on) {
        await next();
        const v = video.current;
        if (!on || !v?.videoWidth || document.hidden) continue;
        const began = performance.now();
        const picture = await createImageBitmap(v).catch(() => undefined);
        if (!picture) continue;
        const to = fitted(picture.width, picture.height, LONG);
        const small = await createImageBitmap(picture, to).catch(() => undefined);
        const seen = small && (await eye.see(small));
        const took = performance.now() - began;
        if (!on || !seen) {
          picture.close();
          continue;
        }
        if (seen.on) {
          usual += 0.1 * (Math.min(took, 300) - usual);
          const now = show(usual < SLOW ? picture : undefined, { w: to.resizeWidth, h: to.resizeHeight }, seen, false);
          setHeld(usual < SLOW);
          setTold((was) => (same(was, now) ? was : now));
          missing = last = performance.now();
          clearTimeout(late);
          late = setTimeout(clear, LATE);
        } else {
          certain.current.of = '';
          if (performance.now() - last > STAYS) clear();
          if (performance.now() - missing > ELSEWHERE) {
            missing = Infinity;
            void others();
          }
        }
        picture.close();
        if (eye.broken) return broke.current++ < 3 ? setTries((n) => n + 1) : undefined;
      }
    };
    void run();
    return () => {
      on = false;
      clearTimeout(late);
      clear();
    };
  }, [state, knows, photo, eye, others, video, show, clear, places]);

  // ----------------------------------------------------------------------- a photo
  useEffect(() => {
    if (!photo || !knows) return;
    let on = true;
    const look = async () => {
      setFailed(false);
      clear();
      said.current.clear();
      eye.forget();
      const to = fitted(photo.width, photo.height, LONG_PHOTO);
      const size = { w: to.resizeWidth, h: to.resizeHeight };
      show(photo, size, { n: 0, marks: [] }, true);
      let best: Seen | undefined;
      for (let n = 0, more = LOOKS; n < more && on; n++) {
        if (n === 3 && !best) await others();
        const seen = await eye.see(await createImageBitmap(photo, to));
        if (seen.on && !best) more = Math.max(n + 9, more); // it gets more exact when it looks longer
        if (seen.on) best = seen;
        if (seen.on && n > 9) break;
      }
      if (!on) return;
      if (!best) return setFailed(true);
      setTold(show(photo, size, best, true));
    };
    look().catch(() => on && setFailed(true));
    return () => {
      on = false;
    };
  }, [photo, knows, eye, others, show, clear]);
  const photographed = async ([file]: File[]) => {
    warmUp();
    const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => undefined);
    if (!picture) clear();
    setFailed(!picture);
    setPhoto(picture);
  };

  // ------------------------------------------------------------------------ words
  const here = places.filter((p) => p.unit.id === told.on);
  const at = 'n' in told ? here[told.n ?? 0] : undefined;
  const target = at ?? here[0] ?? places[0];
  const words = target ? wordsFor(library, wanted, told, target, told.on ? library.units.get(told.on) : undefined) : undefined;
  useEffect(() => {
    if ((told.is !== 'there' && told.is !== 'about') || !at) return;
    // Once that it is about here, once that it is there, and nothing when it begins to doubt again.
    const there = `there ${at.item.id}`;
    const key = `${told.is} ${at.item.id}`;
    if (said.current.has(there) || said.current.has(key)) return;
    said.current.add(key);
    tick(30);
    hush();
    if (words) void speak(`${words.head}. ${words.line ?? ''}`);
  }, [told.is, at?.item.id]);

  const take = ({ id }: Copy) => {
    const copy = book?.copies.find((c) => c.id === id);
    if (!copy) return;
    if (copy.status === 'on_shelf') takeOut(library, copy);
    else bringBack(library, copy, true);
    goBack(`/book/${wanted}?copy=${copy.id}`);
  };
  if (!book) return null;
  const title = book.work.title;
  const live = !photo && (state === 'on' || (state === 'starting' && isLive()));
  const found = told.is === 'there' || told.is === 'about';
  const { line } = whereToLook(library, wanted, asked);
  const waits = photo && !told.on && !failed;
  return (
    <main className={`lens find${live ? ' is-live' : ''}${held ? ' is-held' : ''}`}>
      <Finder camera={camera}>
        <Held view={view} photo={Boolean(photo)} is={told.is} />
        {told.is === 'aside' && (
          <span className="find__way" style={{ '--turn': `${Math.atan2(told.way[1], told.way[0])}rad` } as CSSProperties} aria-hidden>
            <MoveRight />
          </span>
        )}
        {live && !told.on && <span className="find__frame" aria-hidden />}
        {waits && <span className="lens__reading" aria-hidden />}
        {!live && !photo && target && (
          <div className="finder__none find__none">
            <Where unit={target.unit} item={target.item} />
          </div>
        )}
        <div className="finder__top">
          {photo && (
            <button type="button" className="round" aria-label="Back" onClick={() => (setPhoto(undefined), clear(), setFailed(false))}>
              <X />
            </button>
          )}
          <span className="finder__say">{live && !told.on && target && (knows ? `Looking. Point at the whole ${target.unit.name.toLowerCase()}` : 'One moment')}</span>
          <span className="finder__more">
            <SoundButton />
          </span>
        </div>
      </Finder>
      <div className="lens__panel">
        <section className={`sought${found ? ' is-found' : ''}`} aria-live="polite">
          <Cover title={title} author={book.authors[0]?.name} image={book.front} colour={target?.item.colour} width={44} />
          <div>
            <h2>{failed ? 'I can’t place this photo' : waits ? 'Looking' : (told.on && words?.head) || title}</h2>
            <p>{failed ? 'Stand back, so the whole bookcase is in the picture, and hold the phone upright.' : (told.on && words?.line) || line}</p>
          </div>
        </section>
        <div className="lens__controls find__controls">
          {at && found && (
            <button type="button" className="button button--light" onClick={() => take(at.copy)}>
              {at.copy.status === 'on_shelf' ? 'I’m taking it' : 'It’s back'}
            </button>
          )}
          {!live && (
            <>
              <PhotoButton from="camera" onPhotos={photographed} className={`button ${found ? 'button--dim' : 'button--light'}`}>
                <CameraIcon aria-hidden /> {photo ? 'Another photo' : 'Take a photo'}
              </PhotoButton>
              {!photo && (
                <PhotoButton onPhotos={photographed} className="button button--dim">
                  <Images aria-hidden /> Choose a photo
                </PhotoButton>
              )}
              {!photo && <NoCamera />}
            </>
          )}
          {live && <TorchButton camera={camera} />}
        </div>
      </div>
    </main>
  );
}

/** The same thing for as long as it says the same. */
function useSame<T>(value: T, says: string): T {
  const kept = useRef({ value, says });
  if (kept.current.says !== says) kept.current = { value, says };
  return kept.current.value;
}

const same = (a: Hint, b: Hint) => JSON.stringify(a) === JSON.stringify(b);

const Held = ({ view, photo, is }: { view: RefObject<HTMLCanvasElement | null>; photo: boolean; is: Hint['is'] }) => (
  <canvas ref={view} className={`find__view${photo ? ' is-photo' : ''}`} data-is={is} role="img" aria-label={is === 'there' ? 'The book is lit up' : 'The bookcase'} />
);

/** Where in the bookcase it stands, drawn. */
function Where({ unit, item }: { unit: Unit; item: Item }) {
  const shape = shapeOf(item);
  return (
    <div className="find__map">
      <UnitDrawing unit={unit} at={item.shelf} />
      {shape && (
        <svg viewBox={`-20 -20 ${unit.width + 40} ${unit.height + 40}`} aria-hidden>
          <circle className={reducedMotion() ? '' : 'is-alive'} cx={(shape[0][0] + shape[2][0]) / 2} cy={(shape[0][1] + shape[2][1]) / 2} r={unit.height / 14} />
          <polygon points={shape.map((p) => p.join(',')).join(' ')} />
        </svg>
      )}
    </div>
  );
}

const pair = (names: string[]) => (names.length > 1 ? `between ${names[0]} and ${names[1]}` : `beside ${names[0]}`);

function wordsFor(library: Library, work: Id, told: Hint, { item, unit }: { item: Item; unit: Unit }, seen?: Unit): { head: string; line?: string } | undefined {
  const names = neighbours(library, item).map((b) => b.title);
  const volume = library.bookOf(item);
  const inside = volume && volume.work.id !== work ? `inside ${volume.work.title}` : '';
  const beside = names.length ? pair(names) : '';
  const where = capital([inside, beside].filter(Boolean).join(', ')) || capital(shelfFirst(item.where.shelf));
  switch (told.is) {
    case 'there':
      return { head: 'There it is', line: where };
    case 'about':
      return { head: 'About here', line: names.length ? `Look ${beside}` : where };
    case 'aside':
      return { head: capital([told.way[1] < 0 ? 'higher up' : told.way[1] > 0 ? 'lower down' : '', told.way[0] < 0 ? 'to the left' : told.way[0] > 0 ? 'to the right' : ''].filter(Boolean).join(', ')), line: capital(shelfFirst(item.where.shelf)) };
    case 'other':
      return { head: 'Not this bookcase', line: `This is the ${seen?.name.toLowerCase() ?? 'other one'}. It’s in the ${unit.name.toLowerCase()} in the ${item.where.room}` };
    case 'nothing':
      return undefined;
  }
}
