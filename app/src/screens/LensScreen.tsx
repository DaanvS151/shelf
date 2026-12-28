/**
 * Point the phone at books. A photo of one book, a pile or a whole shop shelf says which ones
 * you have and which would fill a gap; a question is answered aloud, about whatever the camera
 * sees. Barcodes are recognised by themselves. Finding one of your own books is another screen (FindScreen).
 */
import { Camera as CameraIcon, Check, ChevronDown, History, Images, Keyboard, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Verdict } from '../api';
import { BookRow, Link } from '../components/Bits';
import { Finder, GoodPhoto, isLive, NoCamera, PhotoButton, TorchButton, useCamera } from '../components/Camera';
import { Host } from '../components/Faces';
import { ScanSwitch } from '../components/ScanSwitch';
import { Seen } from '../components/Seen';
import { Badge, copyIn } from '../components/VerdictCard';
import { Answer, SoundButton, TalkButton, TypeQuestion } from '../components/Talker';
import type { Library } from '../data/library';
import { tick, useOnce, useSize, useSlow } from '../lib/hooks';
import { aboutOf, barcodeIn, looking, useLook, useTalking, type Look } from '../lib/looking';
import { nameOf, persona } from '../lib/persona';
import { cameBack, go, goBack, reducedMotion, useCover, useTabAgain } from '../lib/router';
import { onScreen } from '../lib/subject';
import { canHear, useTalk } from '../lib/talk';
import { publisherOf } from '../lib/text';
import { inGroups, renew, seenThroughLens, summary, tell, tellAll, type Groups } from '../lib/verdict';
import { hush, speak, warmUp } from '../lib/voice';
import '../styles/shop.css';

/** Where the list of books stands when one was tapped in the photo. */
const TO_MARKED = -1;
const type = () => go('/lens/type');

