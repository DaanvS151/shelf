/** Where somebody is who doesn't stand on the ground: at a window, on a balcony, in a tree, in a balloon. As in furniture.ts: `behind` goes first, `over` comes over them. */
import { blob } from './faces';
import { hand, type Body } from './body';
import type { Pose } from './pose';
import { BRASS, DEEP, elbowOf, HIDE, IRON, legsOf, PAGE, PALE, SEAM, STEEL, VELVET, WOOD, type Draw } from './rides';
import { dim, lit, type Paper, type Pen } from './shape';

const PLASTER: Paper = '#dfc49c';
const STONE: Paper = '#a59d92';
const STONE_DARK: Paper = '#827b74';
const BRICK: Paper = '#b4694b';
const TILE: Paper = '#a24c38';
/** The room behind a window: neither so dark that hair is lost in it nor so light that a face is. */
const ROOM: Paper = '#6d8b92';
const SHUTTER: Paper = '#46705d';
const IVY: Paper = '#55794a';
const IVY_LIGHT: Paper = '#7b9b5b';
const BARK: Paper = '#6b4a35';
const LEAVES: Paper = '#4f7447';
const LEAF: Paper = '#73995b';
const ROSE: Paper = '#b9475a';
const PINK: Paper = '#dc8f9b';
const STRAW: Paper = '#d8ae55';
const STRAW_DARK: Paper = '#b1853a';
const STRAW_LIGHT: Paper = '#ecca7c';
const HEMP: Paper = '#c9a468';
const TWIST: Paper = '#8d6a3a';

/** Next to a grown-up: what one looks over is lower for a child. */
export const tallOf = (b: Body) => b.build.torso / 196;
export const box = (x: number, y: number, u: number, v: number) => `${x},${y}! ${u},${y}! ${u},${v}! ${x},${v}!`;
export const leaf = (x: number, y: number, deg: number, long = 18) => { const a = (deg * Math.PI) / 180; const [c, s] = [Math.cos(a), Math.sin(a)]; const at = (u: number, v: number) => `${(x + u * c - v * s).toFixed(1)},${(y + u * s + v * c).toFixed(1)}`; return `${at(0, 0)}! ${at(long * 0.45, -long * 0.36)} ${at(long, 0)}! ${at(long * 0.45, long * 0.36)}`; };
export const wheel = (r: number, cx = 0, cy = 0) => Array.from({ length: 20 }, (_, n) => `${(cx + Math.cos((n * Math.PI) / 10) * r).toFixed(1)},${(cy + Math.sin((n * Math.PI) / 10) * r).toFixed(1)}`).join(' ');
/** A shoot of ivy up a wall: the stem, and leaves on both sides of it. */
export const ivy = (p: Pen, stem: [number, number][], long = 24) => {
  p.line(DEEP, stem.map(([x, y]) => `${x},${y},4`).join(' '));
  const at: [number, number, number][] = [];
  for (let n = 1; n < stem.length; n++) { const [[a, b], [c, e]] = [stem[n - 1], stem[n]]; const many = Math.max(2, Math.round(Math.hypot(c - a, e - b) / 17)); for (let k = 0; k < many; k++) at.push([a + ((c - a) * k) / many, b + ((e - b) * k) / many, (n * 7 + k) % 5]); }
  const cut = (sort: number) => at.filter((_, n) => n % 3 === sort || (sort === 0 && n % 3 === 2)).map(([x, y, n], i) => leaf(x, y, i % 2 ? -30 + n * 9 : 210 - n * 9, long - n * 1.6));
  p.add(IVY, ...cut(0)).add(IVY_LIGHT, ...cut(1));
};
/** Bricks where the plaster has come off. */
const bare = (p: Pen, x: number, y: number) => p.at({ x, y }, (q) => q.add(dim(PLASTER), '-34,-20 -8,-30 22,-24 38,-6 30,18 4,28 -24,22 -40,4').add(BRICK, box(-26, -18, -4, -8), box(0, -18, 22, -8), box(-32, -4, -14, 6), box(-10, -4, 14, 6), box(18, -4, 30, 6), box(-22, 10, 0, 19), box(4, 10, 20, 19)));
/** Geraniums: all the leaves on one sheet, and all the flowers on one. */
const geraniums = (p: Pen, ...all: [number, number, number][]) => {
  const at = (make: (n: number, q: Pen) => void) => all.forEach(([x, y, size], n) => p.at({ x, y, size }, (q) => make(n, q)));
  at((_, q) => q.add(IVY, leaf(0, 0, -150, 30), leaf(0, 0, -100, 32), leaf(4, 0, -60, 30), leaf(6, 2, -20, 26), leaf(-2, 2, 175, 26)));
  at((_, q) => q.dots(ROSE, 9, [-14, -30], [8, -36], [24, -22]));
  at((_, q) => q.dots(PINK, 5, [-16, -33], [6, -39], [22, -25]));
};
const eaves = (p: Pen, from: number, to: number, y: number) => {
  const many = Math.round((to - from) / 40);
  const w = (to - from) / many;
  p.add(dim(TILE), box(from - 6, y - 30, to + 6, y - 6)).add(TILE, ...Array.from({ length: many }, (_, n) => `${from + n * w + 1},${y - 30}! ${from + (n + 1) * w - 1},${y - 30}! ${from + (n + 1) * w - 1},${y - 4} ${from + (n + 0.5) * w},${y + 7} ${from + n * w + 1},${y - 4}`));
};
/** The way into a room: dark, with a curtain on both sides. */
const inside = (p: Pen, from: number, to: number, top: number, low: number) => {
  const m = (from + to) / 2;
  p.add(PAGE, `${from - 14},${low}! ${from - 14},${top + 34}! ${from + 26},${top - 6} ${m},${top - 20} ${to - 26},${top - 6} ${to + 14},${top + 34}! ${to + 14},${low}!`);
  p.add(ROOM, `${from},${low}! ${from},${top + 38}! ${from + 32},${top + 6} ${m},${top - 6} ${to - 32},${top + 6} ${to},${top + 38}! ${to},${low}!`);
};
const curtain = (p: Pen, x: number, way: 1 | -1, top: number, low: number) => p.at({ x, flip: way < 0 }, (q) => {
  const mid = top + (low - top) * 0.62;
  q.add('#c98a5a', `0,${top + 34}! 26,${top + 10} 52,${top}! 50,${top + 60} 36,${mid - 24} 14,${mid}! 26,${mid + 40} 24,${low}! 0,${low}!`).fold('#a86d42', `34,${top + 14},2 30,${top + 70},4 10,${mid - 6},6`, `14,${top + 30},2 14,${top + 80},3 5,${mid - 10},4`).line(BRASS, `0,${mid + 2},6 18,${mid - 2},6`);
});

