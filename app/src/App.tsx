import { Box, Camera, House, LibraryBig } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Empty, Link } from './components/Bits';
import { Company } from './components/Company';
import { Host } from './components/Faces';
import { Guard } from './components/Guard';
import { RoomAhead } from './components/Hero';
import { SlipInHand } from './components/Slips';
import { HowFar } from './components/ReadWhen';
import { leaveToasts, toast, Toasts } from './components/Toasts';
import type { Library } from './data/library';
import { onRefusal, sync, useStore } from './data/store';
import { comeBack, stay } from './demo/return';
import { forgetPhotos, resume } from './lib/sending';
import { useHold } from './lib/hooks';
import { keep } from './lib/keep';
import { useLookWaits } from './lib/looking';
import { loadLooks } from './lib/looks';
import { ahead, isSlow, loadExplore, loadFind, loadLens, loadScan, loadTyped, loadVoices, rest } from './lib/parts';
import { useRoom } from './lib/persona';
import { loadPopUp } from './lib/popup';
import { address, cameBack, depth, useRoute, type Route } from './lib/router';
import { whenQuiet } from './lib/sharp';
import { lookedAt, subjectOn } from './lib/subject';
import { useAnswerWaits } from './lib/talk';
import { started } from './lib/watch';
import { askHome } from './lib/voice';
import { BookScreen } from './screens/BookScreen';
import { AllSeriesScreen, AuthorScreen, BookcasesScreen, BooksScreen, ItemScreen, LentScreen, Lost, SeriesScreen, ShelfScreen, UnitScreen } from './screens/BrowseScreens';
import { HomeScreen } from './screens/HomeScreen';
import { JoinScreen, WelcomeScreen } from './screens/JoinScreen';

const ExploreScreen = lazy(loadExplore);
const AskScreen = lazy(rest.AskScreen);
const ChatsScreen = lazy(rest.ChatsScreen);
const LensScreen = lazy(loadLens);
const FindScreen = lazy(loadFind);
const TypedScreen = lazy(loadTyped);
const FindBookScreen = lazy(rest.FindBookScreen);
const PopUpsScreen = lazy(rest.PopUpsScreen);
const GenresScreen = lazy(rest.GenresScreen);
const SurpriseScreen = lazy(rest.SurpriseScreen);
const BlindDateScreen = lazy(rest.BlindDateScreen);
const ColoursScreen = lazy(rest.ColoursScreen);
const YearsScreen = lazy(rest.YearsScreen);
const LibrariansScreen = lazy(rest.LibrariansScreen);
const HistoryScreen = lazy(rest.HistoryScreen);
const YouScreen = lazy(rest.YouScreen);
const ScanScreen = lazy(rest.ScanScreen);
const ScanSessionScreen = lazy(loadScan);
const ReviewScreen = lazy(rest.ReviewScreen);
const UnnamedScreen = lazy(rest.UnnamedScreen);
const NextScreen = lazy(rest.NextScreen);
const TasteScreen = lazy(rest.TasteScreen);
const NewPlaceScreen = lazy(rest.NewPlaceScreen);
const MoreScreens = lazy(rest.MoreScreens);
const ProblemsScreen = lazy(rest.ProblemsScreen);
const PopUpScreen = lazy(loadPopUp);

// In a shop there is often no signal, so these are here before anybody asks for them.
addEventListener('load', () => (ahead(loadLens), ahead(loadTyped)));

const PREVIEW = import.meta.env.MODE === 'demo';
if (PREVIEW) comeBack();

