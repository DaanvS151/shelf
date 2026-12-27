/** The house in 3D: walk along the shelves, find a book, take it in your hand, sort them all. */
import { ArrowLeft, ChevronRight, Footprints, LampDesk, MapPin, MessagesSquare, Moon, RotateCw, Search, Sun, Sunset, X, ZoomOut } from 'lucide-react';
import { type CSSProperties, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { picture } from '../api';
import { Empty, Link, placeLine, statusLine } from '../components/Bits';
import { BookCover } from '../components/Cover';
import { Faces } from '../components/Faces';
import { StillRoom } from '../components/Hero';
import { Spine } from '../components/Spine';
import { PopUpLink, PopUpSign } from '../components/PopUpRow';
import { Answer, answeredAt, TalkButton, TypeQuestion } from '../components/Talker';
import { TourGuides } from '../components/TourGuides';
import type { Library } from '../data/library';
import type { Id, Item } from '../data/types';
import { broke, factsOf, note as writeDown } from '../lib/diary';
import { sizeOf } from '../lib/geometry';
import { useSize } from '../lib/hooks';
import { keep } from '../lib/keep';
import { change } from '../data/store';
import { asTalk } from '../lib/slips';
import { nameOf, persona, personaOf, PERSONAS, portrait } from '../lib/persona';
import { cameBack, go, letGo, note, stepBack, useCover, useTabAgain } from '../lib/router';
import { onScreen } from '../lib/subject';
import { asFound, called, roundTheRoom } from '../lib/ornaments';
import { canHear, goesOn, useTalk } from '../lib/talk';
import { plural } from '../lib/text';
import { canTour, shown, tourNow, useTour, type Tour } from '../lib/tour';
import { contents, nowIs, roomName, stillOf } from '../lib/view';
import { printed, solidsOf, type Order, type Solid } from '../twin/arrange';
import { LEVELS, PLAYS, type Table } from '../twin/decor/chess/levels';
import type { Speech } from '../twin/decor/kit';
import { hourNow, moodAt, type MoodName } from '../twin/hours';
import { lately, leave, pictureOf, room, showUnit, standsThere, take } from '../twin/kept';
import type { Whole } from '../twin/body';
import { Stage, type Hooks } from '../twin/stage';

const ORDERS: [Order, string][] = [
  ['real', 'As on the shelf'],
  ['colour', 'Colour'],
  ['height', 'Height'],
  ['author', 'Author'],
  ['year', 'Year'],
];

/** A talk, what was in their hand and what they looked for, for whoever comes back from the page of a book. */
let left: { asked?: Id; query: string; talking: boolean; hand?: Id | null; last?: Id; hers?: Id; touring?: boolean } | undefined;

/** The button for the light goes round the day. */
const NEXT: Record<MoodName, { name: MoodName; Icon: typeof Sun }> = {
  morning: { name: 'afternoon', Icon: Sunset },
  afternoon: { name: 'evening', Icon: LampDesk },
  evening: { name: 'night', Icon: Moon },
  night: { name: 'morning', Icon: Sun },
};

const NOWHERE = { who: ['', ''], unit: '', stops: [], at: 0, line: 0 } as Tour;
const moodOf = (mood?: MoodName) => mood ?? moodAt(hourNow());

export default function ExploreScreen({ library, item: asked, unit: askedUnit }: { library: Library; item?: Id; unit?: Id }) {
  const { units } = library.data;
  const unitOf = useCallback((id?: Id) => id && library.shelves.get(library.items.get(id)?.shelf ?? '')?.unit.id, [library]);
  const [before] = useState(() => (cameBack() && left?.asked === asked ? left : undefined));
  const [unitId, setUnitId] = useState(() => unitOf(before?.hand ?? asked) ?? askedUnit ?? lately.unit ?? units[0]?.id);
  const unit = library.units.get(unitId ?? '') ?? units[0];
  const main = useRef<HTMLElement>(null);
  const stage = useRef<Stage>(undefined);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'none' | 'failed'>(standsThere(unit?.id) ? 'ready' : 'loading');
  const [waits, setWaits] = useState(phase === 'loading'); // its picture lies over the room, and fades once that is there
  const [drawn, setDrawn] = useState(0); // counts, so a book that has just come to its shelf can be taken out
  const [tries, setTries] = useState(0);
  const [order, setOrder] = useState<Order>(() => (askedUnit ? undefined : room()?.stage.left?.order) ?? room()?.stage.order ?? 'real');
  const [mood, setMood] = useState(() => room()?.stage.chosen); // by itself the light follows the clock
  const next = NEXT[moodOf(mood)];
  const [query, setQuery] = useState(before?.query ?? '');
  const [fresh, setFresh] = useState(() => !keep.get('walked'));
  const [talking, setTalking] = useState(() => before?.talking ?? goesOn('room'));
  const [typing, setTyping] = useState(false);
  const going = useTour();
  const [touring, setTouring] = useState(before?.touring ?? false); // two librarians show them round (lib/tour.ts)
  const stopped = touring && going.tour ? shown(going.tour).stop : undefined; // at this book
  // What was taken in hand during a talk, or named by the librarian; null: nothing. Otherwise the address says it.
  const [hand, setHand] = useState(before?.hand);
  const hers = useRef(before?.hers); // the book the librarian took off the shelf, not they
  const [address, setAddress] = useState(asked);
  if (address !== asked) {
    setAddress(asked);
    setHand(undefined);
  }
  const [line, setLine] = useState<string>(); // what an ornament has to say
  const [met, setMet] = useState<Id>(); // the ornament that was tapped
  const [table, setTable] = useState<Table>(); // they sit at the chess board
  const [choosing, setChoosing] = useState(false); // and look who else could sit across
  const [speech, setSpeech] = useState<Speech>(); // what one of the librarians says
  const [reached, setReached] = useState<string>(); // for who can't see it
  const [at, setAt] = useState<Whole | 'away'>('first');
  const wanted = useDeferredValue(query);

  const heldId = hand === undefined ? asked : (hand ?? undefined);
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
    (about = front()) => ({ about, tells: onScreen(library, about, [table ? atTheBoard(table) : 'They are walking along their shelves in 3D.', roundTheRoom(library, unit, stage.current?.around)].filter(Boolean).join(' ')) }),
    { name: 'room', came: answeredAt('/explore') },
  );

  const pick = useCallback(
    (id: Id | undefined) => {
      hers.current = undefined;
      if (touring && !talking) {
        if (!id || id === shown(tourNow().tour ?? NOWHERE).stop?.item) return; // the book they talk about stays
        setTouring(false); // they take another one: the tour waits
      }
      if (id && id === asked) setHand(undefined);
      else if (talking) setHand(id ?? null); // the address follows when the talk closes
      else if (id) go(`/explore?item=${id}`, { still: true, replace: Boolean(asked) });
      else if (asked) letGo(`/explore?unit=${unitId}`);
      else setHand(undefined);
    },
    [asked, unitId, talking, touring],
  );
  const closeTalk = () => {
    talk.stop();
    talk.forget();
    setTalking(false);
    if (hand === null && asked) letGo(`/explore?unit=${unitId}`);
  };
  const openTalk = () => {
    if (talking) return closeTalk();
    hers.current = undefined; // what is in their hand now is what they want to talk about
    talk.forget();
    if (playing) persona.visit(playing.who); // over a game it is whoever sits across
    setTalking(true);
    setQuery('');
    if (canHear() && !talk.draft.current) talk.listen();
  };
  // Back closes the talk, and then puts the book back. Both steps are made in the tap that opens the talk:
  // a book that is named later comes without a touch, and Chrome skips a step nobody made.
  const leaveTour = () => {
    setTouring(false);
    setHand(undefined);
  };
  const putAway = () => (talking ? closeTalk() : touring ? leaveTour() : pick(undefined));
  useCover(talking || touring || Boolean(hand), putAway);
  useCover(talking, putAway);
  // Back leads out of the room only from where you came in: first what was typed goes, then you step back from the shelf.
  useCover(Boolean(query) && !held && !talking, () => setQuery(''));
  useCover(at === 'away' && !held && !talking && !query, () => stage.current?.home());
  useTabAgain(() => {
    if (talking) talk.stop(), talk.forget(), setTalking(false);
    setTouring(false);
    setHand(undefined);
    setQuery('');
    stage.current?.home('first');
    return !asked;
  });
  const acts = useRef({ pick, open: () => {}, touched: () => {} });
  acts.current = {
    pick,
    open: () => heldId && openBook(library, heldId),
    touched: () => {
      if (!fresh) return;
      setFresh(false);
      keep.set('walked', '1');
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
      table: (now) => {
        setTable(now);
        if (!now || now.watching) setChoosing(false);
      },
      speak: setSpeech,
      light: () => setMood((now) => (moodOf(now) === 'evening' ? 'night' : 'evening')), // the lamps go out, or on again
      at: setAt,
    };
    let mine;
    try {
      mine = take(hooks, Stage);
    } catch (error) {
      writeDown('refused', { what: '3D', why: factsOf(error).says ?? factsOf(error).what });
      setPhase('none'); // no 3D on this device
      return;
    }
    mine.canvas.tabIndex = 0;
    mine.canvas.setAttribute('role', 'application');
    main.current.prepend(mine.canvas, mine.labels);
    stage.current = mine.stage;
    mine.stage.asPicture(undefined, !askedUnit);
    return () => {
      stage.current = undefined;
      leave(mine);
    };
  }, []);
  useEffect(() => {
    const again = () => setTries((n) => n + 1); // whatever didn't arrive
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);
  useEffect(() => {
    const canvas = room()?.canvas;
    if (canvas && unit) canvas.ariaLabel = `${unit.name} in 3D. Arrow keys to look around or along the shelves, plus and minus to walk, Enter to go to what is in the middle, 0 for the whole room.`;
  }, [unit]);

  const holds = unit ? contents(library, unit) : '';
  useEffect(() => {
    const mine = stage.current && room();
    if (!mine || !unit) return;
    let current = true;
    if (standsThere(unit.id)) setPhase('ready');
    else setPhase('loading'), setWaits(true);
    void showUnit(mine, library, unit, Boolean(stillOf(unit, mine.stage.time)))
      .then((there) => {
        if (!current || !there) return;
        setPhase('ready');
        setDrawn((n) => n + 1);
      })
      .catch((error: unknown) => {
        if (!current) return;
        console.error(error);
        broke(error, 'the room');
        setPhase('failed');
      });
    return () => void (current = false);
    // Only another bookcase or other contents need drawing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit?.id, holds, tries]);

  useEffect(() => void stage.current?.light(mood), [mood]);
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

  /** Another room, while they talk: the address goes along with that only where it says no more than the room. */
  const enterRoom = (id: Id) => {
    setUnitId(id);
    if (!asked) note(`/explore?unit=${id}`);
  };
  /** A book comes off the shelf, in whichever room it stands, and the one in your hand goes back. */
  const bring = (id?: Id) => {
    if (!id) return;
    setHand(id === asked ? undefined : id);
    enterRoom(unitOf(id) ?? unit!.id);
  };
  /** Of a book we have twice, the copy they are looking at, or else the one in this room. */
  const nearest = (work?: Id) => {
    const places = library.book(work ?? '')?.places.filter((p) => p !== undefined) ?? [];
    const { shelf } = stage.current?.facing ?? {};
    const score = (p: Item) =>
      (p.id === heldId ? 8 : 0) + (shelf && p.shelf === shelf ? 4 : 0) + (library.copies.get(p.copy ?? '')?.status === 'on_shelf' ? 2 : 0) + (unitOf(p.id) === unit?.id ? 1 : 0);
    return places.sort((a, b) => score(b) - score(a))[0]?.id;
  };
  // The librarian names a book, and it comes. But one they took in hand themselves stays there, as the next
  // question will be about that; a tap on the card brings the other. What was named before has been there already.
  const last = talking ? talk.books.filter((id) => library.book(id)?.places.some(Boolean)).at(-1) : undefined;
  const brought = useRef(before?.last);
  useEffect(() => {
    if (last !== brought.current && (!held || held.id === hers.current)) bring((hers.current = nearest(last)));
    brought.current = last;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);
  useEffect(() => void (left = { asked, query, talking, hand, last, touring, hers: hers.current }), [asked, query, talking, hand, last, touring]);

  // The book they stop at comes off the shelf.
  const stopAt = stopped && library.items.has(stopped.item) ? stopped.item : undefined;
  useEffect(() => {
    if (!touring || talking) return;
    hers.current = undefined;
    if (stopAt) bring(stopAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touring, stopAt]);
  const tour = () => {
    stage.current?.quiet();
    setQuery('');
    setOrder('real');
    setHand(undefined);
    setTouring(true);
  };
  /** They have something to say about it themselves: the two of them listen. */
  const join = () => {
    if (!stopped) return;
    talk.begin([{ heard: '', about: `book:${stopped.work}`, figure: true, people: going.tour!.who, said: stopped.said.slice(0, going.tour!.line + 1).map((turn) => ({ ...turn, books: [] })) }]);
    setTalking(true);
  };

  // Only when the address asks for something else, or the book in it moved: not at every change of the library.
  const askedRoom = unitOf(asked) || askedUnit;
  useEffect(() => {
    if (askedRoom && !hand) setUnitId(askedRoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  // On a phone on its side the card, or the talk, is next to the book, not below it (see twin.css).
  const beside = (Boolean(held) || talking) && matchMedia('(max-height: 480px)').matches;
  useEffect(() => stage.current?.setInsets(topSize.height, beside ? 0 : bottomSize.height, beside ? 350 : 0), [topSize.height, bottomSize.height, beside, phase]);

  const playing = table && !talking && !wanted.trim() ? table : undefined;
  const facing = playing ? [personaOf(playing.who)] : persona.room;
  /** A talk with whoever just spoke. */
  const talkTo = ({ who, text, slip: id }: Speech) => {
    const slip = id && library.data.slips?.find((s) => s.id === id);
    const work = slip && library.copies.get(slip.copy)?.work;
    stage.current?.quiet();
    hers.current = undefined;
    talk.begin(slip && work ? asTalk(slip, `book:${work}`) : [{ heard: '', figure: true, said: [{ who, text, books: [] }] }]);
    setTalking(true);
    setQuery('');
    if (canHear()) talk.listen();
  };
  /** The book somebody wrote a slip about comes off the shelf. */
  const bringSlip = (id: Id) => {
    const slip = library.data.slips?.find((s) => s.id === id);
    const item = slip && library.placeOf(library.copies.get(slip.copy)!);
    if (!slip || !item) return;
    if (slip.state === 'waiting' || slip.state === 'out') void change({ kind: 'slip', slip: slip.id, state: 'read' });
    stage.current?.quiet();
    pick(item.id);
  };
  const move = (id: Id) => {
    if (id === unit?.id) return;
    setTouring(false);
    if (talking) return setHand(null), enterRoom(id);
    setHand(undefined);
    setUnitId(id);
    letGo(`/explore?unit=${id}`); // so back, and whatever changes meanwhile, stays in this room
  };
  /** The card of a book in an answer: it comes off the shelf, and from your hand it opens. */
  const show = (work: Id) => {
    const id = nearest(work);
    if (!id) go(`/book/${work}`);
    else if (id === heldId) openBook(library, id);
    else (hers.current = undefined), bring(id);
  };

  const hint = phase !== 'ready' ? undefined : order !== 'real' ? 'Only the picture is sorted. Your real books stay where they are.' : fresh ? 'Drag to look around. Tap what you want to see.' : undefined;
  useEffect(() => {
    if (!fresh || phase !== 'ready') return;
    const soon = setTimeout(() => stage.current?.nod(), 1200);
    return () => clearTimeout(soon);
  }, [fresh, phase]);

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
  const onward = units.find((u) => u.id !== unit.id && canTour(library, u));
  const inOtherRooms = units.filter((u) => u.id !== unit.id).map((u) => [u, lit?.filter((i) => unitOf(i.id) === u.id).length ?? 0] as const).filter(([, n]) => n);

  return (
    <main className={`twin${phase === 'ready' ? ' is-ready' : ''}`} ref={main} style={{ '--over': `${topSize.height}px`, '--under': `${beside ? 0 : bottomSize.height}px` } as CSSProperties}>
      <h1 className="unseen">The shelves in 3D</h1>
      {waits && (phase === 'loading' || phase === 'ready') && (
        <div className="twin__wait" role="status" onAnimationEnd={() => setWaits(false)}>
          <StillRoom unit={unit} time={room()?.stage.time ?? nowIs()} top={topSize.height} bottom={bottomSize.height} />
          {phase === 'loading' && <span className="unseen">Loading</span>}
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

      {phase === 'ready' &&
        stage.current?.sights.map((s) => (
          <button key={s.id} type="button" className="unseen" onClick={() => (stage.current?.goTo(s), setReached(`You are at the ${s.name}.`))}>
            Go to the {s.name}
          </button>
        ))}
      <span className="unseen" role="status">
        {at === 'away' && reached}
      </span>

      <div className="twin__top" ref={top}>
        <div className="twin__bar">
          <button type="button" className="round" aria-label="Back" onClick={() => stepBack('/')}>
            <ArrowLeft />
          </button>
          {touring && !talking ? (
            stopAt ? (
              <Link to={`/book/${stopped!.work}`} className="twin__title">
                <b>{called(library, library.items.get(stopAt)!)}</b>
                <small>{[library.book(stopped!.work)?.byline, placeLine(library.items.get(stopAt)!)].filter(Boolean).join(' · ')}</small>
              </Link>
            ) : (
              <span className="twin__title twin__title--none" />
            )
          ) : (
          <form className="search search--small" role="search" onSubmit={(e) => (e.preventDefault(), (document.activeElement as HTMLElement).blur(), enter())}>
            <Search aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => (setQuery(e.target.value), heldId && pick(undefined))}
              placeholder="Find a book"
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
          )}
        </div>
        <div className="twin__row" hidden={touring && !talking}>
          {units.length > 1 && !playing && (
            <div className="twin__rooms" role="tablist" aria-label="Rooms">
              {units.map((u) => (
                <button key={u.id} type="button" role="tab" aria-selected={u.id === unit.id} onClick={() => move(u.id)}>
                  {roomName(library, u)}
                  {lit && u.id !== unit.id && inOtherRooms.some(([o]) => o.id === u.id) && <i>{inOtherRooms.find(([o]) => o.id === u.id)![1]}</i>}
                </button>
              ))}
            </div>
          )}
          {playing && (
            <div className="twin__seats">
              <button type="button" className="twin__hint twin__out" aria-label="Leave the table" onClick={() => (held ? pick(undefined) : stage.current?.home())}>
                <ZoomOut aria-hidden />
                Leave
              </button>
              {!playing.watching && (
                <button type="button" className="twin__hint twin__out twin__rival" aria-label={`You play against ${personaOf(playing.who).name}. Somebody else?`} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
                  <img src={portrait(playing.who, true)} alt="" />
                  <span>{playing.who === 'plain' ? 'Librarian' : personaOf(playing.who).called}</span>
                  <ChevronRight aria-hidden />
                </button>
              )}
            </div>
          )}
          <div className="twin__tools">
            <button type="button" className="round" aria-label={`Make it ${next.name}`} onClick={() => setMood(next.name)}>
              <next.Icon />
            </button>
            <button type="button" className="round twin__who" aria-label={`Talk to ${nameOf(facing)}`} aria-pressed={talking} onClick={openTalk}>
              <Faces room={facing} size={facing.length > 1 ? 28 : 44} most={2} />
            </button>
          </div>
        </div>
        {wanted.trim() && !lit?.length && (
          <p className="twin__say twin__no">
            Not found
            <Link to={`/ask?q=${encodeURIComponent(wanted.trim())}`}>Ask {nameOf(persona.room)}</Link>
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

      {speech && !talking && !touring && !wanted.trim() && (
        <Bubble key={speech.text} speech={speech} title={speech.slip && slipTitle(library, speech.slip)} at={(el) => stage.current && ((stage.current.bubble = el ?? undefined), stage.current.placeBubble())} stays={Boolean(playing)} onGone={() => stage.current?.quiet()} onTalk={() => talkTo(speech)} onBook={() => bringSlip(speech.slip!)} />
      )}

      <div className="twin__bottom" ref={bottom}>
        {/* A word, over the picture for a moment: nothing makes way for it. */}
        <div className={`twin__word${playing ? ' twin__word--kept' : ''}`}>
          {playing ? (
            line && (
              <p className="twin__hint" role="status">
                {line}
              </p>
            )
          ) : thing && !held && !talking && !wanted.trim() ? (
            <Link to={`/item/${thing.id}`} className="twin__hint twin__met">
              <b>{called(library, thing)}</b>
              {line && <span role="status">{line}</span>}
              <ChevronRight aria-hidden />
            </Link>
          ) : line && (!held || held.kind === 'prop') && !talking ? (
            <p className="twin__hint" role="status">
              {line}
            </p>
          ) : (
            hint &&
            !touring &&
            !held &&
            !talking &&
            !wanted.trim() && (
              <p key={hint} className={`twin__hint${order === 'real' ? '' : ' twin__hint--passes'}`} role="status">
                {hint}
              </p>
            )
          )}
        </div>
        {playing && (choosing ? <Rivals who={playing.who} onPick={(who) => stage.current?.ask({ against: who })} onClose={() => setChoosing(false)} /> : <ChessTable table={playing} onAsk={(wish) => stage.current?.ask(wish)} />)}
        {touring && !talking && (
          <TourGuides
            library={library}
            unit={unit}
            room={`the ${roomName(library, unit).toLowerCase()}`}
            going={going}
            onStop={leaveTour}
            onJoin={join}
            onOther={onward && { name: `To the ${roomName(library, onward).toLowerCase()}`, go: () => (setHand(undefined), enterRoom(onward.id)) }}
          />
        )}
        {held && !talking && !touring && !playing && <HeldCard library={library} item={held} sorted={order !== 'real'} onAsk={openTalk} onTurn={() => stage.current?.flip()} onAgain={() => stage.current?.again()} onClose={() => pick(undefined)} />}
        {!held && !talking && !touring && here && here.length > 0 && <FoundStrip library={library} items={here} onPick={pick} />}
        {talking && (
          <section className="twin__talk">
            <button type="button" className="round twin__close" aria-label="Stop talking" onClick={closeTalk}>
              <X />
            </button>
            <Answer library={library} talk={talk} waiting={typing} onPick={show} />
            <div className="twin__ask">
              {!typing && <TalkButton library={library} talk={talk} count={7} />}
              <TypeQuestion talk={talk} placeholder={held ? 'Ask about it' : `Ask ${nameOf(persona.room)}`} onTyping={setTyping} />
            </div>
          </section>
        )}
        {!talking && !touring && !playing && (!held || going.tour) && (
          <div className="twin__ways">
            {!held && (
              <button type="button" className={`twin__hint twin__way${wanted.trim() ? ' twin__way--found' : ''}`} onClick={() => stage.current?.home(at === 'square' ? 'first' : 'square')}>
                <Footprints aria-hidden />
                {at === 'first' ? 'Face the shelves' : at === 'square' ? 'See the room' : 'Whole bookcase'}
              </button>
            )}
            {phase === 'ready' && !wanted.trim() && (going.tour || canTour(library, unit)) && (
              <button type="button" className="twin__hint twin__way" onClick={tour}>
                <MessagesSquare aria-hidden />
                {going.tour ? 'Back to the tour' : 'Tour'}
              </button>
            )}
          </div>
        )}
        {!held && !talking && !touring && !playing && !wanted.trim() && (
          <div className="twin__orders" role="radiogroup" aria-label="Order of the books">
            {ORDERS.map(([key, label]) => (
              <button key={key} type="button" role="radio" aria-checked={order === key} onClick={() => setOrder(key)}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

/** What one of them says, over the head of their paper figure. */
function Bubble({ speech: { who, text, slip }, title, at, stays, onGone, onTalk, onBook }: { speech: Speech; title?: string; at: (el: HTMLElement | null) => void; stays: boolean; onGone: () => void; onTalk: () => void; onBook: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const gone = useRef(onGone);
  gone.current = onGone;
  useLayoutEffect(() => {
    at(box.current);
    return () => at(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!stays) return; // on a shelf it stays until they tap elsewhere
    const over = setTimeout(() => gone.current(), 3800 + text.length * 55);
    return () => clearTimeout(over);
  }, [stays, text]);
  return (
    <div className={stays ? 'bubble bubble--table' : 'bubble'} ref={box} role="status">
      <b>{personaOf(who).called}</b>
      <p>{text}</p>
      {!stays && (
        <div>
          {slip && title && (
            <button type="button" onClick={onBook}>
              {title}
            </button>
          )}
          <button type="button" onClick={onTalk}>
            Talk
          </button>
        </div>
      )}
    </div>
  );
}

const slipTitle = (library: Library, id: Id) => {
  const slip = library.data.slips?.find((s) => s.id === id);
  return slip && library.works.get(library.copies.get(slip.copy)?.work ?? '')?.title;
};

/** For the librarian, when they are asked something over a game. */
const atTheBoard = ({ who, level, score, watching }: Table) =>
  watching
    ? 'They are at the chess table in the loft, where a famous game is being shown.'
    : `They are at the chess table in the loft and play White against ${personaOf(who).called}, who has Black and is there as a paper figure (${level.toLowerCase()} level). ${score ? `The game so far: ${score}. ${score.split(' ').filter((w) => !w.endsWith('.')).length % 2 ? 'Black' : 'White'} is to move.` : 'Nobody has moved yet.'} Whoever has Black speaks of it as their own game.`;

/** Everybody who can sit across the chess board. */
function Rivals({ who, onPick, onClose }: { who: string; onPick: (who: string) => void; onClose: () => void }) {
  const chosen = useRef<HTMLButtonElement>(null);
  useEffect(() => void chosen.current?.scrollIntoView({ inline: 'center', block: 'nearest' }), []);
  return (
    <section className="rivals" aria-label="Who do you play against?">
      <p>
        Who do you play against?
        <button type="button" className="round" aria-label="Close" onClick={onClose}>
          <X />
        </button>
      </p>
      <ul>
        {PERSONAS.map((p) => (
          <li key={p.key}>
            <button type="button" ref={p.key === who ? chosen : undefined} aria-pressed={p.key === who} onClick={() => (onPick(p.key), onClose())}>
              <img src={portrait(p.key, true)} alt="" />
              <b>{p.key === 'plain' ? 'Librarian' : p.called}</b>
              <small>{PLAYS[p.key]}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The buttons under the chess board. */
function ChessTable({ table: { level, begun, watching }, onAsk }: { table: Table; onAsk: Stage['ask'] }) {
  return (
    <div className="twin__orders" role="group" aria-label="Chess">
      {watching ? (
        <button type="button" onClick={() => onAsk('play')}>
          Play yourself
        </button>
      ) : (
        <>
          <button type="button" disabled={!begun} onClick={() => onAsk('back')}>
            Take back
          </button>
          <button type="button" disabled={!begun} onClick={() => onAsk('new')}>
            New game
          </button>
          <button type="button" aria-label={`How well it plays: ${level}`} onClick={() => onAsk(LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length])}>
            {level} <RotateCw aria-hidden />
          </button>
          <button type="button" onClick={() => onAsk('watch')}>
            Famous game
          </button>
        </>
      )}
    </div>
  );
}

function HeldCard({ library, item, sorted, onAsk, onTurn, onAgain, onClose }: { library: Library; item: Item; sorted: boolean; onAsk: () => void; onTurn: () => void; onAgain: () => void; onClose: () => void }) {
  const book = library.bookOf(item);
  const copy = item.copy ? library.copies.get(item.copy) : undefined;
  const thing = item.kind === 'prop';
  return (
    <section className="twin__card">
      <div>
        <h2>{called(library, item)}</h2>
        {book && <p>{[book.byline, book.work.year].filter(Boolean).join(', ')}</p>}
        <p className="twin__place">
          <MapPin aria-hidden />
          {(copy && statusLine(copy)) ?? `${sorted ? 'Its real place: ' : ''}${placeLine(item)}`}
        </p>
      </div>
      <div className="twin__corner">
        <button type="button" className="round" aria-label={thing ? 'Once more' : 'Turn over'} onClick={thing ? onAgain : onTurn}>
          <RotateCw />
        </button>
        <button type="button" className="round" aria-label={thing ? 'Close' : 'Put it back'} onClick={onClose}>
          <X />
        </button>
      </div>
      <div className="twin__do">
        <Link to={book ? `/book/${book.work.id}?copy=${item.copy}` : `/item/${item.id}`} className="button">
          {book ? 'About it' : thing ? 'More about it' : item.label ? 'Is that right?' : 'Say what it is'}
        </Link>
        {book && (
          <PopUpLink work={book.work.id} className="button button--soft">
            <PopUpSign /> Pop-up
          </PopUpLink>
        )}
        <button type="button" className="button button--soft" aria-label={`Ask ${nameOf(persona.room)}`} onClick={onAsk}>
          {book ? 'Ask' : `Ask ${nameOf(persona.room)}`}
        </button>
      </div>
    </section>
  );
}

function FoundStrip({ library, items, onPick }: { library: Library; items: Item[]; onPick: (id: Id) => void }) {
  const twice = (item: Item) => items.some((i) => i !== item && called(library, i) === called(library, item)); // then where it stands says which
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
                {item.kind === 'prop' && (
                  <i>
                    <Spine item={item} title="" scale={48 / Math.max(...sizeOf(item))} />
                  </i>
                )}
                <span>
                  {called(library, item)}
                  {twice(item) && <small>{placeLine(item)}</small>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------------------ helpers

/** Everything on the shelves that a search finds. */
function find(library: Library, query: string): Item[] {
  const items = library.search(query, 250).flatMap((hit) => {
    if (hit.kind === 'book') return hit.book.places.filter((p) => p !== undefined);
    return hit.kind === 'unknown' ? [hit.item] : [];
  });
  return [...new Set(items.map((item) => asFound(library, item)))];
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
      title: printed(library, item),
      byline: book?.byline ?? '',
      about: book?.work.about,
      year: book?.work.year,
      spine: pictureOf({ item }),
      cover: cover && picture(cover, 800),
    }
  );
}
