/** What is printed on the two pages themselves: the ground under the story, and a border of plain paper round it. */
import { blend, lightOf, shift } from './colour';
import { between, dice, type Dice } from './draw';
import type { Rug, Scene } from './scene';

/** One looks along the page, so what is drawn on it is seen at a third of its depth: everything is drawn longer than it is. */
const WIDE = 1024;
/** The plain paper round the ground: at the sides, and in front and at the back, where one looks along it. */
const [SIDE, END] = [48, 62];
const PAGE = '#f3ead8';
const { PI, sin, cos, abs, max, min, round, floor } = Math;

type Pen = CanvasRenderingContext2D;
type Spot = readonly [number, number];
/** One page. x goes from the spine outwards on either page, y from the back to the front. */
interface Page {
  pen: Pen;
  w: number;
  h: number;
  side: 1 | -1;
  /** Other numbers on each page, and the same ones on both: for what goes on over the crease. */
  d: Dice;
  both: Dice;
  colour: string;
  far: string;
  /** For what is drawn in a second colour. */
  second: string;
  /** 0 by day, 1 at night. */
  dark: number;
  /** Under snow. */
  white: boolean;
}

/** This colour, and what is under it shines through. */
const thin = (colour: string, a: number) => colour + round(min(1, max(0, a)) * 255).toString(16).padStart(2, '0');
/** One brush of colour for many shapes at once: that is what makes it quick. */
function fill(pen: Pen, colour: string, shapes: () => void) {
  pen.fillStyle = colour;
  pen.beginPath();
  shapes();
  pen.fill();
}
function stroke(pen: Pen, colour: string, wide: number, lines: () => void) {
  pen.strokeStyle = colour;
  pen.lineWidth = wide;
  pen.beginPath();
  lines();
  pen.stroke();
}
/** Spots all over the page, no two on top of each other, those at the back first. */
function sown({ d, w, h }: Page, across: number, down: number, part = 1): { x: number; y: number; n: number }[] {
  const all: { x: number; y: number; n: number }[] = [];
  for (let r = 0, n = 0; r < down; r++) for (let c = 0; c < across; c++, n++) if (d() < part) all.push({ x: ((c + d()) / across) * w, y: ((r + 0.1 + d() * 0.8) / down) * h, n });
  return all;
}
/** A soft wavy line over both pages: how far to the front it is, at this x of this page. */
function wave({ both, w, h, side }: Page, y: number, high: number): (x: number) => number {
  const [p, q, f] = [both() * 7, both() * 7, between(both, 1.6, 2.6)];
  return (x) => y * h + high * (sin((side * x * f) / w + p) + 0.45 * sin((side * x * f * 2.3) / w + q));
}
const along = (pen: Pen, w: number, y: (x: number) => number, back = false) => {
  for (let n = 0; n <= 24; n++) {
    const x = ((back ? 24 - n : n) / 24) * w;
    if (n || back) pen.lineTo(x, y(x));
    else pen.moveTo(x, y(x));
  }
};
/** Sheets over each other from the back to the front, each with a pale edge that throws a little shadow. */
function sheets(page: Page, count: number, high: number, tone: (n: number) => string, edge = 0.3, shade = 0.16) {
  const { pen, w, h, colour } = page;
  for (let n = 0; n < count; n++) {
    const y = wave(page, 0.08 + (n + between(page.both, 0.2, 0.8)) / (count + 0.4), high);
    stroke(pen, thin(shift(colour, -0.22), shade), 26, () => along(pen, w, (x) => y(x) - 10));
    fill(pen, tone(n), () => {
      along(pen, w, y);
      pen.lineTo(w, h);
      pen.lineTo(0, h);
    });
    stroke(pen, thin(shift(colour, 0.14), edge), 8, () => along(pen, w, (x) => y(x) + 3));
  }
}
/** A ripple of a few crests, thin at both ends. */
function ripple(pen: Pen, x: number, y: number, long: number, thick: number, high: number, start: number) {
  const steps = 14;
  const at = (t: number) => y + high * sin(t * long * 0.032 + start);
  for (let n = 0; n <= steps; n++) (n ? pen.lineTo : pen.moveTo).call(pen, x + (n / steps - 0.5) * long, at(n / steps));
  for (let n = steps; n > 0; n--) pen.lineTo(x + (n / steps - 0.5) * long, at(n / steps) + thick * sin((PI * n) / steps));
}
/** A stroke that is thick in the middle and ends in two points. */
function sickle(pen: Pen, x: number, y: number, long: number, thick: number, bow: number) {
  pen.moveTo(x - long / 2, y);
  pen.quadraticCurveTo(x, y - bow, x + long / 2, y);
  pen.quadraticCurveTo(x, y - bow + thick * 2, x - long / 2, y);
}
/** One blade of grass: a foot, and a tip that bends over. */
function blade(pen: Pen, x: number, y: number, high: number, lean: number, wide: number) {
  pen.moveTo(x - wide, y);
  pen.quadraticCurveTo(x - wide * 0.4 + lean * 0.2, y - high * 0.6, x + lean, y - high);
  pen.quadraticCurveTo(x + wide * 0.9 + lean * 0.3, y - high * 0.5, x + wide, y);
}
const dot = (pen: Pen, x: number, y: number, r: number, squash = 1.7) => {
  pen.moveTo(x + r, y);
  pen.ellipse(x, y, r, r * squash, 0, 0, PI * 2);
};