/** From where they lean on it down to the ground, and up to the eaves. */
const SILL = -62;
const FALL = 252;
const window: { behind: Draw; over: Draw } = {
  behind: (p, b) => p.at({ size: tallOf(b) }, (q) => {
    q.add(PLASTER, box(-190, -432, 236, SILL + 14)).add(dim(PLASTER), box(214, -432, 236, SILL + 14));
    bare(q, -148, -394);
    inside(q, -92, 134, -396, SILL + 8);
    curtain(q, -92, 1, -402, SILL + 6);
    curtain(q, 134, -1, -402, SILL + 6);
    // The shutters stand open against the wall.
    for (const [x, u] of [[-178, -110], [152, 220]]) q.add(SHUTTER, box(x, -372, u, SILL + 4)).add(dim(SHUTTER), box(x + 9, -360, u - 9, -224), box(x + 9, -210, u - 9, SILL - 8)).line(lit(SHUTTER), ...[-344, -324, -304, -284, -264, -244, -194, -174, -154, -134, -114, -94].map((y) => `${x + 14},${y},6 ${u - 14},${y},6`));
    eaves(q, -196, 242, -436);
  }),
  over: (p, b) => p.at({ size: tallOf(b) }, (q) => {
    q.add(PLASTER, box(-190, SILL + 8, 236, FALL)).add(dim(PLASTER), box(214, SILL + 8, 236, FALL), `-132,${SILL + 26}! 174,${SILL + 26}! 166,${SILL + 44}! -124,${SILL + 44}!`);
    q.add(STONE, box(-196, 196, 242, FALL)).add(STONE_DARK, box(-196, 240, 242, FALL), box(-122, 198, -117, 240), box(-34, 198, -29, 240), box(58, 198, 63, 240), box(150, 198, 155, 240));
    bare(q, 132, 122);
    ivy(q, [[-156, 240], [-164, 170], [-140, 104], [-158, 30], [-172, -20]]);
    ivy(q, [[-140, 104], [-104, 74], [-78, 78]], 20);
    // The sill, and a box with flowers on two brackets under it.
    q.add(STONE, `-126,${SILL}! 168,${SILL}! 176,${SILL + 9} 168,${SILL + 19}! -126,${SILL + 19}! -134,${SILL + 9}`);
    q.line(IRON, `-60,${SILL + 24},6 -60,${SILL + 74},6 -30,${SILL + 84},6`, `112,${SILL + 24},6 112,${SILL + 74},6 82,${SILL + 84},6`);
    geraniums(q, [-66, SILL + 50, 0.92], [-24, SILL + 50, 1.04], [22, SILL + 50, 0.94], [68, SILL + 50, 1.06], [106, SILL + 50, 0.9]);
    q.add(WOOD, `-88,${SILL + 46}! 136,${SILL + 46}! 128,${SILL + 82}! -80,${SILL + 82}!`).line(PALE, `-78,${SILL + 56},3 126,${SILL + 56},3`);
    q.add(IVY_LIGHT, leaf(-40, SILL + 48, 70, 30), leaf(-34, SILL + 48, 110, 24), leaf(48, SILL + 48, 80, 32), leaf(90, SILL + 48, 100, 26));
  }),
};

/** From the floor of the balcony to the ground. */
const BALCONY = 196;
const balcony: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const k = tallOf(b);
    const low = ground + BALCONY * k;
    p.add(PLASTER, box(-206, -418, 214, low)).add(dim(PLASTER), box(192, -418, 214, low));
    bare(p, 142, -352);
    bare(p, -120, ground + 96);
    inside(p, -98, 116, -384, ground);
    curtain(p, -98, 1, -390, ground);
    curtain(p, 116, -1, -390, ground);
    p.add(STONE, box(-212, low - 44, 220, low), ...[0, 1, 2, 3, 4, 5].map((n) => box(-212, -410 + n * 96, n % 2 ? -178 : -190, -368 + n * 96))).add(STONE_DARK, box(-212, low - 12, 220, low), box(-126, low - 42, -121, low - 12), box(-20, low - 42, -15, low - 12), box(92, low - 42, 97, low - 12));
    ivy(p, [[176, low - 6], [184, ground + 90], [160, ground + 44], [176, ground - 40], [152, ground - 120], [172, -80], [150, -160], [166, -230]]);
    eaves(p, -212, 220, -422);
  },
  over: (p, b, ground) => {
    const top = -34 * tallOf(b);
    p.add(STONE_DARK, ...[-176, 186].map((x) => { const s = x < 0 ? 1 : -1; return `${x},${ground + 18}! ${x + s * 66},${ground + 18}! ${x + s * 58},${ground + 40} ${x + s * 28},${ground + 50} ${x + s * 20},${ground + 84} ${x},${ground + 96}!`; }));
    p.add(STONE, box(-236, ground - 2, 246, ground + 12), box(-224, ground + 12, 234, ground + 26)).add(STONE_DARK, box(-224, ground + 20, 234, ground + 26));
    // Wrought iron: straight bars, with a ring in every other opening.
    const at = Array.from({ length: 12 }, (_, n) => -220 + n * 41);
    p.line(IRON, ...at.map((x) => `${x},${top + 8},6 ${x},${ground},6`));
    // two rings above each other that reach from bar to bar
    for (const x of at.filter((_, n) => n % 2 === 0 && n < 11)) for (const u of [-1, 1]) p.open(IRON, blob(x + 20.5, (top + ground) / 2 + u * 21, 21, 21), blob(x + 20.5, (top + ground) / 2 + u * 21, 16, 16));
    p.line(IRON, `-222,${top + 34},5 232,${top + 34},5`, `-222,${ground - 24},5 232,${ground - 24},5`).dots(BRASS, 5.5, ...at.filter((_, n) => n % 2 === 0 && n < 11).map((x): [number, number] => [x + 20.5, (top + ground) / 2]));
    p.line(IRON, `-228,${top},13 238,${top},13`).dots(BRASS, 10, [-226, top - 12], [236, top - 12]);
    // Pots hang on the rail, and what grows in them hangs down.
    geraniums(p, [-160, top + 4, 1.25], [170, top + 4, 1.25]);
    for (const x of [-160, 170]) {
      p.add(BRICK, `${x - 34},${top + 2}! ${x + 36},${top + 2}! ${x + 28},${top + 40}! ${x - 26},${top + 40}!`).add(BRICK, box(x - 38, top - 4, x + 40, top + 8)).add(IVY_LIGHT, leaf(x - 20, top + 6, 96, 40), leaf(x + 2, top + 6, 80, 50), leaf(x + 24, top + 6, 100, 36));
    }
  },
};

