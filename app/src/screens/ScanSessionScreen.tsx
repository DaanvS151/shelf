/** Taking the photos of a scan, waiting while they are read, and then what changed on the shelves. */
import { Camera as CameraIcon, Check, ChevronRight, ImagePlus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, picture, type Capture, type EntryType, type Scan, type ScanEntry, type Verdict } from '../api';
import { Empty, Link, Section, TopBar } from '../components/Bits';
import { InHand } from '../components/InHand';
import { ReadPhoto, tally } from '../components/ReadPhoto';
import { Finder, GoodPhoto, NoCamera, PhotoButton, TorchButton, useCamera } from '../components/Camera';
import { BookPicker, ShelfPicker, UnitDrawing } from '../components/Pickers';
import { Sheet } from '../components/Sheet';
import { ShelfRow } from '../components/ShelfRow';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { sync } from '../data/store';
import type { Id, Item } from '../data/types';
import { SHADES } from '../lib/coverage';
import { tick, useLoad, useSize } from '../lib/hooks';
import { bounds } from '../lib/geometry';
import { go, goBack } from '../lib/router';
import { isHeic } from '../lib/files';
import { allSent, forget, leaveOut, moveTo, send, sendAgain, tidy, tooLate, useShots, type Shot } from '../lib/sending';
import { askOf, fresh as freshIn, isDoubtful, seenOn, told, type Ask } from '../lib/report';
import { brief, capital, plural } from '../lib/text';
import { renew } from '../lib/verdict';

const PREVIEW = import.meta.env.MODE === 'demo';
/** The books in a hand whose card came up by itself. That happens once. */
const shownAlready = new Set<Id>();
/** The app was just opened: what is there now was read before. */
let justOpened = true;