/** Tufts, in a dark and two light greens. */
function tufts(page: Page, at: { x: number; y: number }[], size = 1) {
  const { pen, d, colour } = page;
  const all = at.map((spot) => ({ ...spot, high: between(d, 74, 140) * size, blades: Array.from({ length: 5 }, (_, k) => ({ x: ((k - 2) * 7 + between(d, -3, 3)) * size, lean: (k - 2) * between(d, 7, 13) * size, high: (1 - abs(k - 2) * 0.17) * between(d, 0.8, 1.1) })) }));
  fill(pen, thin(shift(colour, -0.2), 0.2), () => all.forEach(({ x, y, high }) => dot(pen, x + high * 0.06, y - 2, high * 0.24, 0.62)));
  for (const [k, tone] of [shift(colour, -0.13), shift(colour, -0.06, 1.05), shift(colour, 0.12, 1.05)].entries())
    fill(pen, thin(tone, [0.8, 0.85, 0.8][k]), () => all.forEach((t) => t.blades.forEach((b, n) => { if (n % 3 === k) blade(pen, t.x + b.x, t.y, t.high * b.high, b.lean, 5.2 * size); })));
}
/** Small flowers in twos and threes: a stalk, petals and a heart. */
function flowers(page: Page, at: { x: number; y: number }[]) {
  const { pen, d, both, colour, dark } = page;
  const seen = (c: string) => blend(c, colour, 0.14 + 0.38 * dark);
  const kinds = [['#fbf1d6', '#e0a83c'], [['#f0b7a6', '#e9c75a', '#c9b3e0', '#f3cf6a'][floor(both() * 4)], '#fbf1d6']];
  const all = at.flatMap(({ x, y }, n) => Array.from({ length: 2 + floor(d() * 3) }, () => ({ x: x + between(d, -40, 40), y: y + between(d, -64, 64), r: between(d, 5.2, 7.6), kind: n % 2 })));
  stroke(pen, thin(shift(colour, -0.13), 0.75), 3.2, () => all.forEach(({ x, y, r }) => { pen.moveTo(x, y); pen.lineTo(x + r * 0.4, y + r * 6); }));
  kinds.forEach(([petal, heart], k) => {
    const mine = all.filter((f) => f.kind === k);
    fill(pen, seen(petal), () => mine.forEach(({ x, y, r }) => { for (let n = 0; n < 5; n++) dot(pen, x + r * 0.95 * cos(n * 1.257), y + r * 1.75 * sin(n * 1.257), r * 0.72); }));
    fill(pen, seen(heart), () => mine.forEach(({ x, y, r }) => dot(pen, x, y, r * 0.55)));
  });
}
/** Pebbles with their light side to the lamp. */
function pebbles(page: Page, at: { x: number; y: number }[], tone: string, big = 1) {
  const { pen, d, side } = page;
  const all = at.map((s) => ({ ...s, r: between(d, 5, 12) * big }));
  fill(pen, thin(shift(tone, -0.24), 0.35), () => all.forEach(({ x, y, r }) => dot(pen, x + side * r * 0.45, y + r * 0.3, r * 1.05, 1.2)));
  fill(pen, shift(tone, -0.05), () => all.forEach(({ x, y, r }) => dot(pen, x, y, r, 1.25)));
  fill(pen, thin(shift(tone, 0.1), 0.9), () => all.forEach(({ x, y, r }) => dot(pen, x - side * r * 0.22, y - r * 0.2, r * 0.62, 1.2)));
}

function grass(page: Page, bare = false) {
  const { colour } = page;
  sheets(page, 6, 34, (n) => thin(shift(colour, n % 2 ? 0.04 : -0.034, 1.05), 0.7), 0.5, 0.2);
  const all = sown(page, 8, 13);
  tufts(page, all.filter((s) => s.n % 5 !== 0), bare ? 0.7 : 1);
  if (!bare) flowers(page, all.filter((s) => s.n % 5 === 0 && page.d() < 0.62));
}
/** A lawn that was mown to and fro, for whatever is played on it. */
function lawn(page: Page) {
  const { pen, w, h, colour, d } = page;
  const count = 11;
  for (let n = 0; n < count; n++) {
    fill(pen, thin(shift(colour, n % 2 ? 0.035 : -0.03, 1.05), 0.75), () => pen.rect(0, (n / count) * h, w, h / count));
    // Every stripe has been combed its own way.
    stroke(pen, thin(shift(colour, n % 2 ? 0.1 : -0.12), 0.2), 2.4, () => {
      for (let k = 0; k < 90; k++) {
        const [x, y] = [d() * w, ((n + d()) / count) * h];
        pen.moveTo(x, y);
        pen.lineTo(x + (n % 2 ? 9 : -9), y - between(d, 14, 32));
      }
    });
  }
}

function sand(page: Page) {
  const { pen, w, h, d, side, colour } = page;
  sheets(page, 5, 46, (n) => thin(shift(colour, n % 2 ? 0.03 : -0.028), 0.75), 0.6, 0.17);
  // The wind has left ripples: rows that begin and end, with a light and a dark flank.
  const rows: { x: number; y: number; long: number; start: number }[] = [];
  for (let k = 0; k < 9; k++) {
    const [x, y, wide] = [d() * w, ((k + d()) / 9) * h, between(d, 170, 360)];
    const [many, start] = [3 + floor(d() * 3), d() * 7];
    for (let n = 0; n < many; n++) rows.push({ x: x + between(d, -26, 26) + n * 12, y: y + n * between(d, 40, 48), long: wide * (1 - (abs(n - (many - 1) / 2) / many) * 0.9), start: start + n * 0.35 });
  }
  fill(pen, thin(shift(colour, -0.17), 0.3), () => rows.forEach((r) => ripple(pen, r.x + side * 3, r.y + 12, r.long, 15, 13, r.start)));
  fill(pen, thin(shift(colour, 0.12), 0.65), () => rows.forEach((r) => ripple(pen, r.x, r.y, r.long, 13, 13, r.start)));
  for (const [tone, a] of [[-0.2, 0.3], [0.14, 0.6]]) fill(pen, thin(shift(colour, tone), a), () => { for (let n = 0; n < 170; n++) dot(pen, d() * w, d() * h, between(d, 1.4, 3.2)); });
  pebbles(page, sown(page, 5, 7, 0.45), blend(colour, '#8f8a82', 0.4), 0.9);
}