/** From the foot that stands lowest to the ground. */
const LADDER = 186;
/** On a pair of steps, that needs no wall to lean on. */
const ladder: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const k = legsOf(b);
    const low = ground + LADDER * k;
    const top = 14 * k;
    // Where the front of it is, so far down.
    const at = (y: number) => 78 * k - ((y - top) / (low - top)) * 168 * k;
    p.line(DEEP, `${98 * k},${top + 6},15 ${246 * k},${low - 6},15`).line(dim(WOOD), `${74 * k},${top + 6},15 ${212 * k},${low - 6},15`).line(DEEP, `${150 * k},${low - 96},10 ${190 * k},${low - 96},10`, `${114 * k},${low - 220},10 ${146 * k},${low - 220},10`);
    p.line(HEMP, `${at(low - 120) + 40},${low - 120},5 ${60 * k},${low - 96},5 ${156 * k},${low - 110},5`);
    p.line(DEEP, `${at(top) + 34},${top},15 ${at(low) + 34},${low - 6},15`);
    for (let y = ground + LADDER * k - 62; y > top + 20; y -= 62 * k) p.add(PALE, `${at(y) - 16},${y}! ${at(y) + 26},${y - 10}! ${at(y) + 52},${y - 10}! ${at(y) + 22},${y}!`).add(dim(PALE), `${at(y) - 16},${y}! ${at(y) + 22},${y}! ${at(y) + 52},${y - 10}! ${at(y) + 52},${y - 2}! ${at(y) + 22},${y + 9}! ${at(y) - 16},${y + 9}!`);
    p.line(WOOD, `${at(top)},${top},16 ${at(low)},${low - 6},16`).line(lit(WOOD), `${at(top) - 3},${top + 20},3 ${at(low) - 3},${low - 20},3`);
    p.add(PALE, `${50 * k},${top - 12}! ${132 * k},${top - 18}! ${140 * k},${top - 8}! ${132 * k},${top + 2}! ${50 * k},${top + 4}!`).add(dim(PALE), `${50 * k},${top - 4}! ${138 * k},${top - 8}! ${132 * k},${top + 2}! ${50 * k},${top + 4}!`).dots(IRON, 6, [86 * k, top + 12]);
  },
  over: () => {},
};

/** From the feet that hang down to the ground. */
const TREE = 172;
const tree: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const low = ground + TREE * legsOf(b);
    p.add(BARK, `-262,${low}! -222,${low - 34} -196,${low - 90} -192,60 -202,-60 -196,-190 -220,-330! -128,-330! -126,-200 -118,-90 -112,10 -104,40! -108,110 -104,${low - 96} -84,${low - 36} -40,${low}! -110,${low - 12} -150,${low}!`).add(dim(BARK), `-128,-330! -126,-200 -118,-90 -112,10 -104,40! -108,110 -104,${low - 96} -84,${low - 36} -40,${low}! -110,${low - 12}! -134,${low - 70} -138,60 -140,-80 -150,-200`);
    p.line(BARK, '-150,-220,34 -96,-310,28 -30,-372,20 60,-400,12', '-170,-240,34 -230,-320,26 -290,-370,16');
    // The branch they sit on, with a twig that goes up again.
    p.add(BARK, '-130,34! -60,26 40,28 130,20 216,-8 262,-34! 258,-20 224,14 140,46 50,58 -40,60 -92,84 -112,130!').add(dim(BARK), '-112,130! -92,84 -40,60 50,58 140,46 224,14 258,-20! 224,2 140,32 50,44 -44,46 -100,66!').line(BARK, '196,6,14 226,44,10 262,62,6', '214,-2,12 250,-60,9 258,-100,5');
    p.line(DEEP, `-176,${low - 60},3 -168,60,5 -174,-60,3`, `-146,${low - 84},3 -148,120,4 -156,30,3`, '-172,-90,3 -164,-150,4 -170,-220,3').add(DEEP, '-164,-14 -150,-28 -138,-10 -146,14 -160,12').add('#3b281d', '-159,-10 -150,-20 -143,-8 -149,8 -157,7');
    // Leaves behind the head, and in front of the trunk.
    p.add(LEAVES, '-356,-330 -372,-388 -330,-430 -280,-440 -236,-482 -170,-476 -120,-500 -50,-488 -10,-506 60,-486 110,-468 170,-452 200,-404 236,-366 222,-318 176,-302 130,-322 96,-300 40,-318 -20,-296 -66,-322 -110,-292 -160,-300 -204,-276 -250,-300 -300,-286');
    p.add(dim(LEAVES), '222,-318! 176,-302 130,-322 96,-300 40,-318 -20,-296 -66,-322 -110,-292 -160,-300 -204,-276 -250,-300 -300,-286 -356,-330! -290,-326 -210,-320 -120,-332 -30,-340 60,-350 150,-346');
    p.add(LEAVES, ...[[-352, -340, 150], [-330, -300, 120], [-262, -296, 100], [-190, -290, 80], [-128, -300, 100], [-40, -300, 76], [36, -312, 104], [108, -304, 80], [186, -306, 60], [226, -330, 20], [238, -372, -20], [-300, -436, 220], [-182, -478, 250], [-14, -500, 280], [116, -466, 290], [204, -420, 320], [-372, -386, 190]].map(([x, y, a]) => leaf(x, y, a, 34)));
    p.add(LEAF, '-318,-378 -278,-410 -236,-394 -224,-362 -262,-346 -300,-352', '-176,-430 -130,-458 -84,-440 -72,-410 -112,-394 -156,-400', '10,-440 60,-460 112,-438 120,-408 76,-396 28,-406', '136,-366 170,-388 202,-366 192,-340 158,-338', '-60,-380 -24,-396 10,-378 -6,-358 -44,-358', ...[[-340, -400, 200], [-262, -330, 70], [-206, -446, 250], [-100, -346, 40], [-20, -440, 300], [40, -350, 60], [104, -350, 120], [168, -420, 330], [212, -350, 20]].map(([x, y, a]) => leaf(x, y, a, 26)));
    p.add(LEAVES, '222,-128 214,-158 240,-178 262,-196 286,-172 306,-146 290,-120 262,-106 238,-108').add(LEAF, '238,-146 258,-172 280,-150 266,-130');
  },
  over: (p, b, ground) => {
    p.add(LEAVES, '232,34 246,16 276,20 304,34 314,62 296,84 264,90 238,72').add(LEAF, '250,44 270,34 290,50 276,68 256,64').add(LEAF, leaf(150, 40, 70, 30), leaf(160, 38, 40, 26)).add(LEAVES, leaf(-64, 58, 96, 30), leaf(-58, 56, 60, 26));
    // A bird sits at the end of it.
    p.at({ x: 196, y: -6, flip: true }, (q) => q.add('#5b7f9a', '-8,-6! -26,-12 -44,-2! -28,-22 -12,-36 0,-54 16,-60 28,-50! 38,-46! 28,-41! 26,-24 14,-8').add('#e0a46a', '6,-8 24,-22 27,-40! 14,-38 2,-26').dots(IRON, 2.8, [18, -50]).line(IRON, '2,-8,3 0,4,3', '10,-8,3 10,4,3'));
    const low = ground + TREE * legsOf(b);
    p.add(IVY, `-232,${low}! -226,${low - 28} -216,${low - 6}! -206,${low - 40} -196,${low - 6}! -184,${low - 30} -178,${low}!`, `-78,${low}! -70,${low - 26} -60,${low - 6}! -50,${low - 34} -40,${low - 4}! -30,${low - 22} -26,${low}!`);
  },
};

