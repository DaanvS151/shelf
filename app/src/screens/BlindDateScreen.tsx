/** "Blind date": one of your own books in brown paper, with only a few clues on its label. */
import { Bookmark, Check } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Empty, TopBar } from '../components/Bits';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { change } from '../data/store';
import { tick, useSize } from '../lib/hooks';
import { note, reducedMotion, useRoute } from '../lib/router';
import { parcels, thicknessOf, wrap, type Bit, type Parcel } from '../lib/surprise';
import { tell } from '../lib/whatnext';
import { FindIt, Found, useFlick, type Spot } from './SurpriseScreen';
import '../styles/surprise.css';

/* ---------------------------------------------------------------------------------- the paper */

/** Chance that is always the same for the same book: its paper has its own creases. */
function dice(text: string) {
  let n = 2166136261;
  for (const letter of text) n = Math.imul(n ^ letter.charCodeAt(0), 16777619);
  return () => {
    n = Math.imul(n ^ (n >>> 15), 0x85ebca6b) + 0x6d2b79f5;
    n ^= n >>> 13;
    return (n >>> 0) / 2 ** 32;
  };
}

let grained: string | undefined;
/** The fibres in wrapping paper, light and dark, to lay over any colour. Drawn once. */
function grain(): string {
  if (grained !== undefined) return grained;
  const SIDE = 300;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const pen = canvas.getContext('2d');
  if (!pen) return (grained = '');
  const roll = dice('paper');
  for (let n = 0; n < 5200; n++) {
    pen.fillStyle = roll() < 0.5 ? `rgb(60 30 5 / ${0.03 + roll() * 0.08})` : `rgb(255 240 210 / ${0.03 + roll() * 0.08})`;
    pen.fillRect(roll() * SIDE, roll() * SIDE, 1 + roll() * 1.6, 1);
  }
  pen.lineWidth = 0.8;
  for (let n = 0; n < 420; n++) {
    const [x, y, turn, long] = [roll() * SIDE, roll() * SIDE, roll() * 6.3, 5 + roll() * 15];
    pen.strokeStyle = roll() < 0.6 ? `rgb(70 38 10 / ${0.08 + roll() * 0.16})` : `rgb(255 238 205 / ${0.1 + roll() * 0.2})`;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.quadraticCurveTo(x + Math.cos(turn) * long * 0.5 + (roll() - 0.5) * 5, y + Math.sin(turn) * long * 0.5 + (roll() - 0.5) * 5, x + Math.cos(turn) * long, y + Math.sin(turn) * long);
    pen.stroke();
  }
  return (grained = `url(${canvas.toDataURL()})`);
}

/** Paper and string, which stay the same in every look: they are things. */
const WRAPS = [
  { paper: '#b98a58', dark: '#8a6238', string: '#efe2c4', twist: '#b59c6c' },
  { paper: '#a8784a', dark: '#79522d', string: '#b8382b', twist: '#f2dcc8' },
  { paper: '#c49a68', dark: '#94703f', string: '#3d5a4a', twist: '#9db5a0' },
  { paper: '#9c7450', dark: '#6f4e32', string: '#f3ead6', twist: '#7d8fa3' },
];

const points = (all: number[][]) => all.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** Folds in the paper: long soft planes, each a little lighter or darker than the one beside it. */
function Creases({ id, w, h }: { id: string; w: number; h: number }) {
  const lines = useMemo(() => {
    const roll = dice(id);
    return Array.from({ length: 9 }, () => {
      const side = roll();
      const [x, y] = side < 0.5 ? [side * 2 * w, roll() < 0.5 ? 0 : h] : [roll() < 0.5 ? 0 : w, (side - 0.5) * 2 * h];
      const long = 40 + roll() * 90;
      const turn = Math.atan2(h / 2 - y, w / 2 - x) + (roll() - 0.5) * 1.7;
      const end = [x + Math.cos(turn) * long, y + Math.sin(turn) * long];
      const wide = 6 + roll() * 16;
      return { from: [x, y], end, side: [x + Math.cos(turn + 1.57) * wide, y + Math.sin(turn + 1.57) * wide], light: roll() < 0.5 };
    });
  }, [id, w, h]);
  return (
    <g>
      {lines.map(({ from, end, side, light }, n) => (
        <g key={n}>
          <polygon points={points([from, end, side])} fill={light ? '#fff1d6' : '#3a1f08'} opacity={light ? 0.13 : 0.12} />
          <line x1={from[0]} y1={from[1]} x2={end[0]} y2={end[1]} stroke={light ? '#fff4dd' : '#2e1806'} strokeWidth="0.9" opacity={light ? 0.4 : 0.26} />
        </g>
      ))}
    </g>
  );
}

