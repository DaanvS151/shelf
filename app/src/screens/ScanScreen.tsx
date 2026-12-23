/** Where scanning starts: what needs a closer look, what needs an answer, and earlier scans. */
import { Camera, ChevronRight, ImagePlus, Plus } from 'lucide-react';
import { useState } from 'react';
import { api, picture } from '../api';
import { AddBook } from '../components/AddBook';
import { Link, Section } from '../components/Bits';
import { isLive, PhotoButton } from '../components/Camera';
import { UnitDrawing } from '../components/Pickers';
import { Reading } from '../components/Reading';
import { ScanSwitch } from '../components/ScanSwitch';
import { useShelfCamera } from '../components/ShelfCamera';
import { Spine } from '../components/Spine';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { coverage, nextShelf, SHADES } from '../lib/coverage';
import { useLoad } from '../lib/hooks';
import { outcome, seenOn, whereOf } from '../lib/report';
import { go } from '../lib/router';
import { beginAgain, NEXT, useLate, useSending } from '../lib/sending';
import { capital, plural, theShelf, when } from '../lib/text';

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export default function ScanScreen({ library }: { library: Library }) {
  const sending = useSending();
  const late = useLate();
  const { data: scans } = useLoad(api.scans, [library.data.revision, sending]);
  // One that is still open goes on: the button leads back to it.
  const going = scans?.find((s) => s.status === 'open');
  const { data: open } = useLoad(async () => going && api.scan(going.id), [going?.id, library.data.revision, sending]);
  const books = seenOn(open?.captures ?? []);
  const camera = useShelfCamera();
  const [adding, setAdding] = useState(false);
  const readKept = () => beginAgain(NEXT).then((id) => go(`/scan/${id}`), (error: Error) => void toast(error.message, { bad: true }));
  const questions = library.questions;
  const empty = !library.data.units.length;
  return (
    <main>
      <header className="wall wall--plain">
        <div className="page page--head">
          <ScanSwitch now="/scan" questions={questions.length} />
          <h1>Scan shelves</h1>
          <p>{empty ? 'First the bookcase itself: one photo of all of it. Then each shelf from close by.' : 'Photograph your own shelves from close by, or a book you want to add.'}</p>
          <p className="buttons">
            {empty ? (
              <Link className="button button--light" to="/places/new">
                <Plus aria-hidden /> Add a bookcase
              </Link>
            ) : (
              <>
                <button type="button" className="button button--light" disabled={camera.busy} onClick={() => camera.open()}>
                  <Camera aria-hidden /> {camera.busy ? 'One moment' : going ? 'Keep scanning' : 'Start scanning'}
                </button>
                {!isLive() && (
                  <PhotoButton multiple onPhotos={(photos) => void camera.start({}, photos)} className="button button--dim">
                    <ImagePlus aria-hidden /> Choose photos
                  </PhotoButton>
                )}
              </>
            )}
          </p>
          <p>
            <button type="button" className="textlink" onClick={() => setAdding(true)}>
              Add a book by its title
            </button>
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
        {late === NEXT ? (
          <button type="button" className="wide" onClick={() => void readKept()}>
            <span className="wide__label">
              <Camera aria-hidden /> A photo you took is still waiting. Read it now
            </span>
            <ChevronRight aria-hidden />
          </button>
        ) : late && (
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
              <b>{plural(questions.length, 'book')} to check</b>
              <span>{questions.every((i) => i.question!.candidate) ? (questions.length === 1 ? 'I think I know the title. Is it right?' : 'I think I know the titles. Are they right?') : "I couldn't read all of them."}</span>
            </span>
            <ChevronRight aria-hidden />
          </Link>
        )}
        {!empty && (
          <div>
            <p>Tap a shelf to photograph it.</p>
            <p className="key">
              <span>
                <i style={{ background: SHADES.done }} /> recognised
              </span>
              <span>
                <i style={{ background: SHADES.todo }} /> not recognised yet, with the number of books
              </span>
            </p>
          </div>
        )}
        {library.data.units.map((unit) => {
          const most = nextShelf(library, unit);
          const { books, unread } = coverage(library, most?.id ?? '');
          return (
            <Section key={unit.id} title={capital(unit.name)} more={<Link to={`/unit/${unit.id}`}>Details</Link>}>
              {most?.name && (
                <div className="gain">
                  <button type="button" className="textlink" disabled={camera.busy} onClick={() => camera.open({ shelf: most.id })}>
                    <Camera aria-hidden /> Best shelf to photograph: {theShelf(most.name)}
                  </button>
                  <p className="hint">
                    {unread < books ? `${unread} of its ${books} books ${unread === 1 ? "isn't" : "aren't"} recognised yet` : books === 1 ? "The one book on it isn't recognised yet" : `None of its ${books} books is recognised yet`}
                  </p>
                </div>
              )}
              <UnitDrawing unit={unit} onPick={(shelf) => camera.open({ shelf })} fill={(id) => coverage(library, id).shade} label={(id) => String(coverage(library, id).unread || '')} />
            </Section>
          );
        })}
        {!empty && (
          <Link to="/places/new" className="wide">
            <span className="wide__label">
              <Plus aria-hidden /> Add a bookcase or another place
            </span>
            <ChevronRight aria-hidden />
          </Link>
        )}
        {scans && scans.length > 0 && (
          <Section title="Earlier scans" more={<Link to="/history">All history</Link>}>
            <ul className="log log--scans">
              {scans.slice(0, 5).map((scan) => (
                <li key={scan.id}>
                  <Link to={`/scan/${scan.id}`}>
                    <b>{whereOf(scan, library)}</b>
                    <span>{[`${capital(when(scan.started))}, ${clock.format(new Date(scan.started))}`, outcome(scan)].filter(Boolean).join(': ')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
      {camera.input}
      {adding && <AddBook library={library} onClose={() => setAdding(false)} />}
    </main>
  );
}
