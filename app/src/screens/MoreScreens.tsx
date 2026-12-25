/** Everything that isn't a book: wishes, people and their phones, places, and the librarian. */
import { Check, ChevronRight, Heart, LogOut, MonitorSmartphone, Pencil, Plus, RotateCcw, Share2, Trash2, UserPlus, Wrench } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { api, type Device } from '../api';
import { BookRow, Empty, GhostRow, Link, Section, TopBar } from '../components/Bits';
import { Host } from '../components/Faces';
import { BookPicker, ShelfPicker } from '../components/Pickers';
import { Sheet } from '../components/Sheet';
import { CopyLine } from '../components/CopyLine';
import { toast } from '../components/Toasts';
import type { Book, Library, Sign } from '../data/library';
import { change, changeWithUndo, forget } from '../data/store';
import type { Candidate, Id, Wish } from '../data/types';
import { isSame } from '../lib/same';
import { useLog } from '../lib/diary';
import { useLoad } from '../lib/hooks';
import { takeOffList } from '../lib/listing';
import { keep } from '../lib/keep';
import { dress as putOn, lookNow, LOOKS } from '../lib/look';
import { callMe } from '../lib/memory';
import { persona } from '../lib/persona';
import { awayLine } from '../lib/placing';
import { isProblem } from '../lib/problems';
import { go, note } from '../lib/router';
import { capital, plural, volumeNumber, when } from '../lib/text';
import { onSound, settings, type Tongue } from '../lib/voice';
import { sendText } from '../lib/sendtext';
import { signOf } from '../lib/stock';
import { inShopOrder, listToSend, seriesOf, toComplete } from '../lib/wishes';

export default function MoreScreens({ library, which, add }: { library: Library; which: 'more' | 'wishes' | 'people'; add?: string }) {
  if (which === 'wishes') return <Wishes library={library} add={add} />;
  if (which === 'people') return <People library={library} />;
  return <More library={library} />;
}

const PREVIEW = import.meta.env.MODE === 'demo';

const fail = (error: unknown) => toast((error as Error).message, { bad: true });

// ---------------------------------------------------------------------------------- more

function Row({ to, onClick, icon, title, line }: { to?: string; onClick?: () => void; icon?: ReactNode; title: string; line?: ReactNode }) {
  const inner = (
    <>
      {icon}
      <span className="set__text">
        <b>{title}</b>
        {line && <span>{line}</span>}
      </span>
      <ChevronRight aria-hidden />
    </>
  );
  return to ? (
    <Link to={to} className="set">
      {inner}
    </Link>
  ) : (
    <button type="button" className="set" onClick={onClick}>
      {inner}
    </button>
  );
}

const WEEK = 7 * 24 * 3600_000;

const THEMES = [
  ['', 'Automatic'],
  ['light', 'Light'],
  ['dark', 'Dark'],
] as const;

