import { BookOpenText, Box, Ellipsis, ScanLine, View } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Empty, Link } from './components/Bits';
import { Guard } from './components/Guard';
import { leaveToasts, toast, Toasts } from './components/Toasts';
import type { Library } from './data/library';
import { onRefusal, sync, useStore } from './data/store';
import { comeBack, stay } from './demo/return';
import { forgetPhotos, resume } from './lib/sending';
import { address, useRoute, type Route } from './lib/router';
import { lookedAt, subjectOn } from './lib/subject';
import { useAnswerWaits } from './lib/talk';
import { askHome } from './lib/voice';
import { BookScreen } from './screens/BookScreen';
import { AllSeriesScreen, AuthorScreen, BooksScreen, ItemScreen, LentScreen, Lost, SeriesScreen, ShelfScreen, UnitScreen } from './screens/BrowseScreens';
import { HomeScreen } from './screens/HomeScreen';
import { JoinScreen, WelcomeScreen } from './screens/JoinScreen';

const ExploreScreen = lazy(() => import('./screens/ExploreScreen'));
const AskScreen = lazy(() => import('./screens/AskScreen'));
const LensScreen = lazy(() => import('./screens/LensScreen'));
const LibrariansScreen = lazy(() => import('./screens/LibrariansScreen'));
const ScanScreen = lazy(() => import('./screens/ScanScreen'));
const ScanSessionScreen = lazy(() => import('./screens/ScanSessionScreen'));
const ReviewScreen = lazy(() => import('./screens/ReviewScreen'));
const NewPlaceScreen = lazy(() => import('./screens/NewPlaceScreen'));
const MoreScreens = lazy(() => import('./screens/MoreScreens'));

const PREVIEW = import.meta.env.MODE === 'demo';
if (PREVIEW) comeBack();

export function App() {
  const route = useRoute();
  const { phase, library, online } = useStore();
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
  }, [phase]);
  // The words of the preview while it fetches the library stand in index.html, to be there before this script.
  useEffect(() => (phase === 'starting' ? undefined : document.getElementById('opening')?.remove()), [phase]);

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
        <Suspense fallback={<main className="fetching" aria-busy />}>
          <Screen route={route} library={library} />
        </Suspense>
      </Guard>
      {!FULL_SCREEN.has(route.name) && <Nav here={route.name} questions={library.questions.length} />}
      <Toasts />
    </div>
  );
}

const FULL_SCREEN = new Set(['scan-session', 'review', 'new-place', 'ask']);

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
      return <ShelfScreen library={library} id={params.id} />;
    case 'item':
      return <ItemScreen library={library} id={params.id} />;
    case 'lent':
      return <LentScreen library={library} />;
    case 'explore':
      return <ExploreScreen library={library} item={query.get('item') ?? undefined} unit={query.get('unit') ?? undefined} />;
    case 'lens':
      return <LensScreen key={route.query.toString()} library={library} ask={query.get('ask') ?? undefined} talking={query.has('talk')} wanted={query.get('find') ?? undefined} asked={query.get('copy') ?? undefined} />;
    case 'ask':
      return <AskScreen library={library} ask={query.get('q') ?? undefined} about={query.get('about') ?? undefined} />;
    case 'librarians':
      return <LibrariansScreen about={query.get('about') ?? undefined} />;
    case 'scan':
      return <ScanScreen library={library} at={query.get('shelf') ?? undefined} />;
    case 'scan-session':
      return <ScanSessionScreen library={library} id={params.id} shelf={query.get('shelf') ?? undefined} />;
    case 'review':
      return <ReviewScreen key={query.toString()} library={library} start={query.get('item') ?? undefined} only={query.get('only')?.split(',')} />;
    case 'new-place':
      return <NewPlaceScreen library={library} wanted={query.get('step')} />;
    case 'more':
    case 'wishes':
    case 'people':
      return <MoreScreens library={library} which={name} add={query.get('add') ?? undefined} />;
    default:
      return <Lost />;
  }
}

const TABS = [
  { to: '/', label: 'Library', icon: BookOpenText, names: ['home', 'books', 'all-series'] },
  { to: '/explore', label: 'Explore', icon: Box, names: ['explore'] },
  { to: '/lens', label: '', icon: View, names: ['lens'] },
  { to: '/scan', label: 'Scan', icon: ScanLine, names: ['scan'] },
  { to: '/more', label: 'More', icon: Ellipsis, names: ['more', 'wishes', 'people', 'lent', 'librarians'] },
];
/** These open from everywhere, and belong to where you came from. */
const ANYWHERE = ['book', 'series', 'author', 'unit', 'shelf', 'item'];

function Nav({ here, questions }: { here: string; questions: number }) {
  const waits: Record<string, boolean> = { '/': useAnswerWaits('talk'), '/explore': useAnswerWaits('room') };
  const [tab, setTab] = useState<string | undefined>('/');
  const now = ANYWHERE.includes(here) ? tab : TABS.find((t) => t.names.includes(here))?.to;
  if (now !== tab) setTab(now);
  return (
    <nav className="nav" aria-label="Main">
      {TABS.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          aria-current={to === now ? 'page' : undefined}
          aria-label={label || 'Lens: show me a book'}
          className={label ? undefined : 'nav__lens'}
        >
          {label ? <Icon aria-hidden /> : <span><Icon aria-hidden /></span>}
          {label}
          {waits[to] && to !== now && <i className="nav__badge nav__badge--news" aria-label="An answer is waiting" />}
          {label === 'Scan' && questions > 0 && <i className="nav__badge">{questions}</i>}
        </Link>
      ))}
    </nav>
  );
}