function snow(page: Page) {
  const { pen, w, h, d, both, side, colour, dark } = page;
  const blue = blend(shift(colour, -0.12), dark > 0.6 ? '#4a5a9a' : '#8fb0d6', 0.45);
  for (let n = 0; n < 6; n++) {
    // Every drift is round at the top, and blue where it sinks into the next one.
    const y = wave(page, 0.05 + (n + between(both, 0.2, 0.8)) / 6.3, 36);
    for (const [deep, a] of [[86, 0.1], [54, 0.13], [26, 0.2]])
      fill(pen, thin(blue, a), () => { along(pen, w, (x) => y(x) - deep); along(pen, w, y, true); });
    fill(pen, thin(shift(colour, 0.035), 0.85), () => { along(pen, w, y); along(pen, w, (x) => y(x) + 40, true); });
    stroke(pen, thin(shift(colour, 0.1), 0.8), 5, () => along(pen, w, (x) => y(x) + 3));
  }
  // Somebody small has been here before.
  const [a, b, lean] = [between(both, 0.1, 0.4), between(both, 0.45, 0.85), between(both, 0.2, 0.5)];
  const steps = Array.from({ length: 26 }, (_, n) => ({ x: side * w * (-1 + n * 0.08), y: h * (a + (b - a) * (n / 25) + 0.04 * sin(n * lean)) + (n % 2 ? 22 : -22) }));
  fill(pen, thin(shift(blue, -0.06), 0.75), () => steps.forEach(({ x, y }) => { dot(pen, x, y, 7.5, 2); for (const k of [-1, 0, 1]) dot(pen, x + side * 12, y + k * 14, 3.4, 2); }));
  fill(pen, thin(shift(colour, 0.12), 0.9), () => { for (let n = 0; n < 150; n++) dot(pen, d() * w, d() * h, between(d, 1.2, 3)); });
  fill(pen, shift(colour, 0.14), () => sown(page, 5, 6, 0.6).forEach(({ x, y }) => { const r = between(d, 7, 12); pen.moveTo(x, y - r * 1.7); for (let k = 1; k < 9; k++) { const v = k % 2 ? r * 0.22 : r; pen.lineTo(x + v * sin((k * PI) / 4), y - v * 1.7 * cos((k * PI) / 4)); } }));
}

function boards(page: Page) {
  const { pen, w, h, d, side, colour } = page;
  const count = 10;
  const wide = w / count;
  const ends: Spot[] = [];
  for (let n = 0; n < count; n++) {
    const x = n * wide;
    // Two or three planks behind each other, each from another tree.
    for (let y = -d() * 520; y < h; ) {
      const long = between(d, 430, 820);
      fill(pen, thin(shift(colour, between(d, -0.055, 0.045), between(d, 0.92, 1.1)), 0.8), () => pen.rect(x, y, wide, long));
      ends.push([x, y]);
      y += long;
    }
  }
  // The grain runs along them, and bends round a knot.
  const knots = Array.from({ length: 9 }, () => ({ x: (floor(d() * count) + between(d, 0.3, 0.7)) * wide, y: d() * h, r: between(d, 6, 11) }));
  for (const [tone, a, many, thick] of [[-0.12, 0.34, 5, 2], [-0.2, 0.2, 2, 3.4], [0.09, 0.3, 3, 2.4]])
    stroke(pen, thin(shift(colour, tone), a), thick, () => {
      for (let n = 0; n < count; n++)
        for (let k = 0; k < many; k++) {
          const [at, p, f] = [(n + between(d, 0.08, 0.92)) * wide, d() * 7, between(d, 0.004, 0.009)];
          const [from, to] = [d() * h * 0.5, h * between(d, 0.5, 1)];
          for (let y = from; y <= to; y += 46) {
            const near = knots.find((o) => abs(o.x - at) < wide * 0.42 && abs(o.y - y) < 90);
            const x = at + 4 * sin(y * f + p) + (near ? Math.sign(at - near.x || 1) * near.r * 1.3 * (1 - abs(near.y - y) / 90) : 0);
            if (y === from) pen.moveTo(x, y);
            else pen.lineTo(x, y);
          }
        }
    });
  fill(pen, thin(shift(colour, -0.2), 0.5), () => knots.forEach(({ x, y, r }) => dot(pen, x, y, r, 2.4)));
  fill(pen, thin(shift(colour, -0.06), 0.7), () => knots.forEach(({ x, y, r }) => dot(pen, x, y, r * 0.55, 2.4)));
  // Between them it is dark, and the edge that faces the lamp is pale.
  stroke(pen, thin(shift(colour, -0.28), 0.75), 4.5, () => { for (let n = 0; n <= count; n++) { pen.moveTo(n * wide, 0); pen.lineTo(n * wide, h); } });
  stroke(pen, thin(shift(colour, 0.13), 0.5), 3, () => { for (let n = 0; n <= count; n++) { pen.moveTo(n * wide + side * 4, 0); pen.lineTo(n * wide + side * 4, h); } });
  fill(pen, thin(shift(colour, -0.28), 0.7), () => ends.forEach(([x, y]) => pen.rect(x, y - 4, wide, 8)));
  fill(pen, thin(shift(colour, 0.13), 0.45), () => ends.forEach(([x, y]) => pen.rect(x + 3, y + 4, wide - 6, 6)));
  const nails = ends.flatMap(([x, y]) => [-30, 34].flatMap((v) => [0.22, 0.78].map((u): Spot => [x + wide * u, y + v])));
  fill(pen, thin(shift(colour, -0.3), 0.85), () => nails.forEach(([x, y]) => dot(pen, x, y, 4)));
  fill(pen, thin(shift(colour, 0.18), 0.8), () => nails.forEach(([x, y]) => dot(pen, x - side * 1.2, y - 2, 1.7)));
}

