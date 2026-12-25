/** What stands up between the pages of a book: asked for once, and then it is here. */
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
