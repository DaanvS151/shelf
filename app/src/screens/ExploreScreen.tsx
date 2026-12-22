/** The house in 3D: walk along the shelves, find a book, take it in your hand, sort them all. */
import { ArrowLeft, ChevronRight, LayoutGrid, MapPin, Mic, Moon, RotateCw, Search, Sun, X, ZoomOut } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { api, picture } from '../api';
import { Empty, Link, placeLine, statusLine } from '../components/Bits';
import { BookCover } from '../components/Cover';
import { UnitDrawing } from '../components/Pickers';
import { Spine } from '../components/Spine';
import { Answer, answeredAt, TalkButton, TypeQuestion } from '../components/Talker';
import type { Library } from '../data/library';
import type { Id, Item, Unit } from '../data/types';
import { sizeOf } from '../lib/geometry';
import { useSize } from '../lib/hooks';
import { keep } from '../lib/keep';
import { go, goBack, letGo, useCover } from '../lib/router';
import { onScreen } from '../lib/subject';
import { roundTheRoom } from '../lib/ornaments';
import { goesOn, useTalk } from '../lib/talk';
import { plural } from '../lib/text';
import { solidsOf, type Order, type Solid } from '../twin/arrange';
import { kindOf } from '../twin/decor/kinds';
import type { Time } from '../twin/light';
import { Stage, type Hooks, type Shown } from '../twin/stage';

const ORDERS: [Order, string][] = [
  ['real', 'As they stand'],
  ['colour', 'Colour'],
  ['height', 'Height'],
  ['author', 'Author'],
  ['year', 'Year'],
];

/** Remembered while the app is open: the room you were in. */
let lastUnit: Id | undefined;

interface Kept {
  stage: Stage;
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  /** Which bookcase is drawn, and with what on it. */
  drawn: { unit: string; holds: string };
  letGo?: ReturnType<typeof setTimeout>;
}
/** The room stays for a while after you leave it, so back from a book you are where you were. */
let kept: Kept | undefined;
const KEEP = 120_000;

function throwAway(room: Kept) {
  clearTimeout(room.letGo);
  room.stage.dispose();
  if (kept === room) kept = undefined;
}

function build(hooks: Hooks): Kept {
  const canvas = document.createElement('canvas');
  canvas.tabIndex = 0;
  const labels = document.createElement('div');
  labels.className = 'twin__plates';
  labels.ariaHidden = 'true';
  return { stage: new Stage(canvas, labels, hooks), canvas, labels, drawn: { unit: '', holds: '' } };
}

const nowIs = (): Time => {
  const hour = new Date().getHours();
  return hour >= 7 && hour < 18 ? 'day' : 'evening';
};

/** What the 3D view of a bookcase depends on. */
const contents = (library: Library, unit: Unit) =>
  unit.width + unit.compartments.flatMap((c) => library.itemsOn(c.id).map((i) => `${i.id}${i.art?.spine ?? i.image ?? library.titleOf(i)}${i.copy}${i.box}${i.shelf}`)).join();

const pictureOf = ({ item }: { item: Item }) => {
  const name = item.art?.spine ?? item.image;
  return name && picture(name);
};

/** Draws it, in the room that is there already or in its own. False when it has to do without the pictures of its spines. */
async function draw(on: Stage, library: Library, unit: Unit, same: boolean, wanted: () => boolean): Promise<boolean> {
  const sheet = await api.spines(unit.id).catch(() => undefined);
  if (!wanted()) return false;
  const known = sheet && Object.keys(sheet.at).length > 0;
  const shown: Shown = { library, unit, scene: unit.appearance?.scene, atlas: known ? sheet : undefined, sheet: known ? picture(sheet.image) : undefined, spine: pictureOf };
  return (await (same ? on.refresh(shown) : on.show(shown))) && Boolean(sheet);
}

