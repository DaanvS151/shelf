/**
 * How paper stands up out of a book, worked out as the paper engineers do it.
 *
 * The spine runs along z, towards the reader. A page is a half plane that turns about it: at 0 it lies to
 * the right, at π to the left. Every sheet that stands up is a V-fold: a card with a crease in the middle,
 * glued to both pages along two lines that leave the spine at the same angle (`wing`). How far the pages are
 * open is then all there is to know: the crease rises by itself, and with the book shut it all lies flat.
 */
import { Matrix4, Vector3 } from 'three';

export interface Sheet {
  /** Where its crease meets the spine. */
  z: number;
  /** Radians between the spine and the glued lines: near a quarter turn it is almost one flat card, which gets up last. */
  wing: number;
  /** Where the wings go: 1 towards the reader, and it folds away from them; -1 the other way round. */
  way: 1 | -1;
}

export interface Fold {
  /** From the card (x to the right along the glued line, y up the crease, z out of the paper) into the book. */
  left: Matrix4;
  right: Matrix4;
}

const [across, up, out, foot] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/**
 * @param left how far the left page has turned
 * @param right and the right one: never further than the left
 * @param lag how far the paper is behind, in radians: it bends a little before it follows
 */
export function fold(sheet: Sheet, left: number, right: number, lag = 0, into: Fold = { left: new Matrix4(), right: new Matrix4() }): Fold {
  const half = Math.max(0, (left - right) / 2);
  const middle = (left + right) / 2; // the crease stays halfway between the pages
  const [s, c] = [Math.sin(sheet.wing), Math.cos(sheet.wing)];
  // The crease is square to both glued lines, and that leaves it one way to go.
  const lean = Math.atan(-sheet.way * (s / c) * Math.cos(half)) + lag;
  up.set(Math.cos(lean) * Math.cos(middle), Math.cos(lean) * Math.sin(middle), Math.sin(lean));
  foot.set(0, 0, sheet.z);
  for (const side of [1, -1] as const) {
    const page = side === 1 ? middle - half : middle + half;
    across.set(s * Math.cos(page), s * Math.sin(page), sheet.way * c);
    if (lag) across.addScaledVector(up, -across.dot(up)).normalize();
    across.multiplyScalar(side); // both halves count from left to right
    out.crossVectors(across, up).normalize();
    (side === 1 ? into.right : into.left).makeBasis(across, up, out).setPosition(foot);
  }
  return into;
}

/** 0 with the book shut, 1 with it flat open. */
export const openness = (left: number, right: number) => Math.min(1, Math.max(0, (left - right) / Math.PI));
