/** Who the librarian is on this phone (their characters live on the server, ai/personas.py). */
import { keep } from './keep';

export interface Persona {
  key: string;
  name: string;
  line: string;
  /** What they sound like, to try before choosing. */
  sample: string;
  cloth: string;
  voice: { like: RegExp; rate: number; pitch: number };
}

export const PERSONAS: Persona[] = [
  {
    key: 'nell',
    name: 'Nell',
    line: 'Ran a second-hand bookshop. Dry, quick, kinder than she sounds.',
    sample: 'Something short for tonight? The Old Man and the Sea. A hundred pages, one fish.',
    cloth: '#7a2e2b',
    voice: { like: /female|hazel|libby|sonia|susan|fiona|kate|serena|martha/i, rate: 1.05, pitch: 1 },
  },
  {
    key: 'hester',
    name: 'Hester',
    line: 'Thirty years in a Karoo town library. Unhurried, exact, at home in Afrikaans.',
    sample: "If you can't sleep, not a thriller. The Hobbit, from the beginning. You know how it ends, so you can stop anywhere.",
    cloth: '#5d6b45',
    voice: { like: /female|leah|tessa|imani/i, rate: 0.96, pitch: 0.94 },
  },
  {
    key: 'theo',
    name: 'Theo',
    line: 'An archivist. Knows how books came about, and who turned them down.',
    sample: 'More than twenty publishers turned down Dune. The one that took it was known for car repair manuals.',
    cloth: '#2f5069',
    voice: { like: /\bmale|ryan|george|daniel|arthur|luke|oliver/i, rate: 1.08, pitch: 1 },
  },
  {
    key: 'sam',
    name: 'Sam',
    line: 'The friend who reads too much. Relaxed, blunt, strong on fantasy.',
    sample: "The first one's great and about three hundred pages too long, which you'll forgive.",
    cloth: '#8a5a34',
    voice: { like: /natasha|lily|daniel|karen|moira/i, rate: 1.1, pitch: 1.02 },
  },
  {
    key: 'plain',
    name: 'The librarian',
    line: 'No character. Answers, and stops.',
    sample: "It's in the blue room, middle section, fifth shelf.",
    cloth: '#4a5259',
    voice: { like: /./, rate: 1.04, pitch: 1 },
  },
];

export const persona = {
  get current(): Persona {
    return PERSONAS.find((p) => p.key === keep.get('librarian')) ?? PERSONAS[0];
  },
  choose: (key: string) => keep.set('librarian', key),
};