function More({ library }: { library: Library }) {
  const { data: about } = useLoad(api.about, []);
  const [theme, setTheme] = useState(keep.get('theme') ?? '');
  const [look, setLook] = useState(lookNow());
  const [tongue, setTongue] = useState<Tongue>(settings.tongue);
  const sound = useSyncExternalStore(onSound, () => (settings.reads ? 'all' : settings.sound ? 'spoken' : 'none'));
  const [connecting, setConnecting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const me = library.data.people.find((p) => p.id === library.data.me);
  const owner = me?.role === 'owner';
  const done = library.owned.filter((b) => b.mine?.status === 'read');
  const reading = [
    { show: 'reading', books: library.underway, as: 'reading' },
    { show: 'want', books: library.wanted, as: 'to read' },
    { show: 'read', books: done, as: 'read' },
  ].filter(({ books }) => books.length);
  const problems = useLog().filter((line) => isProblem(line) && Date.now() - Date.parse(line.last ?? line.at) < WEEK).length;
  const wrong = <Row to="/problems" icon={<Wrench aria-hidden />} title="Problems on this phone" line={problems ? `${problems} in the last week` : 'None in the last week'} />;
  const dress = (to: string) => {
    setTheme(to);
    keep.set('theme', to || undefined);
    putOn();
  };
  const redo = (to: string) => {
    setLook(to);
    keep.set('look', to || undefined);
    putOn();
  };
  return (
    <main>
      <header className="wall wall--plain">
        <div className="page page--head">
          <h1>More</h1>
          <p>
            {plural(library.owned.length, 'title')} in {plural(library.data.units.length, 'bookcase')}.{me?.name && ` You are ${me.name}.`}
          </p>
        </div>
      </header>
      <div className="page">
        <div className="sets">
          <Row to="/wishes" title="Wish list" line={library.data.wishlist.length ? plural(library.data.wishlist.length, 'book') : 'Books to look out for'} />
          {reading.length ? (
            <Row to={`/books?show=${reading[0].show}`} title="Your reading" line={reading.map(({ books, as }) => `${books.length} ${as}`).join(', ')} />
          ) : (
            <Row to="/taste" title="Your reading" line="A quick round to say what you have read" />
          )}
          {library.owned.length > 0 && <Row to="/next" title="What next?" line="Choose a book from your shelves" />}
          <Row to="/lent" title="Off the shelves" line={awayLine(library) || 'Everything is where it belongs'} />
          <Row to="/history" title="History" line="Books you looked up and shelves you scanned" />
          <Row to="/people" title="People and phones" line={library.data.people.map((p) => p.name).filter(Boolean).join(', ') || 'Say what you are called'} />
        </div>

        <Section title="The librarian">
          <div className="sets">
            <Row
              to="/librarians"
              icon={<Host room={persona.room} size={46} />}
              title={persona.room.length > 1 ? 'The book club' : persona.room[0].name}
              line={persona.room.length > 1 ? persona.room.map((p) => p.called).join(', ') : persona.room[0].line}
            />
            <Row
              to="/you"
              icon={<Heart className="set__heart" aria-hidden />}
              title="What your librarians know"
              line={library.memories.length ? `${plural(library.memories.length, 'thing')} about you. Tell them more` : 'Tell them what you like'}
            />
          </div>
          <Choice label="Answers">
            <button type="button" aria-pressed={sound === 'all'} onClick={() => void (settings.reads = true)}>
              Read aloud
            </button>
            <button type="button" aria-pressed={sound === 'spoken'} onClick={() => ((settings.reads = false), void (settings.sound = true))}>
              When I speak
            </button>
            <button type="button" aria-pressed={sound === 'none'} onClick={() => void (settings.sound = false)}>
              On screen only
            </button>
          </Choice>
          <Choice label="You speak">
            {(
              [
                ['en', 'English'],
                ['af', 'Afrikaans'],
              ] as const
            ).map(([key, name]) => (
              <button key={key} type="button" aria-pressed={tongue === key} onClick={() => setTongue((settings.tongue = key))}>
                {name}
              </button>
            ))}
          </Choice>
        </Section>

        <Section title="Places">
          <div className="sets">
            {library.data.units.map((u) => (
              <Row key={u.id} to={`/unit/${u.id}`} title={capital(u.name)} line={library.rooms.get(u.room)?.name} />
            ))}
            <Row to="/places/new" icon={<Plus aria-hidden />} title="Add a place" />
          </div>
        </Section>

        <Section title="How it looks">
          {LOOKS.length > 1 && (
            <div className="looks" role="group" aria-label="Design">
              {LOOKS.map(({ key, name, line }) => (
                <button key={key} type="button" aria-pressed={look === key} data-look={key || 'study'} onClick={() => redo(key)}>
                  <span className="looks__card" aria-hidden>
                    <i />
                    <b>Aa</b>
                    <u />
                  </span>
                  {name}
                  <small>{line}</small>
                </button>
              ))}
            </div>
          )}
          <Choice label="Light or dark">
            {THEMES.map(([key, name]) => (
              <button key={key} type="button" aria-pressed={theme === key} onClick={() => dress(key)}>
                {name}
              </button>
            ))}
          </Choice>
        </Section>

        {!PREVIEW && (
          <Section title="This phone">
            <div className="sets">
              {owner && <Row onClick={() => setConnecting(true)} title="Connect another app" line="Let another assistant look things up in your library" />}
              {wrong}
              <Row onClick={() => setLeaving(true)} icon={<LogOut aria-hidden />} title="Sign this phone out" />
            </div>
          </Section>
        )}
        {PREVIEW && (
          <Section title="This preview">
            <p>Claude reads the photos and answers as the librarians here, on your own Claude account. The real app will run at home with its own AI model. Others who open this page don’t see what you change.</p>
            <div className="sets">
              {wrong}
              <Row onClick={() => setLeaving(true)} icon={<RotateCcw aria-hidden />} title="Start again" />
            </div>
          </Section>
        )}
        {about && (
          <p className="hint about-line">
            {PREVIEW ? 'Shelf, preview.' : `Shelf ${about.version}. Books are read by ${about.models.reader ?? 'the server'}.`} Book data from Open Library, Wikidata and Google Books.
          </p>
        )}
      </div>
      {connecting && <Connect onClose={() => setConnecting(false)} />}
      {leaving && PREVIEW && <StartAgain onClose={() => setLeaving(false)} />}
      {leaving && !PREVIEW && (
        <Sheet title="Sign this phone out?" onClose={() => setLeaving(false)}>
          <div className="stack">
            <p>The library stays on the server. To come back you need a new link from the owner.</p>
            <button
              type="button"
              className="button button--bad"
              onClick={() =>
                void api
                  .leave()
                  .catch(() => undefined)
                  .then(forget)
              }
            >
              Sign out
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}

/** Only in the preview: back to the library as it was published. */
function StartAgain({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const erase = () => {
    setBusy(true);
    api.leave().catch((error: unknown) => {
      fail(error);
      onClose();
    });
  };
  return (
    <Sheet title="Start again?" onClose={onClose}>
      <div className="stack">
        <p>This erases everything you changed in this preview: wishes, loans, ratings and notes, what your librarians know about you, your history, scans, added books and places. It is gone on all your devices, and can't be brought back.</p>
        <p>The library goes back to how it was when this preview was made.</p>
        <button type="button" className="button button--bad" disabled={busy} onClick={erase}>
          {busy ? 'Erasing' : 'Erase my changes'}
        </button>
      </div>
    </Sheet>
  );
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="choicerow" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="choice">{children}</div>
    </div>
  );
}

function Connect({ onClose }: { onClose: () => void }) {
  const [made, setMade] = useState<{ token: string; url: string }>();
  const [name, setName] = useState('My assistant');
  return (
    <Sheet title="Connect another app" onClose={onClose}>
      {made ? (
        <div className="stack">
          <p>Give the other app this address and this key. The key is shown only once.</p>
          <CopyLine label="Address" text={made.url} />
          <CopyLine label="Key" text={made.token} />
          <button type="button" className="button" onClick={onClose}>
            Done
          </button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            api.token(name.trim()).then(setMade, fail);
          }}
        >
          <p>An assistant you connect can look up your books, but can't change anything.</p>
          <label className="field">
            <span>Name of the app</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </label>
          <button type="submit" className="button" disabled={!name.trim()}>
            Make a key
          </button>
        </form>
      )}
    </Sheet>
  );
}

// -------------------------------------------------------------------------------- wishes

function Wishes({ library, add }: { library: Library; add?: string }) {
  const [adding, setAdding] = useState(add);
  const [bought, setBought] = useState<Wish>();
  const [ours, setOurs] = useState<{ book: Candidate; have?: Book; sign?: Sign }>();
  useEffect(() => void (add && note('/wishes')), [add]); // asked once, not again on the way back
  const [unsent, setUnsent] = useState<string>();
  const wishes = library.data.wishlist;
  const gaps = toComplete(library);
  const send = async () => {
    const [title, text] = ['Books to look out for', listToSend(library)];
    const became = await sendText(title, text);
    if (became === 'copied') toast('The list is copied. Paste it in a message');
    if (became === 'blocked') setUnsent(text);
  };
  const wished = (title: string) => wishes.some((w) => w.title === title);
  const put = (book: { title: string; authors?: string[]; series?: Id; book?: Record<string, unknown> }) => {
    const undo = changeWithUndo({ kind: 'wish', ...book });
    toast(`${book.title} is on the wish list`, { action: { label: 'Undo', run: () => void undo() } });
  };
  const wish = ({ title, authors, raw }: Candidate) => put({ title, authors, book: raw });
  const back = ({ title, authors, series, note }: Wish) => change({ kind: 'wish', title, authors, series, note });
  /** The title that was tapped below the list, and where it was: a wish more on the list doesn't push it away from under the finger. */
  const tapped = useRef<{ chip: HTMLElement; top: number }>(undefined);
  useLayoutEffect(() => {
    const { chip, top } = tapped.current ?? {};
    tapped.current = undefined;
    if (chip?.isConnected) window.scrollBy({ top: chip.getBoundingClientRect().top - top!, behavior: 'instant' });
  }, [wishes.length]);
  const pick = (book: Candidate) => {
    setAdding(undefined);
    const have = library.owned.find((b) => isSame(book, { title: b.work.title, subtitle: b.work.subtitle, authors: b.authors.map((a) => a.name) }));
    const sign = library.probably(book.title, book.authors);
    if (wishes.some((w) => isSame(book, w))) toast(`${book.title} is on the wish list already`);
    else if (have ?? sign) setOurs({ book, have, sign });
    else wish(book);
  };
  const get = (shelf?: Id) => {
    const wish = bought!;
    setBought(undefined);
    const takeBack = changeWithUndo({ kind: 'add_book', book: { source: 'manual', title: wish.title, authors: wish.authors ?? [] }, shelf });
    void change({ kind: 'unwish', wish: wish.id });
    toast(`${wish.title} is in your library`, { action: { label: 'Undo', run: () => void takeBack().then(() => back(wish)) } });
  };
  return (
    <main>
      <TopBar title="Wish list" back="/more" />
      <div className="page">
        {wishes.length ? (
          <ul className="wishes">
            {inShopOrder(library).map(({ wish: w, authors, which, sign }) => {
              const by = library.data.people.find((p) => p.id === w.by && library.data.people.length > 1)?.name;
              return (
                <li key={w.id}>
                  <GhostRow title={w.title} line={[authors.join(' & '), w.note, by && `for ${by}`].filter(Boolean).join(' · ')} more={which} />
                  <span className="wishes__buttons">
                    <button type="button" className="chip" onClick={() => setBought({ ...w, authors })}>
                      <Check aria-hidden /> I bought it
                    </button>
                    <button
                      type="button"
                      className="round"
                      aria-label={`Take ${w.title} off the list`}
                      onClick={() => takeOffList(w)}
                    >
                      <Trash2 />
                    </button>
                  </span>
                  {sign && (
                    <Link className="wishes__sign" to={signOf(library, sign).to}>
                      {signOf(library, sign).line} <ChevronRight aria-hidden />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="Nothing on the list yet">
            <p>Add a title here, or tap “Wish list” when a photo shows something you don't have.</p>
          </Empty>
        )}
        <button type="button" className="button" onClick={() => setAdding('')}>
          <Heart aria-hidden /> Wish for a book
        </button>
        {(wishes.length > 0 || gaps.length > 0) && (
          <button type="button" className="button button--soft" onClick={() => void send()}>
            <Share2 aria-hidden /> Send this list
          </button>
        )}
        {gaps.length > 0 && (
          <Section title="To complete a series" more={<Link to="/series">All series</Link>}>
            {gaps.map(({ series, missing }) => (
              <div key={series.id} className="gapset">
                <Link to={`/series/${series.id}`}>
                  <b>{series.name}</b>
                </Link>
                <div className="chips">
                  {missing.slice(0, 5).map((v) => (
                    <button
                      key={v.title}
                      type="button"
                      className="chip"
                      disabled={wished(v.title)}
                      onClick={(e) => {
                        tapped.current = { chip: e.currentTarget, top: e.currentTarget.getBoundingClientRect().top };
                        put({ title: v.title, authors: library.writersOf(series, v), series: series.id });
                      }}
                    >
                      {wished(v.title) ? <Check aria-hidden /> : <Plus aria-hidden />}
                      {v.number !== undefined ? `${volumeNumber(v.number)}. ` : ''}
                      {v.title}
                    </button>
                  ))}
                  {missing.length > 5 && (
                    <Link className="chip" to={`/series/${series.id}`}>
                      and {missing.length - 5} more
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </Section>
        )}
      </div>
      {unsent && (
        <Sheet title="Send this list" onClose={() => setUnsent(undefined)}>
          <div className="stack">
            <p>Copying is blocked here. Hold your finger on the text to select and copy it.</p>
            <pre className="tosend">{unsent}</pre>
          </div>
        </Sheet>
      )}
      {adding !== undefined && <BookPicker title="Which book would you like?" start={adding} eager onClose={() => setAdding(undefined)} onPick={pick} />}
      {ours && (
        <Sheet title={ours.have ? 'You have this one' : 'You probably have this one'} onClose={() => setOurs(undefined)}>
          <div className="stack">
            {ours.have ? <BookRow book={ours.have} /> : <GhostRow title={ours.book.title} line={ours.book.authors?.join(' & ')} more={signOf(library, ours.sign!).where} onClick={() => go(signOf(library, ours.sign!).to)} />}
            <button type="button" className="button button--soft" onClick={() => (setOurs(undefined), wish(ours.book))}>
              Wish for it anyway
            </button>
          </div>
        </Sheet>
      )}
      {bought && <ShelfPicker library={library} title={`Where will ${bought.title} stand?`} series={seriesOf(library, bought)} onClose={() => setBought(undefined)} onPick={get} later={() => get()} />}
    </main>
  );
}

// -------------------------------------------------------------------------------- people

function People({ library }: { library: Library }) {
  const { data: devices, error, reload } = useLoad(api.devices, [library.data.revision]);
  const [link, setLink] = useState<{ url: string; qr: string; name: string }>();
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Device>();
  const [naming, setNaming] = useState(false);
  const me = library.data.people.find((p) => p.id === library.data.me);
  const owner = me?.role === 'owner';
  const make = async (who: { person?: Id; new_person?: string }, name: string) => {
    try {
      setLink({ ...(await api.link(who)), name });
      setInviting(false);
    } catch (e) {
      fail(e);
    }
  };
  const invite = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    if (name) void make({ new_person: name }, name);
  };
  return (
    <main>
      <TopBar title="People and phones" back="/more" />
      <div className="page">
        {library.data.people.map((person) => (
          <Section
            key={person.id}
            title={person.name || 'You'}
            more={
              <span className="person__do">
                {owner && !PREVIEW && (
                  <button type="button" className="textlink" onClick={() => void make({ person: person.id }, person.name)}>
                    Add a phone
                  </button>
                )}
                {person === me &&
                  (me.name ? (
                    <button type="button" className="round" aria-label="Change your name" onClick={() => setNaming(true)}>
                      <Pencil />
                    </button>
                  ) : (
                    <button type="button" className="textlink" onClick={() => setNaming(true)}>
                      Add your name
                    </button>
                  ))}
              </span>
            }
          >
            <ul className="devices">
              {devices
                ?.filter((d) => d.person === person.name)
                .map((d) => (
                  <li key={d.id}>
                    <MonitorSmartphone aria-hidden />
                    <span className="set__text">
                      <b>{d.name}</b>
                      <span>{d.this ? 'This phone' : d.seen ? `Last here ${when(d.seen)}` : 'Not used yet'}</span>
                    </span>
                    {owner && !d.this && (
                      <button type="button" className="round" aria-label={`Sign out ${d.name}`} onClick={() => setRemoving(d)}>
                        <Trash2 />
                      </button>
                    )}
                  </li>
                ))}
            </ul>
            {devices && !devices.some((d) => d.person === person.name) && <p className="hint">No phone signed in yet.</p>}
          </Section>
        ))}
        {error && !devices && <p className="hint">The list of phones needs a connection to the library at home.</p>}
        {PREVIEW ? (
          <p className="hint">In this preview everybody has their own copy. The others don’t see what you change, lend or wish for. Once the app runs at home you can add phones here, and invite the others in the house.</p>
        ) : (
          owner && (
            <button type="button" className="button" onClick={() => setInviting(true)}>
              <UserPlus aria-hidden /> Invite somebody
            </button>
          )
        )}
      </div>
      {naming && (
        <Sheet title="What is your name?" onClose={() => setNaming(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (callMe(String(new FormData(e.currentTarget).get('name') ?? ''))) setNaming(false);
            }}
          >
            <p>Your librarians use it too.</p>
            <input name="name" data-first defaultValue={me?.name} aria-label="Your name" autoComplete="given-name" autoCapitalize="words" enterKeyHint="done" maxLength={60} />
            <button type="submit" className="button">
              Save
            </button>
          </form>
        </Sheet>
      )}
      {inviting && (
        <Sheet title="Invite somebody" onClose={() => setInviting(false)}>
          <form className="stack" onSubmit={invite}>
            <p>They get their own reading list and ratings, and share the shelves with you.</p>
            <label className="field">
              <span>Name</span>
              <input name="name" autoFocus autoComplete="off" maxLength={60} />
            </label>
            <button type="submit" className="button">
              Make a link
            </button>
          </form>
        </Sheet>
      )}
      {link && (
        <Sheet
          title={`A phone for ${link.name}`}
          onClose={() => {
            setLink(undefined);
            reload();
          }}
        >
          <div className="stack">
            <p>Scan this with the new phone's camera, or send the link. It works once, for 24 hours, and the phone has to be on your Tailscale network.</p>
            <img className="qr" alt="QR code with the sign-in link" src={`data:image/svg+xml;utf8,${encodeURIComponent(link.qr)}`} />
            <CopyLine label="Link" text={link.url} />
            {'share' in navigator && (
              <button type="button" className="button" onClick={() => void navigator.share({ title: library.data.library.name, url: link.url }).catch(() => undefined)}>
                <Share2 aria-hidden /> Send the link
              </button>
            )}
          </div>
        </Sheet>
      )}
      {removing && (
        <Sheet title={`Sign out ${removing.name}?`} onClose={() => setRemoving(undefined)}>
          <div className="stack">
            <p>{removing.kind === 'api' ? 'The app using this key can no longer look things up.' : 'It needs a new link to come back. Nothing in the library changes.'}</p>
            <button
              type="button"
              className="button button--bad"
              onClick={() => {
                api.removeDevice(removing.id).then(reload, fail);
                setRemoving(undefined);
              }}
            >
              Sign it out
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}

