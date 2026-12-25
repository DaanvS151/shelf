/** Taking the photos of a scan, waiting while they are read, and then what changed on the shelves. */
import { Camera as CameraIcon, Check, ChevronRight, ImagePlus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, Offline, picture, type Capture, type EntryType, type Scan, type ScanEntry, type Verdict } from '../api';
import { AddBook } from '../components/AddBook';
import { Empty, Link, Section, TopBar } from '../components/Bits';
import { InHand } from '../components/InHand';
import { ReadPhoto, tally } from '../components/ReadPhoto';
import { Finder, GoodPhoto, NoCamera, PhotoButton, TorchButton, useCamera } from '../components/Camera';
import { BookPicker, ShelfPicker, UnitDrawing } from '../components/Pickers';
import { Sheet } from '../components/Sheet';
import { Spine } from '../components/Spine';
import { ShelfCamera, useShelfCamera } from '../components/ShelfCamera';
import { ShelfRow } from '../components/ShelfRow';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { sync } from '../data/store';
import type { Id, Item } from '../data/types';
import { coverage, nextShelf, presumed, SHADES } from '../lib/coverage';
import { tick, useLoad, useSize, useSlow } from '../lib/hooks';
import { bounds } from '../lib/geometry';
import { address, go, goBack, letGo } from '../lib/router';
import { follow, opened } from '../lib/following';
import { isHeic } from '../lib/files';
import { allSent, beginAgain, forget, leaveOut, send, sendAgain, throwAway, tidy, tooLate, useShots, type Shot } from '../lib/sending';
import { asNow, askOf, booksIn, fresh as freshIn, isDoubtful, isRead, seenOn, shelvesOn, told, whereOf, type Ask } from '../lib/report';
import { capital, inTheRoom, plural, shelfFirst, theShelf } from '../lib/text';
import { renew, tell } from '../lib/verdict';
import { roomName } from '../lib/view';

const PREVIEW = import.meta.env.MODE === 'demo';
/** The books in a hand whose card came up by itself. That happens once. */
const shownAlready = new Set<Id>();
/** The app was just opened: what is there now was read before. */
let justOpened = true;

export default function ScanSessionScreen({ library, id, shelf, near }: { library: Library; id: Id; /** The one to photograph. */ shelf?: Id; /** One of the bookcase somebody stands at. */ near?: Id }) {
  const { data: scan, error, reload } = useLoad(() => api.scan(id), [id, library.data.revision]);
  useEffect(() => void (scan && scan.status !== 'processing' && opened(id)), [scan, id]);
  const busy = scan?.status === 'processing' || scan?.captures?.some((c) => c.status === 'queued' || c.status === 'reading');
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(reload, PREVIEW ? 700 : 2000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);
  const done = scan?.status === 'done';
  /** The library is the one after this scan. */
  const [here, setHere] = useState(false);
  // Somebody who watches the photos being read sees the last one through before the outcome comes.
  const [watching, setWatching] = useState(false);
  const seen = () => {
    window.scrollTo(0, 0);
    setWatching(false);
  };
  const waiting = scan?.status === 'processing';
  if (waiting && !watching) setWatching(true);
  useEffect(() => {
    if (done) void sync().finally(() => setHere(true));
  }, [done]);

  if (error && !scan) {
    return (
      <main>
        <TopBar back="/scan" />
        <Empty title="This scan can't be opened">
          <p>{error}</p>
        </Empty>
        <div className="page">
          <Late scan={id} />
        </div>
      </main>
    );
  }
  if (!scan) return <main className="shooting" aria-busy />;
  if (scan.status === 'open') return <Shooting library={library} id={id} scan={scan} first={shelf} near={near} reload={reload} />;
  if (waiting || (done && watching)) return <Waiting scan={scan} onSeen={seen} reload={reload} />;
  return <Report library={library} scan={scan} isHere={here} reload={reload} />;
}

// --------------------------------------------------------------------------- taking photos

