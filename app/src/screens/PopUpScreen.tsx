/** A book as a pop-up: it lies on a table, opens, and what is in it stands up between the pages (popup/stage.ts). */
import { ArrowLeft, ArrowRight, MapPin, Moon, RotateCcw, Sun, Volume2, VolumeX, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { bytes, HttpError, picture } from '../api';
import { Empty, Link, placeLine, statusLine, TopBar } from '../components/Bits';
import { clothFor, inkOn } from '../components/Cover';
import type { Book, Library } from '../data/library';
import type { Item } from '../data/types';
import { factsOf, missed, note as writeDown } from '../lib/diary';
import { tick } from '../lib/hooks';
import { keep } from '../lib/keep';
import { printed } from '../lib/printed';
import { recipeFor } from '../lib/popup';
import { go, goBack, reducedMotion } from '../lib/router';
import { hurry } from '../lib/sharp';
import { canSpeak, hush, settings, speak, warmUp } from '../lib/voice';
import { tell } from '../lib/whatnext';
import { compose, Stage } from '../popup';
import type { Opening } from '../popup/recipe';
import { Sounds } from '../twin/decor/sound';

type Phase = 'making' | 'ready' | 'unknown' | 'failed';

const lightOf = ({ time }: Opening) => (time === 'night' ? 'night' : 'day');

export default function PopUpScreen({ library, id }: { library: Library; id: string }) {
  const book = library.book(id);
  if (!book) {
    return (
      <main>
        <TopBar />
        <Empty title="This book isn't in the library any more" />
      </main>
    );
  }
  return <PopUp library={library} book={book} />;
}

function PopUp({ library, book }: { library: Library; book: Book }) {
  const { work } = book;
  const copy = book.copies.find((c) => library.placeOf(c)) ?? book.copies[0];
  const item = copy && library.placeOf(copy);

  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>(undefined);
  const [phase, setPhase] = useState<Phase>('making');
  const [flat, setFlat] = useState(false); // no 3D on this device: then only the words
  const [openings, setOpenings] = useState<Opening[]>([]);
  const [at, setAt] = useState(0);
  const [been, setBeen] = useState(false); // it has been open
  const [tries, setTries] = useState(0);
  const [why, setWhy] = useState('');
  const [aloud, setAloud] = useState(false);
  const [fresh, setFresh] = useState(() => !keep.get('popped')); // they haven't tapped anything yet
  const [tag, setTag] = useState<{ name: string; x: number; y: number; n: number }>();
  const sounds = useRef<Sounds>(undefined);
  const count = openings.length;

  // ------------------------------------------------------------------------------ the book itself

  const relight = useRef((_n: number) => {});
  relight.current = (n: number) => {
    const opening = openings[n];
    if (!opening) return;
    const next: Opening = { ...opening, time: lightOf(opening) === 'night' ? 'day' : 'night' };
    setOpenings(openings.map((o, k) => (k === n ? next : o)));
    stage.current?.replace(n, compose(next, `${work.id}${n}`));
    tick();
  };

  useEffect(() => {
    let gone = false;
    let mine: Stage | undefined;
    const put = () => {
      const { clientWidth: wide, clientHeight: high } = canvas.current!;
      const [top, words] = [head.current?.offsetHeight ?? 0, foot.current];
      // On a phone held sideways the words stand next to the book.
      const beside = words && words.offsetLeft > wide / 3 ? wide - words.offsetLeft : 0;
      mine?.resize(wide, high, Math.min(devicePixelRatio || 1, 2.25), beside ? 0 : top, beside ? 0 : (words?.offsetHeight ?? 0), beside);
    };
    const size = new ResizeObserver(put);
    const watch = () => (document.hidden ? (mine?.stop(), hush()) : mine?.run());
    const lean = ({ beta, gamma }: DeviceOrientationEvent) => void (beta !== null && gamma !== null && mine?.lean(beta, gamma));
    const calm = reducedMotion();
    void (async () => {
      const noise = (sounds.current = new Sounds());
      const { cover, tall } = await frontOf(book, item);
      if (gone) return;
      try {
        mine = stage.current = new Stage(canvas.current!, { tall, cover, cloth: item?.colour ?? clothFor(work.title) }, {
          at: setAt,
          sun: (n) => relight.current(n),
          sound: (what, much) => {
            if (what === 'turn') noise.puff({ low: 700, high: 2600, loud: 0.05 * much, attack: 0.12, decay: 0.4 });
            else if (what === 'land') noise.puff({ low: 1400, high: 500, loud: 0.05 * much, attack: 0.004, decay: 0.09 });
            else tick(), noise.puff({ low: 1800, high: 3600, loud: 0.045, attack: 0.005, decay: 0.12 });
          },
          touched: (name, x, y) => {
            if (!name) return setTag(undefined);
            keep.set('popped', 'yes');
            setFresh(false);
            setTag((was) => ({ name: name[0].toUpperCase() + name.slice(1), x, y, n: (was?.n ?? 0) + 1 }));
          },
        }, calm);
      } catch (error) {
        writeDown('refused', { what: '3D', why: factsOf(error).says ?? factsOf(error).what });
        setFlat(true);
      }
      put();
      size.observe(canvas.current!);
      if (foot.current) size.observe(foot.current);
      document.addEventListener('visibilitychange', watch);
      if (!calm) window.addEventListener('deviceorientation', lean);
      mine?.run();
      canvas.current!.dataset.there = '';
    })();
    return () => {
      gone = true;
      size.disconnect();
      document.removeEventListener('visibilitychange', watch);
      window.removeEventListener('deviceorientation', lean);
      mine?.dispose();
      stage.current = undefined;
      sounds.current?.dispose();
      hush();
    };
    // The key in App.tsx makes a new one for every book.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let gone = false;
    setPhase('making');
    recipeFor(work.id).then(
      async ({ openings: found }) => {
        if (gone) return;
        if (!found.length) return setPhase('unknown');
        setOpenings(found);
        const scenes = found.map((o, n) => compose(o, `${work.id}${n}`));
        for (let n = 0; n < 100 && !stage.current && !gone && !canvas.current?.dataset.there; n++) await new Promise((done) => setTimeout(done, 50));
        if (gone || (stage.current && !(await stage.current.fill(scenes)))) return;
        setPhase('ready');
        // They have seen which book it is; now it opens.
        setTimeout(() => !gone && turn(1), 700);
      },
      (error: unknown) => {
        if (gone) return;
        missed('the scenes of a pop-up', undefined)(error);
        setWhy(whyNot(error));
        setPhase('failed');
      },
    );
    return () => void (gone = true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries]);

  // ----------------------------------------------------------------------------------- turning

  const turn = useCallback((to: number) => {
    if (stage.current) stage.current.turn(to);
    else setAt(to);
  }, []);
  useEffect(() => void (at > 0 && setBeen(true)), [at]);
  useEffect(() => setTag(undefined), [at]);
  useEffect(() => {
    if (!tag) return;
    const later = setTimeout(() => setTag(undefined), 1850);
    return () => clearTimeout(later);
  }, [tag]);
  useEffect(() => {
    const press = ({ key }: KeyboardEvent) => {
      if (key === 'ArrowRight') turn(at + 1);
      else if (key === 'ArrowLeft') turn(at - 1);
      else if (key === 'Escape') goBack(`/book/${work.id}`);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [at, turn, work.id]);

  const say = openings[at - 1]?.say;
  useEffect(() => {
    hush();
    if (aloud && say) void speak(say);
  }, [aloud, say]);

  const finger = {
    onPointerDown: (e: PointerEvent) => {
      if (!e.isPrimary || phase !== 'ready') return;
      e.currentTarget.setPointerCapture(e.pointerId);
      stage.current?.down(e.clientX, e.clientY);
    },
    onPointerMove: (e: PointerEvent) => e.isPrimary && stage.current?.move(e.clientX, e.clientY),
    onPointerUp: () => stage.current?.up(),
    onPointerCancel: () => stage.current?.up(),
  };

  // ------------------------------------------------------------------------------------ words

  const status = library.reading(work.id)?.status ?? 'unread';
  const opening = openings[at - 1];
  const night = opening && lightOf(opening) === 'night';
  const page = (n: number) => ({ className: 'popup__page', 'data-on': n === at || undefined, inert: n !== at });

  return (
    <main className="popup" data-flat={flat || undefined}>
      <h1 className="unseen">{work.title}, as a pop-up book</h1>
      <canvas ref={canvas} role="img" aria-label={say ?? work.title} {...finger} />
      <div role="status">
        {tag && (
          <b key={tag.n} className="popup__tag" style={{ '--x': `${tag.x}px`, '--y': `${tag.y}px` } as CSSProperties}>
            {tag.name}
          </b>
        )}
      </div>
      <div className="popup__top" ref={head}>
        <button type="button" className="round" aria-label="Close" onClick={() => goBack(`/book/${work.id}`)}>
          <X />
        </button>
        <span>
          {canSpeak() && count > 0 && (
            <button
              type="button"
              className="round"
              aria-label="Read it to me"
              aria-pressed={aloud}
              onClick={() => {
                warmUp();
                if (!aloud) settings.sound = true;
                setAloud(!aloud);
              }}
            >
              {aloud ? <Volume2 /> : <VolumeX />}
            </button>
          )}
          {opening && !flat && (
            <button type="button" className="round" aria-label={night ? 'Make it day' : 'Make it night'} onClick={() => relight.current(at - 1)}>
              {night ? <Sun /> : <Moon />}
            </button>
          )}
        </span>
      </div>

      <div className="popup__foot" ref={foot}>
        <div className="popup__pages">
          <div {...page(0)} role="status">
            <h2>{work.title}</h2>
            <p className="popup__by">{book.byline}</p>
            {phase === 'making' && <Making />}
            {phase === 'unknown' && <p>There is no pop-up of this book yet.</p>}
            {phase === 'failed' && <p>{why}</p>}
            {phase === 'failed' && (
              <button type="button" className="button" onClick={() => setTries((n) => n + 1)}>
                Try again
              </button>
            )}
            {phase === 'ready' && been && (
              <>
                {item && copy && (
                  <Link to={`/explore?item=${item.id}`} className="popup__place">
                    <MapPin aria-hidden />
                    {statusLine(copy) ?? placeLine(item)}
                  </Link>
                )}
                <p className="popup__do">
                  {(status === 'unread' || status === 'want') && (
                    <button type="button" className="button" aria-pressed={status === 'want'} onClick={() => (tick(), tell(library, work.id, status === 'want' ? 'unread' : 'want'))}>
                      {status === 'want' ? 'On your list to read' : 'Want to read'}
                    </button>
                  )}
                  <button type="button" className="button button--soft" onClick={() => go(`/book/${work.id}`, { replace: true })}>
                    About this book
                  </button>
                </p>
              </>
            )}
          </div>
          {openings.map((o, n) => (
            <p key={n} {...page(n + 1)} role="status">
              {printed(o.say)}
            </p>
          ))}
        </div>
        <div className="popup__turn" data-off={phase !== 'ready' || undefined}>
          <button type="button" className="round" aria-label="Back a page" disabled={!at} onClick={() => turn(at - 1)}>
            <ArrowLeft />
          </button>
          {at > 0 && fresh && !flat ? (
            <small>Tap somebody or something. Swipe to turn the page.</small>
          ) : (
            <span aria-hidden>
              {openings.map((_, n) => (
                <i key={n} data-on={n + 1 === at || undefined} />
              ))}
            </span>
          )}
          {at < count ? (
            <button type="button" className="round" aria-label={at ? 'Next page' : 'Open the book'} onClick={() => turn(at + 1)}>
              {!at && been ? <RotateCcw /> : <ArrowRight />}
            </button>
          ) : (
            <button type="button" className="popup__shut" onClick={() => turn(0)}>
              Close the book
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

/** What went wrong, and not a guess: what the server says itself, or that nothing came. */
function whyNot(error: unknown): string {
  if (navigator.onLine === false) return 'You are offline, so the pop-up can’t be fetched.';
  if (error instanceof HttpError && error.message && error.status < 500) return error.message;
  if ((error as Error | undefined)?.name === 'TimeoutError') return 'It took too long. It may be there if you try again.';
  return 'The pop-up couldn’t be fetched.';
}

/** Mostly it is there at once, or after fetching. Only when it lasts is it being written, and then that is said. */
function Making() {
  const [slow, setSlow] = useState(0);
  useEffect(() => {
    const later = [900, 7000].map((ms, i) => setTimeout(() => setSlow(i + 1), ms));
    return () => later.forEach(clearTimeout);
  }, []);
  return (
    <p className="popup__making" data-long={slow > 0 || undefined}>
      {slow > 1 ? 'Making the pop-ups. The first time that takes a minute or two.' : 'Opening the book.'}
      <i aria-hidden />
    </p>
  );
}

const WIDE = 640;
/** What lies on top: the real front, or the title in letters on the colour of the spine. And how high it is for its width. */
async function frontOf(book: Book, item?: Item): Promise<{ cover: HTMLImageElement | HTMLCanvasElement; tall: number }> {
  const image = book.front;
  if (image) {
    try {
      const cover = new Image();
      cover.src = URL.createObjectURL(await hurry(bytes(picture(image, WIDE / 2))));
      await cover.decode();
      URL.revokeObjectURL(cover.src);
      return { cover, tall: Math.min(1.62, Math.max(1.2, cover.naturalHeight / cover.naturalWidth)) };
    } catch (error) {
      missed('the front of a pop-up', undefined)(error);
    }
  }
  const tall = 1.48;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [WIDE, Math.round(WIDE * tall)];
  const pen = canvas.getContext('2d')!;
  const cloth = item?.colour ?? clothFor(book.work.title);
  pen.fillStyle = cloth;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = pen.strokeStyle = inkOn(cloth);
  pen.globalAlpha = 0.85;
  pen.lineWidth = 3;
  pen.strokeRect(34, 34, canvas.width - 68, canvas.height - 68);
  pen.textAlign = 'center';
  const family = getComputedStyle(document.documentElement).getPropertyValue('--title') || 'Georgia, serif';
  await document.fonts.load(`600 60px ${family}`).catch(() => {});
  let size = 74;
  let lines: string[] = [];
  for (; size > 26; size -= 4) {
    pen.font = `600 ${size}px ${family}`;
    lines = [];
    for (const word of book.work.title.split(' ')) {
      const longer = `${lines.at(-1) ?? ''} ${word}`.trim();
      if (lines.length && pen.measureText(longer).width <= WIDE - 130) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    if (lines.length <= 5 && lines.every((l) => pen.measureText(l).width <= WIDE - 110)) break;
  }
  lines.forEach((l, n) => pen.fillText(l, WIDE / 2, 230 + n * size * 1.18));
  pen.font = `400 34px ${family}`;
  if (book.byline) pen.fillText(book.byline, WIDE / 2, canvas.height - 96, WIDE - 110);
  return { cover: canvas, tall };
}
