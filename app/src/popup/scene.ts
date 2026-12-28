/** What one opening of the book is made of. Only data: `compose.ts` thinks it up, `stage.ts` builds it. */
import type { Outline } from './cut';
import type { Sheet } from './fold';
import type { Tone } from './paper';

/** Moves by itself in its own plane: rocks about its foot, drifts to and fro, goes up and down, turns round, or flaps its wings. */
export interface Motion {
  how: 'rock' | 'drift' | 'bob' | 'turn' | 'flap';
  /** Radians for `rock`, widths of a page for `drift` and `bob`. */
  far: number;
  /** Seconds for once to and fro, or once round. */
  takes: number;
  about?: [number, number];
  after?: number;
}
/** One sheet of paper on a layer. */
export interface Card {
  shapes: readonly Outline[];
  tone: Tone;
  /** How far in front of its layer (0.01 to 0.12): little struts of paper hold it there. Each card of a layer needs its own. */
  lift?: number;
  move?: Motion;
  /** Cards with the same word jump together when one of them is tapped. */
  part?: string;
  /** Who or what of the story this is, to say when somebody taps it. */
  called?: string;
  thick?: number;
  /** A soft shine round this spot when it is dark: at, how wide, how strong, which colour. */
  shine?: { at: [number, number]; wide: number; much: number; colour: string };
}
/** Everything that hangs on one fold. */
export interface Layer extends Sheet {
  cards: Card[];
}
export type Falls = 'rain' | 'snow' | 'leaves' | 'petals' | 'embers' | 'fireflies' | 'dust' | 'bubbles' | 'stars';
export type Drawn = 'waves' | 'grass' | 'boards' | 'tiles' | 'stones' | 'sand' | 'snow' | 'path' | 'rug' | 'clouds' | 'stars' | 'chart' | 'embers';

/** A rug over the crease. `wide` and `deep`: how much of a page it covers; `at`: how far to the front its middle lies. */
export interface Rug {
  colour: string;
  edge: string;
  wide: number;
  deep: number;
  at?: number;
  round?: boolean;
}

/** Paper of another colour that lies flat on the pages, such as the lines of a field: x as on the cards, and z to the front. */
export interface Flat {
  colour: string;
  shapes: Outline[];
}

export interface Scene {
  layers: Layer[];
  /** The two pages: the colour of the ground in front and at the back, and what is painted on it. */
  ground: { colour: string; far: string; /** For the glow, the ink or the stars in it. */ second?: string; drawn?: Drawn; rug?: Rug; flat?: Flat[]; /** The place has seen to the snow itself. */ snowed?: boolean };
  light: { dark: number; key: string; much: number; sky: string; floor: string; soft: number; behind: string };
  falls?: Falls;
  /** Where a lamp or a fire burns, in the book: x, y, z. */
  fire?: { at: [number, number, number]; colour: string; much: number };
}

/** A strip of a place where somebody or something can be put down. */
export interface Row {
  z: number;
  /** How high the ground is there, at this x. */
  on: (x: number) => number;
  /** How far away it looks, 0 to 1: colours fade with it. */
  far: number;
  /** How high a grown-up is there; about 0.36 in front, 0.2 far away. */
  tall: number;
  /** What is taken already: from, to. Things are put beside it. */
  taken?: [number, number][];
  /** From here to there one stands clear, whatever is just in front: up on a balcony or on top of a heap. */
  clear?: [number, number];
}
/** A place without anybody in it: the background, the ground, and room for the story. */
export interface Setting {
  layers: Layer[];
  ground: Scene['ground'];
  rows: { back?: Row; middle: Row; front: Row; /** In the air: birds, a balloon. `on` is how high. */ air?: Row; /** Over their heads, where somebody can walk upside down. */ ceiling?: Row };
  falls?: Falls;
  fire?: Scene['fire'];
  /** The light of the place itself, where that isn't the light of the day (a cave, the sea floor). */
  light?: Partial<Scene['light']>;
}