/** From the feet that hang down to the ground. */
const WALL = 112;
/** An old garden wall, broken off on one side. */
const wall: Draw = (p, b, ground) => {
  const low = ground + WALL * legsOf(b);
  p.add(STONE_DARK, `-236,${low}! -236,34! 214,34! 210,90! 222,96! 218,160! 234,166! 230,${low}!`);
  // Stones of all sizes, row by row.
  const high = 38;
  const rows = Math.floor((low - 46) / high);
  const tall = (low - 46) / rows;
  const cut: string[][] = [[], [], []];
  for (let r = 0; r < rows; r++) {
    const y = 46 + r * tall;
    const to = r < 1 ? 206 : r < 3 ? 212 : 224;
    for (let x = -231 - (r % 2) * 22, n = r * 3; x < to; n++) {
      const w = [62, 48, 74, 54, 40, 68][n % 6];
      const [u, v] = [Math.max(-231, x), Math.min(to, x + w - 5)];
      if (v - u > 12) cut[(n * 5 + r) % 3].push(`${u + 3},${y + 1} ${(u + v) / 2},${y} ${v - 3},${y + 2} ${v},${y + tall / 2} ${v - 2},${y + tall - 6} ${(u + v) / 2},${y + tall - 5} ${u + 2},${y + tall - 6} ${u},${y + tall / 2}`);
      x += w;
    }
  }
  p.add(STONE, ...cut[0]).add('#b3aa9c', ...cut[1]).add('#968d85', ...cut[2]);
  p.add('#c2b9aa', '-250,24! -92,24! -90,42! -250,44!', '-88,24! 66,24! 68,42! -86,42!', '70,24! 226,26! 230,42! 72,42!').add(STONE_DARK, '-250,38! -90,37! -90,43! -250,45!', '-86,37! 68,37! 68,43! -86,43!', '72,37! 229,38! 230,43! 72,43!');
  p.add(IVY_LIGHT, '-250,28! -236,18 -214,16 -190,21 -170,18 -150,25! -180,32 -210,40 -226,34 -244,46', '150,27! 170,17 196,19 226,27! 214,40 190,34 172,38');
  ivy(p, [[-214, low], [-204, low - 60], [-222, low - 110], [-200, 60], [-186, 40]]);
  ivy(p, [[196, low], [186, low - 50], [202, low - 96]], 22);
  p.add(IVY, `120,${low}! 128,${low - 30} 138,${low - 6}! 148,${low - 42} 158,${low - 6}! 168,${low - 28} 174,${low}!`, `-130,${low}! -122,${low - 26} -112,${low - 6}! -102,${low - 36} -94,${low}!`).dots(PINK, 7, [148, low - 44], [-102, low - 38]).dots(PAGE, 6, [128, low - 32]);
};

const CHAIR = 150;
/** Under their feet, the back of it behind them. */
const perch: Draw = (p, b, ground) => {
  const k = tallOf(b);
  const low = ground + CHAIR * k;
  p.line(dim(WOOD), `-58,${ground + 8},10 -50,${low - 6},8`, `66,${ground + 8},10 56,${low - 6},8`, `-54,${ground + 76},7 58,${ground + 76},7`);
  p.line(WOOD, `-108,${ground - 176},9 -100,${ground - 160},13 -88,${ground - 40},13 -84,${ground + 20},13 -96,${low - 5},10`, `78,${ground + 10},13 88,${low - 5},10`, `-90,${ground + 90},7 84,${ground + 90},7`);
  p.line(WOOD, `-80,${ground - 158},9 -66,${ground - 30},9 -62,${ground},9`).add(WOOD, `-110,${ground - 184}! -76,${ground - 178}! -72,${ground - 146}! -104,${ground - 150}!`).line(PALE, `-90,${ground - 146},5 -78,${ground - 40},5 -74,${ground},5`);
  p.add(WOOD, `-94,${ground - 2}! 84,${ground - 2}! 92,${ground + 6} 86,${ground + 20}! -94,${ground + 20}!`).add(dim(WOOD), `-95,${ground + 12}! 90,${ground + 12}! 86,${ground + 20}! -94,${ground + 20}!`).add(VELVET, `-82,${ground - 2}! -74,${ground - 11} 66,${ground - 11} 76,${ground - 2}!`);
};

/** With one end that goes up, as doctors have it, and Romans at table. */
const couch: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const k = legsOf(b);
    const to = 326 * k;
    p.add(WOOD, ...[-176, -40, to - 34].map((x) => `${x - 9},${ground - 66}! ${x + 11},${ground - 66}! ${x + 8},${ground - 52} ${x + 15},${ground - 38} ${x + 5},${ground - 22} ${x + 8},${ground - 6} ${x + 8},${ground}! ${x - 6},${ground}! ${x - 6},${ground - 6} ${x - 3},${ground - 22} ${x - 13},${ground - 38} ${x - 6},${ground - 52}`));
    p.add(HIDE, `-116,30! -152,-20 -182,-84 -212,-136 -246,-150 -262,-128 -248,-104 -232,-88! -214,-40 -210,20 -214,68! ${to},68! ${to + 12},52 ${to + 8},32 ${to - 8},24! -60,24!`);
    p.add(dim(HIDE), `-232,-88! -214,-40 -210,20 -214,68! ${to},68! ${to + 12},52! -120,54 -176,44 -186,-20 -204,-76!`).line(SEAM, `-236,-134,3 -214,-122,4 -186,-74,4 -158,-20,4 -124,34,4 -70,40,4 ${to - 20},40,3`);
    p.dots(SEAM, 5, [-196, -58], [-176, -6], [-148, 46], [-70, 54], [20, 54], [110, 54], [200, 54]).add(WOOD, `-222,64! ${to + 6},64! ${to + 6},82! -222,82!`).add(dim(WOOD), `-222,75! ${to + 6},75! ${to + 6},82! -222,82!`).dots(BRASS, 6, [-212, 73], [to - 4, 73]);
    // A cushion behind the back.
    p.add('#c7a35c', '-206,-160! -150,-176 -116,-160! -96,-106 -92,-52! -134,-36 -164,-44! -190,-100').add(dim('#c7a35c'), '-164,-44! -134,-36 -92,-52! -98,-84 -140,-62 -172,-70').line(PAGE, '-190,-152,4 -156,-162,4 -126,-152,4');
  },
  over: (p, b) => {
    const to = 326 * legsOf(b);
    p.add('second', `${to - 74},22! ${to - 40},14 ${to - 4},22! ${to + 14},40 ${to + 10},86 ${to + 16},118! ${to - 60},122! ${to - 70},80`).fold('second-', `${to - 50},24,2 ${to - 46},70,4 ${to - 48},118,8`, `${to - 14},28,2 ${to - 8},70,4 ${to - 8},118,8`).line('second-', ...[-54, -40, -26, -12, 2, 14].map((x) => `${to + x},120,4 ${to + x - 1},132,3`));
  },
};

