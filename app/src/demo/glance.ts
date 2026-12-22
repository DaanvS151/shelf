/** A first glance at the photo of a new place, while its owner marks the corners. */
import { claude } from './claude';
import { cut, load } from './image';

const QUESTION = `Somebody adds a place where they keep books to the list of their home library, and took this photo of it.
Does it show such a place: a bookcase, a shelf, a cupboard, a box, also one that is still empty? A book by itself, a pile in
somebody's hand, a person or a view is none. And how many shelves does it have from top to bottom?
Answer with JSON only: {"place":true,"shelves":5}. Leave "shelves" out when you can't count them.`;

export interface Glance {
  place: boolean;
  shelves?: number;
}

/** What the answer says, as far as it says anything. */
export function told(answer: unknown): Glance | undefined {
  const { place, shelves } = (answer ?? {}) as { place?: unknown; shelves?: unknown };
  if (typeof place !== 'boolean') return undefined;
  const count = Number(shelves);
  return { place, shelves: !place ? 1 : Number.isInteger(count) && count >= 1 && count <= 15 ? count : undefined };
}

/** Only a hint: without an answer everything goes on as it would. */
export async function glance(photo: Blob, signal: AbortSignal): Promise<Glance | undefined> {
  try {
    const sample = await claude();
    const image = await load(photo);
    const small = await cut(image, [0, 0, image.width, image.height], 1000).finally(() => image.close());
    return told(await sample.json(QUESTION, { images: [small], modelTier: 'quick', cache: false, signal }));
  } catch {
    return undefined;
  }
}
