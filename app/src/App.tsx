import { BookOpenText, Box, Ellipsis, ScanLine, View } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Empty, Link } from './components/Bits';
import { Guard } from './components/Guard';
import { toast, Toasts } from './components/Toasts';
import type { Library } from './data/library';
import { onRefusal, sync, useStore } from './data/store';
import { useRoute, type Route } from './lib/router';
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

export function App() {
  const route = useRoute();
  const { phase, library } = useStore();
  useEffect(() => onRefusal((message) => toast(message, { bad: true })), []);

  if (route.name === 'join') return <JoinScreen link={route.hash} />;
  if (phase === 'starting') return PREVIEW ? <Opening /> : <div className="app" />;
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
        <Suspense fallback={null}>
          <Screen route={route} library={library} />
        </Suspense>
      </Guard>
      {!FULL_SCREEN.has(route.name) && <Nav here={route.name} questions={library.questions.length} />}
      <Toasts />
    </div>
  );
}

const PREVIEW = import.meta.env.MODE === 'demo';

/** The preview brings the whole library along, which takes a while on a slow line. */
function Opening() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="wall waiting">
      <div>
        <h1>Shelf</h1>
        <p role="status">{slow ? 'Still fetching the library. The connection is slow, but it carries on by itself.' : 'Fetching the library…'}</p>
        <progress className="is-busy" aria-label="Loading" />
      </div>
    </main>
  );
}

const FULL_SCREEN = new Set(['scan-session', 'review', 'new-place', 'ask']);

function Screen({ route, library }: { route: Route; library: Library }): ReactNode {
  const { name, params, query } = route;
  switch (name) {
    case 'home':
      return <HomeScreen library={library} route={route} />;
    case 'books':
      return <BooksScreen library={library} sort={query.get('sort')} />;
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
      return <LensScreen key={route.query.toString()} library={library} ask={query.get('ask') ?? undefined} talking={query.has('talk')} />;
    case 'ask':
      return <AskScreen library={library} ask={query.get('q') ?? undefined} about={query.get('book') ?? undefined} />;
    case 'librarians':
      return <LibrariansScreen />;
    case 'scan':
      return <ScanScreen library={library} />;
    case 'scan-session':
      return <ScanSessionScreen library={library} id={params.id} shelf={query.get('shelf') ?? undefined} />;
    case 'review':
      return <ReviewScreen library={library} start={query.get('item') ?? undefined} />;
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
  { to: '/', label: 'Library', icon: BookOpenText, names: ['home', 'books', 'book', 'all-series', 'series', 'author', 'unit', 'shelf', 'item'] },
  { to: '/explore', label: 'Explore', icon: Box, names: ['explore'] },
  { to: '/lens', label: '', icon: View, names: ['lens'] },
  { to: '/scan', label: 'Scan', icon: ScanLine, names: ['scan'] },
  { to: '/more', label: 'More', icon: Ellipsis, names: ['more', 'wishes', 'people', 'lent', 'librarians'] },
];

function Nav({ here, questions }: { here: string; questions: number }) {
  return (
    <nav className="nav" aria-label="Main">
      {TABS.map(({ to, label, icon: Icon, names }) => (
        <Link
          key={to}
          to={to}
          aria-current={names.includes(here) ? 'page' : undefined}
          aria-label={label || 'Lens: show me a book'}
          className={label ? undefined : 'nav__lens'}
        >
          {label ? <Icon aria-hidden /> : <span><Icon aria-hidden /></span>}
          {label}
          {label === 'Scan' && questions > 0 && <i className="nav__badge">{questions}</i>}
        </Link>
      ))}
    </nav>
  );
}
