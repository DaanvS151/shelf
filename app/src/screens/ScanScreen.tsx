/** Where scanning starts: what needs a closer look, what needs an answer, and earlier scans. */
import { Camera, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { api, picture, type Scan } from '../api';
import { Link, Section } from '../components/Bits';
import { UnitDrawing } from '../components/Pickers';
import { Reading } from '../components/Reading';
import { Spine } from '../components/Spine';
import { Sheet } from '../components/Sheet';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import type { Id } from '../data/types';
import { coverage, SHADES } from '../lib/coverage';
import { useLoad } from '../lib/hooks';
import { seenOn } from '../lib/report';
import { go } from '../lib/router';
import { useLate, useSending } from '../lib/sending';
import { capital, plural, when } from '../lib/text';

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export default function ScanScreen({ library, at }: { library: Library; /** The shelf somebody came from. */ at?: Id }) {
  const sending = useSending();
  const late = useLate();
  const { data: scans, reload } = useLoad(api.scans, [library.data.revision, sending]);
  // One that is still open goes on: the button leads back to it.
  const going = scans?.find((s) => s.status === 'open');
  const { data: open } = useLoad(async () => going && api.scan(going.id), [going?.id, library.data.revision, sending]);
  const books = seenOn(open?.captures ?? []);
  const [busy, setBusy] = useState(false);
  const [shelf, setShelf] = useState(at);
  const begin = async (on?: Id) => {
    setBusy(true);
    try {
      const scan = await api.startScan();
      go(`/scan/${scan.id}${on ? `?shelf=${on}` : ''}`);
    } catch (error) {
      toast((error as Error).message, { bad: true });
      setBusy(false);
      reload();
    }
  };
  const questions = library.questions;
  const empty = !library.data.units.length;
  const place = shelf ? library.shelves.get(shelf) : undefined;
  const seen = shelf ? coverage(library, shelf) : undefined;
  return (
    <main>
      <header className="wall wall--plain">
        <div className="page page--head">
          <h1>Scan shelves</h1>
          <p>{empty ? 'First the bookcase itself: one photo of all of it. Then each shelf from close by.' : 'Photograph a shelf from close by, or a new book in your hand. The books are read, compared with what you have, and put in their place.'}</p>
          <p className="buttons">
            {empty ? (
              <Link className="button button--light" to="/places/new">
                <Plus aria-hidden /> Add a bookcase
              </Link>
            ) : (
              <button type="button" className="button button--light" disabled={busy} onClick={() => void begin()}>
                <Camera aria-hidden /> {busy ? 'Opening the camera' : going ? 'Continue scanning' : 'Start scanning'}
              </button>
            )}
          </p>
        </div>
      </header>
      <div className="page">
        <Reading library={library} />
        {open && !sending && (
          <Link to={`/scan/${open.id}`} className="ask">
            {open.captures?.[0] && <img className="ask__photo" src={picture(open.captures[0].image, 56)} alt="" />}
            <span className="ask__text">
              <b>Your scan isn't done yet</b>
              <span>
                {plural(open.photos, 'photo')}
                {books > 0 && `, ${plural(books, 'book')} so far`}. Add more, or tap Done
              </span>
            </span>
            <ChevronRight aria-hidden />
          </Link>
        )}
        {sending && (
          <Link to={`/scan/${sending}`} className="wide">
            <span className="wide__label">
              <Camera aria-hidden /> Photos are still on their way. Go on with this scan
            </span>
            <ChevronRight aria-hidden />
          </Link>
        )}
        {late && (
          <Link to={`/scan/${late}`} className="wide">
            <span className="wide__label">
              <Camera aria-hidden /> Some photos came too late for their scan. Read them in a new one
            </span>
            <ChevronRight aria-hidden />
          </Link>
        )}
        {questions.length > 0 && (
          <Link to="/review" className="ask">
            <span className="ask__spines" aria-hidden>
              {questions.slice(0, 4).map((i) => (
                <Spine key={i.id} item={i} title={library.titleOf(i)} scale={0.27} />
              ))}
            </span>
            <span className="ask__text">
              <b>{plural(questions.length, 'book needs', 'books need')} a quick look</b>
              <span>The checker has a suggestion for each. You decide.</span>
            </span>
            <ChevronRight aria-hidden />
          </Link>
        )}
        {!empty && (
          <p className="key">
            <span>
              <i style={{ background: SHADES.done }} /> recognised
            </span>
            <span>
              <i style={{ background: SHADES.todo }} /> not recognised yet, and how many
            </span>
          </p>
        )}
        {library.data.units.map((unit) => (
          <Section key={unit.id} title={capital(unit.name)} more={<Link to={`/unit/${unit.id}`}>Details</Link>}>
            <UnitDrawing unit={unit} onPick={setShelf} fill={(id) => coverage(library, id).shade} label={(id) => String(coverage(library, id).unread || '')} />
          </Section>
        ))}
        {!empty && (
          <Link to="/places/new" className="wide">
            <span className="wide__label">
              <Plus aria-hidden /> Add a bookcase or another place
            </span>
            <ChevronRight aria-hidden />
          </Link>
        )}
        {scans && scans.length > 0 && (
          <Section title="Earlier scans">
            <ul className="log">
              {scans.map((scan) => (
                <li key={scan.id}>
                  <Link to={`/scan/${scan.id}`}>
                    <b>{`${capital(when(scan.started))}, ${clock.format(new Date(scan.started))}`}</b>
                    <span>{summary(scan)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
      {place && seen && (
        <Sheet title={capital(place.shelf.name || place.unit.name)} onClose={() => setShelf(undefined)}>
          <div className="stack">
            <p>
              {seen.books === 0
                ? 'Nothing seen here yet.'
                : `${plural(seen.books, 'book')} seen, ${seen.books - seen.unread} recognised.`}
            </p>
            <button type="button" className="button" disabled={busy} onClick={() => void begin(shelf)}>
              <Camera aria-hidden /> Photograph this shelf
            </button>
            <Link className="button button--soft" to={`/shelf/${shelf}`}>
              See what stands here
            </Link>
          </div>
        </Sheet>
      )}
    </main>
  );
}

/** "3 photos: 18 added, 2 moved" */
export function summary(scan: Scan): string {
  const photos = scan.overview && scan.photos > 1 ? plural(scan.photos, 'shelf', 'shelves') : plural(scan.photos, 'photo');
  if (scan.status === 'open') return `${photos}, not finished yet`;
  if (scan.status === 'processing') return `${photos}, being read`;
  if (scan.status === 'failed') return `${photos}, could not be finished`;
  const { counts: c } = scan;
  const moved = (c.moved_in ?? 0) + (c.moved_within ?? 0);
  const parts = [
    c.new && `${c.new} added`, // some may be second copies
    c.unchanged && `${c.unchanged} where they were`,
    moved && `${moved} moved`,
    c.found && `${c.found} back`,
    c.not_seen && `${c.not_seen} not seen`,
    !scan.overview && scan.status === 'done' && scan.lost && `${scan.lost} to look at`,
  ].filter(Boolean);
  return `${photos}: ${parts.join(', ') || 'nothing changed'}${scan.status === 'undone' ? ' (undone)' : ''}`;
}
