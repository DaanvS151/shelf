/** Taking the photos of a scan, waiting while they are read, and then what changed on the shelves. */
import { Camera as CameraIcon, Check, ChevronRight, ImagePlus, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, Offline, picture, type Capture, type EntryType, type Scan, type ScanEntry } from '../api';
import { Empty, Link, TopBar } from '../components/Bits';
import { ReadPhoto, tally } from '../components/ReadPhoto';
import { Finder, GoodPhoto, PhotoButton, TorchButton, useCamera } from '../components/Camera';
import { ShelfPicker, UnitDrawing } from '../components/Pickers';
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
import { capital, plural } from '../lib/text';

export default function ScanSessionScreen({ library, id, shelf }: { library: Library; id: Id; shelf?: Id }) {
  const { data: scan, error, reload } = useLoad(() => api.scan(id), [id, library.data.revision]);
  const busy = scan?.status === 'processing' || scan?.captures?.some((c) => c.status === 'queued' || c.status === 'reading');
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(reload, 2000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);
  const done = scan?.status === 'done';
  // Somebody who watches the photos being read sees the last one through before the outcome comes.
  const [watching, setWatching] = useState(false);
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
      </main>
    );
  }
  if (!scan) return <main className="shooting" aria-busy />;
  if (scan.status === 'open') return <Shooting library={library} id={id} scan={scan} first={shelf} reload={reload} />;
  if (waiting || (done && watching)) return <Waiting scan={scan} onSeen={() => setWatching(false)} />;
  return <Report library={library} scan={scan} reload={reload} />;
}

// --------------------------------------------------------------------------- taking photos

interface Shot {
  key: string;
  url: string;
  photo: Blob;
  shelf?: Id;
  /** Its name on the server, once it has arrived there. */
  id?: Id;
  waiting?: boolean;
}

