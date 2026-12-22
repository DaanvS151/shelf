/**
 * Point the phone at books. A photo of one book, a pile or a whole shop shelf says which ones
 * you have and which would fill a gap; a question is answered aloud, about whatever the camera
 * sees. Barcodes are recognised by themselves. With a book to find, a photo of a shelf shows which
 * one it is, or which way to go.
 */
import { BookOpenText, Camera as CameraIcon, Check, ChevronRight, Heart, Images, MoveRight, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { api, Offline, type Verdict } from '../api';
import { Link, statusLine } from '../components/Bits';
import { Finder, GoodPhoto, PhotoButton, TorchButton, useCamera } from '../components/Camera';
import { Cover } from '../components/Cover';
import { ShelfPicker } from '../components/Pickers';
import { Sheet } from '../components/Sheet';
import { Spine } from '../components/Spine';
import { Answer, SoundButton, TalkButton, TypeQuestion } from '../components/Talker';
import { toast } from '../components/Toasts';
import type { Book, Library } from '../data/library';
import { change } from '../data/store';
import type { Copy, Id } from '../data/types';
import { hunt, whereToLook, type Hunt } from '../lib/finding';
import { tick, useSize } from '../lib/hooks';
import { shrink } from '../lib/photo';
import { cameBack, go, goBack, reducedMotion } from '../lib/router';
import { onScreen, seenThroughLens } from '../lib/subject';
import { useTalk } from '../lib/talk';
import { capital, plural } from '../lib/text';
import { inOrder, tellAll, type Told } from '../lib/verdict';
import { hush, speak, warmUp } from '../lib/voice';

/** The number of the one book whose barcode is in view. */
async function barcodeIn(view: Blob | HTMLVideoElement): Promise<string | undefined> {
  if (!window.BarcodeDetector) return undefined;
  const image = view instanceof Blob ? await createImageBitmap(view).catch(() => undefined) : view;
  if (!image) return undefined;
  const codes = await new window.BarcodeDetector({ formats: ['ean_13'] }).detect(image).catch(() => []);
  if (image instanceof ImageBitmap) image.close();
  const books = [...new Set(codes.map((c) => c.rawValue).filter((c) => /^97[89]\d{10}$/.test(c)))];
  return books.length === 1 ? books[0] : undefined;
}

interface Shot {
  url: string;
  photo?: Blob;
  width: number;
  height: number;
}

/** The last photo that was looked at: still there after a look at one of its books, with what was done about each. */
let last: { photo: Blob; width: number; height: number; books: Verdict[]; wanted?: Id; kept: Map<number, 'wish' | 'added'> } | undefined;

export default function LensScreen({ library, ask, talking = false, wanted, asked }: { library: Library; ask?: string; talking?: boolean; wanted?: Id; /** The copy of it somebody came from. */ asked?: Id }) {
  const [seeing, setSeeing] = useState(!ask && !talking);
  const camera = useCamera(seeing);
  const [again] = useState(() => (cameBack() && !ask && !talking && last?.wanted === wanted ? last : undefined));
  const [shot, setShot] = useState<Shot | undefined>(() => again && { ...again, url: URL.createObjectURL(again.photo) });
  const [books, setBooks] = useState<Verdict[] | undefined>(again?.books);
  const [trouble, setTrouble] = useState<string>();
  const [code, setCode] = useState<string>(); // the barcode that was read
  const [marked, setMarked] = useState<number>();
  const looking = useRef<AbortController>(undefined);
  const sought = wanted ? library.book(wanted) : undefined;
  const found = sought && books && hunt(library, sought.work.id, books, asked);
  // Inside another volume it is that one's spine that has to be found.
  const spine = (sought?.copies.find((c) => c.id === asked) ?? sought?.copies[0])?.work ?? wanted;
  const { shoot, state, video } = camera;

  const current = useRef<Shot>(undefined);
  current.current = shot;
  const see = useCallback(async () => current.current?.photo ?? (state === 'on' ? await shoot() : undefined), [shoot, state]);
  // What was read in the photo is known, so nobody has to read it again.
  const talk = useTalk((about = wanted && `book:${wanted}`) => ({ about, tells: onScreen(library, about, shot && books?.length ? seenThroughLens(library, books, marked) : undefined) }), { see });
  const inTalk = talk.phase !== 'idle' || Boolean(talk.answer || talk.trouble);

  // Arrived here with a question from somewhere else.
  const { ask: put, listen } = talk;
  useEffect(() => {
    if (ask) void put(ask);
    else if (talking) listen();
  }, [ask, talking, put, listen]);

  const clear = useCallback(() => {
    looking.current?.abort();
    hush();
    setShot((old) => void (old && URL.revokeObjectURL(old.url)));
    setBooks(undefined);
    setTrouble(undefined);
    setCode(undefined);
    setMarked(undefined);
    last = undefined;
  }, []);
  useEffect(
    () => () => {
      looking.current?.abort();
      hush();
    },
    [],
  );

  const check = async (what: { photo?: Blob; isbn?: string }, view?: Blob) => {
    clear();
    talk.stop();
    warmUp();
    const mine = new AbortController();
    looking.current = mine;
    const photo = what.photo && (await shrink(what.photo));
    const isbn = what.isbn ?? (photo && !sought ? await barcodeIn(photo) : undefined);
    const still = photo ?? view;
    if (still) {
      const size = await createImageBitmap(still).catch(() => undefined);
      if (!size) return setTrouble("This phone can't open that picture. Take a new photo, or choose another one.");
      setShot({ url: URL.createObjectURL(still), photo: still, width: size.width, height: size.height });
      size.close();
    }
    setCode(isbn);
    try {
      // With a barcode that no catalogue knows, the cover itself is read.
      const { books: read } = await api.lens({ isbn, photo: still, wanted: sought && spine }, mine.signal);
      if (mine.signal.aborted) return;
      setBooks(read);
      if (still && current.current) last = { photo: still, width: current.current.width, height: current.current.height, books: read, wanted, kept: new Map() };
      tick([18, 60, 18]);
      if (sought) void speak(hunt(library, sought.work.id, read, asked).say);
      else if (read.length) void speak(tellAll(read, library));
    } catch (error) {
      if (mine.signal.aborted) return;
      setTrouble(error instanceof Offline ? 'offline' : (error as Error).message);
    }
  };
  const press = async () => {
    tick();
    const photo = await shoot();
    if (photo) await check({ photo });
  };

  /** Found it: off the shelf it goes, or back where it was missed. */
  const copies = found?.copies ?? [];
  const [choosing, setChoosing] = useState(false);
  const take = (copy: Copy) => {
    if (copy.status === 'on_shelf') {
      void change({ kind: 'take_out', copy: copy.id });
      toast('Off the shelf', { action: { label: 'Undo', run: () => void change({ kind: 'put_back', copy: copy.id }) } });
    } else {
      void change({ kind: 'put_back', copy: copy.id });
      toast('Back on the shelf');
    }
    const page = `/book/${sought!.work.id}?copy=${copy.id}`;
    if (copy.id === asked) goBack(page);
    else go(page, { replace: true });
  };

  // --------------------------------------------------------------------- barcodes
  const live = state === 'on' && !shot && !inTalk;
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
          if (!isbn) return;
          tick(30);
          await checkRef.current({ isbn }, await shoot());
        })
        .finally(() => (busy = false));
    }, 350);
    return () => clearInterval(timer);
  }, [scanning, shoot, video]);

  const look = books?.[found ? (found.target?.[0] ?? found.near?.[0] ?? -1) : (marked ?? (books.length === 1 ? 0 : -1))]?.box;
  const open = Boolean(shot || inTalk);
  return (
    <main className={`lens${open ? ' is-open' : ''}${!seeing && !shot ? ' is-blind' : ''}`}>
      <Finder camera={camera}>
        {shot && (
          <Photo shot={shot} look={look}>
            {(width, height) =>
              !books ? null : found ? <Pointer books={books} hunt={found} width={width} height={height} /> : <Marks books={books} library={library} marked={marked} onMark={setMarked} />
            }
          </Photo>
        )}
        {found?.way && (
          <span className="way" style={{ '--turn': `${Math.atan2(found.way[1], found.way[0])}rad` } as CSSProperties} aria-hidden>
            <MoveRight />
          </span>
        )}
        {shot && !books && !trouble && <span className="lens__reading" aria-hidden />}
        <div className="finder__top">
          {shot ? (
            <button type="button" className="round" aria-label="Back to the camera" onClick={clear}>
              <X />
            </button>
          ) : (
            <SoundButton />
          )}
          <span className="finder__say">
            {shot ? (books ? '' : trouble ? '' : 'Reading') : live ? (sought ? 'Fill the picture with one shelf' : 'One book, a pile or a whole shelf') : ''}
          </span>
          {shot ? <SoundButton /> : <TorchButton camera={camera} />}
        </div>
        {state === 'none' && !shot && !inTalk && (
          <div className="finder__none shooting__how">
            <GoodPhoto />
            <h2>{sought ? 'Is it on this shelf?' : 'Do I have this?'}</h2>
            <p>{sought ? 'Take a photo of one shelf. If the book is there, it lights up.' : 'Take a photo of a book, a pile or a whole shelf. You see what you have, and what fills a gap in a series.'}</p>
          </div>
        )}
      </Finder>

      <div className="lens__panel">
        {inTalk ? (
          <Answer library={library} talk={talk} />
        ) : sought && !trouble ? (
          <Sought library={library} book={sought} asked={asked} hunt={found} reading={Boolean(shot)} />
        ) : books ? (
          <Verdicts books={books} code={code} library={library} marked={marked} onMark={setMarked} onAsk={(text) => void talk.ask(text, { aloud: true })} />
        ) : trouble ? (
          <Trouble trouble={trouble} />
        ) : shot ? (
          <p className="lens__wait">Reading the covers and checking your shelves.</p>
        ) : null}
        <div className="lens__controls">
          {inTalk ? (
            <>
              {!seeing && (
                <button type="button" className="round" aria-label="Show a book with the camera" onClick={() => (talk.stop(), talk.forget(), setSeeing(true))}>
                  <CameraIcon />
                </button>
              )}
              <TypeQuestion talk={talk} open={Boolean(ask)} />
              <TalkButton library={library} talk={talk} count={seeing ? 7 : 11} tall={!seeing} />
              {seeing && (
                <button type="button" className="round" aria-label="Stop the conversation" onClick={() => (talk.stop(), talk.forget())}>
                  <X />
                </button>
              )}
            </>
          ) : shot ? (
            <p className="lens__next">
              {copies.length > 0 && (
                <button type="button" className="button" onClick={() => (copies.length > 1 ? setChoosing(true) : take(copies[0]))}>
                  {copies.every((c) => c.status === 'on_shelf') ? 'Take it out' : copies.some((c) => c.status === 'on_shelf') ? 'Which copy is it?' : 'It’s back'}
                </button>
              )}
              <button type="button" className={`button${copies.length ? ' button--soft' : ''}`} onClick={clear}>
                {!books && !trouble ? 'Cancel' : sought ? 'Another shelf' : 'Next book'}
              </button>
            </p>
          ) : (
            <>
              <PhotoButton onPhotos={([p]) => void check({ photo: p })} className="round" label="Choose a photo">
                <Images />
              </PhotoButton>
              {state === 'none' ? (
                <PhotoButton from="camera" onPhotos={([p]) => void check({ photo: p })} className="shutter shutter--camera" label="Take a photo">
                  <CameraIcon />
                </PhotoButton>
              ) : (
                <button type="button" className="shutter" aria-label={sought ? 'Look for it' : 'Do I have this?'} disabled={state !== 'on'} onClick={() => void press()} />
              )}
              <TalkButton library={library} talk={talk} count={5} />
            </>
          )}
        </div>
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
                    {place ? capital([place.where.shelf || place.where.unit, place.where.spot].filter(Boolean).join(': ')) : 'Place unknown'}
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

// ------------------------------------------------------------------------ on the photo

/** The photo, filling the screen. What falls outside can be pushed into view, and `look` is. */
function Photo({ shot, look, children }: { shot: Shot; look?: Verdict['box']; children?: (width: number, height: number) => ReactNode }) {
  const [ref, { width: W, height: H }, pane] = useSize<HTMLDivElement>();
  const scale = Math.max(W / shot.width, H / shot.height);
  const [width, height] = [shot.width * scale, shot.height * scale];
  const seen = useRef(false);
  const [x, y] = look ? [(look[0] + look[2]) / 2000, (look[1] + look[3]) / 2000] : [0.5, 0.5];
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

function Marks({ books, library, marked, onMark }: { books: Verdict[]; library: Library; marked?: number; onMark: (n: number) => void }) {
  const told = useMemo(() => inOrder(books, library), [books, library]);
  return (
    <div className="marks">
      {told.map(({ verdict, told: { tone, head }, n }) => {
        if (!verdict.box) return null;
        const [x0, y0, x1, y1] = verdict.box.map((v) => v / 10);
        return (
          <button
            key={n}
            type="button"
            className={`mark is-${tone}${marked === n ? ' is-marked' : ''}`}
            style={{ left: `${x0}%`, top: `${y0}%`, width: `${x1 - x0}%`, height: `${y1 - y0}%` }}
            aria-label={`${verdict.title}: ${head}`}
            onClick={() => onMark(n)}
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

function Badge({ tone }: { tone: Told['tone'] }) {
  return (
    <span className={`badge is-${tone}`} aria-hidden>
      {tone === 'have' ? <Check /> : tone === 'wish' ? <Heart /> : tone === 'gap' ? <Plus /> : null}
    </span>
  );
}

// --------------------------------------------------------------------------- the answer

function Verdicts({ books, code, library, marked, onMark, onAsk }: { books: Verdict[]; code?: string; library: Library; marked?: number; onMark: (n: number) => void; onAsk: (text: string) => void }) {
  const list = useRef<HTMLUListElement>(null);
  const told = inOrder(books, library);
  useEffect(() => {
    if (marked !== undefined) list.current?.querySelector(`[data-n="${marked}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [marked]);
  if (!books.length) {
    return (
      <div className="lens__none">
        <h2>{code ? 'No catalogue knows this barcode' : 'No readable title in this photo'}</h2>
        <p>
          {code
            ? `The number was read well: ${code}. Turn the book round and take a photo of the cover, or look the title up yourself.`
            : 'Hold the phone closer, so the cover or the spine fills the picture, and keep it still.'}
        </p>
        {code && (
          <p>
            <button type="button" className="button button--light" onClick={() => go('/')}>
              Search my library
            </button>
          </p>
        )}
      </div>
    );
  }
  const have = told.filter((t) => t.told.tone === 'have').length;
  return (
    <>
      {books.length > 1 && (
        <h2 className="lens__sum">
          {plural(books.length, 'book')}, {have === books.length ? 'and you have them all' : have ? `${have} of them yours` : 'none of them yours'}
        </h2>
      )}
      <ul className={`verdicts${books.length === 1 ? ' is-one' : ''}`} ref={list}>
        {told.map(({ verdict, told: t, n }) => (
          <li key={n} data-n={n} className={marked === n ? 'is-marked' : ''} onPointerDown={() => verdict.box && onMark(n)}>
            <VerdictCard n={n} verdict={verdict} told={t} library={library} big={books.length === 1} onAsk={onAsk} />
          </li>
        ))}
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
            <h2>{reading ? 'Looking along the spines' : book.work.title}</h2>
            <p>{line}</p>
          </>
        )}
      </div>
    </section>
  );
}

function VerdictCard({ n, verdict: v, told, library, big, onAsk }: { n: number; verdict: Verdict; told: Told; library: Library; big: boolean; onAsk: (text: string) => void }) {
  const [placing, setPlacing] = useState(false);
  const [kept, setKept] = useState(() => last?.kept.get(n));
  const keep = (how: 'wish' | 'added') => {
    setKept(how);
    last?.kept.set(n, how);
  };
  const book = v.work ? library.book(v.work) : undefined;
  const ours = v.copies?.flatMap((id) => library.copies.get(id) ?? []) ?? [];
  const copy = ours.find((c) => c.status === 'on_shelf' && library.placeOf(c)) ?? ours.find(statusLine) ?? ours[0]; // the one that `told` is about
  const item = copy && library.placeOf(copy);
  const away = copy && statusLine(copy);
  const wish = () => {
    void change({ kind: 'wish', title: v.title, authors: v.authors, series: v.series?.id, book: v.book });
    keep('wish');
    toast(`${v.title} is on the wish list`);
  };
  const add = (shelf?: Id) => {
    void change({ kind: 'add_book', book: v.book ?? { source: 'manual', title: v.title, authors: v.authors }, shelf });
    setPlacing(false);
    keep('added');
    toast(`${v.title} is in your library`);
  };
  return (
    <article className={`verdict is-${told.tone}`}>
      <Cover title={v.title} author={v.authors[0]} image={book?.work.cover} url={v.coverUrl} colour={item?.colour} width={big ? 88 : 46} />
      <div className="verdict__text">
        <p className="verdict__head">
          <Badge tone={told.tone} /> {kept === 'wish' ? 'On your wish list' : kept === 'added' ? 'Now in your library' : told.head}
        </p>
        <h3>{v.title}</h3>
        <p>{[v.authors.slice(0, 2).join(' & '), v.year].filter(Boolean).join(' · ')}</p>
        {told.line && <p className={away ? 'is-missing' : 'verdict__line'}>{told.line}</p>}
        <p className="verdict__buttons">
          {(v.verdict === 'have' || v.verdict === 'inside') && v.work ? (
            <Link className="chip" to={`/book/${v.work}${copy ? `?copy=${copy.id}` : ''}`}>
              <BookOpenText aria-hidden /> {item ? 'Show me where' : 'Open'}
            </Link>
          ) : told.item ? (
            <Link className="chip" to={`/item/${told.item}`}>
              <BookOpenText aria-hidden /> Look at it
            </Link>
          ) : (
            kept !== 'added' && (
              <>
                {!kept && v.verdict !== 'wished' && (
                  <button type="button" className="chip" onClick={wish}>
                    <Heart aria-hidden /> Wish list
                  </button>
                )}
                <button type="button" className="chip" onClick={() => setPlacing(true)}>
                  <Plus aria-hidden /> I bought it
                </button>
              </>
            )
          )}
          {big && (
            <button type="button" className="chip" onClick={() => onAsk(`Tell me about ${v.title}${v.authors[0] ? ` by ${v.authors[0]}` : ''}.`)}>
              Tell me about it
            </button>
          )}
          {!big && v.series?.id && v.verdict === 'missing' && (
            <Link className="chip" to={`/series/${v.series.id}`}>
              The series <ChevronRight aria-hidden />
            </Link>
          )}
        </p>
      </div>
      {placing && (
        <ShelfPicker library={library} title="Where will it stand?" onClose={() => setPlacing(false)} onPick={add} later={() => add()} />
      )}
    </article>
  );
}

function Trouble({ trouble }: { trouble: string }) {
  const offline = trouble === 'offline';
  return (
    <div className="lens__none">
      <h2>{offline ? 'No connection to the library at home' : 'That didn’t work'}</h2>
      <p>{offline ? 'Reading a photo needs the server. Your own catalogue is on this phone, so you can still look a title up.' : trouble}</p>
      {offline && (
        <p>
          <button type="button" className="button button--light" onClick={() => go('/')}>
            Search my library
          </button>
        </p>
      )}
    </div>
  );
}
