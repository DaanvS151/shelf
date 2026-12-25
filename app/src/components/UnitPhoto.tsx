/** The photo of a bookcase, cut to the bookcase itself, with every shelf to tap. */
import type { CSSProperties, KeyboardEvent } from 'react';
import { picture } from '../api';
import { useSharp } from '../lib/sharp';
import type { Id, Point, Unit } from '../data/types';
import { bounds, project } from '../lib/geometry';
import { capital, shelfFirst } from '../lib/text';

const AROUND = 0.015; // of the photo's width, left free round the bookcase

export function UnitPhoto({ unit, photo, onPick }: { unit: Unit; photo: NonNullable<Unit['photo']>; onPick: (shelf: Id) => void }) {
  const { width: W, height: H } = photo;
  useSharp(W, [photo.image]);
  const on = (points: Point[]) => points.map((p) => project(photo.fromFace, p));
  const [x0, y0, x1, y1] = bounds(on([[0, 0], [unit.width, 0], [unit.width, unit.height], [0, unit.height]]));
  const free = AROUND * W;
  const [left, top] = [Math.max(0, x0 - free), Math.max(0, y0 - free)];
  const [w, h] = [Math.min(W, x1 + free) - left, Math.min(H, y1 + free) - top];
  const part = { width: `${(W / w) * 100}%`, left: `${(-left / w) * 100}%`, top: `${(-top / h) * 100}%` };
  const press = (shelf: Id) => (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(shelf));
  return (
    <div className="unitphoto" style={{ '--shape': w / h } as CSSProperties}>
      <img src={picture(photo.image, 1600)} alt="" style={part} draggable={false} decoding="async" />
      <svg viewBox={`${left} ${top} ${w} ${h}`}>
        {unit.compartments.map((c) => (
          <polygon key={c.id} points={on(c.polygon).join(' ')} role="button" tabIndex={0} aria-label={capital(shelfFirst(c.name)) || unit.name} onClick={() => onPick(c.id)} onKeyDown={press(c.id)} />
        ))}
      </svg>
    </div>
  );
}
