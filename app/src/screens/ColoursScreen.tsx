/** All books by the colour of their spine: a rainbow on boards, with a row of colours to jump along. */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { picture } from '../api';
import { Empty, Link, pageOf, statusLine, TopBar } from '../components/Bits';
import { clothFor, inkOn } from '../components/Cover';
import type { Library } from '../data/library';
import type { Item } from '../data/types';
import { boards, FAMILIES, rainbow, type Family } from '../lib/colours';
import { sizeOf } from '../lib/geometry';
import { tick, useSideways, useSize } from '../lib/hooks';
import { cameBack, reducedMotion } from '../lib/router';
import { plural } from '../lib/text';
import '../styles/colours.css';

const SCALE = 0.66; // px per millimetre
const TALL = 150; // px; a book that would be taller is drawn smaller
const THIN = 7; // px; thinner can't be seen, let alone tapped
const GAP = 1;
const LOOSE = 1.14; // how much wider books may be drawn to fill their board

interface Standing {
  item: Item;
  w: number;
  h: number;
}

const standing = (item: Item): Standing => {
  const [thick, tall] = sizeOf(item);
  const scale = Math.min(SCALE, TALL / tall);
  return { item, w: Math.max(THIN, Math.round(thick * scale)), h: Math.round(tall * scale) };
};

/** Books fill their board from side to side, unless that would make them look fat. */
function filled(row: Standing[], room: number): Standing[] {
  const free = room - GAP * (row.length - 1);
  const more = free / row.reduce((sum, b) => sum + b.w, 0);
  if (more > LOOSE) return row;
  return row.map((b) => ({ ...b, w: b.w * more }));
}

/** Which boards were drawn when somebody left: those are there at once when they come back. */
const drawn = new Set<string>();

const Board = memo(function Board({ library, row, id }: { library: Library; row: Standing[]; id: string }) {
  const box = useRef<HTMLLIElement>(null);
  const [near, setNear] = useState(() => cameBack() && drawn.has(id));
  useEffect(() => {
    const sight = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        setNear(isIntersecting);
        if (isIntersecting) drawn.add(id);
        else drawn.delete(id);
      },
      { rootMargin: '900px 0px' },
    );
    sight.observe(box.current!);
    return () => sight.disconnect();
  }, [id]);
  return (
    <li className="rainbow__board" ref={box}>
      {near && row.map(({ item, w, h }) => <OnBoard key={item.id} library={library} item={item} w={w} h={h} />)}
    </li>
  );
});

/** The small picture of the spine is sharp enough here. `Spine` would fetch the full one of every book that goes by. */
function OnBoard({ library, item, w, h }: { library: Library; item: Item; w: number; h: number }) {
  const copy = library.copies.get(item.copy ?? '');
  const away = copy && statusLine(copy);
  const title = library.titleOf(item);
  const image = item.art?.spine ?? item.image;
  const lay = Boolean(item.flat && !item.art);
  const cloth = item.colour ?? clothFor(title);
  return (
    <Link to={pageOf(library, item)} className={`rainbow__book${away ? ' is-out' : ''}`} aria-label={away ? `${title}. ${away}` : title} style={{ width: w }}>
      <span className={`spine${image ? '' : ' spine--set'}`} data-held={`spine-${item.id}`} style={{ width: w, height: h, background: cloth, color: inkOn(cloth), fontSize: Math.min(13, w * 0.5) }}>
        {image ? (
          <img src={picture(image, h)} alt="" width={lay ? h : w} height={lay ? w : h} decoding="async" draggable={false} style={lay ? { transform: 'translate(-50%, -50%) rotate(90deg)' } : undefined} />
        ) : (
          <b>{title}</b>
        )}
      </span>
    </Link>
  );
}

export default function ColoursScreen({ library }: { library: Library; genre?: string }) {
  useState(() => cameBack() || drawn.clear());
  const [box, { width }] = useSize<HTMLDivElement>();
  const strip = useRef<HTMLDivElement>(null);
  const keepAside = useSideways('colours', strip);
  const families = useMemo(() => rainbow([...library.items.values()].filter((i) => i.kind === 'book')), [library]);
  const shown = useMemo(
    () =>
      !width
        ? []
        : families.map(({ family, items }) => {
            const all = items.map(standing);
            const rows = boards(all.map((b) => b.w), width, GAP).map(([from, to]) => filled(all.slice(from, to), width));
            return { family, count: items.length, rows };
          }),
    [families, width],
  );
  const [now, setNow] = useState<Family | undefined>(families[0]?.family);

  // Which colour is under the strip.
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const under = strip.current!.getBoundingClientRect().bottom + 90;
      const heads = [...document.querySelectorAll<HTMLElement>('[data-family]')];
      const at = heads.findLast((el) => el.getBoundingClientRect().top <= under) ?? heads[0];
      if (at) setNow(at.dataset.family as Family);
    };
    const soon = () => void (frame ||= requestAnimationFrame(look));
    if (!shown.length || !strip.current) return;
    soon();
    addEventListener('scroll', soon, { passive: true });
    return () => {
      removeEventListener('scroll', soon);
      cancelAnimationFrame(frame);
    };
  }, [shown]);

  // Its swatch stays in sight.
  useLayoutEffect(() => {
    const [row, dot] = [strip.current, strip.current?.querySelector<HTMLElement>('[aria-current]')];
    if (row && dot) row.scrollTo({ left: dot.offsetLeft - (row.clientWidth - dot.offsetWidth) / 2, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [now]);

  const jump = (family: Family) => {
    const head = document.querySelector(`[data-family="${family}"]`);
    if (!head) return;
    tick();
    const to = window.scrollY + head.getBoundingClientRect().top - strip.current!.getBoundingClientRect().bottom - 50; // clear of what hangs under the strip
    if (reducedMotion()) {
      window.scrollTo(0, to);
      return;
    }
    // Nobody wants to wait while hundreds of books fly by: only the last bit is a ride.
    const way = to - window.scrollY;
    if (Math.abs(way) > 700) window.scrollTo(0, to - Math.sign(way) * 500);
    window.scrollTo({ top: to, behavior: 'smooth' });
  };

  return (
    <main>
      <TopBar title="By colour" />
      {families.length > 1 && (
        <div className="orders swatches">
          <div className="swatches__row" ref={strip} onScroll={keepAside} role="group" aria-label="Colours">
            {families.map(({ family, items }) => {
              const { name, show } = FAMILIES.find((f) => f.id === family)!;
              return (
                <button key={family} type="button" aria-label={`${name}, ${plural(items.length, 'book')}`} aria-current={now === family || undefined} onClick={() => jump(family)}>
                  <i style={{ background: show }} />
                  <span>{name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="rainbow">
        <div ref={box}>
          {shown.map(({ family, count, rows }) => (
            <section key={family} data-family={family} aria-label={FAMILIES.find((f) => f.id === family)!.name}>
              <h2>
                {FAMILIES.find((f) => f.id === family)!.name} <small>{plural(count, 'book')}</small>
              </h2>
              <ul style={{ '--tall': `${TALL}px` } as CSSProperties}>
                {rows.map((row, n) => (
                  <Board key={n} id={`${family}-${n}`} library={library} row={row} />
                ))}
              </ul>
            </section>
          ))}
        </div>
        {!families.length && (
          <Empty title="No colours yet">
            <p>Scan a shelf first. Then your books stand here by the colour of their spine.</p>
          </Empty>
        )}
      </div>
    </main>
  );
}
