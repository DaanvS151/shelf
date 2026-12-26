/** What a single story needs: a cart with a child in it, a waggon with all one has, a rope over the square, ice on the river. As in aboard.ts and props.ts; 0,0 is between the hips. */
import { above, type Aboard } from './aboard';
import type { Body } from './body';
import { BRASS, DEEP, HIDE, IRON, legsOf, PAGE, PALE, STEEL, WOOD } from './rides';
import { dim, lit, type Paper, type Pen } from './shape';
import { box, leaf, tallOf, wheel } from './stands';

type Draw = (p: Pen, b: Body, ground: number) => void;
const [RED, RED_DARK, RED_LIGHT]: Paper[] = ['#b5392f', '#852722', '#d0604c'];
const [HEMP, TWIST]: Paper[] = ['#c9a468', '#8d6a3a'];
const CREAM: Paper = '#eadcbc';

/** A rope with its twist, from here to there. */
const roped = (p: Pen, [ax, ay]: [number, number], [bx, by]: [number, number], wide = 9): void => {
  const many = Math.round(Math.hypot(bx - ax, by - ay) / 26);
  p.line(HEMP, `${ax},${ay},${wide} ${bx},${by},${wide}`);
  p.line(TWIST, ...Array.from({ length: many }, (_, n) => { const t = (n + 0.5) / many; const [x, y] = [ax + (bx - ax) * t, ay + (by - ay) * t]; return `${x - 4},${y + 3},2 ${x + 4},${y - 3},2`; }));
};
/** Of tin, on rubber tyres. Where it stands behind them; the child in it comes between the two halves. */
const CART_AT = -318;
const littleCart: { behind: Draw; over: Draw; last: Draw } = {
  behind: (p, b, ground) => p.at({ x: CART_AT * tallOf(b), y: ground, size: tallOf(b) }, (q) => void q.dots(IRON, 34, [-74, -36], [92, -36]).add(RED_DARK, '-138,-124! 142,-124! 128,-62! -124,-62!')),
  // The shaft from the axle straight up over the shoulder and into the hand.
  over: (p, b, ground) => {
    const [k, [x, y]] = [tallOf(b), b.near.wrist];
    const [fx, fy, sx, sy] = [(CART_AT + 122) * k, ground - 70 * k, b.near.shoulder[0] - 14, b.near.shoulder[1] - 34];
    p.line(IRON, `${fx},${fy},10 ${sx},${sy},9`, `${sx - 1},${sy + 2},9 ${sx + 12},${sy - 5},9 ${(sx + x) / 2 + 12},${(sy + y) / 2 - 14},9 ${x + 12},${y - 8},9`, `${x + 2},${y - 32},10 ${x + 22},${y + 16},10`);
  },
  last: (p, b, ground) => p.at({ x: CART_AT * tallOf(b), y: ground, size: tallOf(b) }, (q) => {
    q.line(IRON, '-96,-54,9 -96,-34,9', '100,-54,9 100,-34,9', '-104,-48,9 110,-48,9').add(IRON, wheel(40, -96, -40), wheel(40, 100, -40));
    q.add(RED_DARK, '-144,-108! 148,-108! 136,-60! -132,-60!').add(RED, '-146,-118! 150,-118! 144,-86! -140,-86!').add(CREAM, wheel(25, -96, -40), wheel(25, 100, -40), '-142,-112! 146,-112! 145,-106! -141,-106!');
    for (const x of [-96, 100]) q.at({ x, y: -40 }, (w) => void w.line(IRON, '-20,0,4 20,0,4', '-10,-17,4 10,17,4', '10,-17,4 -10,17,4').dots(RED, 10, [0, 0]));
  }),
};

