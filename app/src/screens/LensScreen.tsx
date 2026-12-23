/**
 * Point the phone at books. A photo of one book, a pile or a whole shop shelf says which ones
 * you have and which would fill a gap; a question is answered aloud, about whatever the camera
 * sees. Barcodes are recognised by themselves. With a book to find, a photo of a shelf shows which
 * one it is, or which way to go.
 */
import { BookOpenText, Camera as CameraIcon, Check, ChevronDown, ChevronRight, Heart, History, Images, MoveRight, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Verdict } from '../api';
import { BookRow, Link, statusLine } from '../components/Bits';
import { Finder, GoodPhoto, NoCamera, PhotoButton, TorchButton, useCamera } from '../components/Camera';
import { Cover } from '../components/Cover';
import { Host } from '../components/Faces';
import { ShelfPicker } from '../components/Pickers';
import { ScanSwitch } from '../components/ScanSwitch';
import { Sheet } from '../components/Sheet';
import { Spine } from '../components/Spine';
import { Badge, copyIn, VerdictCard } from '../components/VerdictCard';
import { Answer, SoundButton, TalkButton, TypeQuestion } from '../components/Talker';
import { toast } from '../components/Toasts';
import type { Book, Library } from '../data/library';
import { awayAgain, change, changeWithUndo } from '../data/store';
import type { Copy, Id } from '../data/types';
import { hunt, whereToLook, type Hunt } from '../lib/finding';
import { tick, useOnce, useSize, useSlow } from '../lib/hooks';
import { takeOffList } from '../lib/listing';
import { aboutOf, barcodeIn, looking, useLook, useTalking, type Look } from '../lib/looking';
import { nameOf, persona } from '../lib/persona';
import { cameBack, go, goBack, reducedMotion, useCover } from '../lib/router';
import { onScreen } from '../lib/subject';
import { canHear, useTalk } from '../lib/talk';
import { isSame } from '../lib/same';
import { capital, shelfFirst } from '../lib/text';
import { inGroups, renew, seenThroughLens, summary, tell, tellAll, type Groups, type Told } from '../lib/verdict';
import { hush, speak, warmUp } from '../lib/voice';
import '../styles/shop.css';

/** Where the list of books stands when one was tapped in the photo. */
const TO_MARKED = -1;
/** To the search field at home, ready to type. */
const search = () => go('/?find');

function bringBack(copy: Copy, placed: boolean) {
  void change({ kind: 'put_back', copy: copy.id });
  const again = awayAgain(copy);
  toast(placed ? 'Back on the shelf' : 'It’s back', again && { action: { label: 'Undo', run: () => void change(again) } });
}

