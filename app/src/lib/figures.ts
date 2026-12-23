/** The librarians as figures cut out of paper: where each pose is in their picture. */
import cast from '../../public/people/figures/cast.json';

/** Resting, pointing to the right, leafing through a book, sitting on an edge with the legs hanging down. */
export type Pose = 'rest' | 'show' | 'read' | 'sit';
export type Cut = [x: number, y: number, width: number, height: number, foot: number];
type Figure = { size: number[] } & Partial<Record<Pose, number[]>>;
export const TALL = 640; // of the pictures

/** Their pose in the picture; whoever can't sit down stays on their feet. */
export function cutOf(who: string, pose: Pose): { size: number[]; cut: Cut; pose: Pose } | undefined {
  const figure = (cast as Record<string, Figure>)[who];
  const as = figure?.[pose] ? pose : 'rest';
  return figure && { size: figure.size, cut: figure[as] as Cut, pose: as };
}

export const figureOf = (who: string) => `${import.meta.env.BASE_URL}people/figures/${who}.webp`;