/** Twine: a thread with a second one wound round it. */
const Twine = ({ d, wrap: { string, twist }, wide = 4.2 }: { d: string; wrap: (typeof WRAPS)[number]; wide?: number }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke="#1f1004" strokeWidth={wide + 1} opacity="0.32" transform="translate(1.4 2.4)" />
    <path d={d} stroke={string} strokeWidth={wide} />
    <path d={d} stroke={twist} strokeWidth={wide - 1} strokeDasharray="1.6 3.6" strokeLinecap="butt" />
  </g>
);

/** A name that was blotted out. */
const Blot = ({ long, n }: { long: number; n: number }) => (
  <span className={`blind-blot blind-blot--${n % 3}`} style={{ width: `${1.3 + long * 1.15}em` }}>
    <span className="blind-hush">name left out</span>
  </span>
);
const Clue = ({ bits }: { bits: Bit[] }) => (
  <p className="blind-tag__about">{bits.map((bit, n) => ('text' in bit ? <span key={n}>{bit.text}</span> : <Blot key={n} n={n} long={bit.long} />))}</p>
);

/** Where the paper tears: a ragged line from top to bottom. */
function tearing(id: string): { left: string; right: string; leftEdge: string; rightEdge: string } {
  const roll = dice(`${id} tear`);
  const line = Array.from({ length: 27 }, (_, n) => [50 + Math.sin(n * 0.7 + roll()) * 2.4 + (roll() - 0.5) * 3.4, (n / 26) * 100]);
  const far = line.map(([x, y]) => [x, y, 0.6 + roll() * 1.5]);
  const path = (all: number[][]) => `polygon(${all.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(', ')})`;
  return {
    left: path([[0, 0], ...line, [0, 100]]),
    right: path([[100, 0], ...line, [100, 100]]),
    leftEdge: path([[0, 0], ...far.map(([x, y, more]) => [x + more, y]), [0, 100]]),
    rightEdge: path([[100, 0], ...far.map(([x, y, more]) => [x - more, y]), [100, 100]]),
  };
}

const OPENS = 1000; // ms

function Wrapped({ parcel, w, h, opening }: { parcel: Parcel; w: number; h: number; opening: boolean }) {
  const { book, sort, facts, about } = parcel;
  const id = book.work.id;
  const look = useMemo(() => WRAPS[Math.floor(dice(id)() * WRAPS.length)], [id]);
  const torn = useMemo(() => tearing(id), [id]);
  const deep = 7 + Math.round(thicknessOf(book) * 20);
  const [x, y] = [Math.round(w * 0.5), 46]; // where the strings cross
  const front = (
    <>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
        <Creases id={id} w={w} h={h} />
      </svg>
    </>
  );
  const paper = { background: `${grain()}, linear-gradient(155deg, rgb(255 240 212 / 0.24), transparent 38%, rgb(50 24 4 / 0.2)), ${look.paper}` };
  return (
    <div className="blind-parcel" data-opening={opening} style={{ width: w, height: h }}>
      <svg className="blind-parcel__sides" width={w + deep} height={h + deep} viewBox={`0 0 ${w + deep} ${h + deep}`} aria-hidden>
        <polygon points={points([[w - 1, 0], [w + deep, deep], [w + deep, h + deep], [w - 1, h]])} fill={look.dark} />
        <polygon points={points([[0, h - 1], [w, h - 1], [w + deep, h + deep], [deep, h + deep]])} fill={look.dark} />
        <polygon points={points([[0, h - 1], [w, h - 1], [w + deep, h + deep], [deep, h + deep]])} fill="#1c0d02" opacity="0.28" />
        {/* the end is folded in from both sides, like that of any parcel */}
        <path d={`M0 ${h} L${w * 0.2 + deep / 2} ${h + deep} M${w} ${h} L${w * 0.84 + deep / 2} ${h + deep}`} stroke="#f7e2bd" strokeWidth="1" opacity="0.35" />
        <polygon points={points([[0, h], [w * 0.2 + deep / 2, h + deep], [deep, h + deep]])} fill="#f7e2bd" opacity="0.1" />
        <path d={`M${x} ${h} l${deep} ${deep} M${w} ${y} l${deep} ${deep}`} stroke={look.string} strokeWidth="4.2" />
      </svg>
      {opening ? (
        (['left', 'right'] as const).map((side) => (
          <div key={side} className={`blind-half blind-half--${side}`}>
            <div className="blind-half__edge" style={{ clipPath: torn[`${side}Edge`] }} />
            <div className="blind-half__paper" style={{ ...paper, clipPath: torn[side] }}>
              {front}
            </div>
          </div>
        ))
      ) : (
        <div className="blind-parcel__front" style={paper}>
          {front}
        </div>
      )}
      <svg className="blind-string blind-string--across" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
        <Twine d={`M-1 ${y} Q${w * 0.3} ${y + 1.5} ${x} ${y} T${w + 1} ${y}`} wrap={look} />
      </svg>
      <svg className="blind-string blind-string--down" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
        <Twine d={`M${x} -1 Q${x + 1.5} ${h * 0.4} ${x} ${h + 1}`} wrap={look} />
      </svg>
      <div className="blind-tag" style={{ top: y + 14 }}>
        <div className="blind-tag__card">
          <span className="blind-tag__hole" />
          <b>{sort}</b>
          {facts.length > 0 && <p className="blind-tag__facts">{facts.map((fact) => <span key={fact}>{fact}</span>)}</p>}
          <Clue bits={about} />
        </div>
      </div>
      <svg className="blind-bow" width="150" height="84" viewBox="-75 -34 150 84" style={{ left: x - 75, top: y - 34 }} aria-hidden>
        <g className="blind-bow__tie">
          <Twine wide={2.6} d="M0 2 C-7 10 -5 20 0 27 C5 20 7 10 0 2" wrap={look} />
          <Twine d="M-1 1 C-10 14 -26 20 -38 33" wrap={look} />
          <Twine d="M1 1 C12 12 24 17 41 28" wrap={look} />
          <Twine d="M0 0 C-14 -26 -50 -32 -55 -13 C-58 4 -22 8 0 0" wrap={look} />
          <Twine d="M0 0 C14 -28 48 -33 56 -14 C60 3 24 9 0 0" wrap={look} />
          <Twine wide={5.4} d="M-4 -3 C-1 -6 4 -4 5 0 C5 4 -2 6 -5 2" wrap={look} />
        </g>
      </svg>
    </div>
  );
}

