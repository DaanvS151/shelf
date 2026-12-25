/** One compartment of a real bookcase, every book in its place and to scale. */
import { memo, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { Library, Place } from '../data/library';
import type { Box, Id, Item } from '../data/types';
import { ASKEW, bounds, sizeOf } from '../lib/geometry';
import { asides, falls } from '../lib/pile';
import { useSlipsOn } from '../lib/slips';
import { statusLine } from './Bits';
import { SlipOut } from './Slips';
import { Spine } from './Spine';
import { kindOf } from '../twin/decor/kinds';

/** What there is to see on a shelf: everything but the ornaments nobody can make out. */
export const inSight = (library: Library, shelf: Id) => library.itemsOn(shelf).filter((i) => i.kind !== 'prop' || kindOf(i));

/** With the place it is drawn in. One that was put here by hand stands, however it lay before. */
type Drawn = Item & { box: Box; stands?: boolean };

/** Books a person moved by hand have no measured spot yet: line them up at the end. */
function lineUp(items: Item[], floor: number, start: number): Drawn[] {
  let x = Math.max(start, ...items.flatMap((i) => (i.box ? [i.box[2]] : []))) + 4;
  return items.map((item) => {
    if (item.box) return item as Drawn;
    const [w, h] = sizeOf(item);
    const placed = { ...item, size: [w, h] as [number, number], box: [x, floor - h, x + w, floor] as Box, stands: true };
    x += w + 1;
    return placed;
  });
}

/** A lying book that looks a little askew in the photo lies flat on the next one; else there are wedges of air in a pile. */
function flatten(item: Drawn): Drawn {
  if (!item.flat || !item.lean || Math.abs(item.lean) > ASKEW) return item;
  const [x0, y0, x1, y1] = item.box;
  const [thick, long] = sizeOf(item);
  const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return { ...item, lean: undefined, box: [x - long / 2, y - thick / 2, x + long / 2, y + thick / 2] };
}

/** Whether it is on the screen, for the greater part of its height unless another margin is given. */
function useInSight(ref: RefObject<HTMLElement | null>, rootMargin = '-15% -15%'): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const sight = new IntersectionObserver(([{ isIntersecting }]) => setSeen(isIntersecting), { rootMargin });
    if (ref.current) sight.observe(ref.current);
    return () => sight.disconnect();
  }, [ref, rootMargin]);
  return seen;
}

export const ShelfRow = memo(function ShelfRow({
  library,
  place,
  scale,
  picked,
  marks,
  tags,
  onPick,
  headroom,
  eager = false,
  slips = true,
}: {
  library: Library;
  place: Place;
  scale: number;
  picked?: Id;
  /** Items to point out with a ribbon. */
  marks?: Set<Id>;
  /** What is chosen, with a word on it. */
  tags?: Map<Id, string>;
  onPick: (item: Item, spine: HTMLElement) => void;
  /** Height to draw in mm; taller shelves are cut off above. Default: the whole shelf. */
  headroom?: number;
  eager?: boolean;
  /** Whether slips of paper may stick out of the books. */
  slips?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const looking = useInSight(row);
  const near = useInSight(row, '50%');
  const out = useSlipsOn(library, place.shelf.id, slips && looking);
  const [left, top, right, floor] = bounds(place.shelf.polygon);
  const items = lineUp(inSight(library, place.shelf.id), floor, left).map(flatten);
  const down = falls(items, floor);
  const aside = asides(items, down, left, right);
  const height = Math.min(headroom ?? Infinity, floor - top);
  const width = Math.max(right, ...items.map((i) => i.box[2])) - left;
  return (
    <div className="row" ref={row} style={{ width: width * scale, height: height * scale }}>
      {items.map((item) => {
        const [x0, y0, x1, y1] = item.box;
        const title = library.titleOf(item);
        const [thickness, long] = sizeOf(item);
        const lies = Boolean(item.flat && !item.stands);
        const [w, h] = lies ? [long, thickness] : [thickness, long];
        const copy = library.copies.get(item.copy ?? '');
        const away = copy && statusLine(copy); // it is shown where it belongs, but pale
        const slip = slips && !away && out.get(item.copy ?? '');
        const spot = {
          left: ((x0 + x1) / 2 + (aside.get(item.id) ?? 0) - left - w / 2) * scale,
          bottom: (floor - (y0 + y1) / 2 - h / 2 - down.get(item.id)!) * scale,
          width: w * scale,
          height: h * scale,
          rotate: item.lean ? `${item.lean}deg` : undefined,
        };
        const book = (
          <button
            key={item.id}
            type="button"
            className={`row__book${item.id === picked ? ' is-picked' : ''}${tags?.has(item.id) ? ' is-tagged' : ''}${item.copy ? '' : ' is-unknown'}${marks?.has(item.id) ? ` is-marked${lies ? ' is-lying' : ''}` : ''}${away ? ' is-out' : ''}`}
            aria-label={away ? `${title}. ${away}` : title}
            data-held={`spine-${item.id}`}
            aria-pressed={tags && item.kind === 'book' && !item.copy ? tags.has(item.id) : undefined}
            onClick={(e) => onPick(item, e.currentTarget)}
            // Most ornaments stand in front of the books.
            style={{ ...spot, zIndex: item.kind === 'prop' && !item.flat ? 1 : undefined }}
          >
            <Spine item={item} title={title} scale={scale} lying={lies} eager={eager} further={!near} />
            {tags?.has(item.id) && (
              <i className={`row__tag${lies ? ' is-lying' : ''}`} style={{ '--n': [...tags.keys()].indexOf(item.id) % (lies ? 4 : 2) } as CSSProperties}>
                {tags.get(item.id)}
              </i>
            )}
          </button>
        );
        if (!slip) return book;
        return [
          book,
          <span key={slip.id} className="row__slip" style={spot}>
            <SlipOut slip={slip} lies={lies} room={thickness * scale} />
          </span>,
        ];
      })}
    </div>
  );
});
