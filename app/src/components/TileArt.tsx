/** The small pictures on the tiles of Home. One style for all of them; each look gives them its own colours (--t1 to --t5, tiles.css). */
import type { ReactNode } from 'react';

const Art = ({ children }: { children: ReactNode }) => (
  <svg className="tileart" viewBox="0 0 64 48" aria-hidden>
    {children}
  </svg>
);

/** Spines on a board: how wide and how high each is, and its colour. */
const Spines = ({ at, foot = 42, of }: { at: number; foot?: number; of: [width: number, height: number, colour: number][] }) => {
  let x = at;
  return of.map(([w, h, c], n) => {
    const left = x;
    x += w + 1;
    return <rect key={n} className={`t${c}`} x={left} y={foot - h} width={w} height={h} rx="1.2" />;
  });
};
const Board = ({ y = 42 }) => <rect className="t0" x="3" y={y} width="58" height="3" rx="1.5" />;
const Corners = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <path className="line" d={`M${x} ${y + 7}V${y}h7M${x + w - 7} ${y}h7v7M${x + w} ${y + h - 7}v7h-7M${x + 7} ${y + h}h-7v-7`} />
);

export const FindArt = () => (
  <Art>
    <Spines at={6} of={[[7, 27, 5], [6, 32, 5], [8, 24, 5]]} />
    <rect className="glow" x="27" y="3" width="15" height="42" rx="5" />
    <Spines at={30} of={[[9, 34, 1]]} />
    <path className="mark" d="M32.5 14h4M32.5 18h4" />
    <Spines at={42} of={[[6, 26, 5], [8, 31, 5]]} />
    <Board />
  </Art>
);
export const HaveArt = () => (
  <Art>
    <rect className="t2" x="21" y="9" width="22" height="30" rx="2" />
    <rect className="t4" x="25" y="14" width="14" height="4" rx="1" />
    <rect className="t4" x="25" y="21" width="9" height="2.5" rx="1" />
    <Corners x={10} y={4} w={44} h={40} />
    <circle className="t3" cx="44" cy="35" r="8" />
    <path className="mark" d="m40.5 35 2.6 2.7 4.6-5" />
  </Art>
);
export const NextArt = () => (
  <Art>
    <rect className="t2" x="10" y="12" width="20" height="28" rx="2" transform="rotate(-13 20 26)" />
    <rect className="t3" x="34" y="12" width="20" height="28" rx="2" transform="rotate(13 44 26)" />
    <rect className="t1" x="21" y="7" width="22" height="32" rx="2" />
    <path className="mark" d="M28.3 19.2c0-5 7.6-5 7.6-.3 0 3-3.8 3-3.8 6.3M32.1 30v.2" />
  </Art>
);
export const ScanArt = () => (
  <Art>
    <Spines at={11} foot={38} of={[[6, 20, 1], [7, 24, 2], [5, 18, 3], [7, 22, 5], [6, 25, 1], [6, 19, 2]]} />
    <rect className="t0" x="9" y="38" width="46" height="2.6" rx="1.3" />
    <Corners x={4} y={4} w={56} h={40} />
    <path className="beam" d="M8 25h48" />
  </Art>
);
export const AddArt = () => (
  <Art>
    <rect className="t3" x="17" y="6" width="25" height="34" rx="2" />
    <rect className="t5" x="17" y="6" width="5" height="34" rx="2" />
    <rect className="t4" x="26" y="13" width="12" height="4" rx="1" />
    <circle className="t1" cx="43" cy="34" r="9.5" />
    <path className="mark" d="M43 29v10M38 34h10" />
  </Art>
);
export const GenresArt = () => (
  <Art>
    <path className="line line--thin" d="M14 3v5M50 3v5" />
    <rect className="t1" x="8" y="7" width="48" height="10" rx="2" />
    <path className="mark" d="M20 12h24" />
    <Spines at={9} of={[[6, 17, 2], [5, 20, 2], [7, 15, 2]]} />
    <Spines at={30} of={[[7, 19, 3], [5, 16, 3], [6, 20, 5], [5, 17, 5]]} />
    <Board />
  </Art>
);
export const PopUpsArt = () => (
  <Art>
    <circle className="t3" cx="44" cy="11" r="4.5" />
    <path className="t2" d="M12 32 24 12l9 12 6-7 13 15Z" />
    <path className="t5" d="M15 36 25 24l5 6 7-8 12 14Z" />
    <path className="t4" d="M32 45 5 38l6-9 21 7 21-7 6 9Z" />
    <path className="line line--thin" d="M32 45V36" />
  </Art>
);
export const SurpriseArt = () => (
  <Art>
    <Spines at={5} of={[[7, 25, 5], [6, 29, 5]]} />
    <g transform="rotate(14 32 22)">
      <Spines at={26} foot={35} of={[[11, 31, 1]]} />
      <path className="mark" d="M29.5 10h4M29.5 14h4" />
    </g>
    <Spines at={46} of={[[6, 27, 5], [6, 23, 5]]} />
    <Board />
    <path className="spark" d="m21 5 1.2 3L25 9l-2.8 1L21 13l-1.2-3L17 9l2.8-1ZM50 3l.9 2.200L53 6l-2.1.8L50 9l-.9-2.200L47 6l2.1-.8Z" />
  </Art>
);
export const BlindArt = () => (
  <Art>
    <rect className="wrap" x="15" y="6" width="30" height="37" rx="2" />
    <path className="string" d="M30 6v37M15 23h30" />
    <path className="string" d="M30 23c-7-8-11-1 0 0 7-8 11-1 0 0" />
    <path className="t4" d="m44 27 11 3-2.6 11-11-3Z" />
    <path className="ask" d="M46.5 32.500c.6-2.6 4.3-1.7 3.7.6-.4 1.5-2 1.2-2.4 2.900M47.4 38.100v.1" />
  </Art>
);
export const ColoursArt = () => (
  <Art>
    {['#b5392f', '#d9752b', '#e2b33c', '#5c8f4a', '#2f7f86', '#345f9c', '#6b4a8c'].map((fill, n) => (
      <rect key={fill} x={7 + n * 7.3} y={12 + ((n * 5) % 7)} width="6.4" height={30 - ((n * 5) % 7)} rx="1.2" fill={fill} />
    ))}
    <Board />
  </Art>
);
export const YearsArt = () => (
  <Art>
    <Spines at={6} of={[[7, 21, 5], [6, 26, 5]]} />
    <Spines at={46} of={[[6, 30, 1], [6, 25, 1]]} />
    <Board />
    <circle className="t4" cx="33" cy="26" r="13" />
    <circle className="line" cx="33" cy="26" r="13" />
    <path className="line" d="M33 18v8l5 4" />
  </Art>
);