/** A stone with soft corners that are never quite the same. */
function boulder(pen: Pen, x: number, y: number, wide: number, deep: number, k: readonly number[], less = 0) {
  const [l, r, t, b] = [x + less, x + wide - less, y + less * 1.3, y + deep - less * 1.3];
  const c = min(wide, deep) * 0.36;
  pen.moveTo(l + c * k[0], t);
  pen.lineTo(r - c * k[1], t + k[4]);
  pen.quadraticCurveTo(r, t, r, t + c * k[1]);
  pen.lineTo(r - k[5], b - c * k[2]);
  pen.quadraticCurveTo(r, b, r - c * k[2], b);
  pen.lineTo(l + c * k[3], b - k[6]);
  pen.quadraticCurveTo(l, b, l, b - c * k[3]);
  pen.lineTo(l + k[7], t + c * k[0]);
  pen.quadraticCurveTo(l, t, l + c * k[0], t);
  pen.closePath();
}
/** Cobbles. With fire under them it glows between the stones. */
function stones(page: Page, fire = false) {
  const { pen, w, h, d, side, colour, second } = page;
  const joint = fire ? second : shift(colour, -0.13);
  pen.fillStyle = thin(joint, fire ? 1 : 0.8);
  pen.fillRect(0, 0, w, h);
  if (fire) fill(pen, thin(blend(second, '#fff0b8', 0.6), 0.8), () => sown(page, 5, 7, 0.7).forEach(({ x, y }) => dot(pen, x, y, between(d, 40, 90), 0.8)));
  const [deep, broad] = fire ? [136, 190] : [92, 118];
  const all: { x: number; y: number; wide: number; deep: number; k: number[]; tone: number }[] = [];
  for (let y = -d() * 40, row = 0; y < h; y += deep, row++)
    for (let x = row % 2 ? -broad * 0.5 : -4; x < w; ) {
      const wide = broad * between(d, 0.68, 1.3);
      all.push({ x: x + 5, y: y + between(d, 3, 10), wide: wide - 10, deep: deep - between(d, 10, 20), k: Array.from({ length: 8 }, (_, n) => (n < 4 ? between(d, 0.7, 1.35) : between(d, -3, 6))), tone: floor(d() * 5) });
      x += wide;
    }
  if (!fire) fill(pen, thin(shift(colour, -0.26), 0.4), () => all.forEach((s) => boulder(pen, s.x + side * 5, s.y + 5, s.wide, s.deep, s.k)));
  // Each has a dark flank, its own colour, and a pale top where the light falls.
  [-0.05, -0.015, 0.015, 0.045, 0].forEach((light, tone) => {
    const mine = all.filter((s) => s.tone === tone);
    const own = blend(shift(colour, light), tone === 4 ? '#a8876a' : tone === 1 ? '#7f8f9a' : colour, fire ? 0 : 0.13);
    fill(pen, shift(own, -0.075), () => mine.forEach((s) => boulder(pen, s.x, s.y, s.wide, s.deep, s.k)));
    fill(pen, own, () => mine.forEach((s) => boulder(pen, s.x - side * 2.5, s.y - 2, s.wide, s.deep, s.k, 5)));
    fill(pen, thin(shift(own, 0.05), 0.75), () => mine.forEach((s) => boulder(pen, s.x - side * s.wide * 0.05, s.y - s.deep * 0.04, s.wide, s.deep, s.k, 15)));
  });
  stroke(pen, thin(shift(colour, -0.2), 0.35), 2.2, () => all.filter((_, n) => n % 6 === 0).forEach((s) => { const x = s.x + s.wide * between(d, 0.3, 0.7); pen.moveTo(x, s.y + 6); pen.lineTo(x + between(d, -12, 12), s.y + s.deep * 0.4); pen.lineTo(x + between(d, -18, 18), s.y + s.deep * 0.75); }));
  if (fire) return;
  fill(pen, thin(shift(colour, -0.2), 0.3), () => { for (let n = 0; n < 170; n++) dot(pen, d() * w, d() * h, between(d, 1.2, 2.6)); });
}

/** Three patterns that a tiler would know, never louder than whoever stands on them. */
function tiles(page: Page) {
  const { pen, w, h, d, both, side, colour } = page;
  const kind = floor(both() * 3);
  const size = 128;
  const cells: { x: number; y: number; odd: boolean; light: number }[] = [];
  const top = (h % size) / 2 - size;
  for (let y = top, r = 0; y < h; y += size, r++) for (let c = 0; c * size < w; c++) cells.push({ x: c * size, y, odd: (r + c + (side < 0 ? 1 : 0)) % 2 > 0, light: floor(d() * 3) });
  const [pale, deep] = [blend(shift(colour, 0.055), '#fff4dc', 0.12), shift(colour, -0.075, 1.12)];
  for (const odd of [true, false]) for (let k = 0; k < 3; k++) fill(pen, thin(shift(odd ? pale : deep, (k - 1) * 0.013), 0.85), () => cells.forEach((c) => { if (c.odd === odd && c.light === k) pen.rect(c.x, c.y, size, size); }));
  const mid = size / 2;
  const diamond = (x: number, y: number, r: number) => { pen.moveTo(x, y - r); pen.lineTo(x + r, y); pen.lineTo(x, y + r); pen.lineTo(x - r, y); pen.closePath(); };
  for (const odd of [true, false]) {
    const [mine, ink] = [cells.filter((c) => c.odd === odd), odd ? deep : pale];
    if (kind === 0) {
      // A star of four petals, with a quarter of a ring in every corner.
      fill(pen, thin(ink, 0.5), () => mine.forEach(({ x, y }) => { for (let k = 0; k < 4; k++) { const [a, b] = [cos((k * PI) / 2 + PI / 4), sin((k * PI) / 2 + PI / 4)]; const [cx, cy] = [x + mid, y + mid]; pen.moveTo(cx, cy); pen.quadraticCurveTo(cx + a * 34 - b * 17, cy + b * 34 + a * 17, cx + a * 60, cy + b * 60); pen.quadraticCurveTo(cx + a * 34 + b * 17, cy + b * 34 - a * 17, cx, cy); } }));
      stroke(pen, thin(ink, 0.42), 5, () => mine.forEach(({ x, y }) => { for (const [a, b, from] of [[0, 0, 0], [1, 0, PI / 2], [1, 1, PI], [0, 1, PI * 1.5]]) { const [cx, cy] = [x + a * size, y + b * size]; pen.moveTo(cx + 44 * cos(from), cy + 44 * sin(from)); pen.arc(cx, cy, 44, from, from + PI / 2); } }));
    } else if (kind === 1) {
      // Marble: a vein or two in each.
      stroke(pen, thin(ink, 0.4), 3, () => mine.forEach(({ x, y }) => { const [a, b, c] = [d() * size, d() * size, d() * size]; pen.moveTo(x + a, y); pen.quadraticCurveTo(x + b, y + mid * 0.7, x + c, y + size * 0.6); pen.quadraticCurveTo(x + c * 0.6 + a * 0.3, y + size * 0.8, x + b * 0.9, y + size); }));
      fill(pen, thin(shift(odd ? deep : pale, 0), 0.8), () => { if (odd) mine.forEach(({ x, y }) => [[0, 0], [size, 0], [0, size], [size, size]].forEach(([a, b]) => diamond(x + a, y + b, 17))); });
    } else {
      // A frame in every tile, and a flower in every other.
      stroke(pen, thin(ink, 0.45), 4.5, () => mine.forEach(({ x, y }) => pen.rect(x + 15, y + 15, size - 30, size - 30)));
      fill(pen, thin(ink, 0.5), () => mine.forEach(({ x, y }) => { if (odd) for (let k = 0; k < 8; k++) dot(pen, x + mid + 21 * cos((k * PI) / 4), y + mid + 21 * sin((k * PI) / 4), 8.5, 1); else diamond(x + mid, y + mid, 27); }));
      fill(pen, thin(odd ? pale : deep, 0.8), () => mine.forEach(({ x, y }) => (odd ? dot(pen, x + mid, y + mid, 9, 1) : diamond(x + mid, y + mid, 12))));
    }
  }
  const lines = (dx: number, dy: number) => { for (let x = 0; x <= w; x += size) { pen.moveTo(x + dx, 0); pen.lineTo(x + dx, h); } for (let y = top; y < h; y += size) { pen.moveTo(0, y + dy); pen.lineTo(w, y + dy); } };
  stroke(pen, thin(shift(colour, -0.2), 0.55), 4.5, () => lines(0, 0));
  stroke(pen, thin(shift(colour, 0.14), 0.42), 3, () => lines(-side * 4, 5));
}