/** From where one sits down to the ground. */
const LOAD = 330;
const [YELLOW, YELLOW_DARK, YELLOW_LIGHT]: Paper[] = ['#d9a53c', '#a5782a', '#ecc76e'];
/** Everything out of a house, on a yellow waggon with springs; whoever comes along sits on the bedding. */
const BLUE: Paper = '#5f7f9a';
const waggon: Aboard = {
  low: (b) => LOAD * legsOf(b),
  behind: (p, b) => p.at({ size: legsOf(b) }, (q) => {
    // The clock, a table, and a chair upside down on it.
    q.line(WOOD, '-196,60,9 -204,-94,8', '-112,56,9 -108,-60,8', '196,150,10 204,-120,9 212,-206,8').add(DEEP, '-318,-150! -308,-182 -276,-196 -244,-182 -234,-150!', box(-306, -152, -246, 150));
    q.line(PALE, '-214,40,12 -90,40,12', '-226,-10,8 -218,-150,7', '-172,-10,8 -168,-150,7', '-140,-10,8 -134,-116,7', '-228,-8,12 -134,-8,12', '-221,-96,5 -171,-96,5', '-223,-52,5 -172,-52,5', '-222,4,7 -232,62,7', '-176,4,7 -180,64,7');
    q.add(WOOD, box(-290, -70, -262, 96), box(-176, 62, 96, 152)).dots(PAGE, 21, [-276, -118]).line(IRON, '-276,-118,3 -276,-132,3', '-276,-118,3 -266,-112,3', '210,-200,7 250,-226,7 286,-210,6', '284,-212,4 284,-186,4');
    // The bird in its cage, hung out over the front.
    q.add(YELLOW_LIGHT, '262,-92! 256,-112 270,-128 290,-122! 304,-112! 292,-106 290,-90 274,-80! 250,-68!').dots(IRON, 3, [284, -116]);
    q.line(BRASS, '-276,-58,3 -276,30,3', '-130,62,7 -130,150,7', '50,62,7 50,150,7', '240,-76,4 326,-76,4', '238,-52,4 238,-120,4 252,-158,4 284,-182,4', '330,-52,4 330,-120,4 316,-158,4 284,-182,4', '261,-52,3 261,-126,3 270,-160,3 284,-180,3', '307,-52,3 307,-126,3 298,-160,3 284,-180,3', '284,-52,3 284,-180,3', '238,-112,3 330,-112,3').add(BRASS, box(230, -56, 338, -42), box(-52, 78, -28, 102)).dots(BRASS, 9, [-276, 36], [284, -188]);
    // The bedding they sit on, over a chest, and a plant that had to come too.
    q.add(CREAM, '-186,64! -196,44 -186,22! 96,22! 108,42 98,64!').add(RED, '-150,24! -158,6 -140,-6 -96,-8 -76,4 -80,24!', box(-250, 118, -206, 152)).line(BLUE, ...[-160, -124, -88, -52, -16, 20, 56, 86].map((x) => `${x},27,7 ${x},60,7`));
    q.add('#4f7447', leaf(-228, 120, -140, 42), leaf(-228, 120, -100, 46), leaf(-226, 120, -62, 44), leaf(-224, 122, -24, 36), leaf(-232, 122, -170, 36)).dots(RED_LIGHT, 8, [-240, 78], [-218, 70], [-202, 88]);
    // The waggon itself: boards between red posts, springs, and shafts down to the ground.
    q.line(YELLOW_DARK, '196,250,9 316,254,8 446,300,7').add(YELLOW_DARK, '-346,146! 236,146! 218,240! -324,240!').line(YELLOW, '170,262,11 290,268,10 420,316,9').add(YELLOW, '-350,144! 240,144! 236,170! -346,170!', '-342,177! 234,177! 230,202! -338,202!', '-336,209! 228,209! 222,234! -330,234!').line(YELLOW_LIGHT, '-344,149,4 234,149,4');
    q.line(RED, '-318,142,12 -302,238,12', '-160,142,12 -156,238,12', '26,142,12 26,238,12', '208,142,12 196,238,12');
    // Pans on hooks along the side.
    q.line(IRON, '-336,246,10 220,246,10', '-296,254,6 -230,274,7 -164,254,6', '-296,282,6 -230,264,7 -164,282,6', '100,254,6 156,272,7 212,254,6', '-240,170,4 -240,190,4', '-66,170,4 -66,186,4').dots(IRON, 24, [-240, 212]).line('#b9653a', '-40,192,7 -8,190,6').add('#b9653a', '-98,186! -34,186! -42,222 -66,230 -90,222');
    for (const [x, r, many, turn] of [[-230, 86, 6, 9], [150, 72, 5, 20]]) q.at({ x, y: LOAD - r }, (w) => {
      w.add(IRON, wheel(r)).add(CREAM, wheel(r * 0.78));
      w.line(YELLOW_DARK, ...Array.from({ length: many }, (_, n) => { const a = ((n * (180 / many) + turn) * Math.PI) / 180; const [c, s] = [Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82]; return `${-c},${-s},6.5 ${c},${s},6.5`; })).open(YELLOW_DARK, wheel(r - 7), wheel(r * 0.78)).dots(RED, r * 0.2, [0, 0]).dots(IRON, r * 0.08, [0, 0]);
    });
  }),
  // What is left of the blanket hangs over the edge beside them.
  over: (p, b) => p.at({ size: legsOf(b) }, (q) => void q.add(BLUE, '-104,18! -52,10 -40,22! -44,88! -58,80! -70,92! -84,82! -100,90!').line(CREAM, '-102,66,5 -44,64,5')),
};

