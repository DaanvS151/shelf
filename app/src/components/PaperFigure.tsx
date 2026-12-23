/**
 * One of the librarians as a figure cut out of paper, as in a toy theatre: stiff, standing on its
 * foot. It tips up when it comes, and turns over like a page when it takes another pose.
 */
import { useRef, type CSSProperties } from 'react';
import { cutOf, figureOf, TALL, type Pose } from '../lib/figures';

/** Where in a figure the edge is that it sits on, from its head: 0 to 1. */
export const SEAT = 0.6;

export const sits = (who: string) => cutOf(who, 'sit')?.pose === 'sit';

export function PaperFigure({ who, pose = 'rest', height, facing = 'right', className = '', style }: { who: string; pose?: Pose; height: number; facing?: 'left' | 'right'; className?: string; style?: CSSProperties }) {
  const first = useRef(pose);
  const turned = useRef(false);
  if (first.current !== pose) turned.current = true;
  const found = cutOf(who, pose);
  if (!found) return null;
  const { size, cut } = found;
  const scale = height / TALL;
  const [x, y, w, h, foot] = cut.map((v) => v * scale);
  return (
    <span className={`figure ${className}`} style={{ width: w, height: h, ...style }} aria-hidden>
      <i
        key={found.pose}
        className={turned.current ? 'is-turned' : ''}
        style={{
          backgroundImage: `url(${figureOf(who)})`,
          backgroundSize: `${size[0] * scale}px ${size[1] * scale}px`,
          backgroundPosition: `${-x}px ${-y}px`,
          transformOrigin: `${foot}px 100%`,
          scale: facing === 'left' ? '-1 1' : undefined,
        }}
      />
    </span>
  );
}
