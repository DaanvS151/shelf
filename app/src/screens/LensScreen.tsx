/**
 * Point the phone at books. A photo of one book, a pile or a whole shop shelf says which ones
 * you have and which would fill a gap; a question is answered aloud, about whatever the camera
 * sees. Barcodes are recognised by themselves.
 */
import { BookOpenText, Camera as CameraIcon, Check, ChevronRight, Heart, Images, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, Offline, type Verdict } from '../api';
import { Link, statusLine } from '../components/Bits';
import { Finder, PhotoButton, TorchButton, useCamera } from '../components/Camera';
import { Cover } from '../components/Cover';
import { ShelfPicker } from '../components/Pickers';
import { Answer, SoundButton, TalkButton, TypeQuestion } from '../components/Talker';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { change } from '../data/store';
import type { Id } from '../data/types';
import { tick, useSize } from '../lib/hooks';
import { cover, shrink } from '../lib/photo';
import { cameBack, go } from '../lib/router';
import { useTalk } from '../lib/talk';
import { plural } from '../lib/text';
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

/** The last photo that was looked at: still there after a look at one of its books. */
let last: { photo: Blob; width: number; height: number; books: Verdict[] } | undefined;

export default function LensScreen({ library, ask, talking = false }: { library: Library; ask?: string; talking?: boolean }) {
  const [seeing, setSeeing] = useState(!ask && !talking);
  const camera = useCamera(seeing);
  const [again] = useState(() => (cameBack() && !ask && !talking ? last : undefined));
  const [shot, setShot] = useState<Shot | undefined>(() => again && { ...again, url: URL.createObjectURL(again.photo) });
  const [books, setBooks] = useState<Verdict[] | undefined>(again?.books);
  const [trouble, setTrouble] = useState<string>();
  const [code, setCode] = useState<string>(); // the barcode that was read
  const looking = useRef<AbortController>(undefined);
  const { shoot, state, video } = camera;

  const current = useRef<Shot>(undefined);
  current.current = shot;
  const see = useCallback(async () => current.current?.photo ?? (state === 'on' ? await shoot() : undefined), [shoot, state]);
  const talk = useTalk(see);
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
    const isbn = what.isbn ?? (photo && (await barcodeIn(photo)));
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
      const { books: found } = await api.lens({ isbn, photo: still }, mine.signal);
      if (mine.signal.aborted) return;
      setBooks(found);
      if (still && current.current) last = { photo: still, width: current.current.width, height: current.current.height, books: found };
      tick([18, 60, 18]);
      if (found.length) void speak(tellAll(found, library));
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

  // --------------------------------------------------------------------- barcodes
  const live = state === 'on' && !shot && !inTalk;
  const checkRef = useRef(check);
  checkRef.current = check;
  useEffect(() => {
    if (!live || !window.BarcodeDetector) return;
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
  }, [live, shoot, video]);

  const [marked, setMarked] = useState<number>();
  const open = Boolean(shot || inTalk);
  return (
    <main className={`lens${open ? ' is-open' : ''}${!seeing && !shot ? ' is-blind' : ''}`}>
      <Finder camera={camera} still={shot?.url}>
        {shot && !books && !trouble && <span className="lens__reading" aria-hidden />}
        {shot && books && <Marks shot={shot} books={books} library={library} marked={marked} onMark={setMarked} />}
        <div className="finder__top">
          {shot ? (
            <button type="button" className="round" aria-label="Back to the camera" onClick={clear}>
              <X />
            </button>
          ) : (
            <SoundButton />
          )}
          <span className="finder__say">
            {shot ? (books ? '' : trouble ? '' : 'Reading') : live ? 'One book, a pile or a whole shelf' : ''}
          </span>
          {shot ? <SoundButton /> : <TorchButton camera={camera} />}
        </div>
        {state === 'none' && !shot && !inTalk && (
          <div className="finder__none">
            <h2>The live camera isn't available here</h2>
            <p>Take a photo of a book, a pile or a whole shelf instead. It works just as well.</p>
            <p className="buttons">
              <PhotoButton from="camera" onPhotos={([p]) => void check({ photo: p })} className="button button--light">
                Take a photo
              </PhotoButton>
            </p>
          </div>
        )}
      </Finder>

      <div className="lens__panel">
        {inTalk ? (
          <Answer library={library} talk={talk} />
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
            <button type="button" className="button button--light lens__again" onClick={clear}>
              Next book
            </button>
          ) : (
            <>
              <PhotoButton onPhotos={([p]) => void check({ photo: p })} className="round" label="Choose a photo">
                <Images />
              </PhotoButton>
              <button type="button" className="shutter" aria-label="Do I have this?" disabled={state !== 'on'} onClick={() => void press()} />
              <TalkButton library={library} talk={talk} count={5} />
            </>
          )}
        </div>
      </div>
    </main>
  );
}

// ------------------------------------------------------------------------ on the photo

function Marks({ shot, books, library, marked, onMark }: { shot: Shot; books: Verdict[]; library: Library; marked?: number; onMark: (n: number) => void }) {
  const [ref, { width: W, height: H }] = useSize<HTMLDivElement>();
  const at = cover(shot.width, shot.height, W, H);
  const told = useMemo(() => inOrder(books, library), [books, library]);
  return (
    <div className="marks" ref={ref}>
      {W > 0 &&
        told.map(({ verdict, told: { tone, head }, n }) => {
          if (!verdict.box) return null;
          const [x0, y0, x1, y1] = verdict.box.map((v, i) => (v / 1000) * (i % 2 ? shot.height : shot.width) * at.scale + (i % 2 ? at.y : at.x));
          return (
            <button
              key={n}
              type="button"
              className={`mark is-${tone}${marked === n ? ' is-marked' : ''}`}
              style={{ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }}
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
            <VerdictCard verdict={verdict} told={t} library={library} big={books.length === 1} onAsk={onAsk} />
          </li>
        ))}
      </ul>
    </>
  );
}

function VerdictCard({ verdict: v, told, library, big, onAsk }: { verdict: Verdict; told: Told; library: Library; big: boolean; onAsk: (text: string) => void }) {
  const [placing, setPlacing] = useState(false);
  const [kept, setKept] = useState<'wish' | 'added'>();
  const book = v.work ? library.book(v.work) : undefined;
  const place = book?.places.find(Boolean);
  const item = v.copies?.flatMap((id) => library.copies.get(id) ?? []).map((c) => library.placeOf(c)).find(Boolean) ?? place;
  const away = v.copies?.flatMap((id) => library.copies.get(id) ?? []).map(statusLine).find(Boolean);
  const wish = () => {
    void change({ kind: 'wish', title: v.title, authors: v.authors, series: v.series?.id, book: v.book });
    setKept('wish');
    toast(`${v.title} is on the wish list`);
  };
  const add = (shelf?: Id) => {
    void change({ kind: 'add_book', book: v.book ?? { source: 'manual', title: v.title, authors: v.authors }, shelf });
    setPlacing(false);
    setKept('added');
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
            <Link className="chip" to={`/book/${v.work}`}>
              <BookOpenText aria-hidden /> {item ? 'Show me where' : 'Open'}
            </Link>
          ) : told.item ? (
            <Link className="chip" to={`/item/${told.item}`}>
              <BookOpenText aria-hidden /> Look at it
            </Link>
          ) : (
            !kept && (
              <>
                {v.verdict !== 'wished' && (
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