function Shooting({ library, id, scan, first, near, reload }: { library: Library; id: Id; scan: Scan; first?: Id; near?: Id; reload: () => void }) {
  const camera = useCamera();
  const blind = camera.state === 'none';
  const [target, setTarget] = useState(first);
  const [choosing, setChoosing] = useState(false);
  const shots = useShots(id);
  const [open, setOpen] = useState<Id>();
  const [flash, setFlash] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const [stopping, setStopping] = useState(false);
  const stopped = useRef(false);
  const strip = useRef<HTMLUListElement>(null);
  const captures = scan.captures ?? [];

  const settled = shots.filter((s) => s.id || s.late).length;
  useEffect(() => {
    if (settled) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);
  useEffect(() => {
    sendAgain(id);
    return () => tidy(id);
  }, [id]);
  const add = (photos: Blob[]) => {
    send(id, photos, target, next?.id);
    setTarget(undefined); // the next photo is most likely of the next shelf
    setTimeout(() => strip.current?.scrollTo({ left: 1e6, behavior: 'smooth' }), 60);
  };

  const shoot = async () => {
    tick();
    setFlash((n) => n + 1);
    const photo = await camera.shoot(true);
    if (photo) add([photo]);
  };
  const finish = async () => {
    setFinishing(true);
    try {
      sendAgain(id);
      await allSent(id);
      if (stopped.current) return;
      await api.finishScan(id);
      tooLate(id);
      if (!onlySettled) follow(id);
      if (address() !== `/scan/${id}`) return; // somebody has gone on already
      // Books that were in somebody's hand and have their place: there is nothing more to tell.
      if (onlySettled && !shots.some((s) => !s.id)) return goBack('/scan');
      letGo(`/scan/${id}`); // after a report that led on to this scan, there is one report to leave
      reload();
    } catch (error) {
      if (!stopped.current) toast((error as Error).message, { bad: true });
      setFinishing(false);
    }
  };

  const cards: { key: string; url: string; capture?: Capture; shot?: Shot }[] = [
    ...captures.map((c) => ({ key: c.id, url: shots.find((s) => s.id === c.id && !isHeic(s.photo))?.url ?? picture(c.image, 66), capture: c })),
    ...shots.filter((s) => !captures.some((c) => c.id === s.id)).map((s) => ({ key: s.key, url: s.url, shot: s })),
  ];
  const opened = captures.find((c) => c.id === open);
  // One book in the hand: the answer comes up by itself, but not once more when the app is opened again.
  useState(() => {
    if (justOpened) for (const c of captures) if (c.loose) shownAlready.add(c.id);
    justOpened = false;
  });
  const loose = captures.find((c) => c.loose && !shownAlready.has(c.id))?.id;
  useEffect(() => {
    if (!loose || open || choosing || finishing) return;
    shownAlready.add(loose);
    setOpen(loose);
  }, [loose, open, choosing, finishing]);
  // The same photo once more is no other photo: it gets the one that is there, for the shelf that was chosen last.
  const [before] = useState(() => new Set(captures.map((c) => c.id)));
  const again = shots.filter((s, n) => s.id && (before.has(s.id) || shots.findIndex((o) => o.id === s.id) < n));
  const [twice, meant] = [again.length, again.at(-1)?.shelf];
  const known = useRef(twice);
  useEffect(() => {
    if (twice > known.current) toast(meant ? `You already have this photo. It is of ${nameOf(library, meant)} now` : 'You already have this photo');
    known.current = twice;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [twice]);
  const onlySettled = captures.length > 0 && captures.every((c) => c.loose?.length && c.loose.every((v) => isSettled(v, library)));
  const covered = new Set([...shelvesOn(captures), ...shots.flatMap((s) => (s.shelf && !s.id ? [s.shelf] : []))]);
  const latest = (target && library.shelves.get(target)?.unit.id) ?? captures.findLast((c) => c.unit)?.unit ?? library.shelves.get(near ?? '')?.unit.id;
  const unit = latest ? library.units.get(latest) : undefined;
  const aim = target ? library.shelves.get(target)?.shelf.name : undefined;
  // Only a suggestion: whoever photographs another shelf just does so.
  const next = target ? undefined : nextShelf(library, unit, new Set([...covered, ...presumed(shots, captures)]));
  const nextIs = next?.name && `Next: ${theShelf(next.name)}`;
  const map = unit && !captures.at(-1)?.loose && (
    <button type="button" className="finder__map" aria-label="Choose the shelf" onClick={() => setChoosing(true)}>
      <UnitDrawing unit={unit} picked={target} at={next?.id} fill={(s) => (covered.has(s) ? SHADES.done : 'rgb(255 255 255 / 0.22)')} />
    </button>
  );
  return (
    <main className="shooting">
      <Finder camera={camera}>
        {flash > 0 && <span key={flash} className="finder__flash" />}
        <div className="finder__top">
          <button type="button" className="round" aria-label="Close" onClick={() => goBack('/scan')}>
            <X />
          </button>
          {(aim || !blind) && (
            <button type="button" className="finder__aim" onClick={() => setChoosing(true)}>
              {aim ? <b>{capital(shelfFirst(aim))}</b> : (map && nextIs) || 'One shelf at a time, straight from the front'}
            </button>
          )}
          <TorchButton camera={camera} />
        </div>
        {blind && (
          <div className="finder__none shooting__how">
            {map || (!cards.length && <GoodPhoto />)}
            <h2>{aim ? 'Photograph this shelf' : (map && nextIs) || (cards.length ? 'Next shelf or book' : 'Photograph a shelf')}</h2>
            <p>{map && !aim && covered.size ? "The blue shelves are done. You can photograph any other shelf, and I'll see which one it is." : 'Stand right in front of it, close enough to read the spines yourself. A single book in your hand works too.'}</p>
            <button type="button" className="textlink" onClick={() => setChoosing(true)}>
              {aim ? 'Another shelf' : map ? 'Choose it myself' : 'Choose the shelf'}
            </button>
          </div>
        )}
        {!blind && map}
      </Finder>
      <div className="shooting__tray">
        <ul className="shots" ref={strip}>
          {cards.map(({ key, url, capture, shot }) => {
            const note = shotNote(capture, shot);
            return (
              <li key={key}>
                <button type="button" className={note.bad ? 'is-bad' : ''} onClick={() => (capture ? setOpen(capture.id) : sendAgain(id))} aria-label={`Photo: ${note.text}`}>
                  <img src={url} alt="" />
                  <span className={note.busy ? 'is-busy' : ''}>{note.text}</span>
                </button>
              </li>
            );
          })}
          {!cards.length && blind && <li className="shots__none">Your photos appear here while they are being read.</li>}
        </ul>
        <div className={blind ? 'shooting__ways' : 'shooting__buttons'}>
          {blind && (
            <PhotoButton from="camera" heicToo={!PREVIEW} onPhotos={add} className="button button--light">
              <CameraIcon aria-hidden /> Take a photo
            </PhotoButton>
          )}
          <PhotoButton multiple heicToo={!PREVIEW} onPhotos={add} className={blind ? 'button button--dim' : 'round'} label={blind ? undefined : 'Choose photos'}>
            <ImagePlus aria-hidden /> {blind && 'Choose photos'}
          </PhotoButton>
          {!blind && <button type="button" className="shutter" aria-label="Take the photo" disabled={camera.state !== 'on'} onClick={() => void shoot()} />}
          <button type="button" className="button button--light" disabled={!cards.length || finishing} onClick={() => void finish()}>
            {finishing ? 'One moment' : 'Done'}
          </button>
          {blind && <NoCamera many />}
        </div>
        {cards.length > 0 && (
          <button type="button" className="textlink shooting__stop" onClick={() => setStopping(true)}>
            Stop this scan
          </button>
        )}
      </div>
      {choosing && (
        <ShelfPicker
          library={library}
          title="Which shelf is next?"
          confirm="This shelf"
          unit={unit?.id}
          fill={(s) => (covered.has(s) ? SHADES.done : coverage(library, s).unread ? SHADES.todo : undefined)}
          label={(s) => (covered.has(s) ? 'Done' : String(coverage(library, s).unread || ''))}
          onClose={() => setChoosing(false)}
          onPick={(s) => {
            setTarget(s);
            setChoosing(false);
          }}
        />
      )}
      {stopping && <StopScan scan={scan} photos={cards.length} onClose={() => setStopping(false)} onStopped={() => ((stopped.current = true), reload())} />}
      {opened && <ShotSheet library={library} scan={id} capture={opened} onClose={() => setOpen(undefined)} reload={reload} onPhotos={blind ? add : undefined} onDone={() => void finish()} />}
    </main>
  );
}

function shotNote(capture?: Capture, shot?: Shot): { text: string; busy?: boolean; bad?: boolean } {
  if (!capture) return shot?.stuck ? { text: 'Not sent', bad: true } : shot?.waiting ? { text: 'No signal', bad: true } : { text: 'Sending', busy: true };
  if (capture.status === 'failed') return { text: 'Failed', bad: true };
  if (capture.quality?.verdict === 'retake') return { text: 'Retake', bad: true };
  if (capture.waiting) return { text: PREVIEW ? 'No signal' : 'Waiting', busy: true };
  if (capture.status !== 'done') return { text: capture.found ? `${capture.found} so far` : 'Reading', busy: true };
  const ask = askOf(capture);
  if (ask) return { text: { failed: 'Failed', empty: 'Not read', title: 'Which one?', shelf: 'Where?', elsewhere: 'Where?' }[ask], bad: true };
  return { text: plural(capture.loose?.length ?? capture.found ?? 0, 'book') };
}

/** Says something about a photo, or leaves it out. */
type Answer = (work: Promise<unknown>) => Promise<void>;
interface Asked {
  library: Library;
  scan: Id;
  capture: Capture;
  answer: Answer;
}

const leavePhotoOut = (scan: Id, { id }: Capture) => api.dropPhoto(scan, id).then(() => forget(scan, id));

/** We have it, or very likely, so nothing has to be done with it any more. */
const isSettled = (v: Verdict, library: Library) => tell(renew(v, library), library).tone === 'have';

interface ShotSheetProps {
  library: Library;
  scan: Id;
  capture: Capture;
  onClose: () => void;
  reload: () => void;
  /** Without a live view the next photo starts here. */
  onPhotos?: (photos: File[]) => void;
  onDone: () => void;
}

function ShotSheet({ library, scan, capture, onClose, reload, onPhotos, onDone }: ShotSheetProps) {
  const [placed, setPlaced] = useState(false);
  const answer: Answer = async (work) => {
    onClose();
    try {
      await work;
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
    reload();
  };
  const asked = { library, scan, capture, answer };
  const ask = askOf(capture);
  const shelf = capture.shelf ? library.shelves.get(capture.shelf)?.shelf.name : undefined;
  if (ask) {
    return (
      <Sheet title={questionOf(ask, asked).title} onClose={onClose}>
        <Question {...asked} ask={ask} />
      </Sheet>
    );
  }
  if (capture.loose) {
    const over = capture.loose.every((v) => isSettled(v, library));
    const next = (
      <>
        <CameraIcon aria-hidden /> Next photo
      </>
    );
    return (
      <Sheet title={capture.loose.length === 1 ? 'This book' : 'These books'} onClose={onClose}>
        <div className="stack">
          <InHand library={library} books={capture.loose} at={capture.shelf} onPlaced={() => setPlaced(true)} />
          {over && (
            <>
              {onPhotos ? (
                <PhotoButton from="camera" heicToo={!PREVIEW} onPhotos={(photos) => (onClose(), onPhotos(photos))}>
                  {next}
                </PhotoButton>
              ) : (
                <button type="button" className="button" onClick={onClose}>
                  {next}
                </button>
              )}
              <button type="button" className="button button--soft" onClick={() => (onClose(), onDone())}>
                Done
              </button>
            </>
          )}
          {!(over && placed) && (
            <div className="review__else">
              <IsAnother library={library} books={capture.loose} onAdded={() => void answer(leavePhotoOut(scan, capture))} />
              <IsShelf {...asked} look="textlink">
                It's a shelf
              </IsShelf>
              {!over && (
                <button type="button" className="textlink" onClick={() => void answer(leavePhotoOut(scan, capture))}>
                  Leave it out
                </button>
              )}
            </div>
          )}
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title={shelf ? capital(shelfFirst(shelf)) : 'Photo'} onClose={onClose}>
      <div className="stack">
        <ReadPhoto capture={capture} />
        {capture.spines && <p>{tally(capture.spines)}.</p>}
        {capture.quality?.reasons.map((r) => (
          <p key={r}>{r}.</p>
        ))}
        <IsShelf {...asked}>Another shelf</IsShelf>
        <button type="button" className="button button--soft" onClick={() => void answer(api.placePhoto(scan, capture.id, null, true))}>
          This is one book
        </button>
        <button type="button" className="button button--soft" onClick={() => void answer(leavePhotoOut(scan, capture))}>
          Leave this photo out
        </button>
      </div>
    </Sheet>
  );
}

/** "This is a photo of a shelf", and which. The shelf that was chosen beforehand, when a book was seen in front of it. */
function IsShelf({ library, scan, capture, answer, look = 'button button--soft', children }: Asked & { look?: string; children?: ReactNode }) {
  const [placing, setPlacing] = useState(false);
  const put = (shelf: Id) => {
    setPlacing(false);
    void answer(api.placePhoto(scan, capture.id, shelf));
  };
  return (
    <>
      <button type="button" className={look} onClick={() => (capture.loose && capture.shelf ? put(capture.shelf) : setPlacing(true))}>
        {children ?? 'This is a photo of a shelf'}
      </button>
      {placing && <ShelfPicker library={library} title="Which shelf is this?" confirm="This shelf" unit={capture.unit ?? undefined} onClose={() => setPlacing(false)} onPick={put} />}
    </>
  );
}

/** The title was misread: the right one is looked up. With more books in one photo it isn't clear which is meant. */
function IsAnother({ library, books, onAdded }: { library: Library; books: Verdict[]; onAdded: () => void }) {
  const [finding, setFinding] = useState(false);
  if (books.length > 1) return null;
  return (
    <>
      <button type="button" className="textlink" onClick={() => setFinding(true)}>
        It's another book
      </button>
      {finding && <AddBook library={library} onClose={() => setFinding(false)} onAdded={onAdded} />}
    </>
  );
}

const nameOf = (library: Library, shelf?: Id | null) => theShelf(library.shelves.get(shelf ?? '')?.shelf.name || library.shelves.get(shelf ?? '')?.unit.name || 'this shelf');

function questionOf(ask: Ask, { library, capture }: Pick<Asked, 'library' | 'capture'>): { title: string; text: string } {
  switch (ask) {
    case 'failed':
      return { title: 'This photo wasn’t read', text: `${(capture.error ?? 'Something went wrong').replace(/\.$/, '')}.` };
    case 'empty':
      return { title: 'I can’t read any books here', text: 'A whole bookcase in one photo is too small to read. Come closer, until one shelf fills the picture.' };
    case 'title':
      return { title: 'I can’t read which book this is', text: 'Type its title, or take the photo again from closer by.' };
    case 'shelf':
      return { title: 'What does this photo show?', text: 'I don’t know enough of these books to tell which shelf it is.' };
    case 'elsewhere':
      return { title: 'Is this the right shelf?', text: `You chose ${nameOf(library, capture.shelf)}. Going by the books, it looks like ${nameOf(library, capture.elsewhere)}.` };
  }
}

/** What nobody but a person can say about a photo, always with a way on. */
function Question({ ask, ...asked }: Asked & { ask: Ask }) {
  const { library, scan, capture, answer } = asked;
  const [typing, setTyping] = useState(false);
  const [named, setNamed] = useState<Verdict>();
  const put = (shelf?: Id | null, hand?: boolean) => void answer(api.placePhoto(scan, capture.id, shelf, hand));
  const out = (main = false) => (
    <button type="button" className={`button${main ? '' : ' button--soft'}`} onClick={() => void answer(leavePhotoOut(scan, capture))}>
      Leave this photo out
    </button>
  );
  if (named) {
    return (
      <div className="stack">
        <InHand library={library} books={[named]} at={capture.shelf} />
        {renew(named, library).verdict === 'have' ? (
          <button type="button" className="button" onClick={() => void answer(leavePhotoOut(scan, capture))}>
            Next
          </button>
        ) : (
          <button type="button" className="button button--soft" onClick={() => setNamed(undefined)}>
            It's another book
          </button>
        )}
      </div>
    );
  }
  const one = (
    <button type="button" className="button button--soft" onClick={() => put(null, true)}>
      This is one book
    </button>
  );
  return (
    <div className="stack ask-photo">
      <ReadPhoto capture={capture} />
      <p>{questionOf(ask, asked).text}</p>
      {ask === 'failed' && (
        <>
          <button type="button" className="button" onClick={() => put()}>
            Try again
          </button>
          {out()}
        </>
      )}
      {ask === 'empty' && (
        <>
          {out(true)}
          {one}
          <IsShelf {...asked} />
        </>
      )}
      {ask === 'title' && (
        <>
          <button type="button" className="button" onClick={() => setTyping(true)}>
            Type its title
          </button>
          <IsShelf {...asked} />
          {out()}
        </>
      )}
      {ask === 'shelf' && (
        <>
          <IsShelf {...asked} look="button" />
          {one}
          {out()}
        </>
      )}
      {ask === 'elsewhere' && (
        <>
          <button type="button" className="button" onClick={() => put(capture.elsewhere)}>
            It's {nameOf(library, capture.elsewhere)}
          </button>
          <button type="button" className="button button--soft" onClick={() => put(capture.shelf)}>
            It's {nameOf(library, capture.shelf)}
          </button>
          <IsShelf {...asked}>Another shelf</IsShelf>
          {out()}
        </>
      )}
      {typing && (
        <BookPicker
          title="Which book is it?"
          library={library}
          onClose={() => setTyping(false)}
          onPick={({ raw: book, title, authors = [], year, coverUrl }) => {
            setNamed({ book, title, authors, year, coverUrl, confidence: 1, verdict: 'new' });
            setTyping(false);
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------- waiting

interface StopScanProps {
  scan: Scan;
  /** With those that are still on their way. */
  photos: number;
  onClose: () => void;
  /** What was read is kept, and is put in its place now. */
  onStopped: () => void;
}

/** One question: what to do with what was read so far. Nothing is read any more after that. */
function StopScan({ scan, photos, onClose, onStopped }: StopScanProps) {
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string>();
  const captures = scan.captures ?? [];
  const read = captures.filter((c) => c.status === 'done');
  const left = photos - captures.filter(isRead).length;
  const books = seenOn(read);
  const what = scan.overview ? 'shelf' : 'photo';
  const many = (n: number) => plural(n, what, scan.overview ? 'shelves' : 'photos');
  const stop = async (keep: boolean) => {
    setBusy(true);
    try {
      await api.stopScan(scan.id, keep);
    } catch (error) {
      setTrouble(error instanceof Offline ? 'No connection, so the scan couldn’t be stopped. Try again in a moment.' : (error as Error).message);
      return setBusy(false);
    }
    onClose();
    if (keep) {
      tooLate(scan.id); // what hadn't been sent waits on the phone
      return onStopped();
    }
    throwAway(scan.id);
    void sync();
    toast('This scan is thrown away');
    if (address() === `/scan/${scan.id}`) goBack('/scan');
  };
  return (
    <Sheet title="Stop this scan?" onClose={onClose}>
      <div className="stack">
        <p>{read.length ? `${plural(books, 'book')} read so far${left > 0 || read.length < photos ? `, on ${read.length} of ${many(photos)}` : ''}. Do you want to keep ${books === 1 ? 'it' : 'them'}?` : scan.overview ? 'Nothing has been read yet.' : `Nothing has been read yet. Do you want to keep the ${photos === 1 ? 'photo' : `${photos} photos`} for later?`}</p>
        {(read.length > 0 || !scan.overview) && (
          <button type="button" className="button" disabled={busy} onClick={() => void stop(true)}>
            {read.length ? 'Keep what was read' : `Keep the ${photos === 1 ? 'photo' : 'photos'}`}
          </button>
        )}
        <button type="button" className="button button--soft" disabled={busy} onClick={() => void stop(false)}>
          {read.length || !scan.overview ? 'Throw this scan away' : 'Stop'}
        </button>
        {trouble && !busy && <p role="alert">{trouble}</p>}
        {read.length > 0 && left > 0 && !scan.overview && <p className="hint">{left === 1 ? 'The other photo stays' : `The other ${left} photos stay`} with the scan when you keep it. You can have {left === 1 ? 'it' : 'them'} read later.</p>}
      </div>
    </Sheet>
  );
}

/** The photos one after the other, with what was read on them. */
function Waiting({ scan, onSeen, reload }: { scan: Scan; onSeen: () => void; reload: () => void }) {
  const captures = scan.captures ?? [];
  const read = captures.filter(isRead).length;
  // The report counts them in the same way.
  const found = scan.status === 'done' ? booksIn(scan) + captures.reduce((sum, c) => sum + (c.loose?.length ?? 0), 0) : seenOn(captures);
  // What was read while the person was still taking photos needn't be shown again, except for the last one.
  const [at, setAt] = useState(() => Math.max(0, captures.findIndex((c) => !isRead(c)) < 0 ? captures.length - 1 : captures.findIndex((c) => !isRead(c))));
  const [seen, setSeen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const slow = useSlow(90, read);
  const shown = captures.at(Math.min(at, captures.length - 1));
  const finished = scan.status === 'done';
  const next = () => (at < captures.length - 1 ? setAt(at + 1) : setSeen(true));
  useEffect(() => {
    if (finished && (seen || !shown)) onSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, seen]);
  const many = captures.length > 1;
  const ofAll = scan.overview ? plural(captures.length, 'shelf', 'shelves') : plural(captures.length, 'photo');
  return (
    <main className="wall waiting">
      <div>
        <header>
          <h1>{finished ? 'Finished reading' : read < captures.length ? (many ? (read ? `${read} of ${ofAll} read` : `Reading ${ofAll}`) : 'Reading your photo') : 'Comparing with last time'}</h1>
          <p>{found ? `${plural(found, 'book')} ${finished ? 'in this scan' : 'so far'}` : finished ? '' : scan.overview ? 'All of its shelves are read one by one. That takes a few minutes.' : slow ? 'This is taking longer than usual. It goes on by itself, and I’ll tell you when it’s done.' : 'A full shelf takes up to a minute.'}</p>
        </header>
        {shown && <ReadPhoto key={shown.id} capture={shown} live onRead={next} />}
        {many && (
          <ul className="waiting__photos">
            {captures.map((c, n) => (
              <li key={c.id} className={`${isRead(c) ? 'is-read' : ''}${n === at ? ' is-shown' : ''}`}>
                <img src={picture(c.image, 90)} alt="" />
                {c.status === 'done' && <Check aria-hidden />}
              </li>
            ))}
          </ul>
        )}
        <footer>
          {finished ? (
            <button type="button" className="button button--light" onClick={onSeen}>
              {scan.shelves.length ? 'See what changed' : 'Continue'}
            </button>
          ) : (
            <>
              <p>{PREVIEW ? 'You can use the rest of the app meanwhile. Reading continues as long as the app is open.' : 'You can go and do something else. It carries on by itself.'}</p>
              <p className="waiting__ways">
                <Link className="textlink" to="/" replace>
                  Back to the library
                </Link>
                <button type="button" className="textlink" onClick={() => setStopping(true)}>
                  Stop this scan
                </button>
              </p>
            </>
          )}
        </footer>
      </div>
      {stopping && !finished && <StopScan scan={scan} photos={captures.length} onClose={() => setStopping(false)} onStopped={() => (setSeen(true), reload())} />}
    </main>
  );
}

// -------------------------------------------------------------------------------- report

const QUIET: EntryType[] = ['needs_photo', 'moved_within', 'to_review', 'prop'];

/** Photos that arrived when the scan was over: from another phone, or after a day without a connection. */
function Late({ scan, tone = '' }: { scan: Id; tone?: string }) {
  const late = useShots(scan).filter((s) => s.late).length;
  const again = async () => {
    try {
      go(`/scan/${await beginAgain(scan)}`);
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
  };
  if (!late) return null;
  return (
    <>
      <p>{plural(late, 'photo')} came too late for this scan.</p>
      <p className="buttons">
        <button type="button" className={`button ${tone}`} onClick={() => void again()}>
          Read {late === 1 ? 'it' : 'them'} in a new scan
        </button>
        <button type="button" className="button button--soft" onClick={() => leaveOut(scan)}>
          Leave {late === 1 ? 'it' : 'them'} out
        </button>
      </p>
    </>
  );
}

/** The bookcase in a wide photo, and whether books stood there before: then it wasn't the first look at a new place. */
function seenWhole(library: Library, scan: Scan) {
  const place = scan.overview ? library.units.get(scan.captures?.find((c) => c.unit)?.unit ?? '') : undefined;
  const brought = new Set((scan.entries ?? []).flatMap((e) => [e.copy, e.placement]).filter(Boolean));
  const had = place?.compartments.some((c) => library.itemsOn(c.id).some((i) => i.kind === 'book' && !brought.has(i.id) && !brought.has(i.copy)));
  return { place, had };
}

function Report({ library, scan, isHere, reload }: { library: Library; scan: Scan; isHere: boolean; reload: () => void }) {
  const [undoing, setUndoing] = useState(false);
  const [sure, setSure] = useState(false);
  const now = useMemo(() => asNow(scan, library, isHere), [scan, library, isHere]);
  const { entries } = now;
  const byShelf = useMemo(() => {
    const out = new Map<Id, ScanEntry[]>(scan.shelves.map((s) => [s, []]));
    for (const e of entries) if (e.compartment) out.set(e.compartment, [...(out.get(e.compartment) ?? []), e]);
    return [...out].filter(([s]) => library.shelves.has(s));
  }, [scan, entries, library]);
  const open = entries.flatMap((e) => (e.type === 'to_review' && e.placement && library.items.get(e.placement)?.question ? e.placement : []));
  const undone = scan.status === 'undone';
  const inHand = undone ? [] : (scan.captures?.filter((c) => c.loose?.length) ?? []);
  const hands = inHand.reduce((sum, c) => sum + c.loose!.length, 0);
  /** A book that still has to be added shouldn't be left behind with one tap. */
  const waits = inHand.some((c) => !c.loose!.every((v) => isSettled(v, library)));
  const left = (undone || scan.overview ? [] : (scan.captures ?? [])).flatMap((capture) => {
    const ask = capture.left && askOf(capture);
    return ask ? [{ capture, ask }] : [];
  });
  const stopped = left.flatMap(({ capture }) => (capture.stopped ? capture : []));
  const help = `${plural(left.length, 'photo needs', 'photos need')} your help`;
  const { place, had } = seenWhole(library, scan);
  const camera = useShelfCamera();
  // Of the bookcase that was photographed last, the shelf where a photo helps most.
  const unit = place ?? library.shelves.get(byShelf.at(-1)?.[0] ?? '')?.unit;
  const taken = shelvesOn(scan.captures ?? []);
  const next = undone ? undefined : nextShelf(library, unit, scan.overview ? undefined : new Set(taken.length ? taken : scan.shelves));
  /** Only of a scan in more than one bookcase it has to be said. */
  const roomOf = (shelf: Id) => (byShelf.some(([s]) => library.shelves.get(s)!.unit !== unit) ? `, in ${inTheRoom(roomName(library, library.shelves.get(shelf)!.unit))}` : '');
  // A shelf with spines that a photo from closer by can read isn't folded away; after a wide photo that is nearly every shelf.
  const quiet = byShelf.filter(([, list]) => list.every((e) => QUIET.includes(e.type) && (scan.overview || e.type !== 'needs_photo')));
  const changed = byShelf.length > 1 ? byShelf.filter((s) => !quiet.includes(s)) : byShelf;
  // The most telling of these is the headline, the others follow it.
  const nothing = !scan.shelves.length && !scan.overview;
  const inYourHand = hands > 1 ? `${hands} books in your hand` : 'The book in your hand';
  const [head, ...rest] = told(now, nothing && hands ? inYourHand : nothing && left.length ? help : scan.overview && !(had && scan.books) ? (had ? 'No books on this photo' : 'No books seen yet') : nothing ? whereOf(scan, library) : 'Nothing has changed', nothing ? 0 : hands);
  // The photos that wait for an answer go on in the scan that is open. It is finished once there are no more.
  const further = useRef<{ scan: Id; photos: number }>(undefined);
  const answer: Answer = async (work) => {
    try {
      for (const to of [(await work) as Capture | Capture[] | undefined].flat()) if (to?.scan) further.current = { scan: to.scan, photos: (further.current?.photos ?? 0) + 1 };
      const now = (await api.scan(scan.id)).captures ?? [];
      if (further.current && !now.some((c) => c.left)) {
        const { scan: on, photos } = further.current;
        if ((await api.scan(on)).captures?.length === photos) await api.finishScan(on);
        return go(`/scan/${on}`, { replace: true });
      }
      if (!now.length && nothing) return go('/scan', { replace: true });
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
    reload();
  };
  // Where books stood already it can be undone, unless it is too late for that. A new place can be removed.
  const doubtful = place && (had ? scan.undoable !== false && (scan.books === 0 || isDoubtful(scan)) : isDoubtful(scan));
  const undo = async () => {
    setSure(false);
    setUndoing(true);
    try {
      await api.undoScan(scan.id);
      await sync();
      toast('The shelves are back to how they were');
      window.scrollTo(0, 0); // where it says so
      reload();
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
    setUndoing(false);
  };
  if (scan.status === 'failed') return <Failed library={library} scan={scan} reload={reload} />;
  return (
    <main className="report">
      <TopBar back="/scan" />
      <header className="wall wall--plain">
        <div className="page page--head">
          <h1>{undone ? 'Undone' : head}</h1>
          {undone ? <p>The shelves are as they were before this scan.</p> : rest.length > 0 && <p>{rest.join('. ')}.</p>}
          {!undone && scan.note && <p>{scan.note}</p>}
          {left.length > 0 && !(nothing && !hands) && <p>{help}.</p>}
          {!undone && scan.overview && scan.lost > 0 && <p>{scan.captures?.some((c) => c.stopped) ? `You stopped before ${plural(scan.lost, 'shelf was', 'shelves were')} read.` : `${plural(scan.lost, 'shelf', 'shelves')} couldn't be read.`}</p>}
          {doubtful && had && <p>Was this a photo of something else? Then undo this scan. What you scanned from close by is still as it was.</p>}
          {doubtful && !had && <p>There is hardly anything on these shelves. Was it a photo of something else? Then you can remove {capital(place.name)} again.</p>}
          {!undone && scan.overview && !doubtful && <p>{!place ? 'This place has been removed since.' : had ? 'This was a photo from a distance. What you scanned from close by is as it was. For the rest, photograph the shelves from close by.' : 'This was a first look from a distance. Photograph each shelf from close by to read the rest.'}</p>}
          {!undone && nothing && !scan.captures?.length && <p>{scan.photos > 1 ? "The photos aren't" : "The photo isn't"} kept.{scan.lost < scan.photos && ' Is the book not in the library yet? Then photograph it again.'}</p>}
          <Late scan={scan.id} tone="button--light" />
          {doubtful && (
            <p className="buttons">
              {had ? (
                <button type="button" className="button button--light" disabled={undoing} onClick={() => setSure(true)}>
                  {undoing ? 'Putting everything back' : 'Undo this scan'}
                </button>
              ) : (
                <Link className="button button--light" to={`/unit/${place.id}`}>
                  Go to {capital(place.name)} <ChevronRight aria-hidden />
                </Link>
              )}
            </p>
          )}
          {(undone || (!doubtful && !(nothing && left.length > 0))) && (
            <>
              {next?.name && (
                <p>
                  Next: {theShelf(next.name)}
                  {roomOf(next.id)}.
                </p>
              )}
              <p className="buttons">
                {next && (
                  <button type="button" className="button button--light" disabled={camera.busy} onClick={() => camera.open({ next: next.id })}>
                    <CameraIcon aria-hidden /> Photograph the next shelf
                  </button>
                )}
                <button type="button" className={`button ${next || waits ? 'button--dim' : 'button--light'}`} onClick={() => goBack('/scan')}>
                  Done
                </button>
              </p>
            </>
          )}
        </div>
      </header>
      <div className="page">
        {open.length > 0 && (
          <Link className="ask" to={`/review?only=${open}`}>
            <span className="ask__spines" aria-hidden>
              {open.slice(0, 4).map((id) => {
                const item = library.items.get(id)!;
                return <Spine key={id} item={item} title={library.titleOf(item)} scale={0.27} />;
              })}
            </span>
            <span className="ask__text">
              <b>{plural(open.length, 'book')} to check</b>
              <span>I'm not sure about {open.length > 1 ? 'these' : 'this one'}.</span>
            </span>
            <ChevronRight aria-hidden />
          </Link>
        )}
        {inHand.map((capture, n) => (
          <section key={capture.id} className="section">
            {head !== inYourHand && !n && (
              <header>
                <h2>{inYourHand}</h2>
              </header>
            )}
            <InHand library={library} books={capture.loose!} at={capture.shelf} />
            {!capture.loose!.every((v) => isSettled(v, library)) && (
              <div className="review__else">
                {nothing && hands === 1 && <IsAnother library={library} books={capture.loose!} onAdded={() => goBack('/scan')} />}
                <IsShelf library={library} scan={scan.id} capture={capture} answer={answer} look="textlink">
                  It's a shelf
                </IsShelf>
              </div>
            )}
          </section>
        ))}
        {stopped.length > 0 && <Unread scan={scan.id} captures={stopped} answer={answer} />}
        {left.filter((l) => !l.capture.stopped).map(({ capture, ask }) => (
          <Section key={capture.id} title={questionOf(ask, { library, capture }).title}>
            <Question library={library} scan={scan.id} capture={capture} ask={ask} answer={answer} />
          </Section>
        ))}
        {!undone && changed.map(([shelf, list]) => <ShelfReport key={shelf} library={library} shelf={shelf} room={roomOf(shelf)} entries={list} open={changed.length === 1} />)}
        {!undone && byShelf.length > 1 && quiet.length > 0 && (
          <details className="more">
            <summary>{quiet.length > 1 ? `${quiet.length} shelves haven't` : `${changed.length ? 'The other shelf' : 'One shelf'} hasn't`} changed</summary>
            {quiet.map(([shelf, list]) => (
              <ShelfReport key={shelf} library={library} shelf={shelf} room={roomOf(shelf)} entries={list} />
            ))}
          </details>
        )}
        <Photos captures={scan.captures?.filter((c) => c.spines?.length && !c.left && !c.loose) ?? []} />
        {scan.status === 'done' && scan.undoable !== false && !nothing && !(doubtful && had) && (
          <button type="button" className="button button--soft" disabled={undoing} onClick={() => setSure(true)}>
            {undoing ? 'Putting everything back' : 'Undo this scan'}
          </button>
        )}
      </div>
      {camera.input}
      {sure && (
        <Sheet title="Undo this scan?" onClose={() => setSure(false)}>
          <div className="stack">
            <p>Everything it changed on your shelves goes back to how it was. If you change your mind after that, you have to scan again.</p>
            <button type="button" className="button" onClick={() => void undo()}>
              Yes, undo it
            </button>
            <button type="button" className="button button--soft" onClick={() => setSure(false)}>
              Keep it
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}

/** The scan was stopped before these photos were read. */
function Unread({ scan, captures, answer }: { scan: Id; captures: Capture[]; answer: Answer }) {
  const [busy, setBusy] = useState(false);
  const it = captures.length === 1 ? 'it' : 'them';
  const all = (one: (capture: Capture) => Promise<unknown>) => {
    setBusy(true);
    const work = captures.reduce<Promise<unknown[]>>(async (before, capture) => [...(await before), await one(capture)], Promise.resolve([]));
    void answer(work).finally(() => setBusy(false));
  };
  return (
    <Section title={`${plural(captures.length, "photo wasn't", "photos weren't")} read`}>
      <ul className="shots shots--report">
        {captures.map((c) => (
          <li key={c.id}>
            <img src={picture(c.image, 90)} alt="" />
          </li>
        ))}
      </ul>
      <p>You stopped the scan before {it === 'it' ? 'it was' : 'they were'} read.</p>
      <p className="buttons">
        <button type="button" className="button" disabled={busy} onClick={() => all((c) => api.placePhoto(scan, c.id))}>
          Read {it} now
        </button>
        <button type="button" className="button button--soft" disabled={busy} onClick={() => all((c) => leavePhotoOut(scan, c))}>
          Leave {it} out
        </button>
      </p>
    </Section>
  );
}

/** Something went wrong with all of it, or the first look at a new place showed no books. */
function Failed({ library, scan, reload }: { library: Library; scan: Scan; reload: () => void }) {
  const { place, had } = seenWhole(library, scan);
  // A photo that was read and has no books in it will have none the next time.
  const again = !scan.overview || (scan.error && scan.captures?.some((c) => c.status !== 'done' || (c.placed && c.found)));
  const retry = async () => {
    try {
      await api.finishScan(scan.id);
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
    reload();
  };
  return (
    <main>
      <TopBar back="/scan" />
      <Empty title={place && !again ? (had ? 'No books on this photo' : 'No books seen yet') : "This scan couldn't be finished"}>
        <p>
          {scan.error ? `${scan.error.replace(/\.$/, '')}. ` : ''}
          {place && had ? `Nothing in ${capital(place.name)} was changed.` : place ? `${capital(place.name)} is in the library. You can photograph its shelves from close by, or remove it when the photo was of something else.` : 'Nothing on your shelves was changed, and your photos are kept.'}
        </p>
        <p className="buttons">
          {again && (
            <button type="button" className="button" onClick={() => void retry()}>
              Try again
            </button>
          )}
          <Link className={`button${again ? ' button--soft' : ''}`} to={place ? `/unit/${place.id}` : '/scan'} replace>
            {place ? `Go to ${capital(place.name)}` : 'Take other photos'}
          </Link>
          {place && had && (
            <Link className="button button--soft" to={`/places/new?unit=${place.id}`} replace>
              Take another photo
            </Link>
          )}
        </p>
      </Empty>
      <div className="page">
        <Late scan={scan.id} />
      </div>
    </main>
  );
}

/** The photos of this scan, to look up how something was read. */
function Photos({ captures }: { captures: Capture[] }) {
  const [open, setOpen] = useState<Capture>();
  if (!captures.length) return null;
  return (
    <section className="section">
      <header>
        <h2>The photos</h2>
      </header>
      <ul className="shots shots--report">
        {captures.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => setOpen(c)} aria-label={`Photo: ${tally(c.spines!)}`}>
              <img src={picture(c.image, 90)} alt="" />
              <span>{c.found ?? 0}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Sheet title="What was read" onClose={() => setOpen(undefined)}>
          <div className="stack">
            <ReadPhoto capture={open} />
            <p>{tally(open.spines!)}.</p>
          </div>
        </Sheet>
      )}
    </section>
  );
}

interface ShelfReportProps {
  library: Library;
  shelf: Id;
  /** Stands behind its name. */
  room: string;
  entries: ScanEntry[];
  /** A long list isn't folded. */
  open?: boolean;
}

function ShelfReport({ library, shelf, room, entries, open: unfolded }: ShelfReportProps) {
  const [ref, { width }] = useSize<HTMLDivElement>();
  const place = library.shelves.get(shelf)!;
  const [x0, y0, x1, y1] = bounds(place.shelf.polygon);
  const marks = useMemo(() => {
    const changed = new Set(entries.filter((e) => ['new', 'moved_in', 'found'].includes(e.type)).map((e) => e.copy));
    return new Set(library.itemsOn(shelf).filter((i) => i.copy && changed.has(i.copy)).map((i) => i.id));
  }, [library, shelf, entries]);
  const told = entries.filter((e) => !QUIET.includes(e.type));
  const fresh = told.filter((e) => e.type === 'new');
  const unread = entries.filter((e) => e.type === 'needs_photo').length;
  const others = told.filter((e) => e.type !== 'new');
  const open = (item: Item, from: HTMLElement) => {
    const book = library.bookOf(item);
    if (book) go(`/book/${book.work.id}?copy=${item.copy}`, { from });
    else go(`/item/${item.id}`);
  };
  /** Another shelf, and in which room when it isn't in this bookcase. */
  const elsewhere = (other: Id) => {
    const { unit } = library.shelves.get(other)!;
    return `${nameOf(library, other)}${unit === place.unit ? '' : `, in ${inTheRoom(roomName(library, unit))}`}`;
  };
  const row = (e: ScanEntry, n: number) => {
    const copy = e.copy ? library.copies.get(e.copy) : undefined;
    const first = e.again && copy ? library.book(copy.work)?.copies.find((c) => c.id !== copy.id && library.placeOf(c)) : undefined;
    const what = { new: first ? `You also have it on ${elsewhere(library.placeOf(first)!.shelf)}` : e.again ? 'A second copy' : 'Recognised', found: 'Back on the shelf', moved_in: e.from && library.shelves.has(e.from) ? `Came from ${elsewhere(e.from)}` : 'Moved here', not_seen: 'Not there any more', prop: '', corrected: library.owned.some((b) => b.work.title === e.title) ? "I'd counted it twice" : "I'd misread this one", moved_within: '', to_review: '', needs_photo: '' }[e.type];
    const line = (
      <>
        <b>{e.title}</b>
        <span className={e.type === 'not_seen' ? 'is-missing' : ''}>{what}</span>
      </>
    );
    return <li key={n}>{copy ? <Link to={`/book/${copy.work}?copy=${copy.id}`}>{line}</Link> : <div>{line}</div>}</li>;
  };
  return (
    <section className="section">
      <header>
        <h2>
          {capital(shelfFirst(place.shelf.name) || place.unit.name)}
          {room}
        </h2>
        <Link to={`/shelf/${shelf}`}>Look closer</Link>
      </header>
      <div className="wall changed" ref={ref}>
        {width > 0 && <ShelfRow library={library} place={place} scale={Math.min((width - 24) / (x1 - x0), 210 / (y1 - y0))} marks={marks} onPick={open} slips={false} />}
      </div>
      {fresh.length > 0 &&
        (fresh.length > 5 ? (
          <details className="more" open={unfolded}>
            <summary>{freshIn(fresh)}</summary>
            <ul className="log">{fresh.map(row)}</ul>
          </details>
        ) : (
          <ul className="log">{fresh.map(row)}</ul>
        ))}
      {others.length > 0 && <ul className="log">{others.map(row)}</ul>}
      {!told.length && !unread && <p className="hint gap-above">Nothing has changed here.</p>}
      {unread > 0 && (
        <div className="gap-above">
          <p className="hint">{plural(unread, 'spine')} couldn't be read.</p>
          <ShelfCamera shelf={shelf} className="textlink">
            <CameraIcon aria-hidden /> Take a closer photo
          </ShelfCamera>
        </div>
      )}
    </section>
  );
}