function water(page: Page) {
  const { pen, w, h, d, side, colour } = page;
  sheets(page, 7, 34, (n) => thin(shift(colour, [0.03, -0.035, 0.012, -0.02][n % 4], 1.06), 0.6), 0.2, 0.12);
  const pale = blend(shift(colour, 0.16), '#f4fbf6', 0.28);
  // Rows of little waves that lean on each other, white where they break.
  const rows: { x: number; y: number; long: number; white: boolean }[] = [];
  for (let k = 0; k < 24; k++) {
    const [x, y, long] = [between(d, -60, w), ((k + d()) / 24) * h, between(d, 60, 105)];
    for (let n = 0, many = 2 + floor(d() * 4); n < many; n++) rows.push({ x: x + n * long * 0.98, y, long, white: d() < 0.4 });
  }
  fill(pen, thin(shift(colour, -0.13), 0.34), () => rows.forEach((r) => sickle(pen, r.x + 4, r.y + 22, r.long * 1.05, 13, 44)));
  fill(pen, thin(shift(colour, 0.1), 0.6), () => rows.forEach((r) => { if (!r.white) sickle(pen, r.x, r.y, r.long, 10, 44); }));
  fill(pen, thin(pale, 0.8), () => rows.forEach((r) => { if (r.white) sickle(pen, r.x, r.y, r.long, 13, 44); }));
  // Rings, as if a drop had fallen, broken where the light doesn't reach.
  const rings = sown(page, 2, 4, 0.8).map((s) => ({ ...s, r: between(d, 46, 84) }));
  for (const [k, a] of [[1, 0.4], [0.64, 0.55], [0.3, 0.7]])
    stroke(pen, thin(pale, a), 5, () => rings.forEach(({ x, y, r }, n) => { for (const from of [0.3, 2.4, 4.5]) { const at = from + n + k * 2; pen.moveTo(x + r * k * cos(at), y + r * k * 1.3 * sin(at)); pen.ellipse(x, y, r * k, r * k * 1.3, 0, at, at + 1.7); } }));
  // The light lies on it in the middle.
  fill(pen, thin(blend(pale, '#fff6d8', 0.5), 0.6), () => { for (let n = 0; n < 90; n++) { const y = d() * h; const x = d() ** 1.7 * w * 0.5; sickle(pen, x, y, between(d, 18, 60), 9, side * between(d, -4, 6)); } });
}

/** From the front it winds over both pages to where the land begins, narrower and narrower. */
function path(page: Page) {
  const { pen, w, h, d, side, dark, colour, white } = page;
  const steps = Array.from({ length: 41 }, (_, k) => {
    const t = k / 40;
    return { x: side * w * (0.42 * (1 - t) ** 1.2 * cos(t * 5.2) + 0.03), y: h * (1 - t), half: 148 - 104 * t };
  });
  const strip = (from: number, to: number, y = 0) => {
    steps.forEach((s, n) => (n ? pen.lineTo(s.x + s.half * from + 7 * sin(n * 1.9), s.y + y) : pen.moveTo(s.x + s.half * from, s.y + y)));
    for (const s of [...steps].reverse()) pen.lineTo(s.x + s.half * to, s.y + y);
  };
  const way = white ? blend(shift(colour, -0.06), '#b8a48c', 0.25) : blend(blend('#ead3a2', '#6a6a94', 0.4 * dark), colour, 0.18);
  fill(pen, thin(shift(colour, -0.22), 0.34), () => strip(-1.1, 1.1, 5));
  fill(pen, shift(way, -0.05), () => strip(-1.02, 1.02));
  fill(pen, way, () => strip(-0.9, 0.86));
  // Wheels have gone here.
  for (const at of [-0.45, 0.4]) {
    fill(pen, thin(shift(way, -0.12), 0.5), () => strip(at - 0.09, at + 0.09));
    fill(pen, thin(shift(way, 0.07), 0.7), () => strip(at + 0.09, at + 0.15));
  }
  const beside = steps.flatMap((s, n) => (n % 2 ? [-1, 1].map((k) => ({ x: s.x + k * s.half * between(d, 0.98, 1.12), y: s.y + between(d, -14, 14) })) : [])).filter(({ x }) => x > -20 && x < w);
  if (!white) tufts(page, beside.filter((_, n) => n % 3), 0.85);
  pebbles(page, [...beside.filter((_, n) => n % 3 === 0), ...steps.filter((_, n) => n % 3 === 1).map((s) => ({ x: s.x + s.half * between(d, -0.7, 0.7), y: s.y }))], blend(way, '#8f8a82', 0.45), 0.85);
}