/** A horn as large as an arm, of gold with writing on it, on a strap over the shoulder: the bell behind, the mouth in front. */
const horn: Draw = (p, b) => p.at({ x: b.near.elbow[0] + 26, y: b.near.elbow[1] - 4, rot: 6, size: 1.02 }, (q) => {
  q.line(HIDE, '-96,-26,8 -20,-92,8 34,-104,8').line(HIDE, '92,20,7 60,-60,8 30,-104,8');
  q.add('#d3a13a', '-196,-96! -150,-58 -96,-22 -30,6 40,16 104,10 156,-8! 162,4! 110,30 40,46 -40,44 -116,28 -190,2 -236,-20!').add(dim('#d3a13a'), '162,4! 110,30 40,46 -40,44 -116,28 -190,2 -236,-20! -228,-34! -170,-10 -96,12 -30,28 40,30 108,20').add('#efcf7c', '-176,-72! -120,-32 -60,-4 0,10! -50,2 -120,-24 -186,-62!');
  q.add('#8a5f1f', '-238,-14 -246,-34 -230,-72 -206,-98 -190,-100 -196,-70 -214,-34').add('#4a3018', '-230,-24 -228,-50 -208,-80 -198,-86 -206,-58 -220,-32');
  q.line('#f4e2a8', '-106,-28,7 -122,24,7', '-34,4,7 -40,44,7', '56,14,7 60,44,7').line('#8a5f1f', '-92,-8,3 -84,8,3 -76,-2,3 -68,14,3', '-20,18,3 -8,32,3 4,18,3 16,34,3 28,20,3').add('#b98a34', '154,-14! 178,-20! 184,6! 160,10!');
});