function Shooting({ library, id, scan, first, reload }: { library: Library; id: Id; scan: Scan; first?: Id; reload: () => void }) {
  const camera = useCamera();
  const [target, setTarget] = useState(first);
  const [choosing, setChoosing] = useState(false);
  const [shots, setShots] = useState<Shot[]>([]);
  const [open, setOpen] = useState<Id>();
  const [flash, setFlash] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const strip = useRef<HTMLUListElement>(null);
  const captures = scan.captures ?? [];

  // Photos go to the server one by one while the person walks to the next shelf.
  const queue = useRef<Shot[]>([]);
  const sending = useRef<Promise<void>>(undefined);
  const patch = (key: string, change: Partial<Shot>) => setShots((all) => all.map((s) => (s.key === key ? { ...s, ...change } : s)));
  const drain = useCallback(async () => {
    while (queue.current.length) {
      const shot = queue.current[0];
      try {
        const capture = await api.addPhoto(id, shot.photo, shot.shelf);
        patch(shot.key, { id: capture.id, waiting: false });
        if (capture.quality?.verdict === 'retake') toast(`${capture.quality.reasons[0]}. Take that one again.`, { bad: true });
        queue.current.shift();
      } catch (error) {
        if (error instanceof Offline) {
          patch(shot.key, { waiting: true });
          await new Promise((next) => setTimeout(next, 4000));
          continue;
        }
        queue.current.shift();
        setShots((all) => all.filter((s) => s.key !== shot.key));
        toast((error as Error).message, { bad: true });
      }
      reload();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const add = (photos: Blob[]) => {
    const fresh = photos.map((photo) => ({ key: crypto.randomUUID(), url: URL.createObjectURL(photo), photo, shelf: target }));
    queue.current.push(...fresh);
    setShots((all) => [...all, ...fresh]);
    setTarget(undefined); // the next photo is most likely of the next shelf
    sending.current ??= drain().finally(() => (sending.current = undefined));
    setTimeout(() => strip.current?.scrollTo({ left: 1e6, behavior: 'smooth' }), 60);
  };
  const urls = useRef(shots);
  urls.current = shots;
  useEffect(() => () => urls.current.forEach((s) => URL.revokeObjectURL(s.url)), []);

  const shoot = async () => {
    tick();
    setFlash((n) => n + 1);
    const photo = await camera.shoot(true);
    if (photo) add([photo]);
  };
  const finish = async () => {
    setFinishing(true);
    try {
      await sending.current;
      await api.finishScan(id);
      reload();
    } catch (error) {
      toast((error as Error).message, { bad: true });
      setFinishing(false);
    }
  };

  const cards: { key: string; url: string; capture?: Capture; waiting?: boolean }[] = [
    ...captures.map((c) => ({ key: c.id, url: shots.find((s) => s.id === c.id)?.url ?? picture(c.image, 66), capture: c })),
    ...shots.filter((s) => !captures.some((c) => c.id === s.id)).map((s) => ({ key: s.key, url: s.url, waiting: s.waiting })),
  ];
  const opened = captures.find((c) => c.id === open);
  const covered = new Set(captures.flatMap((c) => (c.shelf ? [c.shelf] : [])));
  const latest = captures.findLast((c) => c.unit)?.unit ?? (target && library.shelves.get(target)?.unit.id);
  const unit = latest ? library.units.get(latest) : undefined;
  const aim = target ? library.shelves.get(target)?.shelf.name : undefined;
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
        {camera.state === 'none' && (
          <div className="finder__none shooting__how">
            <GoodPhoto />
            <h2>{cards.length ? 'Next shelf' : aim ? 'Photograph this shelf' : 'Photograph a shelf'}</h2>
            <p>Stand right in front of it, close enough to read the spines yourself.</p>
          </div>
        )}
        {unit && (
          <button type="button" className="finder__map" aria-label="Choose the shelf" onClick={() => setChoosing(true)}>
            <UnitDrawing unit={unit} picked={target} fill={(s) => (covered.has(s) ? SHADES.done : 'rgb(255 255 255 / 0.22)')} />
          </button>
        )}
      </Finder>
      <div className="shooting__tray">
        <ul className="shots" ref={strip}>
          {cards.map(({ key, url, capture, waiting }) => {
            const note = shotNote(capture, waiting);
            return (
              <li key={key}>
                <button type="button" className={note.bad ? 'is-bad' : ''} onClick={() => capture && setOpen(capture.id)} aria-label={`Photo: ${note.text}`}>
                  <img src={url} alt="" />
                  <span className={note.busy ? 'is-busy' : ''}>{note.text}</span>
                </button>
              </li>
            );
          })}
          {!cards.length && <li className="shots__none">Your photos appear here while they are being read.</li>}
        </ul>
        <div className="shooting__buttons">
          <PhotoButton multiple onPhotos={add} className="round" label="Choose photos">
            <ImagePlus />
          </PhotoButton>
          {camera.state === 'none' ? (
            <PhotoButton from="camera" onPhotos={add} className="shutter shutter--camera" label="Take a photo">
              <CameraIcon />
            </PhotoButton>
          ) : (
            <button type="button" className="shutter" aria-label="Take the photo" disabled={camera.state !== 'on'} onClick={() => void shoot()} />
          )}
          <button type="button" className="button button--light" disabled={!cards.length || finishing} onClick={() => void finish()}>
            {finishing ? 'One moment' : 'Done'}
          </button>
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

function shotNote(capture?: Capture, waiting?: boolean): { text: string; busy?: boolean; bad?: boolean } {
  if (!capture) return waiting ? { text: 'No signal', bad: true } : { text: 'Sending', busy: true };
  if (capture.status === 'failed') return { text: 'Failed', bad: true };
  if (capture.quality?.verdict === 'retake') return { text: 'Again?', bad: true };
  if (capture.waiting) return { text: 'Waiting', busy: true };
  if (capture.status !== 'done') return { text: 'Reading', busy: true };
  if (!capture.placed) return { text: 'Where?', bad: true };
  return { text: plural(capture.found ?? 0, 'book') };
}

function ShotSheet({ library, scan, capture, onClose, reload }: { library: Library; scan: Id; capture: Capture; onClose: () => void; reload: () => void }) {
  const [placing, setPlacing] = useState(false);
  const run = async (work: Promise<unknown>) => {
    onClose();
    try {
      await work;
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
    reload();
  };
  const shelf = capture.shelf ? library.shelves.get(capture.shelf)?.shelf.name : undefined;
  const lost = capture.status === 'done' && !capture.placed;
  if (placing) {
    return (
      <ShelfPicker library={library} title="Which shelf is this?" onClose={onClose} onPick={(s) => void run(api.placePhoto(scan, capture.id, s))} />
    );
  }
  return (
    <Sheet title={shelf ? capital(shelf) : lost ? "Can't tell which shelf this is" : 'Photo'} onClose={onClose}>
      <div className="stack">
        <ReadPhoto capture={capture} />
        {capture.spines && <p>{tally(capture.spines)}.</p>}
        {capture.quality?.reasons.map((r) => (
          <p key={r}>{r}.</p>
        ))}
        {capture.error && <p className="is-bad">{capture.error}.</p>}
        {lost && (
          <button type="button" className="button" onClick={() => setPlacing(true)}>
            Show where it is
          </button>
        )}
        {capture.status === 'failed' && (
          <button type="button" className="button" onClick={() => void run(api.placePhoto(scan, capture.id))}>
            Try again
          </button>
        )}
        <button type="button" className="button button--soft" onClick={() => void run(api.dropPhoto(scan, capture.id))}>
          Leave this photo out
        </button>
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------------------- waiting

/** The photos one after the other, with what was read on them. */
function Waiting({ scan, onSeen }: { scan: Scan; onSeen: () => void }) {
  const captures = scan.captures ?? [];
  const isRead = (c: Capture) => c.status === 'done' || c.status === 'failed';
  const read = captures.filter(isRead).length;
  const found = captures.reduce((sum, c) => sum + (c.found ?? 0), 0);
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
  return (
    <main className="wall waiting">
      <div>
        <header>
          <h1>{finished ? 'All read' : read < captures.length ? (many ? `Reading photo ${read + 1} of ${captures.length}` : 'Reading your photo') : 'Comparing with last time'}</h1>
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
              See what changed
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

function Report({ library, scan, reload }: { library: Library; scan: Scan; reload: () => void }) {
  const [undoing, setUndoing] = useState(false);
  const entries = scan.entries ?? [];
  const byShelf = useMemo(() => {
    const out = new Map<Id, ScanEntry[]>(scan.shelves.map((s) => [s, []]));
    for (const e of scan.entries ?? []) if (e.compartment) out.set(e.compartment, [...(out.get(e.compartment) ?? []), e]);
    return [...out].filter(([s]) => library.shelves.has(s));
  }, [scan, library]);
  const c = scan.counts;
  const open = entries.flatMap((e) => (e.type === 'to_review' && e.placement && library.items.get(e.placement)?.question ? e.placement : []));
  const moved = c.moved_in ?? 0;
  const unplaced = scan.captures?.filter((p) => p.status === 'done' && !p.placed).length ?? 0;
  const rest = [
    c.unchanged && `${plural(c.unchanged, 'book')} ${c.unchanged === 1 ? 'was' : 'were'} where you left ${c.unchanged === 1 ? 'it' : 'them'}`,
    moved && `${moved} moved here from another shelf`,
    c.found && `${c.found} came back`,
    c.not_seen && `${c.not_seen} ${c.not_seen === 1 ? "wasn't" : "weren't"} there any more`,
    c.needs_photo && `${c.needs_photo} couldn't be read`,
  ].filter(Boolean);
  const undo = async () => {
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
    <main>
      <header className="wall wall--plain">
        <TopBar back="/scan" />
        <div className="page page--head">
          <h1>{scan.status === 'undone' ? 'Undone' : c.new ? plural(c.new, 'new book') : rest.length ? 'Nothing new here' : 'Nothing changed'}</h1>
          {scan.status === 'undone' ? <p>The shelves are as they were before this scan.</p> : rest.length > 0 && <p>{rest.join(', ')}.</p>}
          {scan.lost > 0 && <p>{plural(scan.lost, 'photo')} couldn't be used{unplaced ? `: I don't know which shelf ${unplaced === 1 ? 'one of them shows' : 'they show'}` : ''}.</p>}
          {scan.overview && <p>This was a first look from a distance. Photograph each shelf from close by to read the rest.</p>}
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
        {scan.status !== 'undone' && byShelf.map(([shelf, list]) => <ShelfReport key={shelf} library={library} shelf={shelf} entries={list} />)}
        <Photos captures={scan.captures?.filter((c) => c.spines?.length) ?? []} />
        {scan.status === 'done' && scan.undoable !== false && (
          <button type="button" className="button button--soft" disabled={undoing} onClick={() => void undo()}>
            {undoing ? 'Putting everything back' : 'Undo this scan'}
          </button>
        )}
      </div>
    </main>
  );
}

/** Nothing could be done with the photos. Mostly because it isn't clear which shelf they show, and a person knows that. */
function Failed({ library, scan, reload }: { library: Library; scan: Scan; reload: () => void }) {
  const [placing, setPlacing] = useState<Capture>();
  const lost = scan.captures?.filter((c) => c.status === 'done' && !c.placed && c.found) ?? [];
  // A photo that was read and has no books in it will have none the next time.
  const again = scan.error && scan.captures?.some((c) => c.status !== 'done' || (c.placed && c.found));
  const run = async (work: Promise<unknown>) => {
    try {
      await work;
      await api.finishScan(scan.id);
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
    reload();
  };
  return (
    <main>
      <TopBar back="/scan" />
      {lost.length ? (
        <div className="page lostphotos">
          <h1>{lost.length > 1 ? 'Which shelves are these?' : 'Which shelf is this?'}</h1>
          <p>I don't recognise the books in {lost.length > 1 ? 'these photos' : 'this photo'}, so nothing has been changed yet.</p>
          {lost.map((c) => (
            <section key={c.id}>
              <ReadPhoto capture={c} />
              <button type="button" className="button" onClick={() => setPlacing(c)}>
                Show where it is
              </button>
            </section>
          ))}
        </div>
      ) : (
        <Empty title="This scan couldn't be finished">
          <p>{scan.error ? `${scan.error}. ` : ''}Nothing on your shelves was changed.</p>
          <p className="buttons">
            {again && (
              <button type="button" className="button" onClick={() => void run(Promise.resolve())}>
                Try again
              </button>
            )}
            <Link className={`button${again ? ' button--soft' : ''}`} to="/scan" replace>
              Take other photos
            </Link>
          </p>
        </Empty>
      )}
      {placing && (
        <ShelfPicker
          library={library}
          title="Which shelf is this?"
          onClose={() => setPlacing(undefined)}
          onPick={(shelf) => {
            setPlacing(undefined);
            void run(api.placePhoto(scan.id, placing.id, shelf));
          }}
        />
      )}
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
              <span>{c.spines!.length}</span>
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
    const what = { new: e.again ? 'A second copy' : 'New', found: 'Back on the shelf', moved_in: from ? `Was at ${from}` : 'Moved here', not_seen: 'Not there any more', corrected: 'Was a misreading', moved_within: '', to_review: '', needs_photo: '' }[e.type];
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
            <summary>{plural(fresh.length, 'new book')}</summary>
            <ul className="log">{fresh.map(row)}</ul>
          </details>
        ) : (
          <ul className="log">{fresh.map(row)}</ul>
        ))}
      {!told.length && <p className="hint gap-above">{unread ? `${plural(unread, 'spine')} couldn't be read. A photo from closer by helps.` : 'Everything as it was.'}</p>}
    </section>
  );
}