/** The floor of it above the ground, and the roof. */
const RED: Paper = '#b3302b';
const PANE: Paper = '#b9d3d2';
const booth: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const top = -372 * tallOf(b);
    const [from, to] = [-122, 146];
    p.add(dim(RED), box(from, top, to, ground + 6));
    const [cols, rows] = [3, 7];
    const [w, h] = [(to - from - 44) / cols, (ground - 74 - top - 14) / rows];
    p.add(PANE, ...Array.from({ length: cols * rows }, (_, n) => { const [x, y] = [from + 22 + (n % cols) * w, top + 14 + Math.floor(n / cols) * h]; return box(x + 3, y + 3, x + w - 3, y + h - 3); }));
    p.add('#d8e8e5', ...[0, 4, 8, 13].map((n) => { const [x, y] = [from + 22 + (n % cols) * w, top + 14 + Math.floor(n / cols) * h]; return `${x + 8},${y + h - 8}! ${x + 8},${y + h - 24}! ${x + w - 26},${y + 8}! ${x + w - 10},${y + 8}!`; }));
    // The telephone itself on the wall in front of them.
    p.at({ x: 100, y: -150 * tallOf(b) }, (q) => {
      q.add(IRON, '-34,-64! 30,-64! 34,-56! 34,70! 26,78! -30,78! -34,70!').add('#4a4c57', box(-26, -56, 26, -14)).add(STEEL, box(-20, 44, 18, 66), box(-24, -48, 8, -40)).open(PAGE, wheel(22, -2, 16), wheel(8, -2, 16)).dots(IRON, 2.6, [-2, 1], [9, 5], [13, 16], [9, 27], [-2, 31], [-13, 27], [-17, 16]).dots(BRASS, 5, [18, -44]);
    });
    p.add('#4b3a34', box(from + 4, ground - 6, to - 4, ground + 8));
  },
  over: (p, b, ground) => {
    const top = -372 * tallOf(b);
    const [from, to] = [-122, 146];
    const m = (from + to) / 2;
    p.add(RED, box(from - 6, top - 6, from + 18, ground + 8), box(to - 18, top - 6, to + 6, ground + 8)).add(lit(RED), box(from - 1, top, from + 4, ground), box(to - 13, top, to - 8, ground)).add(dim(RED), box(to - 1, top - 4, to + 6, ground + 8));
    // The cap: the light with the word on it, and a roof with round corners.
    p.add(RED, `${from - 14},${top - 2}! ${from - 14},${top - 66}! ${from - 4},${top - 70} ${from + 6},${top - 92} ${m - 50},${top - 112} ${m},${top - 117} ${m + 50},${top - 112} ${to - 6},${top - 92} ${to + 4},${top - 70} ${to + 14},${top - 66}! ${to + 14},${top - 2}!`);
    p.add(dim(RED), box(from - 14, top - 10, to + 14, top + 2), `${from + 6},${top - 66}! ${to - 6},${top - 66}! ${to - 6},${top - 72}! ${from + 6},${top - 72}!`).add(PAGE, box(from + 12, top - 52, to - 12, top - 20));
    p.at({ x: m, y: top - 36 }, (q) => WORD(q));
    p.add(BRASS, `${m - 15},${top - 80}! ${m - 19},${top - 100}! ${m - 9},${top - 91}! ${m},${top - 105}! ${m + 9},${top - 91}! ${m + 19},${top - 100}! ${m + 15},${top - 80}!`);
    p.add('#5d5550', box(from - 18, ground + 8, to + 18, ground + 28)).add(dim(RED), box(from - 12, ground - 4, to + 12, ground + 10));
    p.line(BRASS, `${from + 6},${-60},7 ${from + 6},${-14},7`);
  },
};
/** What is written in it stays readable when the whole figure is turned round. */
export const INK: Paper = '#25232e';
/** TELEPHONE, as one sees it from across the street. */
const WORD = (p: Pen) => {
  const strokes: Record<string, string[]> = {
    T: ['-6,-9,4 6,-9,4', '0,-9,4 0,9,4'], E: ['-5,-9,4 -5,9,4', '-5,-9,4 5,-9,4', '-5,0,4 4,0,4', '-5,9,4 5,9,4'], L: ['-5,-9,4 -5,9,4', '-5,9,4 5,9,4'],
    P: ['-5,-9,4 -5,9,4', '-5,-8,4 4,-8,4 5,-3,4 3,1,4 -4,1,4'], H: ['-5,-9,4 -5,9,4', '5,-9,4 5,9,4', '-5,0,4 5,0,4'], O: ['-6,0,4 -4,-8,4 2,-9,4 6,-2,4 5,7,4 -1,9,4 -6,4,4 -6,0,4'], N: ['-5,9,4 -5,-9,4', '-5,-8,4 5,8,4', '5,9,4 5,-9,4'],
  };
  'TELEPHONE'.split('').forEach((c, n) => p.at({ x: (n - 4) * 22 }, (q) => q.line(INK, ...strokes[c])));
};