export default function ScanSessionScreen({ library, id, shelf }: { library: Library; id: Id; shelf?: Id }) {
  const { data: scan, error, reload } = useLoad(() => api.scan(id), [id, library.data.revision]);
  const busy = scan?.status === 'processing' || scan?.captures?.some((c) => c.status === 'queued' || c.status === 'reading');
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(reload, PREVIEW ? 700 : 2000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);
  const done = scan?.status === 'done';
  // Somebody who watches the photos being read sees the last one through before the outcome comes.
  const [watching, setWatching] = useState(false);
  const seen = () => {
    window.scrollTo(0, 0);
    setWatching(false);
  };
  const waiting = scan?.status === 'processing';
  if (waiting && !watching) setWatching(true);
  useEffect(() => {
    if (done) void sync();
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
  if (scan.status === 'open') return <Shooting library={library} id={id} scan={scan} first={shelf} reload={reload} />;
  if (waiting || (done && watching)) return <Waiting scan={scan} onSeen={seen} />;
  return <Report library={library} scan={scan} reload={reload} />;
}

// --------------------------------------------------------------------------- taking photos

function Shooting({ library, id, scan, first, reload }: { library: Library; id: Id; scan: Scan; first?: Id; reload: () => void }) {
  const camera = useCamera();
  const blind = camera.state === 'none';
  const [target, setTarget] = useState(first);
  const [choosing, setChoosing] = useState(false);
  const shots = useShots(id);
  const [open, setOpen] = useState<Id>();
  const [flash, setFlash] = useState(0);
  const [finishing, setFinishing] = useState(false);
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
    send(id, photos, target);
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
      await api.finishScan(id);
      tooLate(id);
      reload();
    } catch (error) {
      toast((error as Error).message, { bad: true });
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
  const covered = new Set(captures.flatMap((c) => (c.shelf && !c.loose ? [c.shelf] : [])));
  const latest = captures.findLast((c) => c.unit)?.unit ?? (target && library.shelves.get(target)?.unit.id);
  const unit = latest ? library.units.get(latest) : undefined;
  const aim = target ? library.shelves.get(target)?.shelf.name : undefined;
  const map = unit && (
    <button type="button" className="finder__map" aria-label="Choose the shelf" onClick={() => setChoosing(true)}>
      <UnitDrawing unit={unit} picked={target} fill={(s) => (covered.has(s) ? SHADES.done : 'rgb(255 255 255 / 0.22)')} />
      {blind && <span>{aim ? 'Another shelf' : 'Choose the shelf'}</span>}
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
          <button type="button" className="finder__aim" onClick={() => setChoosing(true)}>
            {aim ? <b>{capital(aim)}</b> : 'One shelf at a time, straight from the front'}
          </button>
          <TorchButton camera={camera} />
        </div>
        {blind && (
          <div className="finder__none shooting__how">
            {map ?? (!cards.length && <GoodPhoto />)}
            <h2>{aim ? 'Photograph this shelf' : cards.length ? 'Next shelf or book' : 'Photograph a shelf'}</h2>
            <p>Stand right in front of it, close enough to read the spines yourself. A single book in your hand works too.</p>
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
          {!cards.length && <li className="shots__none">Your photos appear here while they are being read.</li>}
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
      </div>
      {choosing && (
        <ShelfPicker
          library={library}
          title="Which shelf is next?"
          onClose={() => setChoosing(false)}
          onPick={(s) => {
            setTarget(s);
            setChoosing(false);
          }}
        />
      )}
      {opened && <ShotSheet library={library} scan={id} capture={opened} onClose={() => setOpen(undefined)} reload={reload} />}
    </main>
  );
}

function shotNote(capture?: Capture, shot?: Shot): { text: string; busy?: boolean; bad?: boolean } {
  if (!capture) return shot?.stuck ? { text: 'Not sent', bad: true } : shot?.waiting ? { text: 'No signal', bad: true } : { text: 'Sending', busy: true };
  if (capture.status === 'failed') return { text: 'Failed', bad: true };
  if (capture.quality?.verdict === 'retake') return { text: 'Again?', bad: true };
  if (capture.waiting) return { text: PREVIEW ? 'No signal' : 'Waiting', busy: true };
  if (capture.status !== 'done') return { text: capture.found ? `${capture.found} so far` : 'Reading', busy: true };
  const ask = askOf(capture);
  if (ask) return { text: { failed: 'Failed', empty: 'No books', title: 'Which one?', shelf: 'Where?', elsewhere: 'Where?' }[ask], bad: true };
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

function ShotSheet({ library, scan, capture, onClose, reload }: { library: Library; scan: Id; capture: Capture; onClose: () => void; reload: () => void }) {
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
    // What we have, or has its place by now, needs nothing more.
    const over = capture.loose.every((v) => v.verdict === 'have' || v.verdict === 'inside');
    return (
      <Sheet title={capture.loose.length === 1 ? 'This book' : 'These books'} onClose={onClose}>
        <div className="stack">
          <InHand library={library} books={capture.loose} at={capture.shelf} />
          {over && (
            <button type="button" className="button" onClick={onClose}>
              Next
            </button>
          )}
          <IsShelf {...asked} />
          {!over && (
            <button type="button" className="button button--soft" onClick={() => void answer(leavePhotoOut(scan, capture))}>
              Leave this photo out
            </button>
          )}
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title={shelf ? capital(shelf) : 'Photo'} onClose={onClose}>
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
      {placing && <ShelfPicker library={library} title="Which shelf is this?" at={capture.shelf ?? undefined} onClose={() => setPlacing(false)} onPick={put} />}
    </>
  );
}

const nameOf = (library: Library, shelf?: Id | null) => brief(library.shelves.get(shelf ?? '')?.shelf.name || library.shelves.get(shelf ?? '')?.unit.name || 'this shelf');

function questionOf(ask: Ask, { library, capture }: Pick<Asked, 'library' | 'capture'>): { title: string; text: string } {
  switch (ask) {
    case 'failed':
      return { title: 'This photo wasn’t read', text: `${(capture.error ?? 'Something went wrong').replace(/\.$/, '')}.` };
    case 'empty':
      return { title: 'I see no books in this photo', text: 'Is there one after all? Then say what it shows.' };
    case 'title':
      return { title: 'I can’t read which book this is', text: 'Type its title, or take the photo again from closer by.' };
    case 'shelf':
      return { title: 'What does this photo show?', text: 'I don’t know enough of these books to tell which shelf it is.' };
    case 'elsewhere':
      return { title: 'Is this the right shelf?', text: `You chose ${nameOf(library, capture.shelf)}. As far as I know these books stand on ${nameOf(library, capture.elsewhere)}.` };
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
            It is another book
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
            It is {nameOf(library, capture.elsewhere)}
          </button>
          <button type="button" className="button button--soft" onClick={() => put(capture.shelf)}>
            It is {nameOf(library, capture.shelf)}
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

/** The photos one after the other, with what was read on them. */
function Waiting({ scan, onSeen }: { scan: Scan; onSeen: () => void }) {
  const captures = scan.captures ?? [];
  const isRead = (c: Capture) => c.status === 'done' || c.status === 'failed';
  const read = captures.filter(isRead).length;
  const found = scan.books ? scan.books + captures.reduce((sum, c) => sum + (c.loose?.length ?? 0), 0) : seenOn(captures);
  // What was read while the person was still taking photos needn't be shown again, except for the last one.
  const [at, setAt] = useState(() => Math.max(0, captures.findIndex((c) => !isRead(c)) < 0 ? captures.length - 1 : captures.findIndex((c) => !isRead(c))));
  const [seen, setSeen] = useState(false);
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
          <h1>{finished ? 'All read' : read < captures.length ? (many ? (read ? `${read} of ${ofAll} read` : `Reading ${ofAll}`) : 'Reading your photo') : 'Comparing with last time'}</h1>
          <p>{found ? `${plural(found, 'book')} ${finished ? 'on this scan' : 'so far'}` : finished ? '' : 'A full shelf takes up to a minute.'}</p>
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
              {scan.shelves.length ? 'See what changed' : 'Go on'}
            </button>
          ) : (
            <>
              <p>It carries on by itself while the app is open.</p>
              <Link className="textlink" to="/" replace>
                Back to the library
              </Link>
            </>
          )}
        </footer>
      </div>
    </main>
  );
}

// -------------------------------------------------------------------------------- report

const QUIET: EntryType[] = ['needs_photo', 'moved_within', 'to_review'];

/** Photos that arrived when the scan was over: from another phone, or after a day without a connection. */
function Late({ scan, tone = '' }: { scan: Id; tone?: string }) {
  const late = useShots(scan).filter((s) => s.late).length;
  const again = async () => {
    try {
      const next = await api.startScan();
      moveTo(scan, next.id);
      go(`/scan/${next.id}`);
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

function Report({ library, scan, reload }: { library: Library; scan: Scan; reload: () => void }) {
  const [undoing, setUndoing] = useState(false);
  const [sure, setSure] = useState(false);
  // A spine that somebody has named since is no longer one that couldn't be read.
  const entries = useMemo(() => (scan.entries ?? []).filter((e) => e.type !== 'needs_photo' || !e.placement || !library.items.get(e.placement)?.copy), [scan, library]);
  const byShelf = useMemo(() => {
    const out = new Map<Id, ScanEntry[]>(scan.shelves.map((s) => [s, []]));
    for (const e of entries) if (e.compartment) out.set(e.compartment, [...(out.get(e.compartment) ?? []), e]);
    return [...out].filter(([s]) => library.shelves.has(s));
  }, [scan, entries, library]);
  const open = entries.flatMap((e) => (e.type === 'to_review' && e.placement && library.items.get(e.placement)?.question ? e.placement : []));
  const undone = scan.status === 'undone';
  const inHand = undone ? [] : (scan.captures?.filter((c) => c.loose?.length) ?? []);
  const hands = inHand.reduce((sum, c) => sum + c.loose!.length, 0);
  const left = (undone || scan.overview ? [] : (scan.captures ?? [])).flatMap((capture) => {
    const ask = capture.left && askOf(capture);
    return ask ? [{ capture, ask }] : [];
  });
  const help = `${plural(left.length, 'photo needs', 'photos need')} your help`;
  // The most telling of these is the headline, the others follow it.
  const nothing = !scan.shelves.length && !scan.overview;
  const inYourHand = hands > 1 ? `${hands} books in your hand` : 'The book in your hand';
  const named = (scan.entries?.length ?? 0) - entries.length;
  const now = { entries, counts: { ...scan.counts, needs_photo: Math.max(0, (scan.counts.needs_photo ?? 0) - named) } };
  const [head, ...rest] = told(now, nothing && hands ? inYourHand : nothing && left.length ? help : scan.overview ? 'No books seen yet' : 'All as it was');
  // The photos that wait for an answer go on in the scan that is open. It is finished once there are no more.
  const next = useRef<{ scan: Id; photos: number }>(undefined);
  const answer: Answer = async (work) => {
    try {
      const to = ((await work) as Capture | undefined)?.scan;
      if (to) next.current = { scan: to, photos: (next.current?.photos ?? 0) + 1 };
      const now = (await api.scan(scan.id)).captures ?? [];
      if (next.current && !now.some((c) => c.left)) {
        const { scan: on, photos } = next.current;
        if ((await api.scan(on)).captures?.length === photos) await api.finishScan(on);
        return go(`/scan/${on}`, { replace: true });
      }
      if (!now.length && nothing) return go('/scan', { replace: true });
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
    reload();
  };
  const place = scan.overview ? library.units.get(scan.captures?.find((p) => p.unit)?.unit ?? '') : undefined;
  const doubtful = place && isDoubtful(scan);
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
          {undone ? <p>The shelves are as they were before this scan.</p> : rest.length > 0 && <p>{capital(rest.join(', '))}.</p>}
          {!undone && scan.note && <p>{scan.note}</p>}
          {left.length > 0 && !(nothing && !hands) && <p>{help}.</p>}
          {!undone && scan.overview && scan.lost > 0 && <p>{plural(scan.lost, 'shelf', 'shelves')} couldn't be read.</p>}
          {doubtful && <p>There is hardly anything on these shelves. Was it a photo of something else? Then you can remove {capital(place.name)} again.</p>}
          {!undone && scan.overview && !doubtful && <p>{place ? 'This was a first look from a distance. Photograph each shelf from close by to read the rest.' : 'This place has been removed since.'}</p>}
          <Late scan={scan.id} tone="button--light" />
          {doubtful && (
            <p className="buttons">
              <Link className="button button--light" to={`/unit/${place.id}`}>
                Go to {capital(place.name)} <ChevronRight aria-hidden />
              </Link>
            </p>
          )}
          {open.length > 0 && (
            <p className="buttons">
              <Link className="button button--light" to={`/review?only=${open}`}>
                {plural(open.length, 'book needs', 'books need')} your answer <ChevronRight aria-hidden />
              </Link>
            </p>
          )}
        </div>
      </header>
      <div className="page">
        {inHand.map((capture, n) => (
          <section key={capture.id} className="section">
            {head !== inYourHand && !n && (
              <header>
                <h2>{inYourHand}</h2>
              </header>
            )}
            <InHand library={library} books={capture.loose!} at={capture.shelf} />
            <p className="buttons">
              <IsShelf library={library} scan={scan.id} capture={capture} answer={answer} look="chip" />
            </p>
          </section>
        ))}
        {left.map(({ capture, ask }) => (
          <Section key={capture.id} title={questionOf(ask, { library, capture }).title}>
            <Question library={library} scan={scan.id} capture={capture} ask={ask} answer={answer} />
          </Section>
        ))}
        {!undone && byShelf.map(([shelf, list]) => <ShelfReport key={shelf} library={library} shelf={shelf} entries={list} />)}
        <Photos captures={scan.captures?.filter((c) => c.spines?.length && !c.left && !c.loose) ?? []} />
        {scan.status === 'done' && scan.undoable !== false && !nothing && (
          <button type="button" className="button button--soft" disabled={undoing} onClick={() => setSure(true)}>
            {undoing ? 'Putting everything back' : 'Undo this scan'}
          </button>
        )}
      </div>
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

/** Something went wrong with all of it, or the first look at a new place showed no books. */
function Failed({ library, scan, reload }: { library: Library; scan: Scan; reload: () => void }) {
  const place = scan.overview ? library.units.get(scan.captures?.find((c) => c.unit)?.unit ?? '') : undefined;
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
      <Empty title={place && !again ? 'No books seen yet' : "This scan couldn't be finished"}>
        <p>
          {scan.error ? `${scan.error.replace(/\.$/, '')}. ` : ''}
          {place ? `${capital(place.name)} is in the library. You can photograph its shelves from close by, or remove it when the photo was of something else.` : 'Nothing on your shelves was changed, and your photos are kept.'}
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

function ShelfReport({ library, shelf, entries }: { library: Library; shelf: Id; entries: ScanEntry[] }) {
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
  const row = (e: ScanEntry, n: number) => {
    const copy = e.copy ? library.copies.get(e.copy) : undefined;
    const from = e.from && library.shelves.get(e.from)?.shelf.name;
    const first = e.again && copy ? library.book(copy.work)?.copies.find((c) => c.id !== copy.id && library.placeOf(c)) : undefined;
    const what = { new: e.again ? `A second copy${first ? `. The first: ${nameOf(library, library.placeOf(first)!.shelf)}` : ''}` : 'New', found: 'Back on the shelf', moved_in: from ? `Was at ${from}` : 'Moved here', not_seen: 'Not there any more', corrected: 'Was a misreading', moved_within: '', to_review: '', needs_photo: '' }[e.type];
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
        <h2>{capital(place.shelf.name || place.unit.name)}</h2>
        <Link to={`/shelf/${shelf}`}>Look closer</Link>
      </header>
      <div className="wall changed" ref={ref}>
        {width > 0 && <ShelfRow library={library} place={place} scale={Math.min((width - 24) / (x1 - x0), 210 / (y1 - y0))} marks={marks} onPick={open} />}
      </div>
      {others.length > 0 && <ul className="log">{others.map(row)}</ul>}
      {fresh.length > 0 &&
        (fresh.length > 5 ? (
          <details className="more">
            <summary>{freshIn(fresh)}</summary>
            <ul className="log">{fresh.map(row)}</ul>
          </details>
        ) : (
          <ul className="log">{fresh.map(row)}</ul>
        ))}
      {(unread > 0 || !told.length) && <p className="hint gap-above">{unread ? `${plural(unread, 'spine')} couldn't be read. A photo from closer by helps.` : 'Everything as it was.'}</p>}
    </section>
  );
}
