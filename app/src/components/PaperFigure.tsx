/**
 * One of the librarians as a figure cut out of paper, as in a toy theatre: stiff, standing on its
 * foot. It tips up when it comes, and turns over like a page when it takes another pose.
 */
import { useRef, type CSSProperties } from 'react';
import cast from '../../public/people/figures/cast.json';

/** Resting, pointing to the right, leafing through a book, sitting on an edge with the legs hanging down. */
export type Pose = 'rest' | 'show' | 'read' | 'sit';
/** Where in a figure the edge is that it sits on, from its head: 0 to 1. */
export const SEAT = 0.6;

type Cut = [x: number, y: number, width: number, height: number, foot: number];
type Figure = { size: number[] } & Partial<Record<Pose, number[]>>;
const TALL = 640; // of the pictures

/** Their pose in the picture; whoever can't sit down stays on their feet. */
function cutOf(who: string, pose: Pose): { size: number[]; cut: Cut; pose: Pose } | undefined {
  const figure = (cast as Record<string, Figure>)[who];
  const as = figure?.[pose] ? pose : 'rest';
  return figure && { size: figure.size, cut: figure[as] as Cut, pose: as };
}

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
          backgroundImage: `url(${import.meta.env.BASE_URL}people/figures/${who}.webp)`,
          backgroundSize: `${size[0] * scale}px ${size[1] * scale}px`,
          backgroundPosition: `${-x}px ${-y}px`,
          transformOrigin: `${foot}px 100%`,
          scale: facing === 'left' ? '-1 1' : undefined,
        }}
      />
    </span>
  );
}