/** Where the bottom of the basket is, how far it is off the ground, and where the balloon begins. */
const BASKET = 112;
const MOUTH = -404;
const balloon: { behind: Draw; over: Draw } = {
  behind: (p, b) => p.at({ size: tallOf(b) }, (whole) => {
    // Rather broad than high, so that a page has room for all of it.
    whole.at({ y: MOUTH * 0.14, size: 0.86, wide: 1.1 }, (q) => {
    // Seven bands from the mouth to the top, wide in the middle and narrow at the sides.
    const at = [-1, -0.8, -0.48, -0.16, 0.16, 0.48, 0.8, 1];
    const side: [number, number][] = [[46, MOUTH], [96, MOUTH - 58], [166, MOUTH - 150], [204, MOUTH - 250], [186, MOUTH - 344], [122, MOUTH - 412], [0, MOUTH - 440]];
    const gore = (f: number, g: number) => `${side.map(([r, y], n) => `${(6 + r * f).toFixed(1)},${y}${n === 0 || n === 6 ? '!' : ''}`).join(' ')} ${side.slice(0, -1).reverse().map(([r, y], n) => `${(6 + r * g).toFixed(1)},${y}${n === 5 ? '!' : ''}`).join(' ')}`;
    q.add('#c43f36', gore(-1, 1)).add('#8d2826', gore(0.8, 1)).add('#f4e6c8', gore(at[1], at[2]), gore(at[3], at[4]), gore(at[5], at[6]));
    // A band with stars round the middle of it, and swags under that.
    const belt = (y: number, h: number, r: number) => `${6 - r},${y}! ${6 - r * 0.5},${y + 13} 6,${y + 18} ${6 + r * 0.5},${y + 13} ${6 + r},${y}! ${6 + r - 3},${y + h}! ${6 + r * 0.5},${y + h + 14} 6,${y + h + 19} ${6 - r * 0.5},${y + h + 14} ${6 - r + 3},${y + h}!`;
    q.add('#2f5f7c', belt(MOUTH - 270, 58, 203)).add(BRASS, belt(MOUTH - 276, 8, 202), belt(MOUTH - 212, 8, 197));
    const star = (x: number, y: number, k: number) => Array.from({ length: 10 }, (_, n) => { const [a, r] = [(n * Math.PI) / 5 - Math.PI / 2, n % 2 ? 6.5 : 16]; return `${(x + Math.cos(a) * r * k * (1 - Math.abs(x - 6) / 420)).toFixed(1)},${(y + Math.sin(a) * r * k).toFixed(1)}!`; }).join(' ');
    q.add('#ffe2a0', star(-150, MOUTH - 230, 1), star(-78, MOUTH - 224, 1.1), star(6, MOUTH - 221, 1.2), star(90, MOUTH - 224, 1.1), star(162, MOUTH - 230, 1));
    q.add(BRASS, ...[-0.8, -0.48, -0.16, 0.16, 0.48].map((f, n) => { const [a, c] = [6 + 176 * f, 6 + 176 * [-0.48, -0.16, 0.16, 0.48, 0.8][n]]; const y = MOUTH - 176; return `${a},${y}! ${(a + c) / 2},${y + 26} ${c},${y}! ${c - 3},${y + 8} ${(a + c) / 2},${y + 38} ${a + 3},${y + 8}`; }));
    });
    whole.add('#7b5a3a', `${-44},${MOUTH - 8}! 56,${MOUTH - 8}! 46,${MOUTH + 12}! -34,${MOUTH + 12}!`).line(HEMP, `-26,${MOUTH + 10},4 -72,-24,4`, `38,${MOUTH + 10},4 92,-24,4`);
    whole.add(DEEP, '-110,-26! 124,-26! 118,10! -104,10!');
  }),
  over: (p, b) => p.at({ size: tallOf(b) }, (q) => {
    q.line(HEMP, `-38,${MOUTH + 6},5 -112,-26,5`, `50,${MOUTH + 6},5 126,-26,5`);
    q.add('#b98149', `-116,-20! 130,-20! 118,${BASKET - 16} 104,${BASKET}! -90,${BASKET}! -104,${BASKET - 16}`).add(dim('#b98149'), `96,-18! 130,-20! 118,${BASKET - 16} 104,${BASKET}! 78,${BASKET}! 88,40`, `-104,${BASKET - 22}! 118,${BASKET - 22}! 104,${BASKET}! -90,${BASKET}!`);
    // Woven: short strokes, every row next to those of the last.
    const weave: string[] = [];
    for (let r = 0; r < 7; r++) for (let x = -96 + (r % 2) * 15 + r * 1.4; x < 108 - r * 2; x += 30) weave.push(`${x},${2 + r * 14},4 ${x + 8},${-1 + r * 14},5 ${x + 16},${2 + r * 14},4`);
    q.line('#d9a769', ...weave).line('#8c5a2c', ...[-60, 6, 74].map((x) => `${x},-12,4 ${x * 0.92},${BASKET - 4},4`));
    q.line(HIDE, '-120,-26,16 134,-26,16').line(SEAM, '-112,-29,3 126,-29,3');
    for (const x of [-78, 92]) q.line(HEMP, `${x},-20,4 ${x},14,4`).add('#cdb88e', `${x - 7},14! ${x + 7},14! ${x + 20},34 ${x + 19},62 ${x},72 ${x - 19},62 ${x - 20},34`).add(dim('#cdb88e'), `${x + 5},14! ${x + 7},14! ${x + 20},34 ${x + 19},62 ${x},72! ${x + 9},50`).line(TWIST, `${x - 8},18,4 ${x + 8},18,4`);
  }),
};

/** How wide the rope goes round somebody at this height, and how it is wound. */
const bound = (p: Pen, from: number, to: number, y: number, times: number) => {
  for (let n = 0; n < times; n++) { const v = y + n * 12; p.line(HEMP, `${from},${v},10 ${(from + to) / 2},${v + 7},10 ${to},${v - 3},10`).line(TWIST, ...Array.from({ length: 6 }, (_, k) => { const x = from + ((to - from) * (k + 0.5)) / 6; const u = v + 6 - Math.abs(k - 2.5) * 2; return `${x - 4},${u + 3},2 ${x + 4},${u - 4},2`; })); }
};
const post: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const top = -b.build.torso - 172 * tallOf(b);
    p.add(BARK, `-42,${ground + 10}! -38,${top + 30} -42,${top + 8}! -30,${top - 6}! 0,${top - 12}! 16,${top + 2}! 14,${top + 40} 20,${ground + 10}!`).add(dim(BARK), `0,${top - 12}! 16,${top + 2}! 14,${top + 40} 20,${ground + 10}! -4,${ground + 10}! -4,${top + 60}`).add('#c39a66', `-42,${top + 8}! -30,${top - 6}! 0,${top - 12}! 16,${top + 2}! -8,${top + 12}`).line(DEEP, `-24,${top + 40},3 -20,${top + 110},5 -26,${top + 170},3`);
    p.add(STONE_DARK, `-92,${ground + 12}! -80,${ground - 16} -50,${ground - 22} -34,${ground + 12}!`, `10,${ground + 12}! 20,${ground - 14} 52,${ground - 18} 74,${ground + 12}!`).add(STONE, `-64,${ground + 12}! -52,${ground - 8} -22,${ground - 10} -10,${ground + 12}!`, `-14,${ground + 12}! 0,${ground - 4} 24,${ground - 4} 34,${ground + 12}!`);
  },
  over: (p, b) => {
    const [t, w] = [b.build.torso, b.build.wide];
    p.at({ x: b.chest.x, y: b.chest.y, rot: b.chest.rot }, (q) => { const h = (b.her ? 46 : 62) * w; bound(q, -h, h + 1, t * 0.42, 3); });
    bound(p, -44 * w, 48 * w, b.build.thigh * 0.62, 3);
    p.line(HEMP, `${-38 * w},${b.build.thigh * 0.62 + 30},8 ${-52 * w},${b.build.thigh * 0.62 + 66},7 ${-44 * w},${b.build.thigh * 0.62 + 104},6`);
  },
};

/** They look over it: down to where the ground is, and up to under the eyes. */
const CRATE = 92;
const crate: { over: Draw } = {
  over: (p, b, ground) => {
    const top = b.head.y! + 14 * b.build.head;
    const [from, to] = [b.head.x! - 150, b.head.x! + 118];
    const m = (from + to) / 2;
    p.add(WOOD, box(from, top, to, ground));
    const rows = 5;
    const h = (ground - top - 8) / rows;
    for (let n = 0; n < rows; n++) p.add(n % 2 ? PALE : '#c79c66', box(from + 6, top + 6 + n * h, to - 6, top + n * h + h));
    p.line(dim(PALE), ...Array.from({ length: rows }, (_, n) => { const y = top + 6 + n * h + h * 0.4; const x = from + 50 + ((n * 67) % 120); return `${x},${y},2 ${x + 34},${y + 3},3 ${x + 70},${y},2`; }));
    p.add('#a87a48', box(from - 4, top - 8, from + 24, ground), box(to - 24, top - 8, to + 4, ground), `${from + 24},${ground - 38}! ${to - 42},${top + 8}! ${to - 24},${top + 8}! ${to - 24},${top + 26}! ${from + 42},${ground - 8}! ${from + 24},${ground - 8}!`, box(from - 8, top - 10, to + 8, top + 12), box(from - 4, ground - 22, to + 4, ground));
    p.add(dim('#a87a48'), box(to - 6, top - 8, to + 4, ground), box(from - 8, top + 6, to + 8, top + 12), box(from - 4, ground - 7, to + 4, ground)).dots(IRON, 4, [from + 10, top + 1], [to - 10, top + 1], [from + 10, ground - 12], [to - 10, ground - 12]);
    p.at({ x: m - 40, y: (top + ground) / 2 - 24, rot: -4 }, (q) => q.line('dark', '-18,20,6 -18,-18,6', '-18,-18,6 -30,-4,5', '-18,-18,6 -6,-4,5', '12,20,6 12,-18,6', '12,-18,6 0,-4,5', '12,-18,6 24,-4,5', '-32,28,6 26,28,6'));
    // The fingers hold on to the edge of it.
    for (const [x, of] of [[b.head.x! - 92, 'skin'], [b.head.x! + 78, 'skin-']] as const) { hand(p, [x, top - 10], 4, 'flat', b.build.high < 0.8 ? 0.8 : 0.9, of); }
    p.at({ x: to + 34, y: ground }, (q) => q.add('#8a5a34', '-32,0! -42,-46 -34,-94! 40,-94! 48,-46 38,0!').add('#a87145', '-14,0! -20,-46 -14,-94! 6,-94! 8,-46 6,0!').line(IRON, '-39,-72,9 4,-66,9 45,-72,9', '-39,-22,9 4,-16,9 43,-22,9').add('#6b4327', '-34,-94! 0,-88 40,-94! 0,-101'));
  },
};