export function App() {
  const route = useRoute();
  const { phase, library, online } = useStore();
  const tab = tabOf(route.name);
  useEffect(() => onRefusal((message) => toast(message, { bad: true })), []);
  useEffect(() => (PREVIEW ? stay() : undefined), [route]);
  useEffect(() => lookedAt(subjectOn(route)), [route]);
  useEffect(() => leaveToasts(address()), [route.name, route.params.id]);
  useEffect(() => {
    if (!PREVIEW && phase === 'ready' && online) void askHome();
  }, [phase, online]);
  useEffect(() => {
    if (phase === 'ready') void resume();
    if (phase === 'signed-out') forgetPhotos();
    if (phase !== 'ready') return;
    // What is on the screen goes first. The other screens are small, and by the time somebody taps one the signal may be gone.
    const next = setTimeout(() => [loadScan, ...Object.values(rest), ...(loadVoices ? [loadVoices] : [])].forEach(ahead), 1500);
    // Also for the librarian, who may be asked about one of them.
    const later = setTimeout(() => void loadLooks(), 4000);
    // The 3D is large, so it waits until nothing else is on its way.
    if (PREVIEW) void whenQuiet().then(() => isSlow() || ahead(loadExplore));
    return () => (clearTimeout(next), clearTimeout(later));
  }, [phase]);
  // The words of the preview while it fetches the library stand in index.html, to be there before this script.
  useEffect(() => (phase === 'starting' ? undefined : (started(), document.getElementById('opening')?.remove())), [phase]);

  if (route.name === 'join') return <JoinScreen link={route.hash} />;
  if (phase === 'starting') return <div className="app" />;
  if (phase === 'signed-out') return <WelcomeScreen />;
  if (!library) {
    return (
      <div className="app">
        <Empty title="The library isn't answering">
          <p>{PREVIEW ? "This page hasn't loaded completely. Check your connection and try again." : 'Check that this phone is on Tailscale and that the server at home is running.'}</p>
          <p className="buttons">
            {/* A part of a page that failed to load once is only asked for again by a new page. */}
            <button type="button" className="button" onClick={() => (PREVIEW ? location.reload() : void sync())}>
              Try again
            </button>
          </p>
        </Empty>
      </div>
    );
  }
  return (
    <div className="app">
      <Guard key={route.name + (route.params.id ?? '')}>
        <Suspense fallback={route.name === 'explore' ? <RoomAhead library={library} query={route.query} /> : <main className="fetching" aria-busy />}>
          <Screen route={route} library={library} />
        </Suspense>
      </Guard>
      {!FULL_SCREEN.has(route.name) && <Nav now={tab} questions={library.questions.length} />}
      <SlipInHand library={library} />
      <HowFar library={library} />
      <Toasts />
    </div>
  );
}

const FULL_SCREEN = new Set(['scan-session', 'review', 'new-place', 'taste', 'popup']);

function Screen({ route, library }: { route: Route; library: Library }): ReactNode {
  const { name, params, query } = route;
  switch (name) {
    case 'home':
      return <HomeScreen library={library} route={route} />;
    case 'books':
      return <BooksScreen library={library} sort={query.get('sort')} show={query.get('show')} />;
    case 'book':
      return <BookScreen library={library} id={params.id} copyId={query.get('copy') ?? undefined} />;
    case 'all-series':
      return <AllSeriesScreen library={library} />;
    case 'series':
      return <SeriesScreen library={library} id={params.id} />;
    case 'author':
      return <AuthorScreen library={library} id={params.id} />;
    case 'unit':
      return <UnitScreen library={library} id={params.id} />;
    case 'shelf':
      return <ShelfScreen library={library} id={params.id} at={query.get('at') ?? undefined} />;
    case 'item':
      return <ItemScreen library={library} id={params.id} />;
    case 'lent':
      return <LentScreen library={library} />;
    case 'explore':
      return <ExploreScreen library={library} item={query.get('item') ?? undefined} unit={query.get('unit') ?? undefined} />;
    case 'lens':
      return query.get('find') ? <FindScreen key={route.query.toString()} library={library} wanted={query.get('find')!} asked={query.get('copy') ?? undefined} /> : <LensScreen key={route.query.toString()} library={library} />;
    case 'find':
      return <FindBookScreen library={library} />;
    case 'popups':
      return <PopUpsScreen library={library} />;
    case 'genres':
      return <GenresScreen library={library} />;
    case 'genre':
      return <GenresScreen key={params.id} library={library} genre={params.id} />;
    case 'surprise':
      return <SurpriseScreen library={library} />;
    case 'blind':
      return <BlindDateScreen library={library} />;
    case 'colours':
      return <ColoursScreen library={library} />;
    case 'years':
      return <YearsScreen library={library} />;
    case 'bookcases':
      return <BookcasesScreen library={library} />;
    case 'typed':
      return <TypedScreen library={library} route={route} />;
    case 'ask':
      return <AskScreen library={library} ask={query.get('q') ?? undefined} about={query.get('about') ?? undefined} />;
    case 'librarians':
      return <LibrariansScreen about={query.get('about') ?? undefined} />;
    case 'scan':
      return <ScanScreen library={library} />;
    case 'scan-session':
      return <ScanSessionScreen library={library} id={params.id} shelf={query.get('shelf') ?? undefined} near={query.get('near') ?? undefined} />;
    case 'review':
      return <ReviewScreen key={query.toString()} library={library} start={query.get('item') ?? undefined} only={query.get('only')?.split(',')} naming={query.has('all') || query.has('shelf')} shelf={query.get('shelf') ?? undefined} />;
    case 'unnamed':
      return <UnnamedScreen library={library} />;
    case 'popup':
      return <PopUpScreen key={params.id} library={library} id={params.id} />;
    case 'taste':
      return <TasteScreen library={library} step={query.get('step')} />;
    case 'next':
      return <NextScreen library={library} />;
    case 'new-place':
      return <NewPlaceScreen library={library} wanted={query.get('step')} />;
    case 'chats':
      return <ChatsScreen library={library} />;
    case 'history':
      return <HistoryScreen library={library} />;
    case 'you':
      return <YouScreen library={library} />;
    case 'more':
    case 'wishes':
    case 'people':
      return <MoreScreens library={library} which={name} add={query.get('add') ?? undefined} />;
    case 'problems':
      return <ProblemsScreen />;
    default:
      return <Lost />;
  }
}