/** Between two masts, over the heads of all who look up. */
const highRope: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const low = ground + b.pose.up! / (b.pose.small ?? 1);
    const y = ground + 4;
    for (const s of [-1, 1]) {
      const x = s * 430;
      roped(p, [x, y - 20], [s * 556, low - 6], 7);
      p.line(WOOD, `${s * 548},${low - 26},9 ${s * 566},${low},9`);
      const tall = (low - y + 66) / 17;
      p.add(CREAM, box(x - 12, y - 66, x + 12, low)).add(RED, ...Array.from({ length: 16 }, (_, n) => { const v = low - n * tall; return `${x - 12},${v}! ${x + 12},${v - tall}! ${x + 12},${v - tall * 1.5}! ${x - 12},${v - tall / 2}!`; }));
      // Red and cream round the mast, a pennant at the top, and a board to step off from.
      p.add(RED, `${x + 4},${y - 70}! ${x + 74},${y - 54}! ${x + 4},${y - 34}!`).dots(BRASS, 11, [x, y - 78]);
      p.add(PALE, box(x - 46, y + 8, x + 46, y + 22)).line(WOOD, `${x - 38},${y + 22},7 ${x - 6},${y + 66},7`, `${x + 38},${y + 22},7 ${x + 6},${y + 66},7`);
    }
    // A ladder up the one on the left.
    const from = low - 4;
    p.line(PALE, `-490,${from},7 -452,${y + 14},6`, `-446,${from},7 -420,${y + 14},6`, ...Array.from({ length: Math.floor((from - y - 40) / 46) }, (_, n) => { const t = (n + 0.6) * 46 / (from - y - 14); return `${-490 + 38 * t},${from - (from - y - 14) * t},5 ${-446 + 26 * t},${from - (from - y - 14) * t},5`; }));
    p.line(HEMP, `-430,${y - 6},9 -200,${y - 1},9 0,${y + 2},9 200,${y - 1},9 430,${y - 6},9`).line(TWIST, ...Array.from({ length: 34 }, (_, n) => { const x = -420 + n * 25.4; const v = y + 2 - (x / 430) ** 2 * 8; return `${x - 4},${v + 3},2 ${x + 4},${v - 3},2`; }));
  },
  over: (p, b) => { const y = (b.near.wrist[1] + b.far.wrist[1]) / 2 + 2; const x = (b.near.wrist[0] + b.far.wrist[0]) / 2; p.line(PALE, `${x - 340},${y + 40},8 ${x - 180},${y + 11},10 ${x},${y},11 ${x + 180},${y + 11},10 ${x + 340},${y + 40},8`).dots(RED, 11, [x - 342, y + 41], [x + 342, y + 41]); },
};

const [ICE, ICE_LIGHT, ICE_DARK, ICE_DEEP, STREAM]: Paper[] = ['#dfe7e8', '#f6f5ec', '#a9c3cf', '#6f9db4', '#3d6f8e'];
/** What they jump from and where they will land: two floes in dark water, broken off thick and blue. */
const floes: Draw = (p, b, ground) => {
  const low = ground + (b.pose.up ?? 0);
  p.at({ y: low }, (q) => {
    q.add(STREAM, '-392,-16! -300,-38 -120,-44 60,-40 240,-44 380,-34 446,-12! 420,14 300,26 80,30 -160,28 -330,20').line('#7fa5ba', '-60,-22,2 -20,-26,5 20,-22,2', '-40,4,2 10,0,5 60,6,2', '340,16,2 380,10,4 416,14,2', '-360,14,2 -320,18,4 -280,16,2');
    const slab = (x: number, w: number, y: number, tip: number) => q.at({ x, y, rot: tip }, (r) => {
      r.add(ICE_DEEP, `${-w},-14! ${w},-10! ${w * 0.94},22! ${w * 0.5},34! ${w * 0.12},24! ${-w * 0.3},36! ${-w * 0.92},20!`).add(ICE_DARK, `${-w},-14! ${w * 0.16},-6! ${w * 0.12},24! ${-w * 0.3},36! ${-w * 0.92},20!`);
      r.add(ICE, `${-w},-14! ${-w * 0.82},-34! ${-w * 0.36},-44! ${w * 0.24},-42! ${w * 0.72},-32! ${w},-10! ${w * 0.6},4! ${w * 0.1},6! ${-w * 0.5},2!`).add(ICE_LIGHT, `${-w * 0.8},-18! ${-w * 0.66},-32! ${-w * 0.24},-38! ${w * 0.3},-36! ${w * 0.6},-26! ${w * 0.1},-14! ${-w * 0.4},-8!`);
      r.line(ICE_DEEP, `${w * 0.3},-34,2 ${w * 0.24},-18,4 ${w * 0.36},-8,3 ${w * 0.3},2,2`);
    });
    slab(-250, 152, -20, 7);
    slab(300, 164, -14, -3);
    q.add(ICE, '-44,-30! -10,-40! 26,-32! 12,-20! -30,-20!', '96,6! 124,-2! 146,8! 118,18!', '-110,12! -76,4! -56,14! -88,22!').add(ICE_DARK, '-44,-30! -30,-20! 12,-20! 26,-32! 18,-10! -34,-8!');
    // What splashed up where they pushed off.
    q.add('#cfe0e4', '-150,-34! -154,-66 -144,-84! -136,-58 -130,-36!', '-122,-34! -112,-60 -98,-70! -102,-46 -104,-34!', '-172,-32! -186,-56 -196,-60! -188,-40 -184,-30!').dots('#cfe0e4', 5, [-126, -92], [-90, -84], [-176, -82]);
  });
};

