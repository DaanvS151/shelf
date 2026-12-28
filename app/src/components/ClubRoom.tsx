/** Who answers, together in one picture: they sit on the sofa, and who comes last stands beside it. */
import type { KeyboardEvent } from 'react';
import { cutOf, figureOf, TALL, type Pose } from '../lib/figures';
import { portrait, type Persona } from '../lib/persona';

/** The picture they are put in, in its own measures. All of what is placed below is in these too. */
const [WIDE, HIGH] = [1200, 675];
/** The part that is always in sight, however narrow the place for it is. */
const MIDDLE = [34, 0, 960, HIGH].join(' ');
const FLOOR = 640;
/** The front of the sofa: feet that hang down from it end here. What can't sit down is put on the seat. */
const [KNEES, SEAT] = [622, 500];
const SOFA = [330, 750];
/** Half as wide as what somebody can be tapped on: they never sit closer together than twice this. */
export const REACH = 64;

interface Place {
  x: number;
  foot: number;
  high: number;
  pose: Pose;
  flip?: boolean;
}

/** Up to four have a seat, a fifth and a sixth stand at the ends. */
export function places(room: string[]): Place[] {
  const n = room.length;
  const [first, last] = [n > 5 ? 1 : 0, n > 4 ? n - 1 : n];
  const seats = last - first;
  const [from, to] = seats > 3 ? SOFA : seats > 1 ? [540 - 85 * (seats - 1), 540 + 85 * (seats - 1)] : [540, 540];
  return room.map((who, k) => {
    if (k < first) return { x: 190, foot: FLOOR, high: 330, pose: 'rest' };
    if (k >= last) return { x: 895, foot: FLOOR, high: 335, pose: 'read', flip: true };
    const x = seats > 1 ? from + ((to - from) * (k - first)) / (seats - 1) : from;
    return cutOf(who, 'sit')?.pose === 'sit' ? { x, foot: KNEES, high: 300, pose: 'sit' } : { x, foot: SEAT, high: 170, pose: 'rest' };
  });
}

export function ClubRoom({ room, onCall, className = '' }: { room: Persona[]; /** Tapping somebody. */ onCall?: (p: Persona) => void; className?: string }) {
  const at = places(room.map((p) => p.key));
  return (
    <svg className={`clubroom ${className}`} viewBox={MIDDLE} preserveAspectRatio="xMidYMax slice" role={onCall ? 'group' : 'img'} aria-label={onCall ? 'Ask one of them' : room.map((p) => p.called).join(', ')}>
      <image href={portrait('room')} width={WIDE} height={HIGH} />
      {room.map((p, k) => {
        const { x, foot, high, pose, flip } = at[k];
        const found = cutOf(p.key, pose);
        if (!found) return null;
        const [left, top, w, h, middle] = found.cut;
        const scale = high / TALL;
        return (
          <g key={p.key} transform={`translate(${x} ${foot})`}>
            <g className="clubroom__one" style={{ animationDelay: `${k * 70}ms` }}>
              <ellipse cx={4} cy={-4} rx={(w * scale) / 2.1} ry={9} />
              <g transform={`scale(${flip ? -scale : scale} ${scale})`}>
                <svg x={-middle} y={-h} width={w} height={h} viewBox={`${left} ${top} ${w} ${h}`}>
                  <image href={figureOf(p.key)} width={found.size[0]} height={found.size[1]} />
                </svg>
              </g>
            </g>
            {/* Over the figure, and as wide as it looks: what is cut away of a picture would still catch the finger. */}
            {onCall && (
              <rect
                x={-REACH}
                y={-high - 12}
                width={2 * REACH}
                height={high + 24}
                role="button"
                tabIndex={0}
                aria-label={`Ask ${p.name}`}
                onClick={() => onCall(p)}
                onKeyDown={(e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onCall(p))}
              />
            )}
          </g>
        );
      })}
      {/* After everybody, so that no hat of a neighbour lies over a name. A long one takes two lines. */}
      {room.map((p, k) => {
        const lines = p.called.split(' ');
        return (
          <text key={p.key} textAnchor="middle" aria-hidden>
            {lines.map((line, n) => (
              <tspan key={line} x={at[k].x} y={at[k].foot - at[k].high - 16 - 30 * (lines.length - 1 - n)}>
                {line}
              </tspan>
            ))}
          </text>
        );
      })}
    </svg>
  );
}