/* --------------------------------------------------------------------------------- the screen */

const DECK = 3;
const AWAY = 84; // px: so far to the side it is put aside

/** The ones that were here, for as long as the app is open. */
const seen: string[] = [];

const address = (book?: string, open?: boolean) => `/blind${book ? `?book=${encodeURIComponent(book)}${open ? '&open=1' : ''}` : ''}`;

export default function BlindDateScreen({ library }: { library: Library }) {
  const { query } = useRoute();
  const [deck, setDeck] = useState<Parcel[]>(() => {
    const left = query.get('book') && library.book(query.get('book')!); // it was here when somebody went to look at it
    const first = left && (wrap(library, left) ?? { book: left, sort: 'A book', facts: [], about: [], told: '' });
    return [...(first ? [first] : []), ...parcels(library, DECK - (first ? 1 : 0), first ? [...seen, first.book.work.id] : seen)].filter((p, n, all) => all.findIndex((o) => o.book.work.id === p.book.work.id) === n);
  });
  const [open, setOpen] = useState<'no' | 'opening' | 'yes'>(query.get('open') && query.get('book') ? 'yes' : 'no');
  const [spot, setSpot] = useState<Spot>();
  const [size, { width, height }] = useSize<HTMLDivElement>();
  const front = deck[0];
  const id = front?.book.work.id;
  const boxes = useRef(new Map<string, HTMLElement>());
  const drag = useRef<{ x: number; y: number; at: number; moved: boolean }>(undefined);
  const leaving = useRef(false);
  const h = Math.round(Math.min(410, height - 40));
  const w = Math.round(Math.min(width - 70, 350));
  useEffect(() => {
    if (id) note(address(id, open !== 'no'));
  }, [id, open]);

  const next = () => {
    leaving.current = false;
    if (!id) return;
    seen.push(id);
    setOpen('no');
    setSpot(undefined);
    setDeck(([, ...rest]) => [...rest, ...parcels(library, DECK, [...seen, ...rest.map((p) => p.book.work.id)]).filter((p) => !rest.some((r) => r.book.work.id === p.book.work.id))].slice(0, DECK));
  };
  const more = deck.length > 1;
  /** Not this one: it goes off to the side, and the one under it comes up. */
  const pass = (way = -1) => {
    if (open !== 'no' || !more || leaving.current) return;
    const el = boxes.current.get(id);
    tick();
    if (!el || reducedMotion()) return next();
    leaving.current = true;
    const from = getComputedStyle(el).transform;
    const going = el.animate([{ transform: from === 'none' ? 'translate3d(0, 0, 0)' : from }, { transform: `translate3d(${way * (width + 80)}px, 20px, 0) rotate(${way * 16}deg)` }], { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.8, 0.6)', fill: 'forwards' });
    going.onfinish = next;
  };
  const unwrap = () => {
    if (open !== 'no' || leaving.current) return;
    tick([14, 60, 10, 40, 10, 30, 22]);
    if (reducedMotion()) return setOpen('yes');
    setSpot({ x: width / 2, y: 8 + h / 2, height: h * 0.86, wait: OPENS });
    setOpen('opening');
  };

  const place = (x: number) => {
    const el = boxes.current.get(id);
    if (el) el.style.transform = x ? `translate3d(${x}px, ${Math.abs(x) * 0.05}px, 0) rotate(${x * 0.04}deg)` : '';
  };
  const down = (e: PointerEvent) => {
    if (open !== 'no' || leaving.current || !e.isPrimary || e.button) return;
    drag.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const from = drag.current;
    if (!from) return;
    const x = e.clientX - from.x;
    if (Math.abs(x) > 8) from.moved = true;
    boxes.current.get(id)?.toggleAttribute('data-held', from.moved);
    if (from.moved) place(more ? x : x * 0.2);
  };
  const up = (e: PointerEvent) => {
    const from = drag.current;
    drag.current = undefined;
    boxes.current.get(id)?.removeAttribute('data-held');
    if (!from) return;
    const x = e.clientX - from.x;
    const quick = Math.abs(x) > 40 && Math.abs(x) / Math.max(1, e.timeStamp - from.at) > 0.5;
    if (e.type === 'pointerup' && more && (Math.abs(x) > AWAY || quick)) return pass(Math.sign(x));
    place(0);
    if (e.type === 'pointerup' && !from.moved && Math.abs(e.clientY - from.y) < 10) unwrap();
  };
  const flick = useFlick(() => open === 'yes' && more && next());

  // The one that comes up starts from where it lay.
  useLayoutEffect(() => place(0), [id]);

  const book = front && library.book(id);
  const wanted = book?.mine?.status === 'want';
  const want = () => {
    if (!book) return;
    tick();
    const { status = 'unread', begun = '', finished = '' } = book.mine ?? {};
    if (wanted) return tell(library, id, 'unread');
    tell(library, id, 'want');
    toast('Marked as Want to read', { action: { label: 'Undo', run: () => void change({ kind: 'reading', work: id, status, begun, finished }) } });
  };
  if (!front || !book) {
    return (
      <main>
        <TopBar title="Blind date" />
        <div className="page">
          <Empty title="Nothing to wrap yet">
            <p>{library.owned.length ? 'The label on a parcel says what the book is about, and I don’t know that of enough of your books yet.' : 'Scan a shelf first. Then this wraps one of your books, and you choose it by what the label says.'}</p>
          </Empty>
        </div>
      </main>
    );
  }
  return (
    <main className="sur blind">
      <TopBar title="Blind date" />
      <p className="blind-hint">{open === 'yes' ? 'This is what was in it.' : open === 'no' ? 'One of your own books. Tap it to open it.' : '\u00a0'}</p>
      <div className="sur-stage" ref={size} {...flick}>
        {height > 0 && open !== 'no' && (
          <Found key={`found ${id}`} book={book} about={front.told} height={height} from={spot} onThere={() => setOpen('yes')}>
            <button type="button" className="button button--soft" aria-pressed={wanted} onClick={want}>
              {wanted ? <Check aria-hidden /> : <Bookmark aria-hidden />} Want to read
            </button>
            <FindIt book={book} />
          </Found>
        )}
        {height > 0 && open !== 'yes' && (
          <div className="blind-deck" data-opening={open === 'opening'} style={{ width: w, height: h }}>
            {deck.map((parcel, n) => (
              <div
                key={parcel.book.work.id}
                ref={(el) => void (el ? boxes.current.set(parcel.book.work.id, el) : boxes.current.delete(parcel.book.work.id))}
                className={`blind-place blind-place--${n}`}
                style={{ zIndex: DECK - n }}
                aria-hidden={n > 0 || undefined}
                {...(n === 0 && { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up })}
              >
                <Wrapped parcel={parcel} w={w} h={h} opening={n === 0 && open === 'opening'} />
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="sur-do">
        {open === 'no' ? (
          <>
            <button type="button" className="button button--soft" disabled={!more} onClick={() => pass()}>
              Not for me
            </button>
            <button type="button" className="button" onClick={unwrap}>
              Open it
            </button>
          </>
        ) : (
          <button type="button" className="button" disabled={open !== 'yes' || !more} onClick={next}>
            Another one
          </button>
        )}
      </div>
    </main>
  );
}