/** Under the beams of the roof, as Noah's flood was expected: a kneading tub on ropes. */
const TUB = 380;
const hungTub: Aboard = {
  low: () => TUB,
  behind: (p) => {
    above(p, (q) => {
      q.add(WOOD, box(-330, -330, 330, -272)).add(lit(WOOD), box(-326, -328, 326, -318)).add(dim(WOOD), box(-330, -286, 330, -272)).line(DEEP, '-280,-302,4 -150,-299,4', '-40,-304,4 90,-301,4', '170,-298,4 280,-302,4').add(DEEP, box(-344, -334, -320, -268), box(320, -334, 344, -268));
      roped(q, [-262, -276], [-252, 0]);
      roped(q, [196, -276], [246, 0]);
    });
    p.add(DEEP, '-262,-4! 270,-4! 262,34! -254,34!');
    p.add('light', '-246,14! -258,-40 -238,-84 -190,-98 -140,-84 -108,-40 -104,14!').add('#d9ccb0', '-246,14! -258,-40 -250,-62! -226,-20 -170,-6 -110,-14! -104,14!');
  },
  over: (p) => {
    // The quilt over the knees.
    p.add('#5f7f9a', '-60,16! -44,-34 0,-56 60,-62 110,-84 160,-92 206,-70 232,-30 244,16!').add('#a8443a', '-20,14! -10,-46! 24,-60! 26,14!', '92,14! 94,-76! 128,-90! 136,14!').add(CREAM, '36,-10! 60,-34! 84,-10! 60,12!', '148,-26! 172,-52! 196,-26! 172,0!').line('#456178', '-46,-6,4 -30,-26,4', '206,-44,4 218,-10,4');
    const side = (f: number, g: number) => `${4 + 268 * f},6! ${4 + 268 * g},6! ${4 + 222 * g},152! ${4 + 222 * f},152!`;
    p.add(WOOD, side(-1, 1)).add('#94683f', ...[-0.98, -0.66, -0.3, 0.04, 0.38, 0.72].map((f) => side(f, f + 0.16))).line(DEEP, ...[-0.82, -0.5, -0.14, 0.2, 0.54, 0.88].map((f) => `${4 + 266 * f},10,3 ${4 + 224 * f},150,3`));
    p.add('#565b63', '-262,30! 270,30! 265,48! -257,48!', '-240,114! 248,114! 243,132! -235,132!').line(STEEL, '-260,33,3 268,33,3', '-238,117,3 246,117,3').add(DEEP, '-276,-6! 284,-6! 288,4 282,16! -274,16! -280,4', box(-224, 146, 232, 160));
    above(p, (q) => {
      roped(q, [-262, -276], [-226, 0]);
      roped(q, [196, -276], [214, 0]);
      q.line(HEMP, '-272,-334,9 -270,-268,9', '-256,-334,9 -254,-268,9', '188,-334,9 190,-268,9', '204,-334,9 206,-268,9');
    });
    p.line(HEMP, '-236,-10,10 -218,24,10', '-252,20,10 -212,20,10', '228,-10,10 214,24,10', '248,20,10 208,20,10');
    // The ladder they went up by, and an axe on a nail to cut the ropes with when the water comes.
    p.line(PALE, `150,${TUB},11 206,20,10`, `220,${TUB},11 268,20,10`, ...[0, 1, 2, 3, 4, 5].map((n) => `${158 + n * 8.4},${TUB - 34 - n * 54},8 ${226 + n * 7.2},${TUB - 34 - n * 54},8`));
  },
};

