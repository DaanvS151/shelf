import { useEffect, useState } from 'react';
import { goesFirst, quiet, sharp } from '../demo/packs';

const PREVIEW = import.meta.env.MODE === 'demo';

/** From this size on (CSS pixels) a picture is wanted in full; lists do with the small one. */
const LARGE = 100;

/** Once the preview has what every screen needs, and its line is free. The real app has a server that sends what is asked for. */
export const whenQuiet = (): Promise<void> => (PREVIEW ? quiet : Promise.resolve());
/** Somebody waits for this: in the preview the pictures for other screens make way. */
export const hurry = <T>(work: Promise<T>): Promise<T> => (PREVIEW ? goesFirst(work) : work);

/**
 * In the preview the full pictures come when they are looked at, or when the line is free for those that are `further` down
 * the page; the number changes when these have come. The real app asks its server for the right size at once.
 */
export function useSharp(size: number, names: (string | undefined)[], further = false): number {
  const [come, again] = useState(0);
  const wanted = PREVIEW && size >= LARGE ? names.filter(Boolean).join() : '';
  useEffect(() => {
    let on = true;
    for (const name of wanted.split(',')) if (name) void sharp(name, further).then((fresh) => on && fresh && again((n) => n + 1));
    return () => {
      on = false;
    };
  }, [wanted, further]);
  return come;
}