const COACHES: Record<string, [paint: Paper, deep: Paper]> = { red: ['#7a2430', '#571822'], blue: ['#2b4f66', '#1c394c'] };
/** The hood down behind them, and a lamp at the front. `mid`: how far the wheels are apart, half of it. */
export const coach = (of: string, size: number, x = 0): { behind: Draw; over: Draw } => {
  const [paint, deep] = COACHES[of] ?? COACHES.red;
  const wheelAt = (q: Pen, cx: number, cy: number, r: number) => q.at({ x: cx, y: cy }, (w) => {
    const spokes = Array.from({ length: 6 }, (_, n) => { const a = ((n * 30 + 12) * Math.PI) / 180; const [c, s] = [Math.cos(a) * (r - 5), Math.sin(a) * (r - 5)]; return `${-c},${-s},6 ${c},${s},6`; });
    w.line('#c9a24a', ...spokes).open('#c9a24a', wheel(r - 5), wheel(r - 14)).open(IRON, wheel(r), wheel(r - 6)).dots(deep, r * 0.18, [0, 0]).dots(BRASS, r * 0.08, [0, 0]);
  });
  return {
    behind: (p) => p.at({ x, size }, (q) => {
      // The hood in folds, the seat with buttons, and the step for the driver.
      q.add(IRON, '-236,-46! -262,-70 -268,-106 -246,-132 -214,-138 -178,-124 -150,-96 -132,-46!').add('#43444f', '-240,-52! -252,-78 -246,-108 -228,-124! -234,-100 -224,-52!', '-206,-52! -212,-90 -200,-128! -190,-124 -194,-90 -186,-52!').line(BRASS, '-226,-126,4 -206,-54,4', '-168,-118,4 -166,-54,4');
      q.add('#a5714b', '-146,-20! -150,-84 -138,-112 -112,-116 -96,-100 -84,-20!', '132,-20! 150,-78 166,-86 180,-76! 178,-20!').dots('#caa07a', 4, [-128, -92], [-120, -64], [-112, -36], [-106, -90], [-100, -60]);
      q.add(deep, '-170,-24! 190,-24! 180,40! -160,40!');
      q.line(IRON, '206,40,10 262,-10,9 268,-58,8').add('#a5714b', '212,-66! 302,-66! 306,-54! 296,-48! 212,-48!').line(IRON, '290,-10,8 330,-22,8 340,-44,7', '296,-60,5 298,-92,5 226,-92,5');
    }),
    over: (p) => p.at({ x, size }, (q) => {
      q.line(IRON, '-170,96,9 -60,112,9 60,112,9 232,92,9').line('#c9a24a', '232,90,9 330,72,8 452,66,7');
      q.add(paint, '-232,-56! -196,-52 -168,-40 -150,-14 -96,-4 -30,-2! 36,-2! 96,-4 146,-12 176,-36 214,-44! 218,-10 206,34 170,72 110,90 -60,92 -140,82 -190,50 -224,0').add(dim(paint), '-214,20! -120,46 40,50 214,14! 206,34 170,72 110,90 -60,92 -140,82 -190,50');
      q.line(deep, '-28,2,4 -26,50,4 -14,90,4', '40,2,4 42,50,4 34,90,4').line(BRASS, '-228,-50,5 -196,-46,5 -170,-34,5 -152,-8,5 -96,2,5 36,4,5 98,2,5 150,-6,5 180,-30,5 212,-38,5').line(BRASS, '24,30,6 34,30,6', '-170,18,3 -110,34,3 -50,38,3', '62,38,3 120,32,3 180,14,3');
      q.at({ x: 6, y: 34 }, (r) => r.add(BRASS, '0,-16! 12,-13 14,0 8,12 0,18! -8,12 -14,0 -12,-13').add(deep, '0,-9! 7,-7 8,0 0,10! -8,0 -7,-7'));
      q.at({ x: 196, y: -66 }, (r) => r.line(IRON, '2,34,6 0,20,6').add(IRON, '-13,20! 13,20! 16,-18! 0,-34! -16,-18!').add('#ffd98a', '-9,16! 9,16! 11,-15! -11,-15!').add(PAGE, '-3,12! 3,12! 4,-8! 0,-14 -4,-8!'));
      q.line(IRON, '18,96,7 14,124,7', '44,96,7 48,124,7').add(IRON, '4,122! 58,122! 58,130! 4,130!');
      q.line(IRON, '-196,72,10 -150,60,9 -104,72,10', '188,66,10 232,56,9 276,66,10');
      wheelAt(q, -150, 114, 82);
      wheelAt(q, 234, 128, 68);
      // The mudguards.
      q.line(IRON, '-246,96,8 -226,46,12 -174,18,13 -122,22,13 -78,52,11', '162,100,8 182,64,11 226,48,12 272,58,11 304,92,8');
    }),
  };
};
/** Where the seat is above the ground. */
export const COACH = 196;
const carriage = (when: 'behind' | 'over'): Draw => (p, b, ground, pose) => coach(pose.coat ?? 'red', legsOf(b))[when](p, b, ground, pose);