export default function LensScreen({ library, wanted, asked }: { library: Library; /** The book to find. */ wanted?: Id; /** The copy of it somebody came from. */ asked?: Id }) {
  const sought = wanted ? library.book(wanted) : undefined;
  // Inside another volume it is that one's spine that has to be found.
  const spine = (sought?.copies.find((c) => c.id === asked) ?? sought?.copies[0])?.work ?? wanted;
  const [kept] = useState(() => looking.enter(aboutOf(wanted, asked), sought && spine, cameBack()));
  const camera = useCamera();
  const { shoot, state, video } = camera;
  const look = useLook();
  const inTalk = useTalking();
  const { trouble, marked, added } = look ?? {};
  const once = useOnce();
  // What was read stays; whether we have it can change while somebody looks at it.
  const books = useMemo(() => look?.books?.map((v, n) => renew(added?.[n]?.work ? { ...v, work: added[n].work } : v, library)), [look?.books, added, library]);
  useEffect(() => books?.forEach((v, n) => void ((v.verdict === 'have' || v.verdict === 'inside') && looking.arrived(n))), [books]);
  const found = sought && look?.books && hunt(library, sought.work.id, look.books, asked);
  // In the order of when they were read, so nothing jumps when one of them is bought.
  const order = books && !sought ? (looking.order ??= inGroups(books, library)) : undefined;

  const see = useCallback(async () => looking.look?.photo ?? (state === 'on' ? await shoot() : undefined), [shoot, state]);
  // What was read in the photo is known, so nobody has to read it again.
  const talk = useTalk((about = wanted && `book:${wanted}`) => ({ about, tells: onScreen(library, about, books?.length ? seenThroughLens(library, books, marked) : undefined) }), { see, name: 'lens' });
  const { listen, forget, stop } = talk;
  useEffect(() => void (kept || forget()), [kept, forget]);

  const told = useRef<(books: Verdict[]) => void>(undefined);
  told.current = (read) => {
    if (sought) void speak(hunt(library, sought.work.id, read, asked).say);
    else if (read.length) void speak(tellAll(read, library));
  };
  useEffect(() => {
    looking.attend((read) => told.current?.(read));
    return () => {
      looking.leave();
      hush();
    };
  }, []);

  const endTalk = useCallback(() => {
    stop();
    looking.talk(false);
  }, [stop]);
  const clear = useCallback((front = false) => {
    hush();
    forget();
    looking.talk(false);
    looking.clear(front);
  }, [forget]);
  const check = async (what: { photo?: Blob; isbn?: string }, view?: Blob) => {
    forget();
    looking.talk(false);
    warmUp();
    await looking.see(what, view);
  };
  const press = async () => {
    tick();
    const photo = await shoot();
    if (photo) await check({ photo });
  };

  /** To the next book: with a live camera that is in view again, without one the phone's own camera opens. */
  const cameraApp = useRef<HTMLDivElement>(null);
  const next = useRef(() => undefined as void);
  next.current = () => {
    if (state === 'none') cameraApp.current?.querySelector('input')?.click();
    else clear(true);
  };
  useEffect(() => {
    if (sought) return;
    const opened = performance.now(); // the tap that opened this screen may still be on its way here
    const again = (e: MouseEvent) => void (e.timeStamp > opened && (e.target as Element).closest?.('.nav__lens') && next.current());
    document.addEventListener('click', again);
    return () => document.removeEventListener('click', again);
  }, [sought]);

  // Back takes away one thing at a time: the sheet, the talk, the photo, and then the lens. The talk
  // is always on top, also when it was opened first, so only how many of the two there are counts.
  const back = () => (looking.talking ? endTalk() : clear());
  // What was opened from the history has that under it.
  const fresh = Boolean(look) && !look?.past;
  useCover(fresh || inTalk, back);
  useCover(fresh && inTalk, back);

  const openTalk = () => {
    looking.talk(true);
    if (canHear()) listen();
  };

  /** Found it: off the shelf it goes, or back where it was missed. */
  const copies = found?.copies ?? [];
  const [choosing, setChoosing] = useState(false);
  const take = (copy: Copy) => {
    if (copy.status === 'on_shelf') {
      void change({ kind: 'take_out', copy: copy.id });
      toast('Off the shelf', { action: { label: 'Undo', run: () => void change({ kind: 'put_back', copy: copy.id }) } });
    } else bringBack(copy, true);
    const page = `/book/${sought!.work.id}?copy=${copy.id}`;
    if (copy.id === asked) goBack(page);
    else go(page, { replace: true });
  };

  // --------------------------------------------------------------------- barcodes
  const live = state === 'on' && !look && !inTalk;
  const scanning = live && !sought; // no barcode shows on a shelf
  const checkRef = useRef(check);
  checkRef.current = check;
  useEffect(() => {
    if (!scanning || !window.BarcodeDetector) return;
    let busy = false;
    const timer = setInterval(() => {
      if (busy || !video.current?.videoWidth) return;
      busy = true;
      void barcodeIn(video.current)
        .then(async (isbn) => {
          if (!isbn || isbn === looking.loose) return; // that one said nothing: now the front
          tick(30);
          await checkRef.current({ isbn }, await shoot());
        })
        .finally(() => (busy = false));
    }, 350);
    return () => clearInterval(timer);
  }, [scanning, shoot, video]);

  const at = books?.[found ? (found.target?.[0] ?? found.near?.[0] ?? -1) : (marked ?? (books.length === 1 ? 0 : (order?.first[0] ?? -1)))]?.box;
  /** Nothing to say about it, but they can look it up themselves. */
  const lookUp = !sought && (look?.offline || books?.length === 0);
  const blind = inTalk && !look && state !== 'on'; // nothing to see: the talk has the whole wall
  const ways = state === 'none' && !look && !inTalk;
  const photographed = ([photo]: File[]) => void check({ photo });
  const top = (
    <div className="finder__top">
      {inTalk ? (
        <button type="button" className="round" aria-label={look ? 'Back to the photo' : 'Stop the conversation'} onClick={endTalk}>
          <X />
        </button>
      ) : look ? (
        <button type="button" className="round" aria-label={look.past ? 'Back to your history' : 'Back to the camera'} onClick={() => (look.past ? goBack('/history') : clear())}>
          <X />
        </button>
      ) : (
        <TorchButton camera={camera} />
      )}
      <span className="finder__say">{live && (sought ? 'Fill the picture with one shelf' : looking.loose && !look ? 'Now the front cover' : 'One book, a pile or a whole shelf')}</span>
      <span className="finder__more">
        {!look && !inTalk && !sought && (
          <Link to="/history" className="round" aria-label="Your history">
            <History />
          </Link>
        )}
        <SoundButton />
      </span>
    </div>
  );
  return (
    <main className={`lens${look || inTalk ? ' is-open' : ''}${blind ? ' is-blind' : ''}${live ? ' is-live' : ''}`} onClickCapture={once}>
      <Finder camera={camera}>
        {look?.url && (
          <Photo look={look} at={at}>
            {(width, height) =>
              !books ? null : found ? <Pointer books={books} hunt={found} width={width} height={height} /> : <Marks books={books} library={library} marked={marked} width={width} height={height} />
            }
          </Photo>
        )}
        {found?.way && (
          <span className="way" style={{ '--turn': `${Math.atan2(found.way[1], found.way[0])}rad` } as CSSProperties} aria-hidden>
            <MoveRight />
          </span>
        )}
        {look && !books && !trouble && <span className="lens__reading" aria-hidden />}
        {!blind && top}
        {!look && !inTalk && !sought && <ScanSwitch now="/lens" questions={library.questions.length} />}
        {ways && (
          <div className="finder__none shooting__how">
            <PhotoButton from="camera" onPhotos={photographed} className="lens__drawing" label="Take a photo">
              <GoodPhoto />
            </PhotoButton>
            <h2>{sought ? 'Is it on this shelf?' : 'Do I have this?'}</h2>
            <p>{sought ? 'Take a photo of one shelf. If the book is there, it lights up.' : 'Take a photo of a book, a pile or a whole shelf. You see what you have, and what fills a gap in a series.'}</p>
            <NoCamera />
          </div>
        )}
      </Finder>

      <div className="lens__panel">
        {blind && top}
        {inTalk ? (
          <Answer
            library={library}
            talk={talk}
            history
            starters={books?.length === 1 || marked !== undefined ? ['What is it about?', 'Would I like it?', 'Is it part of a series?'] : books?.length ? ['Which one should I read first?', 'Which of these would I like?', 'Is there one worth buying?'] : ['What should I read next?', 'Which series should I finish?', 'Where do I find something funny?']}
          />
        ) : sought && !trouble ? (
          <Sought library={library} book={sought} asked={asked} hunt={found} reading={Boolean(look)} />
        ) : books ? (
          <Verdicts books={books} order={order!} look={look!} library={library} onAsk={(text) => (looking.talk(true), talk.type(), void talk.ask(text, { aloud: true }))} />
        ) : trouble ? (
          <Trouble trouble={trouble} offline={look?.offline} lookUp={!sought} />
        ) : look ? (
          <Wait key={look.url ?? look.code} code={look.code} />
        ) : null}
        <div className={`lens__controls${ways ? ' is-ways' : ''}`}>
          {inTalk ? (
            <>
              <TypeQuestion talk={talk} />
              {(canHear() || talk.phase !== 'idle') && <TalkButton library={library} talk={talk} count={blind ? 11 : 7} tall={blind} />}
              {!look && (
                <button type="button" className="round" aria-label="Show a book with the camera" onClick={() => (endTalk(), next.current())}>
                  <CameraIcon />
                </button>
              )}
            </>
          ) : look ? (
            <p className="lens__next">
              {copies.length > 0 && (
                <button type="button" className="button" onClick={() => (copies.length > 1 ? setChoosing(true) : take(copies[0]))}>
                  {copies.every((c) => c.status === 'on_shelf') ? 'Take it out' : copies.some((c) => c.status === 'on_shelf') ? 'Which copy is it?' : 'It’s back'}
                </button>
              )}
              {lookUp && look.offline && (
                <button type="button" className="button" onClick={search}>
                  Search my library
                </button>
              )}
              {trouble && look.photo && (
                <button type="button" className={`button${lookUp ? ' button--soft' : ''}`} onClick={looking.again}>
                  Try again
                </button>
              )}
              {!(lookUp && look.offline) && (
                <button type="button" className={`button${copies.length || (trouble && look.photo) ? ' button--soft' : ''}`} onClick={() => (!books && !trouble ? clear() : next.current())}>
                  {!books && !trouble ? 'Cancel' : books?.length === 0 && look.code ? 'Photograph the front' : trouble || !books?.length ? 'New photo' : sought ? 'Another shelf' : books.length > 1 ? 'Next photo' : 'Next book'}
                </button>
              )}
              {lookUp && !look.offline && (
                <button type="button" className="button button--soft" onClick={search}>
                  Type the title
                </button>
              )}
              {books && books.length > 0 && !sought && (
                <button type="button" className="button button--soft" onClick={openTalk}>
                  <Host room={persona.room} size={26} /> Ask {nameOf(persona.room)}
                </button>
              )}
            </p>
          ) : state === 'none' ? (
            <>
              <PhotoButton from="camera" onPhotos={photographed} className="button button--light">
                <CameraIcon aria-hidden /> Take a photo
              </PhotoButton>
              <PhotoButton onPhotos={photographed} className="button button--dim">
                <Images aria-hidden /> Choose a photo
              </PhotoButton>
              <TalkButton library={library} talk={talk} count={5} onPress={openTalk} />
            </>
          ) : (
            <>
              <PhotoButton onPhotos={photographed} className="lens__photos" label="Choose a photo">
                <Images aria-hidden /> Photos
              </PhotoButton>
              <button type="button" className="shutter" aria-label={sought ? 'Look for it' : 'Do I have this?'} disabled={state !== 'on'} onClick={() => void press()} />
              <TalkButton library={library} talk={talk} count={5} onPress={openTalk} />
            </>
          )}
        </div>
      </div>
      <div ref={cameraApp} hidden>
        <PhotoButton from="camera" onPhotos={photographed}>
          Take a photo
        </PhotoButton>
      </div>
      {choosing && copies.length > 1 && (
        <Sheet title="Which copy is it?" onClose={() => setChoosing(false)}>
          <div className="copies">
            {copies.map((c) => {
              const place = library.placeOf(c);
              return (
                <button key={c.id} type="button" onClick={() => take(c)}>
                  {place && <Spine item={place} title={sought!.work.title} scale={0.3} />}
                  <span>
                    {place ? capital([shelfFirst(place.where.shelf) || place.where.unit, place.where.spot].filter(Boolean).join(': ')) : 'Place unknown'}
                    <small>{[c.status === 'on_shelf' ? 'Take it out' : `${statusLine(c)}: it’s back`, place?.where.room, c.publisher].filter(Boolean).join(' · ')}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </main>
  );
}

function Wait({ code }: { code?: string }) {
  const slow = useSlow(45);
  return (
    <p className="lens__wait" role="status">
      {code ? `Looking up ISBN ${code}.` : 'Reading the titles.'} {slow ? 'This is taking longer than usual. You can wait, or cancel and take a new photo.' : 'This can take half a minute.'}
    </p>
  );
}

// ------------------------------------------------------------------------ on the photo

/** The photo, filling the screen. What falls outside can be pushed into view, and what is `at` this place is. */
function Photo({ look: shot, at, children }: { look: Look; at?: Verdict['box']; children?: (width: number, height: number) => ReactNode }) {
  const [ref, { width: W, height: H }, pane] = useSize<HTMLDivElement>();
  const scale = Math.max(W / shot.width, H / shot.height);
  const [width, height] = [shot.width * scale, shot.height * scale];
  const seen = useRef(false);
  const [x, y] = at ? [(at[0] + at[2]) / 2000, (at[1] + at[3]) / 2000] : [0.5, 0.5];
  useEffect(() => {
    if (!W) return;
    const behavior = seen.current && !reducedMotion() ? 'smooth' : 'instant';
    pane.current?.scrollTo({ left: x * width - W / 2, top: y * height - H / 2, behavior });
    seen.current = true;
  }, [pane, x, y, width, height, W, H]);
  return (
    <div className="shot" ref={ref}>
      {W > 0 && (
        <div style={{ width, height }}>
          <img src={shot.url} alt="" />
          {children?.(width, height)}
        </div>
      )}
    </div>
  );
}

function Marks({ books, library, marked, width, height }: { books: Verdict[]; library: Library; marked?: number; width: number; height: number }) {
  const told = useMemo(() => books.map((v) => tell(v, library)), [books, library]);
  return (
    <div className="marks">
      {books.map((verdict, n) => {
        const { tone, head } = told[n];
        if (!verdict.box) return null;
        const [x0, y0, x1, y1] = verdict.box.map((v) => v / 10);
        const [wide, tall, beside] = [((x1 - x0) / 100) * width, ((y1 - y0) / 100) * height, ((100 - x1) / 100) * width];
        return (
          <button
            key={n}
            type="button"
            className={`mark is-${tone}${wide > tall ? ' is-lying' : ''}${marked === n ? ' is-marked' : ''}`}
            style={{ left: `${x0}%`, top: `${y0}%`, width: `${x1 - x0}%`, height: `${y1 - y0}%`, '--thick': `${Math.min(wide, tall)}px`, '--beside': `${beside}px` } as CSSProperties}
            aria-label={`${verdict.title}: ${head}`}
            onClick={() => ((looking.scroll = TO_MARKED), looking.mark(n, looking.order?.ours.includes(n) || undefined))}
          >
            <Badge tone={tone} />
          </button>
        );
      })}
    </div>
  );
}

/** The book that was looked for stands in the light, everything round it in the shade. */
function Pointer({ books, hunt: { target, near }, width, height }: { books: Verdict[]; hunt: Hunt; width: number; height: number }) {
  const mask = useId();
  const lit = target?.length ? target : (near ?? []);
  if (!lit.length) return null;
  const place = (n: number) => {
    const [x0, y0, x1, y1] = books[n].box!.map((v, i) => (v / 1000) * (i % 2 ? height : width));
    return { x: x0 - 3, y: y0 - 3, width: x1 - x0 + 6, height: y1 - y0 + 6, rx: 5 };
  };
  return (
    <svg className={`pointer${target?.length ? '' : ' is-near'}`} width={width} height={height} aria-hidden>
      <mask id={mask}>
        <rect width={width} height={height} fill="#fff" />
        {lit.map((n) => <rect key={n} {...place(n)} fill="#000" />)}
      </mask>
      <rect width={width} height={height} className="pointer__shade" mask={`url(#${mask})`} />
      {lit.map((n) => <rect key={n} {...place(n)} pathLength={100} className="pointer__line" />)}
    </svg>
  );
}

// --------------------------------------------------------------------------- the answer

function Verdicts({ books, order, look, library, onAsk }: { books: Verdict[]; order: Groups; look: Look; library: Library; onAsk: (text: string) => void }) {
  const { code, marked } = look;
  const list = useRef<HTMLUListElement>(null);
  // Only a tap in the photo moves the list: in the list itself they can see what they tap.
  const shown = useRef(false);
  useEffect(() => {
    const ul = list.current;
    if (looking.scroll === TO_MARKED) {
      ul?.querySelector(`[data-n="${marked}"]`)?.scrollIntoView({ behavior: shown.current ? 'smooth' : 'auto', block: 'nearest' });
      looking.scroll = ul?.scrollTop ?? 0;
    } else if (!shown.current) ul?.scrollTo({ top: looking.scroll });
    shown.current = true;
  }, [look, marked]); // also when it is the same book once more
  /** A tap beside the buttons of a card picks that book. */
  const pick = (e: MouseEvent, n: number) => books[n].box && !(e.target as Element).closest('button, a, dialog') && looking.mark(n);
  if (!books.length) {
    return (
      <div className="lens__none">
        <h2>{code ? 'Now the front cover, please' : 'I can’t read a title here'}</h2>
        <p>
          {code
            ? `I read ISBN ${code}, but couldn’t find which book that is. Turn the book over and photograph the front. The number stays with it, so next time the barcode is enough.`
            : 'Hold the phone closer, so the cover or the spine fills the picture, and keep it still.'}
        </p>
      </div>
    );
  }
  const { head, line } = summary(books, library);
  // One that has gone from the library since isn't among ours any more.
  const ours = order.ours.filter((n) => tell(books[n], library).tone === 'have');
  const first = [...order.first, ...order.ours.filter((n) => !ours.includes(n))];
  const open = !first.length || look.unfolded;
  const sure = ours.every((n) => {
    const { item, copy } = tell(books[n], library);
    return !item && !copy;
  });
  const unfold = ({ currentTarget: line }: { currentTarget: HTMLElement }) => {
    looking.fold();
    // What comes out is under it, and it often stands at the bottom.
    if (!open) requestAnimationFrame(() => line.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' }));
  };
  const card = (n: number) => (
    <li key={n} data-n={n} className={marked === n && books.length > 1 ? 'is-marked' : ''} onClick={(e) => pick(e.nativeEvent, n)}>
      <Seen n={n} verdict={books[n]} library={library} big={books.length === 1} chosen={marked === n} added={n in look.added && !look.added[n].here} onAsk={onAsk} />
    </li>
  );
  /** Ours in a line or two, as in every other list, unless it was tapped in the photo or isn't certain. */
  const row = (n: number) => {
    const v = books[n];
    const copy = copyIn(v, library);
    const book = copy && marked !== n && books.length > 1 && library.book(copy.work);
    if (!book) return card(n);
    return (
      <li key={n} data-n={n}>
        <BookRow book={book} why={v.title === book.work.title ? undefined : `“${v.title}” in the photo`} />
      </li>
    );
  };
  return (
    <>
      {books.length > 1 && (
        <div className="lens__sum">
          <h2>{head}</h2>
          {line && <p>{line}</p>}
        </div>
      )}
      <ul className={`verdicts${books.length === 1 ? ' is-one' : ''}`} ref={list} onScroll={(e) => void (looking.scroll = e.currentTarget.scrollTop)}>
        {first.map(card)}
        {first.length > 0 && ours.length > 0 && (
          <li>
            <button type="button" className="verdicts__ours" aria-expanded={open} onClick={unfold}>
              <Check aria-hidden /> You have the other {ours.length > 1 ? ours.length : 'one'}{sure ? '' : ', I think'} <ChevronDown aria-hidden />
            </button>
          </li>
        )}
        {open && ours.map(row)}
      </ul>
    </>
  );
}

/** What is being looked for, and then where it is. */
function Sought({ library, book, asked, hunt: found, reading }: { library: Library; book: Book; asked?: Id; hunt?: Hunt; reading: boolean }) {
  const { item, line } = whereToLook(library, book.work.id, asked);
  return (
    <section className={`sought${found?.target ? ' is-found' : ''}`} aria-live="polite">
      <Cover title={book.work.title} author={book.authors[0]?.name} image={book.work.cover} colour={item?.colour} width={58} />
      <div>
        {found ? (
          <>
            <h2>{found.head}</h2>
            {found.line && <p>{found.line}</p>}
          </>
        ) : (
          <>
            <h2>{reading ? 'Reading the spines' : book.work.title}</h2>
            <p>{line}</p>
          </>
        )}
      </div>
    </section>
  );
}

interface SeenProps {
  n: number;
  verdict: Verdict;
  library: Library;
  big: boolean;
  chosen: boolean;
  /** Bought just now, and perhaps not in the library yet. */
  added: boolean;
  onAsk: (text: string) => void;
}

function Seen({ n, verdict: v, library, big, chosen, added, onAsk }: SeenProps) {
  const [placing, setPlacing] = useState(false);
  const now = tell(v, library);
  const told: Told = added && now.tone !== 'have' ? { head: 'Now in your library', tone: 'have', say: '' } : now;
  const copy = told.copy ?? copyIn(v, library);
  const ours = v.verdict === 'have' || v.verdict === 'inside' ? v.work : told.copy?.work;
  const away = copy && copy.status !== 'on_shelf' ? copy : undefined;
  const lacking = !added && v.verdict !== 'have' && v.verdict !== 'inside';
  const spine = told.item ?? told.hint;
  const wish = () => {
    const undo = changeWithUndo({ kind: 'wish', title: v.title, authors: v.authors, series: v.series?.id, book: v.book });
    toast(`${v.title} is on the wish list`, { action: { label: 'Undo', run: () => void undo() } });
  };
  const listed = now.tone === 'wish' && library.data.wishlist.find((w) => (w.work && w.work === v.work) || isSame(v, w));
  const add = (shelf?: Id) => {
    const became = looking.bought(n);
    const book = v.book ?? { source: 'manual', title: v.title, authors: v.authors };
    const takeBack = changeWithUndo({ kind: 'add_book', book, shelf }, (made) => became(made.ok ? { work: made.work as Id | undefined } : undefined));
    const undo = () => {
      became(undefined);
      return takeBack();
    };
    setPlacing(false);
    toast(`${v.title} is in your library`, { action: { label: 'Undo', run: () => void undo() } });
  };
  return (
    <>
      <VerdictCard verdict={v} told={told} library={library} big={big}>
        {away && (
          <button type="button" className="chip chip--main" onClick={() => bringBack(away, Boolean(library.placeOf(away)))}>
            <Check aria-hidden /> It’s back
          </button>
        )}
        {ours && (
          <Link className="chip" to={`/book/${ours}${copy ? `?copy=${copy.id}` : ''}`}>
            <BookOpenText aria-hidden /> {copy && !away && library.placeOf(copy) ? 'Show me where' : 'Open'}
          </Link>
        )}
        {spine && (
          <Link className="chip" to={`/item/${spine}`}>
            <BookOpenText aria-hidden /> Look at {told.item ? 'it' : 'that spine'}
          </Link>
        )}
        {lacking && now.tone !== 'have' && now.tone !== 'wish' && (
          <button type="button" className="chip" onClick={wish}>
            <Heart aria-hidden /> Wish list
          </button>
        )}
        {lacking && (
          <button type="button" className={`chip${listed ? ' chip--main' : ''}`} onClick={() => setPlacing(true)}>
            <Plus aria-hidden /> I bought it
          </button>
        )}
        {chosen && !big && (
          <button type="button" className="chip" onClick={() => onAsk(`Tell me about ${v.title}${v.authors[0] ? ` by ${v.authors[0]}` : ''}.`)}>
            Tell me about it
          </button>
        )}
        {v.series?.id && now.tone !== 'have' && (
          <Link className="chip" to={`/series/${v.series.id}`}>
            The series <ChevronRight aria-hidden />
          </Link>
        )}
        {lacking && listed && (
          <button type="button" className="chip is-on" onClick={() => takeOffList(listed)}>
            <Heart aria-hidden /> Take it off the list
          </button>
        )}
      </VerdictCard>
      {placing && <ShelfPicker library={library} title={`Where will ${v.title} stand?`} series={v.series?.id ?? undefined} onClose={() => setPlacing(false)} onPick={add} later={() => add()} />}
    </>
  );
}

function Trouble({ trouble, offline, lookUp }: { trouble: string; offline?: boolean; /** They can look it up themselves. */ lookUp: boolean }) {
  return (
    <div className="lens__none">
      <h2>{offline ? 'No connection' : 'That didn’t work'}</h2>
      <p>{offline ? `I’ll keep this photo and read it once you’re connected again.${lookUp ? ' Until then you can search your own books: they’re on this phone.' : ''}` : trouble}</p>
    </div>
  );
}
