/** How somebody likes to talk with the librarian: aloud, or by typing. */
import { useSyncExternalStore } from 'react';
import { keep } from './keep';
import { settings } from './voice';

export type By = 'voice' | 'type';
const told = new Set<() => void>();

export const talkBy = {
  /** Where the page can't listen itself, the microphone on the phone's own keyboard does. */
  get now(): By {
    return keep.get('talkby') === 'voice' ? 'voice' : 'type';
  },
  choose(by: By) {
    keep.set('talkby', by);
    if (by === 'voice') settings.sound = true; // who talks wants to be answered aloud
    for (const tell of told) tell();
  },
};

export const useTalkBy = (): By => useSyncExternalStore((tell) => (told.add(tell), () => void told.delete(tell)), () => talkBy.now);
