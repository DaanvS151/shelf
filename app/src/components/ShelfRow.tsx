/** One compartment of a real bookcase, every book in its place and to scale. */
import { memo } from 'react';
import type { Library, Place } from '../data/library';
import type { Id, Item } from '../data/types';
import { bounds, sizeOf } from '../lib/geometry';
import { Spine } from './Spine';

/** Books a person moved by hand have no measured spot yet: line them up at the end. */
function lineUp(items: Item[], floor: number, start: number): Item[] {
  let x = Math.max(start, ...items.flatMap((i) => (i.box ? [i.box[2]] : []))) + 4;
  return items.map((item) => {
    if (item.box) return item;
    const [w, h] = sizeOf(item);
    const placed: Item = { ...item, size: [w, h], box: [x, floor - h, x + w, floor] };
    x += w + 1;
    return placed;
  });
}

export const ShelfRow = memo(function ShelfRow({
  library,
  place,
  scale,
  picked,
  marks,
  onPick,
  headroom,
  eager = false,
}: {
  library: Library;
  place: Place;
  scale: number;
  picked?: Id;
  /** Items to point out with a ribbon. */
  marks?: Set<Id>;
  onPick: (item: Item, spine: HTMLElement) => void;
  /** Height to draw in mm; taller shelves are cut off above. Default: the whole shelf. */
  headroom?: number;
  eager?: boolean;
}) {
  const [left, top, right, floor] = bounds(place.shelf.polygon);
  const items = lineUp(library.itemsOn(place.shelf.id), floor, left);
  const height = Math.min(headroom ?? Infinity, floor - top);
  const lowest = Math.max(floor - 12, ...items.map((i) => Math.min(floor, i.box![3])));
  const width = Math.max(right, ...items.map((i) => i.box![2])) - left;
  return (
    <div className="row" style={{ width: width * scale, height: height * scale }}>
      {items.map((item) => {
        const [x0, y0, x1, y1] = item.box!;
        const title = library.titleOf(item);
        const [thickness, long] = sizeOf(item);
        const lies = Boolean(item.flat && !item.size);
        const [w, h] = lies ? [long, thickness] : [thickness, long];
        // Measured boxes stop a few millimetres above the board; let the lowest ones touch it.
        const drop = floor - y1 < 14 ? floor - y1 : floor - lowest;
        return (
          <button
            key={item.id}
            type="button"
            className={`row__book${item.id === picked ? ' is-picked' : ''}${item.copy ? '' : ' is-unknown'}${marks?.has(item.id) ? ' is-marked' : ''}`}
            aria-label={title}
            data-held={`spine-${item.id}`}
            onClick={(e) => onPick(item, e.currentTarget)}
            style={{
              left: ((x0 + x1) / 2 - left - w / 2) * scale,
              bottom: (floor - (y0 + y1) / 2 - h / 2 - drop) * scale,
              width: w * scale,
              height: h * scale,
              zIndex: item.kind === 'prop' && !item.far ? 1 : undefined, // most of them stand in front of the books
              rotate: item.lean ? `${item.lean}deg` : undefined,
            }}
          >
            <Spine item={item} title={title} scale={scale} lying={lies} eager={eager} />
          </button>
        );
      })}
    </div>
  );
});
