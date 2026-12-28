/** The room of a genre: its books come flying out of the bookcase in the house, and stand there. How: src/genre. */
import { ArrowLeft, BookOpen, Dices, LayoutGrid, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { bytes, picture } from '../api';
import type { Book, Library } from '../data/library';
import type { Id } from '../data/types';
import { sizeOf } from '../lib/geometry';
import { tick, useSize } from '../lib/hooks';
import { cameBack, go, goBack, reducedMotion, useCover } from '../lib/router';
import { copyOf, draw, surprises } from '../lib/surprise';
import { plural } from '../lib/text';
import { nowIs } from '../lib/view';
import { chance } from '../twin/arrange';
import { room } from '../twin/kept';
import { bestFirst, MOST } from '../genre/choose';
import type { Gaze } from '../genre/gaze';
import { drawn, before, eyeFrom, homeOf, layOn, pictureOn, postsOf, standing, toldOf, type Home } from '../genre/home';
import { askPack, packAt, type Pack } from '../genre/pack';
import { GenreStage, type Cast, type From, type How } from '../genre/stage';
import { Link, statusLine } from './Bits';
import '../styles/genreroom.css';

const PATIENCE = 6000; // ms; whoever waits longer gets the covers
const TOP = 64; // px, what lies over the bookcase
const FOOT = 74;

/** How somebody left a room, for when they come back; and that they have seen the flight. */
interface Left {
  gaze: Gaze;
  picture?: HTMLCanvasElement;
  wide: number;
  high: number;
}
const left = new Map<string, Left>();
const seen = new Set<string>();
const picked: string[] = [];

const COLOURS = ['#6d2f26', '#27415c', '#2f4a39', '#7a5a2c', '#4a2f4c', '#3a3530', '#8a7450', '#1f3f43'];

/** The books of a genre as they stand in the house. */
function castOf(library: Library, books: Book[], home: Home | undefined): Cast[] {
  const inside = home?.stands;
  const others = new Map<Id, ReturnType<typeof standing>>();
  const cast = books.map((book): Cast => {
    const it = copyOf(book) ?? { copy: book.copies[0], item: book.places.find(Boolean) };
    const item = it.item?.kind === 'book' && it.copy?.status !== 'lent' ? it.item : undefined;
    const unit = item && library.shelves.get(item.shelf)?.unit;
    let found = item && inside?.get(item.id);
    let solid = found?.solid;
    if (item && unit && !solid) {
      if (!others.has(unit.id)) others.set(unit.id, standing(library, unit));
      solid = others.get(unit.id)!.get(item.id)?.solid;
    }
    if (found?.pose.z !== undefined && found.pose.z > 0.2) found = undefined; // it lies on something before the bookcase
    const c = chance(book.work.id);
    const [t, h] = item && !solid ? sizeOf(item).map((v) => v / 1000) : [0.016 + 0.022 * c, 0.195 + 0.04 * chance(`${book.work.id}h`)];
    const [thick, high, deep] = solid?.size ?? [t, h, h * 0.66];
    return {
      id: book.work.id,
      title: book.work.title,
      writer: book.byline,
      item: solid && item,
      unit: solid && unit?.id,
      thick,
      high,
      deep,
      cover: book.front,
      front: Boolean(book.front),
      colour: solid?.colour ?? COLOURS[Math.floor(c * COLOURS.length)],
      close: false,
      known: book.work.known ?? 0,
      year: book.work.year,
      stands: found && { ...found.pose },
    };
  });
  // More than fit in the room and in the air: those that people know, and first of all what is in the bookcase you look at.
  return cast.length > MOST ? bestFirst(cast).slice(0, MOST) : cast;
}

const pause = (ms: number) => new Promise<undefined>((done) => setTimeout(() => done(undefined), ms));

export default function GenreRoom({ library, kind, name, books, onFail }: { library: Library; kind: string; name: string; books: Book[]; /** There will be no room: the covers. */ onFail: () => void }) {
  const [box, { width, height }] = useSize<HTMLElement>();
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<GenreStage>(undefined);
  const time = useMemo(() => room()?.stage.time ?? nowIs(), []);
  const calm = useMemo(reducedMotion, []);
  const was = useMemo(() => (cameBack() ? left.get(kind) : undefined), [kind]);
  const how: How = was || calm ? 'there' : seen.has(kind) ? 'again' : 'first';
  const home = useMemo(() => homeOf(library, books.flatMap((b) => copyOf(b)?.item?.shelf ?? []), time), [library, books, time]);
  const cast = useMemo(() => castOf(library, books, home), [library, books, home]);
  const [ready, setReady] = useState(Boolean(was)); // the stage draws the same as what is under it
  const [live, setLive] = useState(false);
  const [here, setHere] = useState(Boolean(was)); // the books have come
  const [placed, setPlaced] = useState(0);
  const [held, setHeld] = useState<string>();
  const [near, setNear] = useState(false);
  const failed = useRef(onFail);
  failed.current = onFail;
  const size = useRef({ width, height });
  size.current = { width, height };
  const known = width > 0;

  useLayoutEffect(() => {
    // The very last picture, at once.
    if (!was?.picture || !host.current || !known || was.wide !== width || was.high !== height) return;
    const old = was.picture;
    old.className = 'genreroom__was';
    host.current.prepend(old);
    return () => old.remove();
  }, [was, known]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!known || !host.current) return;
    const off = new AbortController();
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `The room with your ${name.toLowerCase()} books. The arrow keys look round, plus and minus come nearer and go back.`);
    host.current.append(canvas);
    const fail = () => off.signal.aborted || failed.current();
    let made: GenreStage | undefined;
    const run = async () => {
      let mine: GenreStage;
      try {
        mine = new GenreStage(canvas, cast, how, {
          arrived: () => setHere(true),
          holds: setHeld,
          near: setNear,
          open: (id) => go(`/book/${id}`),
          broken: fail,
        });
      } catch {
        return fail();
      }
      made = stage.current = mine;
      mine.resize(size.current.width, size.current.height);
      if (was) mine.lookFrom(was.gaze);
      const late = setTimeout(() => mine.waits && fail(), PATIENCE);
      off.signal.addEventListener('abort', () => clearTimeout(late));
      const pack = askPack(packAt(kind)).then(
        (p: Pack) => p,
        () => undefined,
      );
      if (how === 'first') {
        const from = home && (await leaving(home, time, size.current, off.signal).catch(() => undefined));
        if (off.signal.aborted) return;
        mine.leave(from);
        mine.advance(0);
        setLive(true);
        mine.wake();
      } else mine.leave(undefined);
      const came = await pack;
      if (off.signal.aborted) return;
      if (!came) return fail();
      try {
        await mine.enter(came);
      } catch {
        return fail();
      }
      if (off.signal.aborted) return;
      seen.add(kind);
      setPlaced(mine.places.filter(Boolean).length);
      if (how !== 'first') {
        await mine.printed(how === 'there', was ? 2500 : how === 'there' ? 900 : 350);
        if (off.signal.aborted) return;
        mine.advance(0);
        setLive(true);
      }
      setReady(true);
    };
    void run();
    return () => {
      off.abort();
      if (made) {
        const picture = made.snapshot();
        if (picture) left.set(kind, { gaze: { ...made.gaze }, picture, wide: size.current.width, high: size.current.height });
        // One picture is enough to come back to.
        for (const [key, one] of left) if (key !== kind) one.picture = undefined;
        made.dispose();
      }
      stage.current = undefined;
      canvas.remove();
      setHeld(undefined);
      setNear(false);
      setLive(false);
    };
    // Its size changes without a new beginning, below.
  }, [known, kind, cast]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (known) stage.current?.resize(width, height);
  }, [known, width, height]);

  // The phone's back first puts the book away, then steps back from the shelf, and only then leaves the room.
  useCover(near, () => stage.current?.back());
  useCover(Boolean(held), () => stage.current?.putBack());

  const lay = home?.still && known ? pictureOn(home.seen, layOn(home.seen, width, height, TOP, FOOT)) : undefined;
  const book = held ? books.find((b) => b.work.id === held) : undefined;
  const away = book && copyOf(book) ? statusLine(copyOf(book)!.copy) : undefined;
  const pick = () => {
    const mine = stage.current;
    if (!mine || mine.flies) return mine?.hurry();
    const there = new Set(cast.flatMap((c, n) => (mine.places[n] ? [c.id] : [])));
    const all = surprises(library, kind).filter((b) => there.has(b.work.id));
    const one = draw(all.length ? all : books.filter((b) => there.has(b.work.id)), picked);
    if (!one) return;
    picked.push(one.work.id);
    tick();
    const others = [...there].filter((id) => id !== one.work.id).sort(() => Math.random() - 0.5);
    mine.pick(one.work.id, others.slice(0, 3));
  };

  // Only made once: it is long, and the last books land just when something else here changes.
  const list = useMemo(
    () => (
      <nav className="genreroom__list" aria-label={`${name}, all books`}>
        <ul>
          {books.map((b) => (
            <li key={b.work.id}>
              <Link to={`/book/${b.work.id}`} onFocus={() => stage.current?.point(b.work.id, true)} onBlur={() => stage.current?.point(undefined)}>
                {[b.work.title, b.byline].filter(Boolean).join(', ')}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    ),
    [books, name],
  );

  return (
    <main
      ref={box}
      className={`genreroom${live ? ' is-live' : ''}${ready ? ' is-ready' : ''}${here ? ' is-here' : ''}${book ? ' has-book' : ''}${how === 'first' ? '' : ' is-soft'}`}
      onKeyDown={(e) => e.key === 'Escape' && held && stage.current?.putBack()}
    >
      {lay && !was && how !== 'again' && <img className="genreroom__home" src={picture(home!.still!)} style={lay} alt="" decoding="sync" draggable={false} />}
      <div className="genreroom__stage" ref={host} />
      <header className="genreroom__top">
        <button type="button" aria-label="Back" onClick={() => goBack('/genres')}>
          <ArrowLeft />
        </button>
        <div>
          <h1>{name}</h1>
          <p>{placed && placed < books.length ? `${placed} of ${plural(books.length, 'book')} are here` : plural(books.length, 'book')}</p>
        </div>
      </header>
      <div className="genreroom__foot" inert={Boolean(book)}>
        <Link to={`/genre/${kind}?all`} still>
          <LayoutGrid aria-hidden /> {books.length > 1 ? 'All books' : 'The book'}
        </Link>
        {books.length > 1 && (
          <button type="button" onClick={pick}>
            <Dices aria-hidden /> Pick one for me
          </button>
        )}
      </div>
      <div className="genreroom__held" aria-live="polite">
        {book && (
          <div key={book.work.id}>
            <h2 className={book.work.title.length > 42 ? 'is-long' : undefined}>{book.work.title}</h2>
            <p>{[book.byline, away].filter(Boolean).join(' · ')}</p>
            <span>
              <Link to={`/book/${book.work.id}`}>
                <BookOpen aria-hidden /> Open the book
              </Link>
              <button type="button" aria-label="Put it back" onClick={() => stage.current?.putBack()}>
                <X />
              </button>
            </span>
          </div>
        )}
      </div>
      {list}
    </main>
  );
}

/** The bookcase they leave from: its picture, and from where it was seen. */
async function leaving(home: Home, time: 'day' | 'evening', { width, height }: { width: number; height: number }, signal: AbortSignal): Promise<From> {
  const { unit, seen: look, still, outline } = home;
  const lay = layOn(look, width, height, TOP, FOOT);
  const base = { seen: look, lay, outline, posts: postsOf(unit), evening: time === 'evening' };
  if (!still) return { ...base, picture: drawn(unit, look, home.stands), eye: before(unit) };
  const told = Promise.race([toldOf(unit.appearance?.scene, signal).catch(() => ({})), pause(350)]);
  const image = await createImageBitmap(await bytes(picture(still), signal));
  const { hint, walls } = ((await told) ?? {}) as Awaited<ReturnType<typeof toldOf>>;
  return { ...base, picture: image, walls, eye: eyeFrom(look, outline, hint) };
}
