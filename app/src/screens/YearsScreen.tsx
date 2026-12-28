/** The books in the order they were written, from the oldest to now, with a strip of all years to slide along. */
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Empty, Link, TopBar } from '../components/Bits';
import { BookCover } from '../components/Cover';
import type { Book, Library } from '../data/library';
import { tick, useSize } from '../lib/hooks';
import { cameBack } from '../lib/router';
import { plural } from '../lib/text';
import { alongTime, bars, sayYear, yearMarks, type Period } from '../lib/years';
import '../styles/colours.css';

const WIDE = 74; // px, a cover
const LEAST = 10; // px between two covers

const ROWS = 3; // in one part: hundreds of covers at once make a phone stutter

/** Which parts were in sight when somebody left: those are there at once when they come back. */
const inSight = new Set<string>();

/** A few rows of covers. They are drawn when they come near, and otherwise one part after the other. */
const Part = memo(function Part({ id, turn, books, across }: { id: string; /** How many go before it. */ turn: number; books: Book[]; across: number }) {
  const box = useRef<HTMLUListElement>(null);
  const [on, setOn] = useState(() => cameBack() && inSight.has(id));
  useEffect(() => {
    const sight = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        if (isIntersecting) setOn(true);
        inSight[isIntersecting ? 'add' : 'delete'](id);
      },
      { rootMargin: '400px 0px' },
    );
    sight.observe(box.current!);
    const timer = setTimeout(() => setOn(true), 1200 + 90 * turn);
    return () => {
      sight.disconnect();
      clearTimeout(timer);
    };
  }, [id, turn]);
  return (
    <ul ref={box} className="years__covers" style={{ '--rows': Math.ceil(books.length / across), '--across': across } as CSSProperties}>
      {on &&
        books.map((book) => (
          <li key={book.work.id}>
            <Link to={`/book/${book.work.id}`} aria-label={`${book.work.title}, ${sayYear(book.work.year!)}`}>
              <BookCover book={book} width={WIDE} />
              <span>{sayYear(book.work.year!)}</span>
            </Link>
          </li>
        ))}
    </ul>
  );
});

/** Under the bars at the top: how far the page has come. */
const under = () => document.querySelector('.when')?.getBoundingClientRect().bottom ?? 0;
const heads = () => [...document.querySelectorAll<HTMLElement>('[data-period]')];

export default function YearsScreen({ library }: { library: Library; genre?: string }) {
  const { periods, undated } = useMemo(() => alongTime(library.owned), [library]);
  const [now, setNow] = useState(0);
  const [box, { width }] = useSize<HTMLDivElement>();
  const across = Math.max(1, Math.floor((width + LEAST) / (WIDE + LEAST)));
  useState(() => cameBack() || inSight.clear());
  const parts = useMemo(() => {
    let turn = 0;
    return periods.map(({ books }) => Array.from({ length: Math.ceil(books.length / (across * ROWS)) }, (_, n) => ({ turn: turn++, books: books.slice(n * across * ROWS, (n + 1) * across * ROWS) })));
  }, [periods, across]);

  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const line = under() + 80;
      const at = heads().findLastIndex((el) => el.getBoundingClientRect().top <= line);
      setNow(window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2 && window.scrollY > 0 ? periods.length - 1 : Math.max(0, at));
    };
    const soon = () => void (frame ||= requestAnimationFrame(look));
    soon();
    addEventListener('scroll', soon, { passive: true });
    return () => {
      removeEventListener('scroll', soon);
      cancelAnimationFrame(frame);
    };
  }, [periods, across]);

  const show = (n: number) => {
    const head = heads()[n];
    if (!head || n === now) return;
    setNow(n);
    tick(8);
    window.scrollTo(0, n ? window.scrollY + head.getBoundingClientRect().top - under() - 50 : 0);
  };

  return (
    <main>
      <TopBar title="Through time" />
      {periods.length > 2 && <Strip periods={periods} now={now} show={show} />}
      <div className="years">
        {periods.length > 0 && <p className="years__say">The year is when a book first came out.</p>}
        <div ref={box} />
        {width > 0 &&
          periods.map((period, n) => {
            const { name, century, books } = period;
            const begins = century !== periods[n - 1]?.century;
            return (
              <section key={period.from + name} data-period={n} className={begins ? 'begins' : undefined}>
                {begins && name !== century && <h2 className="years__century">{century}</h2>}
                <h3>
                  {name} <small>{plural(books.length, 'book')}</small>
                </h3>
                {parts[n].map((part) => (
                  <Part key={part.turn} id={`${name} ${part.turn}`} {...part} across={across} />
                ))}
              </section>
            );
          })}
        {periods.length > 0 && undated.length > 0 && <p className="years__rest">{undated.length === 1 ? 'I don’t know the year of 1 more book.' : `I don’t know the year of ${undated.length.toLocaleString('en')} more books.`}</p>}
        {!periods.length && (
          <Empty title={library.owned.length ? 'No years yet' : 'No books yet'}>
            <p>{library.owned.length ? 'I don’t know yet when these books came out.' : 'Scan a shelf first. Then your books stand here from old to new.'}</p>
          </Empty>
        )}
      </div>
    </main>
  );
}

/** A bar for every period: how many books it has, and a way to go there. A finger slides along it. */
function Strip({ periods, now, show }: { periods: Period[]; now: number; show: (n: number) => void }) {
  const [box, { width }] = useSize<HTMLDivElement>();
  const down = useRef(false);
  const high = useMemo(() => bars(periods), [periods]);
  const last = periods.length - 1;
  const at = (e: PointerEvent<HTMLElement>) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    show(Math.max(0, Math.min(last, Math.floor(((e.clientX - left) / width) * periods.length))));
  };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowRight: now + 1, ArrowUp: now + 1, ArrowLeft: now - 1, ArrowDown: now - 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    show(Math.max(0, Math.min(last, to)));
  };
  const { name, books } = periods[now] ?? periods[0];
  return (
    <div className="orders when">
      <p aria-hidden>
        <b>{name}</b> <span>{plural(books.length, 'book')}</span>
      </p>
      <div
        ref={box}
        className="when__bars"
        role="slider"
        tabIndex={0}
        aria-label="Go to a time"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={now}
        aria-valuetext={`${name}, ${plural(books.length, 'book')}`}
        onKeyDown={keys}
        onPointerDown={(e) => {
          down.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => down.current && at(e)}
        onPointerUp={() => (down.current = false)}
        onPointerCancel={() => (down.current = false)}
      >
        {periods.map((period, n) => (
          <i key={period.from + period.name} className={n === now ? 'is-now' : undefined} style={{ '--high': high[n] } as CSSProperties} />
        ))}
      </div>
      <div className="when__years" aria-hidden>
        {width > 0 &&
          yearMarks(periods, width / periods.length).map(({ at, year }) => (
            <span key={year} style={{ left: `${(at / periods.length) * 100}%` }}>
              {year}
            </span>
          ))}
      </div>
    </div>
  );
}