export default function LensScreen({ library }: { library: Library }) {
  const [kept] = useState(() => looking.enter(aboutOf(), undefined, cameBack()));
  const camera = useCamera();
  const { shoot, state, video } = camera;
  const look = useLook();
  const inTalk = useTalking();
  const { trouble, marked, added } = look ?? {};
  const once = useOnce();
  // What was read stays; whether we have it can change while somebody looks at it.
  const books = useMemo(() => look?.books?.map((v, n) => renew(added?.[n]?.work ? { ...v, work: added[n].work } : v, library)), [look?.books, added, library]);
  useEffect(() => books?.forEach((v, n) => void ((v.verdict === 'have' || v.verdict === 'inside') && looking.arrived(n))), [books]);
  // In the order of when they were read, so nothing jumps when one of them is bought.
  const order = books ? (looking.order ??= inGroups(books, library)) : undefined;

  const see = useCallback(async () => looking.look?.photo ?? (state === 'on' ? await shoot() : undefined), [shoot, state]);
  // What was read in the photo is known, so nobody has to read it again.
  const talk = useTalk((about?: string) => ({ about, tells: onScreen(library, about, books?.length ? seenThroughLens(library, books, marked) : undefined) }), { see, name: 'lens' });
  const { listen, forget, stop } = talk;
  useEffect(() => void (kept || forget()), [kept, forget]);

  const told = useRef<(books: Verdict[]) => void>(undefined);
  told.current = (read) => {
    if (read.length) void speak(tellAll(read, library));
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
  // A photo that is still being read stays; what was read is in the history.
  useTabAgain(() => void ((look && !books && !trouble) || clear()));

  // Back takes away one thing at a time: the sheet, the talk, the photo, and then the lens. The talk
  // is always on top, also when it was opened first, so only how many of the two there are counts.
  const back = () => (looking.talking ? endTalk() : clear());
  // What was opened from the history has that under it.
  const fresh = Boolean(look) && !look?.past;
  useCover(fresh || inTalk, back);
  useCover(fresh && inTalk, back);

  const openTalk = () => {
    looking.talk(true);
    if (canHear() && !talk.draft.current) listen();
  };

  // --------------------------------------------------------------------- barcodes
  const live = state === 'on' && !look && !inTalk;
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
          if (!isbn || isbn === looking.loose) return; // that one said nothing: now the front
          tick(30);
          await checkRef.current({ isbn }, await shoot());
        })
        .finally(() => (busy = false));
    }, 350);
    return () => clearInterval(timer);
  }, [live, shoot, video]);

  const at = books?.[marked ?? (books.length === 1 ? 0 : (order?.first[0] ?? -1))]?.box;
  /** Nothing to say about it, but they can look it up themselves. */
  const lookUp = look?.offline || books?.length === 0;
  const blind = inTalk && !look && state !== 'on'; // nothing to see: the talk has the whole wall
  const ways = state === 'none' && !look && !inTalk;
  /** The picture of the camera has the whole screen, also in the moment before it comes. */
  const viewing = !look && !inTalk && (state === 'on' || (state === 'starting' && isLive()));
  const another = looking.loose && (
    <button type="button" onClick={() => clear()}>
      Another book
    </button>
  );
  const typing = (
    <p className="lens__type">
      <Link to="/lens/type">
        <Keyboard aria-hidden /> Type the title
      </Link>
      {another}
    </p>
  );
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
      ) : null}
      <span className="finder__say">{viewing && looking.loose && 'Now the front cover'}</span>
      <span className="finder__more">
        {!look && !inTalk && (
          <Link to="/history" className="round round--named" aria-label="Your history">
            <History />
            <small aria-hidden>History</small>
          </Link>
        )}
        {!viewing && <SoundButton />}
      </span>
    </div>
  );
  return (
    <main className={`lens${look || inTalk ? ' is-open' : ''}${blind ? ' is-blind' : ''}${viewing ? ' is-live' : ''}`} onClickCapture={once}>
      <Finder camera={camera}>
        {look?.url && (
          <Photo look={look} at={at}>
            {(width, height) =>
              !books ? null : <Marks books={books} library={library} marked={marked} width={width} height={height} />
            }
          </Photo>
        )}
        {look && !books && !trouble && <span className="lens__reading" aria-hidden />}
        {!blind && top}
        {!look && !inTalk && !(viewing && looking.loose) && <ScanSwitch now="/lens" questions={library.questions.length} />}
        {ways && (
          <div className="finder__none shooting__how">
            <PhotoButton from="camera" onPhotos={photographed} className="lens__drawing" label="Take a photo">
              <GoodPhoto />
            </PhotoButton>
            {looking.loose && <h2>Now the front cover</h2>}
            <p>{looking.loose ? `Photograph the front of the book. ISBN ${looking.loose} stays with it.` : 'Take a photo of a book, a pile or a whole shelf. You see what you have, and what fills a gap in a series.'}</p>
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
        ) : books ? (
          <Verdicts books={books} order={order!} look={look!} library={library} onAsk={(text) => (looking.talk(true), talk.type(), void talk.ask(text, { aloud: true }))} />
        ) : trouble ? (
          <Trouble trouble={trouble} offline={look?.offline} />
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
              {lookUp && look.offline && (
                <button type="button" className="button" onClick={type}>
                  Type the title
                </button>
              )}
              {trouble && look.photo && (
                <button type="button" className={`button${lookUp ? ' button--soft' : ''}`} onClick={looking.again}>
                  Try again
                </button>
              )}
              {!(lookUp && look.offline) && (
                <button type="button" className={`button${trouble && look.photo ? ' button--soft' : ''}`} onClick={() => (!books && !trouble ? clear() : next.current())}>
                  {!books && !trouble ? 'Cancel' : books?.length === 0 && look.code ? 'Photograph the front' : trouble || !books?.length ? 'New photo' : books.length > 1 ? 'Next photo' : 'Next book'}
                </button>
              )}
              {lookUp && !look.offline && (
                <button type="button" className="button button--soft" onClick={type}>
                  Type the title
                </button>
              )}
              {books && books.length > 0 && (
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
              <NoCamera />
              <TalkButton library={library} talk={talk} count={5} onPress={openTalk} />
              {typing}
            </>
          ) : (
            <>
              <p className="lens__type">{looking.loose ? another : 'Show the front of a book, or its barcode'}</p>
              <PhotoButton onPhotos={photographed} className="round round--named" label="Choose a photo">
                <Images aria-hidden />
                <small aria-hidden>Photos</small>
              </PhotoButton>
              <button type="button" className="shutter" aria-label="Do I have this?" disabled={state !== 'on'} onClick={() => void press()} />
              <span className="lens__side">
                <TorchButton camera={camera} />
                <Link to="/lens/type" className="round round--named" aria-label="Type the title">
                  <Keyboard aria-hidden />
                  <small aria-hidden>Type</small>
                </Link>
              </span>
            </>
          )}
        </div>
      </div>
      <div ref={cameraApp} hidden>
        <PhotoButton from="camera" onPhotos={photographed}>
          Take a photo
        </PhotoButton>
      </div>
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
            ? `I read ISBN ${code}${publisherOf(code) ? `, a number from ${publisherOf(code)},` : ''} but couldn’t find which book that is. Turn the book over and photograph the front. The number stays with it, so next time the barcode is enough.`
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
      <Seen
        verdict={books[n]}
        library={library}
        big={books.length === 1}
        added={n in look.added && !look.added[n].here}
        onBought={() => looking.bought(n)}
        onAsk={marked === n && books.length > 1 ? onAsk : undefined}
        onMistaken={code && books.length === 1 && !look.past ? looking.mistaken : undefined}
      />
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

function Trouble({ trouble, offline }: { trouble: string; offline?: boolean }) {
  return (
    <div className="lens__none">
      <h2>{offline ? 'No connection' : 'That didn’t work'}</h2>
      <p>{offline ? `I’ll keep this photo and read it once you’re connected again. Until then you can type the title: your own books are on this phone.` : trouble}</p>
    </div>
  );
}