export default function ExploreScreen({ library, item: asked, unit: askedUnit }: { library: Library; item?: Id; unit?: Id }) {
  const { units } = library.data;
  const unitOf = useCallback((id?: Id) => id && library.shelves.get(library.items.get(id)?.shelf ?? '')?.unit.id, [library]);
  const [unitId, setUnitId] = useState(() => unitOf(asked) ?? askedUnit ?? lastUnit ?? units[0]?.id);
  const unit = library.units.get(unitId ?? '') ?? units[0];
  const main = useRef<HTMLElement>(null);
  const stage = useRef<Stage>(undefined);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'none' | 'failed'>(kept && kept.drawn.unit === unit?.id ? 'ready' : 'loading');
  const [drawn, setDrawn] = useState(0); // counts, so a book that has just come to its shelf can be taken out
  const [tries, setTries] = useState(0);
  const [order, setOrder] = useState<Order>(kept?.stage.order ?? 'real');
  const [time, setTime] = useState<Time>(() => kept?.stage.wish ?? nowIs());
  const [query, setQuery] = useState('');
  const [fresh, setFresh] = useState(() => !keep.get('explored'));
  const [talking, setTalking] = useState(() => goesOn('room'));
  const [typing, setTyping] = useState(false);
  const [named, setNamed] = useState<Id>(); // the book the librarian is talking about
  const [line, setLine] = useState<string>(); // what an ornament has to say
  const [met, setMet] = useState<Id>(); // the ornament that was tapped
  const [close, setClose] = useState(false);
  const wanted = useDeferredValue(query);

  const heldId = asked ?? named;
  const held = heldId ? library.items.get(heldId) : undefined;
  const thing = met ? library.items.get(met) : undefined;
  // The book in your hand, or else the ornament, the shelf or the bookcase you stand in front of.
  const front = () => {
    if (held) return `item:${held.id}`;
    const { item, shelf } = stage.current?.facing ?? {};
    return item && library.items.has(item) ? `item:${item}` : shelf ? `shelf:${shelf}` : unit && `unit:${unit.id}`;
  };
  // Ornaments are put away while the books are sorted.
  useEffect(() => {
    if (held?.kind === 'prop') setOrder('real');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldId]);
  const talk = useTalk(
    (about = front()) => ({ about, tells: onScreen(library, about, ['They are walking along their shelves in 3D.', roundTheRoom(library, unit, stage.current?.around)].filter(Boolean).join(' ')) }),
    { name: 'room', came: answeredAt('/explore') },
  );

  const pick = useCallback(
    (id: Id | undefined) => {
      setNamed(undefined);
      if (id) go(`/explore?item=${id}`, { still: true, replace: Boolean(asked) });
      else if (asked) letGo(`/explore?unit=${unitId}`);
    },
    [asked, unitId],
  );
  // Back leads out of the room only from where you came in: first what was typed goes, then you step back from the shelf.
  useCover(Boolean(query) && !held && !talking, () => setQuery(''));
  useCover(close && !held && !talking && !query, () => stage.current?.home());
  const acts = useRef({ pick, open: () => {}, touched: () => {} });
  acts.current = {
    pick,
    open: () => heldId && openBook(library, heldId),
    touched: () => {
      if (!fresh) return;
      setFresh(false);
      keep.set('explored', '1');
    },
  };

  // ------------------------------------------------------------------------- the stage

  useEffect(() => {
    if (!main.current) return;
    const hooks: Hooks = {
      pick: (solid?: Solid) => acts.current.pick(solid?.id),
      open: () => acts.current.open(),
      touched: () => acts.current.touched(),
      say: setLine,
      met: setMet,
      close: setClose,
    };
    try {
      if (kept?.stage.lost) throwAway(kept);
      kept ??= build(hooks);
    } catch {
      setPhase('none'); // no 3D on this device
      return;
    }
    const mine = kept;
    clearTimeout(mine.letGo);
    main.current.prepend(mine.canvas, mine.labels);
    stage.current = mine.stage;
    mine.stage.resume(hooks);
    return () => {
      stage.current = undefined;
      mine.stage.sleep();
      mine.canvas.remove();
      mine.labels.remove();
      mine.letGo = setTimeout(() => throwAway(mine), KEEP);
    };
  }, []);
  useEffect(() => {
    const again = () => setTries((n) => n + 1); // whatever didn't arrive
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);
  useEffect(() => {
    if (kept && unit) kept.canvas.ariaLabel = `${unit.name} in 3D. Arrow keys to look along the shelves, plus and minus to come closer, Enter to take a book.`;
  }, [unit]);

  const holds = unit ? contents(library, unit) : '';
  useEffect(() => {
    const on = stage.current;
    if (!on || !kept || !unit) return;
    const mine = kept;
    let current = true;
    let there = false;
    const same = mine.drawn.unit === unit.id;
    if (same && mine.drawn.holds === holds) return;
    mine.drawn = { unit: unit.id, holds };
    lastUnit = unit.id;
    if (!same) setPhase('loading');
    void draw(on, library, unit, same, () => current)
      .then((whole) => {
        if (!current) return;
        there = true;
        if (!whole) mine.drawn = { unit: unit.id, holds: '' }; // the next time we try again
        setPhase('ready');
        setDrawn((n) => n + 1);
      })
      .catch((error: unknown) => {
        if (!current || (error as Error).name === 'AbortError') return;
        console.error(error);
        mine.drawn = { unit: '', holds: '' };
        setPhase('failed');
      });
    return () => {
      current = false;
      if (!there) mine.drawn = { unit: same ? unit.id : '', holds: '' };
    };
    // Only another bookcase or other contents need drawing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit?.id, holds, tries]);

  useEffect(() => void stage.current?.light(time), [time]);
  useEffect(() => {
    if (stage.current && stage.current.order !== order) stage.current.arrange(order);
  }, [order]);

  // ------------------------------------------------------------------------ what is found

  const found = useMemo(() => find(library, wanted), [library, wanted]);
  const spoken = useMemo(() => talk.books.flatMap((id) => library.book(id)?.places.filter((p) => p !== undefined) ?? []), [talk.books, library]);
  const lit = wanted.trim() ? found : talking && spoken.length ? spoken : undefined;
  const here = lit?.filter((i) => unitOf(i.id) === unit?.id);
  const lights = here?.map((i) => i.id).join(); // the library is new after every change, and then the camera stays where it is
  useEffect(() => {
    if (phase === 'ready') stage.current?.seek(here && new Set(here.map((i) => i.id)), Boolean(wanted.trim()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lights, unit?.id, phase]);

  // The librarian names a book: it comes off the shelf, in whichever room it stands, and the one in your hand goes back.
  const bring = (id?: Id) => {
    if (!id) return;
    const room = unitOf(id) || unit?.id;
    setNamed(id);
    setUnitId(room);
    if (asked || room !== unit?.id) letGo(`/explore?unit=${room}`);
  };
  /** Of a book we have twice, the copy they are looking at, or else the one in this room. */
  const nearest = (work?: Id) => {
    const places = library.book(work ?? '')?.places.filter((p) => p !== undefined) ?? [];
    const { shelf } = stage.current?.facing ?? {};
    const score = (p: Item) =>
      (p.id === heldId ? 8 : 0) + (shelf && p.shelf === shelf ? 4 : 0) + (library.copies.get(p.copy ?? '')?.status === 'on_shelf' ? 2 : 0) + (unitOf(p.id) === unit?.id ? 1 : 0);
    return places.sort((a, b) => score(b) - score(a))[0]?.id;
  };
  const last = talking ? talk.books.filter((id) => library.book(id)?.places.some(Boolean)).at(-1) : undefined;
  useEffect(() => {
    queueMicrotask(() => bring(nearest(last))); // the address can't change in the middle of drawing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);

  // Only when the address asks for something else, or the book in it moved: not at every change of the library.
  const askedRoom = unitOf(asked) || askedUnit;
  useEffect(() => {
    if (askedRoom) setUnitId(askedRoom);
  }, [asked, askedRoom]);

  useEffect(() => {
    if (phase !== 'ready') return;
    const inThisRoom = held && unitOf(held.id) === unit?.id ? held : undefined;
    const hero = inThisRoom && heroOf(library, inThisRoom);
    stage.current?.choose(hero);
    // An ornament isn't taken off its shelf: we go to it, and it comes alive.
    stage.current?.visit(inThisRoom?.kind === 'prop' && !hero ? inThisRoom.id : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldId, library, unit?.id, phase, drawn]);

  // ------------------------------------------------------------------------------- layout

  const [top, topSize] = useSize<HTMLDivElement>();
  const [bottom, bottomSize] = useSize<HTMLDivElement>();
  // On a phone on its side the card is next to the book, not below it (see twin.css).
  const beside = Boolean(held) && !talking && matchMedia('(max-height: 480px)').matches;
  useEffect(() => stage.current?.setInsets(topSize.height, beside ? 0 : bottomSize.height, beside ? 350 : 0), [topSize.height, bottomSize.height, beside, phase]);

  const move = (id: Id) => {
    if (id === unit?.id) return;
    setNamed(undefined);
    setUnitId(id);
    letGo(`/explore?unit=${id}`); // so back, and whatever changes meanwhile, stays in this room
  };
  const closeTalk = () => {
    talk.stop();
    talk.forget();
    setTalking(false);
    setNamed(undefined);
  };

  if (!unit) {
    return (
      <main className="page">
        <Empty title="No bookcases yet">
          <p>Add one with a photo, and it appears here in 3D.</p>
          <p className="buttons">
            <Link to="/places/new" className="button">
              Add a bookcase
            </Link>
          </p>
        </Empty>
      </main>
    );
  }
  /** The search key: the one book there is comes off the shelf. If it isn't in this room, you go to the first room where something is. */
  const enter = () => {
    if (!query.trim()) return;
    const all = query === wanted ? found : find(library, query); // the drawing may be a letter or two behind
    const near = all.filter((i) => unitOf(i.id) === unit.id);
    if (near.length === 1) pick(near[0].id);
    else if (!near.length && all.length) {
      const room = unitOf(all[0].id)!;
      const there = all.filter((i) => unitOf(i.id) === room);
      if (there.length === 1) pick(there[0].id);
      else move(room);
    }
  };
  const inOtherRooms = units.filter((u) => u.id !== unit.id).map((u) => [u, lit?.filter((i) => unitOf(i.id) === u.id).length ?? 0] as const).filter(([, n]) => n);

  return (
    <main className={`twin${phase === 'ready' ? ' is-ready' : ''}`} ref={main}>
      <h1 className="unseen">The shelves in 3D</h1>
      {phase === 'loading' && (
        <div className="twin__wait" role="status">
          <UnitDrawing unit={unit} />
          <span className="unseen">Loading</span>
        </div>
      )}
      {(phase === 'none' || phase === 'failed') && (
        <div className="twin__none">
          <Empty title={phase === 'none' ? 'No 3D on this device' : 'The room didn’t load'}>
            <p>{phase === 'none' ? 'The browser can’t draw it here.' : 'The connection may have dropped.'} The same shelves are there as photos.</p>
            <p className="buttons">
              {phase === 'failed' && (
                <button type="button" className="button button--light" onClick={() => setTries((n) => n + 1)}>
                  Try again
                </button>
              )}
              <Link to={`/unit/${unit.id}`} className={phase === 'failed' ? 'button button--soft' : 'button button--light'}>
                See the shelves
              </Link>
            </p>
          </Empty>
        </div>
      )}

      <div className="twin__top" ref={top}>
        <div className="twin__bar">
          <button type="button" className="round" aria-label="Back" onClick={() => goBack('/')}>
            <ArrowLeft />
          </button>
          <form className="search search--small" role="search" onSubmit={(e) => (e.preventDefault(), (document.activeElement as HTMLElement).blur(), enter())}>
            <Search aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => (setQuery(e.target.value), heldId && pick(undefined))}
              placeholder="Find it on the shelves"
              aria-label="Find a book on the shelves"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {query && (
              <button type="button" aria-label="Clear" onClick={() => setQuery('')}>
                <X />
              </button>
            )}
          </form>
        </div>
        {units.length > 1 && (
          <div className="twin__rooms" role="tablist" aria-label="Rooms">
            {units.map((u) => (
              <button key={u.id} type="button" role="tab" aria-selected={u.id === unit.id} onClick={() => move(u.id)}>
                {roomName(library, u)}
                {lit && u.id !== unit.id && inOtherRooms.some(([o]) => o.id === u.id) && <i>{inOtherRooms.find(([o]) => o.id === u.id)![1]}</i>}
              </button>
            ))}
          </div>
        )}
        {wanted.trim() && !lit?.length && (
          <p className="twin__say twin__no">
            Not found
            <Link to={`/ask?q=${encodeURIComponent(wanted.trim())}`}>Ask about it</Link>
            <Link to={`/wishes?add=${encodeURIComponent(wanted.trim())}`}>Wish list</Link>
          </p>
        )}
        {wanted.trim() &&
          lit &&
          lit.length > 0 &&
          !here?.length &&
          inOtherRooms.map(([u, n]) => (
            <button key={u.id} type="button" className="twin__say" onClick={() => move(u.id)}>
              Not in this room. <u>{`${n} in the ${roomName(library, u).toLowerCase()}`}</u>
            </button>
          ))}
      </div>

      <div className="twin__tools">
        <button type="button" className="round" aria-label={time === 'day' ? 'Make it evening' : 'Make it day'} onClick={() => setTime(time === 'day' ? 'evening' : 'day')}>
          {time === 'day' ? <Moon /> : <Sun />}
        </button>
        <button type="button" className="round" aria-label="Talk" aria-pressed={talk.phase === 'listening'} onClick={() => (talking ? closeTalk() : (setTalking(true), setQuery(''), talk.listen()))}>
          <Mic />
        </button>
        <Link to={`/unit/${unit.id}`} className="round" aria-label="See the shelves as photos">
          <LayoutGrid />
        </Link>
      </div>

      <div className="twin__bottom" ref={bottom}>
        {thing && !held && !talking && !wanted.trim() ? (
          <Link to={`/item/${thing.id}`} className="twin__hint twin__met">
            <b>{kindOf(thing) === 'chess' ? 'Chess set' : library.titleOf(thing)}</b>
            {line && <span role="status">{line}</span>}
            <ChevronRight aria-hidden />
          </Link>
        ) : (
          line &&
          (!held || held.kind === 'prop') &&
          !talking && (
            <p className="twin__hint twin__line" role="status">
              {line}
            </p>
          )
        )}
        {fresh && !line && !thing && phase === 'ready' && order === 'real' && !held && !talking && !wanted.trim() && <p className="twin__hint">Drag to look round. Tap a shelf to come closer.</p>}
        {held && !talking && <HeldCard library={library} item={held} sorted={order !== 'real'} onTurn={() => stage.current?.flip()} onAgain={() => stage.current?.again()} onClose={() => pick(undefined)} />}
        {!held && !talking && here && here.length > 0 && <FoundStrip library={library} items={here} onPick={pick} />}
        {talking && (
          <section className="twin__talk">
            <button type="button" className="round twin__close" aria-label="Stop talking" onClick={closeTalk}>
              <X />
            </button>
            <Answer library={library} talk={talk} waiting={typing} onPick={(work) => bring(nearest(work))} />
            <div className="twin__ask">
              {!typing && <TalkButton library={library} talk={talk} count={7} />}
              <TypeQuestion talk={talk} onTyping={setTyping} />
            </div>
          </section>
        )}
        {!held && !talking && !wanted.trim() && (
          <>
            {close ? (
              <button type="button" className="twin__hint twin__out" onClick={() => stage.current?.home()}>
                <ZoomOut aria-hidden />
                Whole bookcase
              </button>
            ) : (
              order !== 'real' && <p className="twin__hint">Sorted here only. At home nothing has moved.</p>
            )}
            <div className="twin__orders" role="radiogroup" aria-label="Order of the books">
              {ORDERS.map(([key, label]) => (
                <button key={key} type="button" role="radio" aria-checked={order === key} onClick={() => setOrder(key)}>
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function HeldCard({ library, item, sorted, onTurn, onAgain, onClose }: { library: Library; item: Item; sorted: boolean; onTurn: () => void; onAgain: () => void; onClose: () => void }) {
  const book = library.bookOf(item);
  const copy = item.copy ? library.copies.get(item.copy) : undefined;
  const thing = item.kind === 'prop';
  return (
    <section className="twin__card">
      <div>
        <h2>{library.titleOf(item)}</h2>
        {book && <p>{[book.byline, book.work.year].filter(Boolean).join(', ')}</p>}
        <p className="twin__place">
          <MapPin aria-hidden />
          {(copy && statusLine(copy)) ?? `${sorted ? 'Really ' : ''}${placeLine(item)}`}
        </p>
      </div>
      <button type="button" className="round" aria-label={thing ? 'Close' : 'Put it back'} onClick={onClose}>
        <X />
      </button>
      <div className="twin__do">
        <Link to={book ? `/book/${book.work.id}?copy=${item.copy}` : `/item/${item.id}`} className="button">
          {book ? 'About this book' : thing ? 'More about it' : item.label ? 'Is that right?' : 'Say what it is'}
        </Link>
        <button type="button" className="button button--soft" onClick={thing ? onAgain : onTurn}>
          <RotateCw aria-hidden />
          {thing ? 'Once more' : 'Turn over'}
        </button>
      </div>
    </section>
  );
}

function FoundStrip({ library, items, onPick }: { library: Library; items: Item[]; onPick: (id: Id) => void }) {
  return (
    <section className="twin__found">
      <p>{items.some((i) => i.kind !== 'prop') ? plural(items.length, 'book') : plural(items.length, 'ornament')} here</p>
      <ul>
        {items.slice(0, 40).map((item) => {
          const book = library.bookOf(item);
          return (
            <li key={item.id}>
              <button type="button" onClick={() => onPick(item.id)}>
                {book && <BookCover book={book} width={34} copy={item.copy} />}
                {item.kind === 'prop' && <Spine item={item} title="" scale={44 / Math.max(...sizeOf(item))} />}
                <span>{library.titleOf(item)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------------------ helpers

function roomName(library: Library, unit: Unit): string {
  const room = library.rooms.get(unit.room);
  const alone = library.data.units.filter((u) => u.room === unit.room).length === 1;
  return alone && room ? room.name : unit.name;
}

/** Everything on the shelves that a search finds. */
function find(library: Library, query: string): Item[] {
  const items = library.search(query, 250).flatMap((hit) => {
    if (hit.kind === 'book') return hit.book.places.filter((p) => p !== undefined);
    return hit.kind === 'unknown' ? [hit.item] : [];
  });
  return [...new Set(items)];
}

function openBook(library: Library, id: Id) {
  const item = library.items.get(id);
  const book = item && library.bookOf(item);
  if (book) go(`/book/${book.work.id}?copy=${item.copy}`);
  else if (item) go(`/item/${item.id}`);
}

function heroOf(library: Library, item: Item) {
  const book = library.bookOf(item);
  const place = library.shelves.get(item.shelf);
  if (!place) return undefined;
  const cover = library.copies.get(item.copy ?? '')?.front ?? book?.work.cover;
  const solid = solidsOf(library, place.unit).find((s) => s.id === item.id);
  return (
    solid && {
      solid,
      title: library.titleOf(item),
      byline: book?.byline ?? '',
      about: book?.work.about,
      year: book?.work.year,
      spine: pictureOf({ item }),
      cover: cover && picture(cover, 800),
    }
  );
}
