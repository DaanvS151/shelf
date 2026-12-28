/** "Surprise me": the spines of your own shelves run past like a wheel, and it stops at one of them. */
import { MapPin } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { picture } from '../api';
import { Empty, Link, placeLine, statusLine, TopBar } from '../components/Bits';
import { BookCover } from '../components/Cover';
import { Spine } from '../components/Spine';
import type { Book, Library } from '../data/library';
import type { Item } from '../data/types';
import { sizeOf } from '../lib/geometry';
import { tick, useSize } from '../lib/hooks';
import { note, reducedMotion, useRoute } from '../lib/router';
import { blurb, copyOf, draw, findable, glide, reached, rowTo, surprises } from '../lib/surprise';
import { chips } from '../lib/whatnext';
import '../styles/surprise.css';

/* -------------------------------------------------------------------------- the book that came out */

export interface Spot {
  /** The middle of it, in the stage, and how high it is there. */
  x: number;
  y: number;
  height: number;
  /** It stands there with its spine to the front. */
  spine?: Item;
  /** Milliseconds that it stays there first. */
  wait?: number;
}

const coverIn = (height: number) => Math.round(Math.min(176, Math.max(100, (height - 190) / 1.5)));

/** The book with its cover, who wrote it, where it stands and what it is about. `from` is where it comes from. */
export function Found({ book, about, height, from, onThere, children }: { book: Book; /** What is told of it, when that is known. */ about?: string; height: number; from?: Spot; onThere?: () => void; /** What can be done with it. */ children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const turning = useRef<HTMLSpanElement>(null);
  const there = useRef(onThere);
  there.current = onThere;
  const [moving, setMoving] = useState(Boolean(from));
  const { copy, item } = copyOf(book) ?? {};
  const away = copy && statusLine(copy);
  const width = coverIn(height);
  const tall = width * 1.5;
  const [thick, high] = from?.spine ? sizeOf(from.spine) : [0, 1];
  const deep = Math.max(6, (thick / high) * tall);
  useLayoutEffect(() => {
    if (!from || !box.current || !turning.current) return;
    const stage = box.current.getBoundingClientRect();
    const at = turning.current.getBoundingClientRect();
    const [x, y] = [from.x - (at.left + width / 2 - stage.left), from.y - (at.top + tall / 2 - stage.top)];
    const pose = (part: number, up: number, size: number, turn: number) =>
      `translate3d(${x * part}px, ${y * part + up}px, 0) scale(${size}) translateZ(${from.spine ? (-width / 2) * (turn / 90) : 0}px) rotateY(${turn}deg)`;
    const size = from.height / tall;
    const frames: Keyframe[] = from.spine
      ? [
          { transform: pose(1, 0, size, 90), easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
          { transform: pose(1, -22, size * 1.03, 90), offset: 0.3, easing: 'cubic-bezier(0.5, 0, 0.15, 1)' },
          { transform: pose(0, 0, 1, 0) },
        ]
      : [{ transform: pose(1, 0, size, 0), easing: 'cubic-bezier(0.5, 0, 0.15, 1)' }, { transform: pose(0, 0, 1, 0) }];
    const going = turning.current.animate(frames, { duration: from.spine ? 1050 : 620, delay: from.wait ?? 0, fill: 'both' });
    going.onfinish = () => {
      going.cancel();
      setMoving(false);
      there.current?.();
    };
    return () => {
      going.onfinish = null;
      going.cancel();
    };
  }, []);
  return (
    <div className="sur-found" ref={box}>
      <Link to={`/book/${book.work.id}${copy ? `?copy=${copy.id}` : ''}`} className="sur-found__book" aria-label={`Open ${book.work.title}`}>
        <span className="sur-turn" ref={turning} style={{ width, height: tall }}>
          <span className="sur-turn__front" style={moving && from?.spine ? { transform: `translateZ(${deep / 2}px)` } : undefined}>
            <BookCover book={book} width={width} copy={copy?.id} />
          </span>
          {moving && from?.spine && (
            <span className="sur-turn__spine" style={{ left: (width - deep) / 2, width: deep, transform: `rotateY(-90deg) translateZ(${width / 2}px)` }}>
              <Spine item={from.spine} title={book.work.title} scale={tall / high} style={{ width: deep, height: tall }} eager />
            </span>
          )}
        </span>
        <span className="sur-found__text" style={from && { animationDelay: `${(from.wait ?? 0) + (from.spine ? 760 : 320)}ms` }}>
          <b>{book.work.title}</b>
          {book.byline && <span>{book.byline}</span>}
          {away ? <span className="is-away">{away}</span> : item ? <span className="bookrow__place"><MapPin aria-hidden /> {placeLine(item)}</span> : <span className="bookrow__place">No place yet</span>}
        </span>
      </Link>
      <p className="sur-found__about" style={from && { animationDelay: `${(from.wait ?? 0) + (from.spine ? 840 : 400)}ms` }}>
        {about || blurb(book, height < 340 ? 130 : 180)}
      </p>
      <div className="sur-found__do" data-ready={!moving} inert={moving}>
        {children}
      </div>
    </div>
  );
}

/** "Find it on the shelf", when the camera can. */
export function FindIt({ book }: { book: Book }) {
  const it = copyOf(book);
  if (!it || !findable(it)) return null;
  return (
    <Link to={`/lens?find=${book.work.id}&copy=${it.copy.id}`} className="button button--soft">
      Find it on the shelf
    </Link>
  );
}

const FLICK = 56; // px
/** A finger that goes sideways. */
export function useFlick(what: () => void) {
  const start = useRef<[number, number]>(undefined);
  return {
    onTouchStart: ({ touches }: TouchEvent) => void (start.current = touches.length === 1 ? [touches[0].clientX, touches[0].clientY] : undefined),
    onTouchEnd: ({ changedTouches }: TouchEvent) => {
      const end = changedTouches[0];
      if (!start.current) return;
      const [x, y] = [end.clientX - start.current[0], end.clientY - start.current[1]];
      if (Math.abs(x) > FLICK && Math.abs(x) > Math.abs(y) * 1.8) what();
    },
  };
}

/* ------------------------------------------------------------------------------------ the wheel */

const BEFORE = 50; // spines that go by
const AFTER = 14; // and that stand behind it
const LONG = 2500; // ms
const GAP = 1; // px
const FEEL = 55; // ms: ticks that are closer together are one buzz
const WAY = glide(60);

interface Run {
  book: Book;
  row: Item[];
  at: number;
}

/** The ones that came lately, for as long as the app is open. */
const seen: string[] = [];

const load = (run?: Run) =>
  run?.row.forEach((item) => {
    const image = item.art?.spine ?? item.image;
    if (image) new Image().src = picture(image);
  });

function Wheel({ run, titles, box, onStop, onGone }: { run: Run; titles: (item: Item) => string; /** Width and height of the stage. */ box: [number, number]; onStop: (spot: Spot) => void; onGone: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const going = useRef<Animation>(undefined);
  const stop = useRef(onStop);
  stop.current = onStop;
  const [width, height] = box;
  const room = height - 34; // above the board, with the ribbon over it
  // One very tall book doesn't make all the others small: it is drawn a bit smaller itself.
  const scale = useMemo(() => {
    const heights = run.row.map((i) => sizeOf(i)[1]).sort((a, b) => a - b);
    const usual = Math.min(1.75, room / Math.max(200, heights[Math.floor(heights.length * 0.85)]));
    return (item: Item) => Math.min(usual, room / sizeOf(item)[1]);
  }, [run, room]);
  useLayoutEffect(() => {
    const wide = run.row.map((i) => Math.max(3, sizeOf(i)[0] * scale(i)));
    const lefts: number[] = [];
    let all = 0;
    for (const w of wide) {
      lefts.push(all);
      all += w + GAP;
    }
    const goal = lefts[run.at] + wide[run.at] / 2 - width / 2;
    const tall = sizeOf(run.row[run.at])[1] * scale(run.row[run.at]);
    const spot: Spot = { x: width / 2, y: height - 14 - tall / 2, height: tall, spine: run.row[run.at] };
    const el = row.current!;
    const start = Math.min(0, goal);
    el.style.transform = `translate3d(${-start}px, 0, 0)`;
    // A tick for every spine that passes under the ribbon, once they can be told apart.
    const passes = reached(lefts.slice(1, run.at + 1).map((x) => (x - width / 2 - start) / (goal - start)).filter((p) => p > 0 && p < 1), WAY).map((t) => t * LONG);
    let [on, frame, next] = [true, 0, 0];
    const begin = () => {
      if (!on) return;
      const turn = el.animate(
        WAY.map((part) => ({ transform: `translate3d(${-(start + (goal - start) * part)}px, 0, 0)` })),
        { duration: LONG, fill: 'forwards' },
      );
      going.current = turn;
      const feel = () => {
        const now = Number(turn.currentTime ?? 0);
        if (now >= passes[next]) {
          while (now >= passes[next]) next++;
          if (now > LONG * 0.3 && (passes[next] ?? LONG) - passes[next - 1] > FEEL) tick(7);
        }
        if (next < passes.length) frame = requestAnimationFrame(feel);
      };
      frame = requestAnimationFrame(feel);
      turn.onfinish = () => {
        tick(24);
        stop.current(spot);
      };
    };
    // The pictures first, or some of them would come in while they fly past. A slow line isn't waited for.
    const pictures = [...el.querySelectorAll('img')].map((img) => img.decode().catch(() => undefined));
    void Promise.race([Promise.all(pictures), new Promise((done) => setTimeout(done, 700))]).then(begin);
    return () => {
      on = false;
      cancelAnimationFrame(frame);
      if (going.current) going.current.onfinish = null;
      going.current?.cancel();
    };
  }, [run]);
  return (
    <div className="sur-wheel" data-gone={onGone} onClick={() => going.current?.updatePlaybackRate(3)} aria-hidden>
      <div className="sur-wheel__row" ref={row} style={{ gap: GAP }}>
        {run.row.map((item, n) => (
          <Spine key={n} item={item} title={titles(item)} scale={scale(item)} eager className={onGone && n === run.at ? 'sur-out' : ''} />
        ))}
      </div>
      <span className="sur-wheel__board" />
      <span className="sur-wheel__mark" />
    </div>
  );
}

const address = (kind?: string, book?: string) => {
  const query = new URLSearchParams({ ...(kind && { kind }), ...(book && { book }) }).toString();
  return `/surprise${query && `?${query}`}`;
};

export default function SurpriseScreen({ library }: { library: Library }) {
  const { query } = useRoute();
  const [kind, setKind] = useState(() => query.get('kind') ?? undefined);
  const books = useMemo(() => surprises(library, kind), [library, kind]);
  const kinds = useMemo(() => {
    const all = chips(surprises(library));
    const own = all.find((k) => k.key === kind);
    const few = all.slice(0, 8);
    return own && !few.includes(own) ? [own, ...few] : few;
  }, [library]);
  const [size, { width, height }] = useSize<HTMLDivElement>();
  // The book that was here when somebody left stands in the address.
  const [found, setFound] = useState(() => (query.get('book') ? library.book(query.get('book')!)?.work.id : undefined));
  const [run, setRun] = useState<Run>();
  const [spot, setSpot] = useState<Spot>();
  const [there, setThere] = useState(Boolean(found));
  const next = useRef<{ kind?: string; run?: Run; book: Book }>(undefined);
  const ready = width > 0 && height > 0;

  const prepare = useCallback(
    (from: Book[], of?: string) => {
      const book = draw(from, seen);
      if (!book) return undefined;
      const row = reducedMotion() ? undefined : rowTo(library, book, BEFORE, AFTER);
      return { kind: of, book, run: row && { book, ...row } };
    },
    [library],
  );
  const spin = useCallback(
    (from: Book[], of?: string) => {
      const waiting = next.current?.kind === of && next.current?.book.work.id !== seen.at(-1) ? next.current : undefined;
      const now = waiting ?? prepare(from, of);
      next.current = undefined;
      if (!now) return;
      seen.push(now.book.work.id);
      setSpot(undefined);
      note(address(of));
      const goes = now.run && now.run.row.length > 1;
      setRun(goes ? now.run : undefined);
      setFound(goes ? undefined : now.book.work.id);
      setThere(!goes);
      if (!goes) note(address(of, now.book.work.id));
    },
    [prepare],
  );
  useEffect(() => {
    if (ready && !found && !run && books.length) spin(books, kind);
  }, [ready]);
  // The next one is made ready while this one is looked at.
  useEffect(() => {
    if (!there) return;
    const timer = setTimeout(() => {
      next.current = prepare(books, kind);
      load(next.current?.run);
    }, 400);
    return () => clearTimeout(timer);
  }, [there, books, kind, prepare]);

  // The kind that was asked for can be further along the row.
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (on) row.current!.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - row.current!.clientWidth / 2;
  }, []);

  const choose = (to?: string) => {
    setKind(to);
    spin(surprises(library, to), to);
  };
  const busy = Boolean(run && !there);
  const again = () => !busy && books.length > 1 && spin(books, kind);
  const flick = useFlick(again);
  const book = found ? library.book(found) : undefined;
  if (!books.length && !book) {
    return (
      <main>
        <TopBar title="Surprise me" />
        <div className="page">
          <Empty title="No books to choose from yet">
            <p>Scan a shelf first. Then this picks a book from it for you.</p>
          </Empty>
        </div>
      </main>
    );
  }
  return (
    <main className="sur">
      <TopBar title="Surprise me" />
      {kinds.length > 1 && (
        <div className="chips chips--row sur-kinds" ref={row} role="group" aria-label="What kind of book?">
          <button type="button" aria-pressed={!kind} onClick={() => choose()}>
            Anything
          </button>
          {kinds.map(({ key, name }) => (
            <button key={key} type="button" aria-pressed={kind === key} onClick={() => choose(key)}>
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="sur-stage" ref={size} {...flick}>
        {ready && run && !(there && spot) && (
          <Wheel
            key={`wheel ${run.book.work.id}`}
            run={run}
            box={[width, height]}
            titles={(item) => library.titleOf(item)}
            onGone={Boolean(spot)}
            onStop={(at) => {
              setSpot(at);
              setFound(run.book.work.id);
              note(address(kind, run.book.work.id));
            }}
          />
        )}
        {ready && book && (
          <Found key={`found ${book.work.id}`} book={book} height={height} from={spot} onThere={() => setThere(true)}>
            <Link to={`/book/${book.work.id}`} className="button button--soft">
              Open the book
            </Link>
            <FindIt book={book} />
          </Found>
        )}
      </div>
      <p className="sur-said" role="status">
        {there && book ? `${book.work.title}${book.byline ? `, ${book.byline}` : ''}` : ''}
      </p>
      <div className="sur-do">
        <button type="button" className="button" disabled={busy || books.length < 2} onClick={again}>
          Another one
        </button>
      </div>
    </main>
  );
}