/** Tops of clouds, one behind the other. */
function clouds(page: Page) {
  const { pen, w, h, d, colour, far } = page;
  for (let row = 0; row < 11; row++) {
    const y = ((row + 0.5) / 11) * h;
    const humps = Array.from({ length: 9 }, (_, n) => ({ x: ((n + between(d, 0.1, 0.9)) / 9) * w, r: between(d, 60, 112) }));
    const puff = (less: number, down: number) => { humps.forEach(({ x, r }) => dot(pen, x, y + down, r - less, 0.95)); pen.rect(0, y + down, w, h); };
    fill(pen, thin(shift(far, -0.05), 0.3), () => puff(-8, -9));
    fill(pen, blend(far, colour, min(1, 0.25 + row * 0.08)), () => puff(0, 0));
    fill(pen, thin(shift(colour, 0.05), 0.5), () => humps.forEach(({ x, r }) => sickle(pen, x, y - r * 0.6, r * 1.1, 15, r * 0.5)));
  }
}
/** The paths of planets round the middle of the book, with stars between them. */
function heavens(page: Page) {
  const { pen, w, h, d, both, side, colour, second } = page;
  sheets(page, 5, 60, (n) => thin(blend(shift(colour, n % 2 ? 0.04 : -0.03), second, n % 3 ? 0.06 : 0.16), 0.6), 0.12, 0.2);
  const pale = blend(second, '#fff1cc', 0.7);
  const mid = h * 0.52;
  const orbits = [0.24, 0.44, 0.66, 0.9].map((k) => ({ rx: w * k, ry: h * 0.5 * k, at: between(both, 0, PI * 2), r: between(both, 11, 20) }));
  pen.setLineDash([22, 13]);
  stroke(pen, thin(pale, 0.42), 3.2, () => orbits.forEach(({ rx, ry }) => { pen.moveTo(rx, mid); pen.ellipse(0, mid, rx, ry, 0, 0, PI * 2); }));
  pen.setLineDash([]);
  orbits.forEach(({ rx, ry, at, r }, n) => {
    const [x, y] = [side * rx * cos(at), mid + ry * sin(at)];
    fill(pen, blend(second, ['#f0c070', '#d98a6a', '#8fc0c4', '#d9a6c4'][n], 0.75), () => dot(pen, x, y, r, 1.5));
    fill(pen, thin(colour, 0.4), () => { pen.moveTo(x, y - r * 1.5); pen.ellipse(x, y, r, r * 1.5, 0, -PI / 2, PI / 2, side < 0); pen.quadraticCurveTo(x + side * r * 0.7, y, x, y - r * 1.5); });
  });
  fill(pen, thin(pale, 0.7), () => { for (let n = 0; n < 190; n++) dot(pen, d() * w, d() * h, between(d, 1, 2.8), 1.5); });
  fill(pen, pale, () => sown(page, 5, 6, 0.55).forEach(({ x, y }) => { const r = between(d, 8, 17); pen.moveTo(x, y - r * 1.6); for (let k = 1; k < 9; k++) { const v = k % 2 ? r * 0.2 : r; pen.lineTo(x + v * sin((k * PI) / 4), y - v * 1.6 * cos((k * PI) / 4)); } }));
}
/** An old chart: a net of lines, stains, and the marks that stand for water. */
function chart(page: Page) {
  const { pen, w, h, d, side, colour, second } = page;
  fill(pen, thin(shift(colour, -0.07, 1.2), 0.3), () => sown(page, 3, 4, 0.7).forEach(({ x, y }) => { for (let k = 0; k < 4; k++) dot(pen, x + between(d, -60, 60), y + between(d, -60, 60), between(d, 40, 90), 1); }));
  stroke(pen, thin(second, 0.2), 2.6, () => {
    for (let k = 1; k < 5; k++) { pen.moveTo((k / 5) * w, 0); pen.quadraticCurveTo((k / 5) * w * 1.08, h / 2, (k / 5) * w, h); }
    for (let k = 1; k < 7; k++) { pen.moveTo(0, (k / 7) * h); pen.quadraticCurveTo(w / 2, (k / 7) * h + 26, w, (k / 7) * h); }
  });
  // From a rose on the crease lines go to all winds.
  const mid = h * 0.5;
  stroke(pen, thin(second, 0.24), 2.6, () => { for (let k = 0; k < 9; k++) { const a = -PI / 2 + (k / 8) * PI; pen.moveTo(0, mid); pen.lineTo(cos(a) * w * 1.6, mid + sin(a) * w * 1.6); } });
  for (const [r, thick] of [[178, 5], [164, 2.6], [96, 3]]) stroke(pen, thin(second, 0.5), thick, () => pen.ellipse(0, mid, r, r, 0, 0, PI * 2));
  for (const [long, turn, tone] of [[128, PI / 4, 0.35], [160, 0, 0.6]] as const)
    for (let k = 0; k < 4; k++) {
      const a = turn + (k * PI) / 2;
      for (const half of [1, -1]) fill(pen, half * side > 0 ? thin(second, tone) : thin(shift(colour, 0.05), 0.9), () => { pen.moveTo(0, mid); pen.lineTo(long * cos(a), mid + long * sin(a)); pen.lineTo(38 * cos(a + (half * PI) / 4), mid + 38 * sin(a + (half * PI) / 4)); });
    }
  stroke(pen, thin(second, 0.34), 3.4, () => sown(page, 5, 8, 0.4).forEach(({ x, y }) => { if (x > 200 || abs(y - mid) > 210) for (const [a, b] of [[0, 0], [24, 26]]) { pen.moveTo(x + a, y + b); pen.quadraticCurveTo(x + a + 11, y + b - 20, x + a + 22, y + b); pen.quadraticCurveTo(x + a + 33, y + b - 20, x + a + 44, y + b); } }));
}
/** Paper washed over with a broad brush, in bows round the middle. */
function brushed(page: Page) {
  const { pen, h, w, colour } = page;
  for (let n = 5; n > 0; n--) {
    const k = n / 5;
    fill(pen, thin(shift(colour, n % 2 ? 0.026 : -0.016), 0.5), () => pen.ellipse(0, h * 0.5, w * k * 1.05, h * 0.6 * k, 0, 0, PI * 2));
    stroke(pen, thin(shift(colour, 0.12), 0.22), 4, () => pen.ellipse(0, h * 0.5, w * k * 1.05, h * 0.6 * k, 0, 0, PI * 2));
  }
}

let bristles: HTMLCanvasElement | undefined;
/** What a broad brush leaves: streaks that are a little lighter and darker. The same for every page, so it is made once. */
function brushOf(): HTMLCanvasElement {
  if (bristles) return bristles;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext('2d')!;
  const d = dice('brush');
  pen.lineCap = 'round';
  for (let n = 0; n < 520; n++) {
    const [x, y, long] = [between(d, -120, 512), d() * 512, between(d, 60, 300)];
    stroke(pen, d() < 0.5 ? `rgba(255,250,236,${between(d, 0.03, 0.12)})` : `rgba(40,30,50,${between(d, 0.02, 0.08)})`, between(d, 0.8, 5), () => { pen.moveTo(x, y); pen.quadraticCurveTo(x + long / 2, y + between(d, -7, 7), x + long, y + between(d, -4, 4)); });
  }
  return (bristles = canvas);
}

