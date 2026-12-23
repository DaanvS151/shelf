import { useEffect, useState } from 'react';
import { full } from '../demo/packs';

const PREVIEW = import.meta.env.MODE === 'demo';

/** From this size on (CSS pixels) a picture is wanted in full; lists do with the small one. */
const LARGE = 100;

/**
 * In the preview the full pictures come when they are looked at; the number changes when these have come.
 * The real app asks its server for the right size at once.
 */
export function useSharp(size: number, ...names: (string | undefined)[]): number {
  const [come, again] = useState(0);
  const wanted = PREVIEW && size >= LARGE ? names.filter(Boolean).join() : '';
  useEffect(() => {
    let on = true;
    for (const name of wanted.split(',')) void full(name)?.then(() => on && again((n) => n + 1));
    return () => {
      on = false;
    };
  }, [wanted]);
  return come;
}
