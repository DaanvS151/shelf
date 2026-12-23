/** Everything this person showed the camera: books they looked up, and their shelves. A tap opens it again. */
import { Camera, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api, picture, type LookedUp, type Scan } from '../api';
import { Empty, Link, TopBar } from '../components/Bits';
import { Cover } from '../components/Cover';
import { Sheet } from '../components/Sheet';
import { toast } from '../components/Toasts';
import { Badge } from '../components/VerdictCard';
import type { Library } from '../data/library';
import { useLoad } from '../lib/hooks';
import { looking } from '../lib/looking';
import { dropAllLooks, dropLook, loadLooks, matches, useLooks } from '../lib/looks';
import { outcome, whereOf } from '../lib/report';
import { go } from '../lib/router';
import { capital, plural, when } from '../lib/text';
import { inOrder, renew, summary } from '../lib/verdict';

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const FEW = 5; // with so many on the list nobody has to search in it
const fail = (error: unknown) => toast((error as Error).message, { bad: true });

/** What somebody typed or chose here is still there when they come back from one of these. */
const last = { typed: '', lacking: false };

type Entry = { at: string; look: LookedUp } | { at: string; scan: Scan };

export default function HistoryScreen({ library }: { library: Library }) {
  const { looks, error } = useLooks();
  const { data: scans } = useLoad(api.scans, [library.data.revision]);
  const [typed, setTyped] = useState(last.typed);
  const [lacking, setLacking] = useState(last.lacking);
  const [clearing, setClearing] = useState(false);
  useEffect(() => void loadLooks(), []);
  useEffect(() => void Object.assign(last, { typed, lacking }), [typed, lacking]);

  const days = useMemo(() => {
    const seen = (looks ?? []).filter((l) => (!typed.trim() || matches(l, typed.trim())) && (!lacking || inOrder(l.books.map((b) => renew(b, library)), library).some((b) => b.told.tone !== 'have')));
    const all: Entry[] = seen.map((look) => ({ at: look.at, look }));
    if (!typed.trim() && !lacking) all.push(...(scans ?? []).map((scan) => ({ at: scan.started, scan })));
    all.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const byDay = new Map<string, Entry[]>();
    for (const entry of all) {
      const day = capital(when(entry.at));
      byDay.set(day, [...(byDay.get(day) ?? []), entry]);
    }
    return byDay;
  }, [looks, scans, typed, lacking, library]);

  const open = (look: LookedUp) => {
    looking.recall(look);
    go('/lens');
  };
  const drop = (look: LookedUp) => {
    const undo = dropLook(look.id, fail);
    toast('Removed from your history', { action: { label: 'Undo', run: undo } });
  };
  const clear = () => {
    setClearing(false);
    dropAllLooks().then(() => toast('Your history is empty'), fail);
  };
  const many = (looks?.length ?? 0) > FEW;
  return (
    <main>
      <TopBar title="History" back="/more" />
      <div className="page history">
        {many && (
          <>
            <div className="search search--plain">
              <Search aria-hidden />
              <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Title, author or ISBN" aria-label="Search your history" autoComplete="off" autoCorrect="off" spellCheck={false} />
              {typed && (
                <button type="button" aria-label="Clear" onClick={() => setTyped('')}>
                  <X />
                </button>
              )}
            </div>
            <div className="chips" role="group" aria-label="Show only">
              <button type="button" aria-pressed={lacking} onClick={() => setLacking(!lacking)}>
                Books I don’t have
              </button>
            </div>
          </>
        )}
        {!looks && error && (
          <Empty title="Your history can’t be reached">
            <p>{error}</p>
            <p className="buttons">
              <button type="button" className="button" onClick={() => void loadLooks()}>
                Try again
              </button>
            </p>
          </Empty>
        )}
        {[...days].map(([day, entries]) => (
          <section key={day} className="earlier" aria-label={day}>
            <h3>{day}</h3>
            <ul>
              {entries.map((entry) =>
                'look' in entry ? (
                  <Looked key={entry.look.id} look={entry.look} library={library} onOpen={() => open(entry.look)} onDrop={() => drop(entry.look)} />
                ) : (
                  <li key={entry.scan.id}>
                    <Link to={`/scan/${entry.scan.id}`} className="earlier__open">
                      <span className="history__shelf" aria-hidden>
                        <Camera />
                      </span>
                      <span>
                        <b>{whereOf(entry.scan, library)}</b>
                        <small>{['Shelf scan', outcome(entry.scan), clock.format(new Date(entry.at))].filter(Boolean).join(' · ')}</small>
                      </span>
                    </Link>
                  </li>
                ),
              )}
            </ul>
          </section>
        ))}
        {looks && !days.size && (typed.trim() || lacking) && (
          <Empty title={typed.trim() ? `Nothing found for “${typed.trim()}”` : 'You have them all'}>
            {typed.trim() ? <p>Only books you looked up with the camera are in here.</p> : <p>Every book you looked up is in your library.</p>}
          </Empty>
        )}
        {looks && scans && !days.size && !typed.trim() && !lacking && (
          <Empty title="Nothing here yet">
            <p>Every book you look up with “Have it?” is kept here, with its photo. So are the shelves you scan.</p>
            <p className="buttons">
              <Link to="/lens" className="button">
                Look up a book
              </Link>
            </p>
          </Empty>
        )}
        {looks && looks.length > 0 && !typed.trim() && !lacking && (
          <p>
            <button type="button" className="textlink" onClick={() => setClearing(true)}>
              <Trash2 aria-hidden /> Delete all looked-up books
            </button>
          </p>
        )}
      </div>
      {clearing && (
        <Sheet title="Delete your history?" onClose={() => setClearing(false)}>
          <div className="stack">
            <p>
              This deletes {plural(looks?.length ?? 0, 'photo or barcode', 'photos and barcodes')} you looked up, on all your devices. Your library, wish list and shelf scans stay as they are.
            </p>
            <button type="button" className="button button--bad" onClick={clear}>
              Delete them
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}

function Looked({ look, library, onOpen, onDrop }: { look: LookedUp; library: Library; onOpen: () => void; onDrop: () => void }) {
  const books = look.books.map((b) => renew(b, library));
  const [first, ...rest] = inOrder(books, library);
  if (!first) return null;
  const { verdict: v, told } = first;
  const title = rest.length ? `${v.title} and ${rest.length} more` : v.title;
  const cover = v.work ? library.book(v.work)?.work.cover : undefined;
  // A barcode is on the back, and one back looks much like another.
  const front = look.isbn && (cover || v.coverUrl);
  return (
    <li>
      <button type="button" className="earlier__open" onClick={onOpen}>
        {look.photo && !front ? <img className="history__photo" src={picture(look.photo, 52)} alt="" loading="lazy" /> : <span className="history__cover"><Cover title={v.title} author={v.authors[0]} image={cover} url={v.coverUrl} colour={v.colour} width={42} /></span>}
        <span>
          <b>{title}</b>
          {!rest.length && v.authors.length > 0 && <small>{v.authors.slice(0, 2).join(' & ')}</small>}
          <small className="history__now">
            {!rest.length && <Badge tone={told.tone} />}
            {[rest.length ? summary(books, library).head : told.head, clock.format(new Date(look.at))].join(' · ')}
          </small>
        </span>
      </button>
      <button type="button" className="round" aria-label={`Remove ${title} from your history`} onClick={onDrop}>
        <X />
      </button>
    </li>
  );
}