/** From the rung their feet are on to the ground. */
const STOOL = 74;
/** The high desk of a clerk, with a sloping top, and a stool to it. */
const clerk: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const low = ground + STOOL * legsOf(b);
    p.line(dim(WOOD), `-34,36,9 -52,${low - 5},9`, `28,36,9 42,${low - 5},9`).line(WOOD, `-46,36,12 -76,${low - 5},11`, `42,36,12 70,${low - 5},11`, `-66,${ground - 2},9 62,${ground - 2},9`, `-58,${ground - 56},7 52,${ground - 56},7`);
    p.add(WOOD, '-64,28! 56,28! 62,34 56,42! -64,42! -70,34').add(HIDE, '-62,29! -54,18 48,18 56,29!');
  },
  over: (p, b, ground) => {
    const low = ground + STOOL * legsOf(b);
    const k = legsOf(b);
    const [from, to] = [78, 78 + 214 * k];
    const top = elbowOf(b) + 24;
    const end = top - 46;
    p.add(dim(WOOD), box(from + 22, top + 30, from + 38, low), box(to - 38, top + 30, to - 24, low)).add(WOOD, box(from + 4, top + 26, from + 22, low), box(to - 22, top + 26, to - 4, low), box(from + 8, low - 62, to - 8, low - 48));
    p.add(WOOD, `${from},${top + 4}! ${to},${end + 6}! ${to},${top + 62}! ${from},${top + 62}!`).add(PALE, `${from + 14},${top + 22}! ${to - 14},${top + 22}! ${to - 14},${top + 52}! ${from + 14},${top + 52}!`).add(dim(WOOD), box(from, top + 54, to, top + 62)).dots(BRASS, 5, [(from + to) / 2, top + 37]);
    p.add('#8a5c39', `${from - 10},${top}! ${to + 8},${end}! ${to + 10},${end + 12}! ${from - 8},${top + 13}!`);
    // The top is level behind the slope: there stand the ink, the candle and the books.
    p.add(WOOD, `${to - 4},${end}! ${to + 62},${end}! ${to + 62},${end + 12}! ${to - 4},${end + 12}!`, `${to},${end + 10}! ${to + 54},${end + 10}! ${to + 54},${top + 62}! ${to},${top + 62}!`, box(to + 38, top + 60, to + 54, low)).add(dim(WOOD), box(to + 44, end + 14, to + 54, top + 62));
    p.at({ x: to + 14, y: end }, (q) => q.add(IRON, '-15,0! -17,-14 -7,-22! -7,-28! 7,-28! 7,-22! 17,-14 15,0!').add('#4f7f95', '2,-26! 0,-60 14,-92 32,-108! 32,-80 20,-54 7,-26!').line(PAGE, '3,-28,2 10,-64,2 28,-98,1'));
    p.at({ x: to + 44, y: end }, (q) => q.add(BRASS, '-15,0! 15,0! 10,-7! 4,-9! 4,-20! -4,-20! -4,-9! -10,-7!').add('#efe0bb', box(-6, -58, 6, -18)).add('#e07a2c', '0,-60! -9,-72 -4,-86 1,-96! 5,-84 10,-72').add('#ffd36b', '0,-61! -5,-70 0,-82! 5,-70'));
    // A ledger lies open on the slope.
    p.at({ x: (from + to) / 2 + 2, y: (top + end) / 2, rot: (Math.atan2(end - top, to - from) * 180) / Math.PI }, (q) => {
      const w = 82 * k;
      q.add('#7e3431', `${-w - 6},2! ${w + 6},2! ${w + 2},-9! ${-w - 2},-9!`).add(PAGE, `${-w},-6! ${-w + 6},-18 -30,-22 0,-10! 30,-24 ${w - 6},-20 ${w},-6!`).line('#b9ab8d', `${-w + 14},-14,2 -16,-15,2`, `16,-16,2 ${w - 14},-15,2`).add('#b8402f', '2,-10! 8,-10! 12,14! 6,10! 1,14!');
    });
  },
};

/** How high they sit on it. */
const HEAP = 78;
const straw: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const low = ground + HEAP * legsOf(b);
    p.add(STRAW_DARK, `-292,${low}! -270,${low - 46} -226,${low - 78} -190,-6 -140,-32 -80,-20 -20,6 60,14 150,20 220,44 262,${low - 50} 300,${low}!`);
    p.add(STRAW, `-276,${low}! -246,${low - 44} -200,14 -146,-16 -90,-6 -20,18 70,24 150,32 214,58 252,${low - 34} 280,${low}!`);
    p.line(STRAW_LIGHT, '-226,40,2 -196,10,4 -160,-10,2', '-150,2,2 -120,-24,4 -96,-44,2', '-250,70,2 -230,38,4 -222,14,2', '180,48,2 214,34,4 244,34,2', '-110,8,2 -84,-14,4 -50,-22,2').line(STRAW_DARK, '-200,58,2 -170,34,4 -134,26,2', '170,60,2 200,66,4 232,84,2');
    p.line(STRAW, '-200,2,5 -226,-22,3', '-168,-20,5 -186,-48,3', '-120,-22,5 -116,-54,3', '232,48,5 262,28,3', '-250,40,5 -282,30,3');
  },
  over: (p, b, ground) => {
    const low = ground + HEAP * legsOf(b);
    p.add(STRAW, `-262,${low}! -250,${low - 34} -204,${low - 52} -150,34 -96,26 -40,38 20,32 80,46 140,42 196,56 236,${low - 32} 270,${low}!`);
    p.add(STRAW_LIGHT, `-226,${low}! -200,${low - 34} -140,${low - 44} -80,${low - 34} -30,${low - 46} 40,${low - 34} 110,${low - 42} 180,${low - 28} 220,${low}!`);
    p.line(STRAW_DARK, '-190,62,2 -160,48,4 -128,50,2', '-90,48,2 -60,58,4 -26,56,2', '20,52,2 54,60,4 92,58,2', '130,56,2 160,68,4 196,72,2', `-150,${low - 26},2 -110,${low - 18},4 -76,${low - 24},2`, `-20,${low - 22},2 24,${low - 14},4 66,${low - 22},2`, `110,${low - 20},2 140,${low - 12},4 176,${low - 16},2`);
    p.line(STRAW, '-150,40,5 -168,14,3', '-108,34,5 -100,4,3', '-46,42,5 -62,18,3', '120,48,5 138,20,3', '170,56,5 198,34,3', '40,40,5 52,18,3', `240,${low - 30},5 276,${low - 44},3`, `-240,${low - 26},5 -284,${low - 30},3`).line(STRAW_LIGHT, '-130,44,4 -126,14,2', '86,48,4 104,28,2', '-20,40,4 -8,20,2', '196,62,4 222,52,2');
  },
};

export const STANDS: Record<string, { behind?: Draw; over?: Draw }> = {
  window, balcony, ladder, branch: tree, wall: { behind: wall }, perch: { behind: perch }, couch, booth, balloon, post, crate, carriage: { behind: carriage('behind'), over: carriage('over') }, clerk, straw,
};
/** How far down the ground is, for who doesn't show the feet: they are in the basket, or behind the wall. */
export function lowOf({ seat, by }: Pose, b: Body): number | undefined {
  if (by === 'window') return FALL * tallOf(b);
  if (by === 'balloon') return BASKET * tallOf(b);
  if (by === 'crate') return CRATE * tallOf(b);
  if (seat === 'carriage') return COACH * legsOf(b);
  if (seat === 'couch') return 158;
  return undefined;
}
/** How far the ground is under their feet. */
export function dropOf({ seat, by }: Pose, b: Body): number {
  if (by === 'balcony') return BALCONY * tallOf(b);
  if (by === 'perch') return CHAIR * tallOf(b);
  if (by === 'booth') return 26;
  const high = by === 'ladder' ? LADDER : by === 'straw' ? HEAP : by === 'clerk' ? STOOL : seat === 'branch' ? TREE : seat === 'wall' ? WALL : 0;
  return high * legsOf(b);
}
