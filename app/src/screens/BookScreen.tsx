import { ArrowLeft, BookOpen, Check, ChevronRight, Home, Info, Library, Maximize2, ScanSearch, ZoomIn, ZoomOut } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { EmptyState } from '../components/Bits';
import { CoverArt } from '../components/CoverArt';
import { Inspector } from '../components/Overlays';
import { PhotoHighlight } from '../components/PhotoHighlight';
import { useLibrary } from '../data/store';
import type { Book, Series } from '../data/types';
import { positionLabel, resolveLocation } from '../lib/location';
import { back, navigate } from '../lib/router';

const LANG: Record<Book['language'], string> = { en: 'English', af: 'Afrikaans' };

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function BookScreen({ id }: { id: string }) {
  const { booksById, layout, seriesById, books } = useLibrary();
  const book = booksById.get(id);
  const [zoomed, setZoomed] = useState(false);
  const [inspect, setInspect] = useState(false);

  if (!book) {
    return (
      <div className="page">
        <div className="topbar">
          <button className="icon-btn" onClick={() => back('/')} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
        </div>
        <EmptyState icon={<BookOpen size={24} />} title="Book not found">
          It may have been removed from the library.
        </EmptyState>
      </div>
    );
  }

  const p = book.placement;
  const loc = resolveLocation(layout, p);
  const position = positionLabel(p);
  const series = book.series ? seriesById.get(book.series.id) : undefined;
  const facts = [book.year, book.publisher, book.format].filter(Boolean).join(' · ');

  return (
    <>
      <div className="detail-hero" style={{ '--hero-glow': book.cover.bg } as CSSProperties}>
        <div className="topbar">
          <button className="icon-btn" onClick={() => back('/')} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
        </div>
        <div className="detail-hero__body">
          <CoverArt
            title={book.title}
            authors={book.authors}
            cover={book.cover}
            size="lg"
            style={{ viewTransitionName: `cover-${book.id}` }}
          />
          <div className="detail-hero__text">
            <h1 className="detail-title">{book.title}</h1>
            {book.subtitle && <p className="detail-subtitle">{book.subtitle}</p>}
            <p className="detail-author">{book.authors.join(' & ') || 'Unknown author'}</p>
            <p className="detail-facts">
              {facts}
              {facts && ' · '}
              {LANG[book.language]}
            </p>
            {book.series && (
              <span className="series-pill">
                <Library size={14} aria-hidden="true" />
                {book.series.name}
                {book.series.number ? ` · Book ${book.series.number}` : ''}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="page" style={{ paddingTop: 4 }}>
        {loc.photo && (
          <section className="card" aria-labelledby="where-title">
            <div className="card__head">
              <span className="card__head-icon">
                <ScanSearch size={18} />
              </span>
              <h2 className="section-title" id="where-title">
                Where it is
              </h2>
              <span className="card__note">Seen {fmtDate(loc.photo.capturedAt)}</span>
            </div>
            <ol className="crumbs" aria-label="Location">
              <li>
                <Home size={14} aria-hidden="true" />
                {loc.room?.name}
              </li>
              <li>
                <ChevronRight size={14} aria-hidden="true" />
                {loc.bookcase?.name}
              </li>
              <li>
                <ChevronRight size={14} aria-hidden="true" />
                Compartment {p.compartmentId}
              </li>
              <li>
                <ChevronRight size={14} aria-hidden="true" />
                {position}
              </li>
            </ol>
            <PhotoHighlight
              photo={loc.photo}
              box={p.box}
              angle={p.angle}
              zoomed={zoomed}
              onZoomedChange={setZoomed}
              ratio={0.8}
              priority
              alt={`${book.title}, highlighted in a photo of compartment ${p.compartmentId}`}
              badge={
                <>
                  {p.compartmentId} · {p.arrangement === 'stack' ? `${p.index} of ${p.of ?? '?'} in the stack` : `${p.index}${p.of ? ` of ${p.of}` : ''} standing`}
                </>
              }
            />
            {p.landmark && <p className="landmark">Look {p.landmark}.</p>}
            <div className="where-actions">
              <button className="btn btn--ghost" onClick={() => setZoomed((z) => !z)} aria-pressed={zoomed}>
                {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
                {zoomed ? 'Whole shelf' : 'Zoom to book'}
              </button>
              <button className="btn btn--ghost" onClick={() => setInspect(true)}>
                <Maximize2 size={17} />
                Full screen
              </button>
            </div>
          </section>
        )}

        {loc.overviewPhoto && loc.compartment && (
          <section className="card" aria-labelledby="room-title">
            <div className="card__head">
              <span className="card__head-icon">
                <Home size={18} />
              </span>
              <h2 className="section-title" id="room-title">
                In the {loc.room?.name.toLowerCase()}
              </h2>
              <span className="card__note">{loc.bookcase?.name}</span>
            </div>
            <PhotoHighlight
              photo={loc.overviewPhoto}
              box={loc.compartment.overviewBox}
              zoomed={false}
              ratio={0.62}
              dim={0.55}
              alt={`${loc.bookcase?.name} with compartment ${p.compartmentId} highlighted`}
              badge={<>Compartment {p.compartmentId}</>}
            />
            <p className="landmark">{loc.bookcase?.description}. The 3D walk-through comes later; for now, the photo.</p>
          </section>
        )}

        <section className="prose prose--serif">
          <h2 className="section-title">About the book</h2>
          {book.synopsis ? (
            <p>{book.synopsis}</p>
          ) : (
            <div className="placeholder-note">
              <Info size={17} />
              <span>No synopsis in the open sources yet. The agent will draft one for you to approve — common for older Afrikaans titles.</span>
            </div>
          )}
        </section>

        {book.authorNote && (
          <section className="prose">
            <h2 className="section-title">About the author</h2>
            <p>{book.authorNote}</p>
          </section>
        )}

        {series && <SeriesSection series={series} current={book} books={books} />}

        <footer className="provenance">
          Catalogued from a shelf scan on {fmtDate(book.addedAt)}
          {book.source === 'review' ? ', confirmed by you in Review' : ''}. Prototype data: details will come from Open Library and
          Wikidata.
        </footer>
      </div>

      {inspect && loc.photo && (
        <Inspector
          photo={loc.photo}
          box={p.box}
          angle={p.angle}
          title={book.title}
          subtitle={`${loc.bookcase?.name} › ${p.compartmentId} › ${position}`}
          onClose={() => setInspect(false)}
        />
      )}
    </>
  );
}

function SeriesSection({ series, current, books }: { series: Series; current: Book; books: Book[] }) {
  const owned = books.filter((b) => b.series?.id === series.id);
  const ownedByTitle = new Map(owned.map((b) => [b.title.toLowerCase(), b]));
  const volumes = series.volumes.length
    ? series.volumes
    : owned.map((b, i) => ({ number: b.series?.number ?? i + 1, title: b.title, year: b.year }));
  const missing = series.volumes.filter((v) => !ownedByTitle.has(v.title.toLowerCase())).length;
  const total = series.totalVolumes ?? series.volumes.length;

  return (
    <section className="prose">
      <div className="section-head" style={{ margin: 0 }}>
        <h2 className="section-title">In this series</h2>
        <span className="section-note">
          {series.volumes.length
            ? missing === 0
              ? 'You have them all'
              : `You have ${series.volumes.length - missing} of ${series.volumes.length}`
            : total
              ? `${owned.length} of ${total} on the shelves`
              : `${owned.length} on the shelves`}
        </span>
      </div>
      <ul className="series-list">
        {volumes.map((v) => {
          const have = ownedByTitle.get(v.title.toLowerCase());
          const isCurrent = have?.id === current.id;
          return (
            <li key={`${v.number}-${v.title}`} className={have ? 'is-owned' : undefined}>
              <span className="series-list__num">{series.volumes.length || current.series?.number ? v.number : '·'}</span>
              <span className="series-list__title">
                {v.title}
                {v.year && <small>{v.year}</small>}
              </span>
              {have ? (
                isCurrent ? (
                  <span className="status-owned">
                    <Check size={15} /> This one
                  </span>
                ) : (
                  <button
                    className="loc-chip"
                    onClick={() => navigate(`/book/${have.id}`)}
                    aria-label={`Open ${have.title}, in ${have.placement.compartmentId}`}
                  >
                    {have.placement.compartmentId}
                  </button>
                )
              ) : (
                <span className="status-missing">Missing</span>
              )}
            </li>
          );
        })}
      </ul>
      {!series.volumes.length && total ? (
        <div className="placeholder-note">
          <Info size={17} />
          <span>Full volume list ({total} books) will come from Open Library.</span>
        </div>
      ) : null}
    </section>
  );
}
