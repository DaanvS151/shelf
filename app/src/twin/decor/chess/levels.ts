export const LEVELS = ['Easy', 'Medium', 'Hard'] as const;
export type Level = (typeof LEVELS)[number];

/** How well each of them plays; the button beside the board can change it. */
export const PLAYS: Record<string, Level> = {
  nell: 'Easy',
  sam: 'Easy',
  jo: 'Easy',
  ramotswe: 'Easy',
  hester: 'Medium',
  vimes: 'Medium',
  atticus: 'Medium',
  elizabeth: 'Medium',
  becky: 'Medium',
  poirot: 'Hard',
  granny: 'Hard',
  gandalf: 'Hard',
  nemo: 'Hard',
  plain: 'Hard',
};

/** What the buttons beside the board need to know. */
export interface Table {
  /** Who has Black. */
  who: string;
  level: Level;
  /** There is a move to take back. */
  begun: boolean;
  /** A famous game is being shown. */
  watching: boolean;
  /** The game so far, for whoever is asked about it: "1. e4 e5 2. Nf3". */
  score: string;
}

/** What can be asked at the board. */
export type Wish = 'play' | 'back' | 'new' | 'watch' | Level | { against: string };