/** What isn't in here (a book, a shelf, a writer) opens from everywhere, and belongs to where you came from. */
const TABS = [
  { to: '/', label: 'Home', icon: House, names: ['home', 'next', 'surprise', 'blind', 'colours', 'years', 'more', 'people', 'problems'] },
  { to: '/books', label: 'Books', icon: LibraryBig, names: ['books', 'genres', 'genre', 'all-series', 'popups', 'wishes', 'lent', 'bookcases', 'unnamed'] },
  { to: '/ask', label: 'Librarian', names: ['ask', 'chats', 'librarians', 'you'] },
  { to: '/lens', label: 'Camera', icon: Camera, names: ['find', 'lens', 'typed', 'scan', 'history'] },
  { to: '/explore', label: '3D room', icon: Box, names: ['explore'] },
];
/** Under which tab each screen in the history was opened, and which one is lit now. */
const tabs: string[] = [];
let lit = '/';
function tabOf(name: string): string {
  const own = TABS.find((t) => t.names.includes(name))?.to;
  return (lit = tabs[depth()] = own ?? (cameBack() ? tabs[depth()] : lit) ?? '/');
}

const NAMED: Record<string, string> = { '/ask': 'nav__ask', '/lens': 'nav__lens' };

function Nav({ now, questions }: { now: string; questions: number }) {
  const room = useRoom();
  const many = room.length > 1;
  const waits: Record<string, boolean> = { '/ask': useAnswerWaits('talk'), '/lens': useLookWaits() };
  const [choosing, setChoosing] = useState(false);
  const hold = useHold(() => (keep.set('held', '1'), setChoosing(true)));
  return (
    <>
      <nav className="nav" aria-label="Main">
        {TABS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            tab
            aria-current={to === now ? 'page' : undefined}
            className={NAMED[to]}
            {...(to === '/ask' && { ...hold, 'aria-haspopup': 'dialog' as const })}
          >
            <span>
              {Icon ? <Icon aria-hidden /> : <Host room={room} size={54} />}
            </span>
            {to === '/ask' && many ? 'Book club' : label}
            {waits[to] && to !== now && <i className="nav__badge nav__badge--news" aria-label="An answer is waiting" />}
            {to === '/lens' && questions > 0 && !(waits[to] && to !== now) && <i className="nav__badge">{questions}</i>}
          </Link>
        ))}
      </nav>
      {choosing && <Company onClose={() => setChoosing(false)} />}
    </>
  );
}