/** As high as the chest, with a large book open on it. Whoever leans over it lays the head there. */
const lectern: Aboard = {
  behind: (p, b, ground) => p.at({ size: tallOf(b) }, (q) => {
    const low = ground / tallOf(b);
    q.add(WOOD, `206,${low - 26}! 330,${low - 26}! 344,${low - 12}! 350,${low}! 186,${low}! 192,${low - 12}!`).add(dim(WOOD), `189,${low - 12}! 347,${low - 12}! 350,${low}! 186,${low}!`);
    q.add(WOOD, `250,-20! 288,-20! 284,40 294,70 284,100! 282,${low - 60}! 298,${low - 26}! 240,${low - 26}! 256,${low - 60}! 254,100! 244,70 254,40`).add(dim(WOOD), `272,-20! 288,-20! 284,40 294,70 284,100! 282,${low - 60}! 298,${low - 26}! 276,${low - 26}! 270,${low - 60}! 270,100! 278,70 270,40`).add(BRASS, box(248, 96, 290, 106), box(250, 34, 288, 42));
  }),
  over: (p, b) => p.at({ size: tallOf(b) }, (q) => {
    // The desk slopes up away from them.
    q.add(DEEP, '146,-6! 360,-80! 372,-66! 366,-50! 158,22! 148,12!').add(WOOD, '142,-14! 356,-88! 368,-74! 154,2!').line(lit(WOOD), '148,-12,3 354,-84,3');
    q.at({ x: 250, y: -52, rot: -19 }, (r) => {
      r.add('#6b2a2c', '-104,6! -104,-8! -4,-2! 4,-2! 108,-10! 108,6!').add(PAGE, '-98,-4! -96,-20 -50,-32 0,-14! 52,-34 100,-22 102,-6! 52,-10 0,-2! -50,-10').add(dim(PAGE), '-98,-4! -97,-10! -50,-18 0,-8! 52,-18 101,-12! 102,-6! 52,-10 0,-2! -50,-10').line(IRON, '-82,-21,2 -52,-25,3 -22,-19,2', '24,-21,2 54,-27,3 86,-22,2');
      r.add(RED, '58,-10! 70,-11! 72,34! 65,26! 58,34!');
    });
    // A candle burns on the corner of it.
    q.line(BRASS, '350,-84,8 350,-104,8', '336,-104,6 364,-104,6').add(CREAM, box(342, -150, 358, -106)).line(IRON, '350,-150,3 350,-158,3').add('#ffd98a', '350,-190! 341,-168 343,-156 350,-152 357,-156 359,-168').add('#e9a13c', '350,-174! 346,-164 350,-155 354,-164');
  }),
};

/** Whoever rides has it across the back, and the hands free for the reins: the barrel over the shoulder, the butt at the hip. */
const slung: Draw = (p, b) => {
  const [x, y] = b.near.shoulder;
  p.line(HIDE, `${x - 60},${y - 30},9 ${x - 14},${y - 24},10 ${x + 30},${y + 18},10 ${x + 34},${y + 80},10 ${x + 6},${y + 132},9`);
  p.at({ x: x - 36, y: y + 70, rot: -118, size: 1.3 }, (q) => q.line(IRON, '0,-7,11 206,-7,9', '4,6,4 14,17,4').add('#a86f3a', '-96,-12! -96,28! -26,13 10,10! 132,5! 132,-6! 0,-9').add('#c8935a', '-90,-7! -40,-6! -20,-4! -90,4!').line(IRON, '-95,-12,6 -95,27,6').add(BRASS, '78,-9! 88,-9! 88,7! 78,8!', '20,-10! 30,-10! 30,10! 20,10!'));
};

export const TALES: Record<string, Aboard> = { waggon, 'hung tub': hungTub, lectern };
export const TALE_PROPS: Record<string, { behind?: Draw; over?: Draw; last?: Draw }> = { 'little cart': littleCart, horn: { over: horn }, 'slung gun': { over: slung }, 'high rope': highRope, floes: { behind: floes } };
