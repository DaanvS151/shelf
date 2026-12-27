/** What stands up between the pages of a book: asked for once, and then it is here. */
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Id } from '../data/types';
import type { Recipe } from '../popup/recipe';
import { part } from './parts';

export const loadPopUp = part(() => import('../screens/PopUpScreen'));

const asked = new Map<Id, Promise<Recipe>>();

/** It may still have to be written, and that takes a while. Nothing is known about the book when it has no openings. */
export function recipeFor(work: Id): Promise<Recipe> {
  let coming = asked.get(work);
  if (!coming) {
    coming = api.popup(work);
    asked.set(work, coming);
    coming.catch(() => asked.delete(work));
  }
  return coming;
}

const PREVIEW = import.meta.env.MODE === 'demo';

/** Whether there is one of this book; undefined as long as that isn't known. The server at home can have one written, so there it is always yes. */
export function useHasPopUp(work: Id): boolean | undefined {
  const [known, setKnown] = useState<{ work: Id; has: boolean }>();
  useEffect(() => {
    if (!PREVIEW) return;
    let gone = false;
    recipeFor(work).then(({ openings }) => !gone && setKnown({ work, has: openings.length > 0 }), () => {}); // not to be fetched: the screen itself says so
    return () => void (gone = true);
  }, [work]);
  return !PREVIEW || (known?.work === work ? known.has : undefined);
}
