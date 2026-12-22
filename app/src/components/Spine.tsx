/** The spine of a book, as printed or else cut out of the photo, drawn standing up or lying down. */
import type { CSSProperties } from 'react';
import { picture } from '../api';
import type { Item } from '../data/types';
import { unlean } from '../lib/geometry';
import { clothFor, inkOn } from './Cover';

const USUAL: [number, number] = [28, 205];

/** Thickness and height of a book in millimetres, whichever way it lies. */
export function sizeOf(item: Pick<Item, 'box' | 'lean' | 'flat'>): [thickness: number, height: number] {
  if (!item.box) return USUAL;
  const [w, h] = item.lean ? unlean(item.box, item.lean) : [item.box[2] - item.box[0], item.box[3] - item.box[1]];
  return item.flat ? [h, w] : [w, h];
}

export function Spine({
  item,
  title,
  scale,
  lying = false,
  style,
  className = '',
  eager = false,
}: {
  item: Item;
  title: string;
  /** Pixels per millimetre. */
  scale: number;
  lying?: boolean;
  style?: CSSProperties;
  className?: string;
  eager?: boolean;
}) {
  const [thickness, height] = sizeOf(item).map((mm) => Math.max(3, mm * scale));
  const [w, h] = lying ? [height, thickness] : [thickness, height];
  // The cut-out is stored the way the book lay on the shelf, and what was printed upright; turn it
  // when we show it otherwise.
  const image = item.art?.spine ?? item.image;
  const turned = Boolean(item.flat && !item.art) !== lying;
  const [iw, ih] = turned ? [h, w] : [w, h];
  if (!image) {
    const cloth = item.colour ?? clothFor(title);
    return (
      <span
        className={`spine spine--set ${lying ? 'spine--lying' : ''} ${className}`}
        style={{ width: w, height: h, background: cloth, color: inkOn(cloth), fontSize: Math.min(13, thickness * 0.5), ...style }}
      >
        <b>{title}</b>
      </span>
    );
  }
  return (
    <span className={`spine ${className}`} style={{ width: w, height: h, background: item.colour, ...style }}>
      <img
        src={picture(image)}
        alt=""
        width={iw}
        height={ih}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        style={turned ? { transform: `translate(-50%, -50%) rotate(${lying ? -90 : 90}deg)` } : undefined}
      />
    </span>
  );
}
