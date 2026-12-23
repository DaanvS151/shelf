export const LEVELS = ['Easy', 'Medium', 'Hard'] as const;
export type Level = (typeof LEVELS)[number];

/** What the buttons beside the board need to know. */
export interface Table {
  level: Level;
  /** There is a move to take back. */
  begun: boolean;
  /** A famous game is being shown. */
  watching: boolean;
}

/** What can be asked at the board. */
export type Wish = 'play' | 'back' | 'new' | 'watch' | Level;