/** A rug lies half on either page: a fringe, a border with a pattern, and a field. */
function rugOn(page: Page, { colour, edge, wide, deep, at = 0.6, round: disc }: Rug) {
  const { pen, w, h, side, d } = page;
  const [long, half, mid] = [w * wide, h * 0.5 * deep, h * at];
  const [low, soft] = [shift(colour, -0.075), blend(colour, edge, 0.55)];
  const shape = (less: number, k = 1.25) => {
    if (disc) pen.ellipse(0, mid, max(1, long - less), max(1, half - less * k), 0, 0, PI * 2);
    else pen.rect(-long + less, mid - half + less * k, 2 * (long - less), 2 * (half - less * k));
  };
  const diamond = (x: number, y: number, a: number, b: number) => { pen.moveTo(x, y - b); pen.lineTo(x + a, y); pen.lineTo(x, y + b); pen.lineTo(x - a, y); pen.closePath(); };
  // Its shadow, and the threads at its ends.
  fill(pen, 'rgba(30,20,30,0.2)', () => { if (disc) pen.ellipse(side * 6, mid + 10, long + 14, half + 12, 0, 0, PI * 2); else pen.rect(-long, mid - half - 6, long * 2 + 12 + side * 6, half * 2 + 22); });
  stroke(pen, blend(edge, '#f6ead0', 0.35), 3.6, () => {
    if (disc) for (let k = 0; k <= 74; k++) { const a = -PI / 2 + (k / 74) * PI; pen.moveTo((long - 4) * cos(a), mid + (half - 4) * sin(a)); pen.lineTo((long + 20) * cos(a + 0.008), mid + (half + 22) * sin(a + 0.008)); }
    else for (let y = mid - half + 6; y < mid + half; y += 13) { pen.moveTo(long - 3, y); pen.lineTo(long + 24, y + between(d, -4, 4)); }
  });
  pen.save();
  pen.beginPath();
  shape(0);
  pen.clip();
  for (const [tone, less] of [[low, 0], [edge, 9], [low, 17], [soft, 60], [low, 65], [colour, 71]] as const) fill(pen, tone, () => shape(less));
  // The border: diamonds one after the other, with a dot between them.
  const border: { x: number; y: number }[] = [];
  if (disc) for (let k = 0, n = round((long + half) / 34); k <= n; k++) { const a = -PI / 2 + (k / n) * PI; border.push({ x: (long - 39) * cos(a), y: mid + (half - 48) * sin(a) }); }
  else {
    const [nx, ny] = [max(1, round((long - 39) / 58)), max(1, round((half * 2 - 96) / 74))];
    for (let k = 0; k <= ny; k++) border.push({ x: long - 39, y: mid - half + 48 + (k / ny) * (half * 2 - 96) });
    for (let k = 0; k < nx; k++) for (const y of [mid - half + 48, mid + half - 48]) border.push({ x: ((k + 0.5) / nx) * (long - 60), y });
  }
  fill(pen, edge, () => border.forEach((s, n) => (n % 2 ? diamond(s.x, s.y, 15, 22) : dot(pen, s.x, s.y, 6, 1.5))));
  fill(pen, low, () => border.forEach((s, n) => { if (n % 2) diamond(s.x, s.y, 6, 9); }));
  if (disc) {
    // Petals round a heart.
    const petals = 16;
    for (const [far, big, tone] of [[0.66, 1, soft], [0.4, 0.72, edge]] as const)
      fill(pen, thin(tone, 0.85), () => { for (let k = 0; k < petals; k++) { const a = ((k + (big < 1 ? 0.5 : 0)) / petals) * PI * 2; const [x, y] = [long * far * cos(a), mid + half * far * sin(a)]; pen.moveTo(x + 13 * big, y); pen.ellipse(x, y, long * 0.12 * big, 17 * big, Math.atan2(half * sin(a), long * cos(a)), 0, PI * 2); } });
    for (const [tone, k] of [[edge, 0.25], [low, 0.22], [soft, 0.12]] as const) fill(pen, tone, () => pen.ellipse(0, mid, long * k, half * k, 0, 0, PI * 2));
  } else {
    // Medallions down the middle, and small ones in the field.
    const inner = half - 92;
    const count = max(1, round(inner / 190));
    const [big, tall] = [min(long * 0.46, 190), min(inner / count, 190) * 0.86];
    const spots = Array.from({ length: count * 2 - 1 }, (_, k) => mid + (k - count + 1) * (inner / count) * (count > 1 ? 1.05 : 1));
    for (const [tone, k] of [[edge, 1], [low, 0.9], [soft, 0.62], [colour, 0.53], [edge, 0.24]] as const) fill(pen, tone, () => spots.forEach((y) => diamond(0, y, big * k, tall * k)));
    const small: Spot[] = [];
    for (let y = mid - inner + 20, r = 0; y < mid + inner; y += 74, r++) for (let x = r % 2 ? 40 : 88; x < long - 96; x += 96) if (spots.every((at) => x / big + abs(y - at) / tall > 1.22)) small.push([x, y]);
    fill(pen, thin(soft, 0.75), () => small.forEach(([x, y]) => { diamond(x, y, 11, 17); }));
    fill(pen, thin(edge, 0.8), () => small.forEach(([x, y]) => { for (const [a, b] of [[17, 0], [-17, 0], [0, 26], [0, -26]]) dot(pen, x + a, y + b, 3.4); }));
  }
  // Every thread of it goes over one and under the next.
  for (const [tone, from] of [['rgba(255,248,228,0.1)', 0], ['rgba(25,15,35,0.13)', 7]] as const) stroke(pen, tone, 3.2, () => { for (let y = max(0, mid - half) + from; y < min(h, mid + half); y += 14) { pen.moveTo(0, y); pen.lineTo(long, y); } });
  pen.restore();
}

/** Where the ground ends: straight, with a round bite out of each corner for an ornament. */
function field(pen: Pen, w: number, h: number, more = 0) {
  const [x, t, b, r] = [w - SIDE + more, END - more * 1.5, h - END + more * 1.5, 58 - more * 0.5];
  pen.moveTo(-8, t);
  pen.lineTo(x - r, t);
  pen.ellipse(x, t, r, r * 1.35, 0, PI, PI / 2, true);
  pen.lineTo(x, b - r * 1.35);
  pen.ellipse(x, b, r, r * 1.35, 0, -PI / 2, PI, true);
  pen.lineTo(-8, b);
}
/** A fine line round it, and in each corner a small flower with two leaves. */
function border({ pen, w, h, colour, dark }: Page) {
  const ink = blend(blend('#a5793c', shift(colour, 0.7 - lightOf(colour) - 0.12), 0.35), PAGE, 0.12 + 0.1 * dark);
  // In front and at the back one looks along the line, and there it has to be thicker.
  for (const dy of [-3, 3]) { pen.save(); pen.translate(0, dy); stroke(pen, thin(ink, 0.95), 4, () => field(pen, w, h, 13)); pen.restore(); }
  stroke(pen, thin(ink, 0.5), 2.4, () => { const x = w - 11; pen.moveTo(-8, 15); pen.lineTo(x, 15); pen.lineTo(x, h - 15); pen.lineTo(-8, h - 15); });
  for (const [y, way] of [[END, 1], [h - END, -1]] as const) {
    const [x, k] = [w - SIDE + 3, way * 1.35];
    fill(pen, ink, () => {
      for (const [dx, dy] of [[-1, 0], [0, 1]]) {
        // A leaf along each edge.
        const [tx, ty, nx, ny] = [x + dx * 34, y + dy * 34 * k, dy * 9, -dx * 9 * k];
        pen.moveTo(x, y);
        pen.quadraticCurveTo(x + dx * 20 + nx, y + dy * 20 * k + ny, tx, ty);
        pen.quadraticCurveTo(x + dx * 20 - nx, y + dy * 20 * k - ny, x, y);
      }
      for (let n = 0; n < 5; n++) dot(pen, x - 4 + 8.5 * cos(n * 1.257), y + k * 4 + 8.5 * k * sin(n * 1.257), 5.4, 1.35);
    });
    fill(pen, PAGE, () => dot(pen, x - 4, y + k * 4, 4, 1.35));
  }
}

/** Darker towards the back and in the corners, as if a lamp hung over the middle. */
function lamp({ pen, w, h, colour, dark }: Page) {
  const shade = blend(shift(colour, -0.4), '#241c3a', 0.5);
  const back = pen.createLinearGradient(0, 0, 0, h * 0.5);
  back.addColorStop(0, thin(shade, 0.34));
  back.addColorStop(0.4, thin(shade, 0.13));
  back.addColorStop(1, thin(shade, 0));
  pen.fillStyle = back;
  pen.fillRect(0, 0, w, h * 0.5);
  pen.save();
  pen.translate(0, h * 0.56);
  pen.scale(1, (h / w) * 0.86);
  const round = pen.createRadialGradient(0, 0, w * 0.05, 0, 0, w * 1.14);
  const warm = blend('#fff2cc', colour, 0.25);
  round.addColorStop(0, thin(warm, 0.2 - 0.08 * dark));
  round.addColorStop(0.42, thin(warm, 0.05));
  round.addColorStop(0.56, thin(shade, 0));
  round.addColorStop(0.82, thin(shade, 0.16));
  round.addColorStop(1, thin(shade, 0.4));
  pen.fillStyle = round;
  pen.fillRect(0, -h, w, h * 2);
  pen.restore();
}

/** One page: `side` 1 is the right one. */
export function painted(scene: Scene, side: 1 | -1, tall: number, seed: string): HTMLCanvasElement {
  const [w, h] = [WIDE, round(WIDE * tall)];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const pen = canvas.getContext('2d')!;
  const { colour, far, second = far, drawn, rug, flat = [] } = scene.ground;
  const page: Page = { pen, w, h, side, colour, far, second, dark: scene.light.dark, white: drawn === 'snow' || scene.falls === 'snow', d: dice(`${seed}${colour}${side}`), both: dice(`${seed}${colour}`) };
  pen.lineCap = pen.lineJoin = 'round';
  const wash = pen.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, far);
  wash.addColorStop(0.7, colour);
  pen.fillStyle = wash;
  pen.fillRect(0, 0, w, h);
  if (drawn === 'path') {
    if (page.white) snow(page);
    else grass(page);
    path(page);
  } else if (drawn === 'grass') (flat.length ? lawn : grass)(page);
  else ({ waves: water, boards, tiles, stones, sand, snow, clouds, stars: heavens, chart, embers: (p: Page) => stones(p, true), rug: brushed, plain: brushed })[drawn ?? 'plain'](page);
  for (const one of flat) {
    pen.fillStyle = one.colour;
    for (const { ring, holes = [] } of one.shapes) {
      pen.beginPath();
      for (const line of [ring, ...holes]) {
        line.forEach(([x, z], k) => (k ? pen.lineTo(side * x * w, h * (0.5 + z / tall)) : pen.moveTo(side * x * w, h * (0.5 + z / tall))));
        pen.closePath();
      }
      pen.fill('evenodd');
    }
  }
  // The brush went along the boards, and from side to side over everything else.
  if (drawn === 'boards') {
    pen.save();
    pen.transform(0, 1, 1, 0, 0, 0);
    pen.drawImage(brushOf(), 0, 0, h, w);
    pen.restore();
  } else if (drawn !== 'stones' && drawn !== 'embers') {
    pen.globalAlpha = drawn && drawn !== 'waves' && drawn !== 'stars' ? 0.3 : 0.75;
    pen.drawImage(brushOf(), 0, 0, w, h);
    pen.globalAlpha = 1;
  }
  if (rug) rugOn(page, rug);
  lamp(page);
  // The plain paper round it comes last, over the edges: that is much quicker than to cut every brush stroke to size.
  pen.fillStyle = PAGE;
  pen.beginPath();
  pen.rect(-20, -20, w + 40, h + 40);
  field(pen, w, h);
  pen.closePath();
  pen.fill('evenodd');
  border(page);
  return canvas;
}
