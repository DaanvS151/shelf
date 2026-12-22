/**
 * The tin: green enamel over a brass box, with round corners. It stands on its end, so its lid hangs
 * on the left and opens like a book, and what was printed on it runs from top to bottom.
 */
import { BufferAttribute, BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chance, clamp, mix, shaded, smooth } from '../kit';

export interface Tin {
  width: number;
  height: number;
  depth: number;
}

const CORNER = 0.0135;
/** How deep the lid is, and how thick the metal. */
export const LID = 0.0115;
const WALL = 0.0011;
/** The part of the picture that is the front; above it the picture is plain, for the inside. */
const FACE = 0.94;
const PLAIN = 0.98;

/** One step of a cross-section: how far outside the edge of the tin, how far forward, and which way it looks (0 outwards, 90 to the front). */
type Step = readonly [out: number, z: number, looks: number];

const BEND = 6;

/**
 * A cross-section drawn all the way round the tin. It runs from the back over the outside to the front,
 * or from the front down the inside: then it faces us. `caps` closes it at the start and at the end.
 */
function band({ width: w, height: h }: Tin, steps: readonly Step[], caps: [start: boolean, end: boolean], plain = false): BufferGeometry {
  const round = 4 * (BEND + 1);
  const [position, normal, uv, index]: number[][] = [[], [], [], []];
  steps.forEach(([out, z, looks], row) => {
    const [side, front] = [Math.cos((looks * Math.PI) / 180), Math.sin((looks * Math.PI) / 180)];
    for (let n = 0; n < round; n++) {
      const corner = Math.floor(n / (BEND + 1));
      const turn = (corner + (n % (BEND + 1)) / BEND) * (Math.PI / 2);
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const x = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - CORNER) + c * (CORNER + out);
      const y = (corner < 2 ? 1 : -1) * (h / 2 - CORNER) + s * (CORNER + out) + h / 2;
      position.push(x, y, z);
      normal.push(c * side, s * side, front);
      // The sides take their colour from a little way in, where the enamel is whole.
      const inward = front === 0 ? 0.0085 : 0;
      uv.push((x - c * inward) / w + 0.5, plain ? PLAIN : ((y - s * inward) / h) * FACE);
      if (!row) continue;
      const [a, b] = [n, (n + 1) % round];
      const [under, here] = [(row - 1) * round, row * round];
      index.push(under + a, under + b, here + b, under + a, here + b, here + a);
    }
  });
  // The four corners of what is left in the middle.
  const middle = [0, 1, 2, 3].map((n) => n * (BEND + 1));
  if (caps[0]) index.push(middle[0], middle[2], middle[1], middle[0], middle[3], middle[2]);
  const last = (steps.length - 1) * round;
  if (caps[1]) index.push(last + middle[0], last + middle[1], last + middle[2], last + middle[0], last + middle[2], last + middle[3]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  return geometry;
}

/** A quarter round from looking `from` to looking `to`, with its middle at [out, z]. */
const bend = (out: number, z: number, r: number, from: number, to: number, many = 4): Step[] =>
  Array.from({ length: many + 1 }, (_, n) => {
    const looks = mix(from, to, n / many);
    return [out + r * Math.cos((looks * Math.PI) / 180), z + r * Math.sin((looks * Math.PI) / 180), looks];
  });

/** The lid as it lies on the tin, with its front at `depth / 2`. */
export function lid(tin: Tin): BufferGeometry {
  const front = tin.depth / 2;
  const back = front - LID;
  const outside = band(tin, [[0, back, 0], [0, front - 0.0032, 0], ...bend(-0.0032, front - 0.0032, 0.0032, 0, 90), [-0.0062, front, 90], [-CORNER, front, 90]], [false, true]);
  const edge = band(tin, [[-WALL, back, -90], [0, back, -90]], [false, false], true);
  return mergeGeometries([
    shaded(outside, (at) => [[1, 1, 1], mix(0.62, 1, smooth(back, front - 0.002, at.z))]),
    shaded(edge, () => ['#b89a5c', 0.6]),
  ])!;
}

/** What you see of the lid when it is open: its inside, which catches the light from the tin. */
export function underLid(tin: Tin): BufferGeometry {
  const back = tin.depth / 2 - LID;
  // It is made as if it faces us, and then turned over by looking from behind: from the edge down to its floor.
  const inside = band(tin, [[-WALL, back, 180], [-WALL, tin.depth / 2 - 0.004, 180], [-0.0028, tin.depth / 2 - 0.0016, 225], [-0.0045, tin.depth / 2 - WALL, 270], [-CORNER, tin.depth / 2 - WALL, 270]], [false, true], true);
  turnOver(inside);
  return shaded(inside, (at) => {
    const near = 0.7 - (at.x / tin.width) * 0.6; // the light comes from the hinge; evenly less, for there are few corners to carry it
    const light = mix(0.16, 0.62, near) * mix(0.75, 1, Math.sin((at.y / tin.height) * Math.PI));
    return [[light, light * 0.76, light * 0.36], 0.6 + 0.4 * near];
  });
}

/** The same skin seen from the other side. */
function turnOver(geometry: BufferGeometry) {
  const index = geometry.getIndex()!;
  for (let n = 0; n < index.count; n += 3) {
    const [b, c] = [index.getX(n + 1), index.getX(n + 2)];
    index.setX(n + 1, c);
    index.setX(n + 2, b);
  }
}

/** The box behind the lid: its back, its sides, and the rolled edge the lid closes on. */
export function box(tin: Tin): BufferGeometry {
  const back = -tin.depth / 2;
  const rim = tin.depth / 2 - LID;
  const steps: Step[] = [
    [-CORNER, back, -90],
    [-0.0028, back, -90],
    ...bend(-0.0034, back + 0.0026, 0.0026, -90, 0, 3),
    [-0.0008, rim - 0.0042, 0],
    ...bend(-0.0008, rim - 0.0026, 0.0014, -80, 80, 5), // the rolled edge
    [-0.0012, rim - 0.0008, 0],
    [-0.0012, tin.depth / 2 - 0.0035, 0], // under the lid
    [-0.0012, tin.depth / 2 - 0.003, 90],
    [-0.0021, tin.depth / 2 - 0.003, 90],
    [-0.0021, back + 0.004, 180],
    [-0.0045, back + 0.0016, 90],
    [-CORNER, back + 0.0016, 90],
  ];
  return shaded(band(tin, steps, [true, true], true), (at, normal) => {
    const worn = 0.82 + 0.3 * chance(Math.round(at.x * 400) + Math.round(at.y * 260) * 7);
    const rolled = Math.abs(at.z - rim + 0.0026) < 0.0016;
    const inside = normal.z > 0.5 && at.z < 0 ? 0.35 : 1;
    const [r, g, b] = rolled ? [0.86, 0.7, 0.42] : [0.5, 0.36, 0.17];
    return [[r * worn, g * worn, b * worn], inside * (rolled ? 1 : mix(0.55, 0.95, smooth(rim - 0.004, back + 0.01, at.z)))];
  });
}

/** The lacquer inside the box, in rings round the middle so that light can fall off towards the edge. */
export function inside(tin: Tin): BufferGeometry {
  const [back, front] = [-tin.depth / 2 + 0.0019, tin.depth / 2 - 0.0036];
  const wall = band(tin, [[-0.0023, front, 180], [-0.0023, back + 0.003, 180], [-0.005, back, 135]], [false, false], true);
  const rings = [1, 0.86, 0.7, 0.52, 0.34, 0.17, 0.001];
  const from = band(tin, rings.map(() => [-0.005, back, 90] as const), [false, false], true);
  const position = from.getAttribute('position');
  const round = position.count / rings.length;
  const middle = tin.height * 0.42;
  for (let n = 0; n < position.count; n++) {
    const share = rings[Math.floor(n / round)];
    position.setXY(n, position.getX(n) * share, middle + (position.getY(n) - middle) * share);
  }
  return shaded(mergeGeometries([wall, from])!, (at) => {
    const far = Math.hypot(at.x / tin.width, ((at.y - middle) / tin.height) * 0.9) * 2;
    const light = at.z > back + 0.001 ? 0.34 : mix(1, 0.3, smooth(0, 1.05, far));
    return [[light, light * mix(0.82, 0.62, far), light * mix(0.5, 0.22, far)], 1];
  });
}

/** A ring of light round the tin at the seam, brightest at the metal. */
export function seam(tin: Tin): BufferGeometry {
  const at = tin.depth / 2 - LID - 0.0004;
  return shaded(band(tin, [0.03, 0.021, 0.0135, 0.008, 0.0035, -0.0008].map((out) => [out, at, 90] as const), [false, false], true), (p) => {
    const [dx, dy] = [Math.max(0, Math.abs(p.x) - tin.width / 2), Math.max(0, Math.abs(p.y - tin.height / 2) - tin.height / 2)];
    const light = 0.8 * clamp(1 - Math.hypot(dx, dy) / 0.03) ** 3.2;
    return [[light, light * 0.52, light * 0.1], 1];
  });
}

const GREEN = '#5f7458';

/** Enamel that has been in many hands: greener below, browner where the thumb goes, worn to the metal along the edge. */
export function front(pen: CanvasRenderingContext2D, relief: boolean) {
  const { width: w, height: all } = pen.canvas;
  const top = all * (1 - FACE);
  const h = all - top;
  pen.fillStyle = relief ? '#8c8c8c' : '#ffffff';
  pen.fillRect(0, 0, w, all);
  if (!relief) {
    const down = pen.createLinearGradient(0, top, 0, all);
    down.addColorStop(0, '#69765a');
    down.addColorStop(0.5, GREEN);
    down.addColorStop(1, '#567356');
    pen.fillStyle = down;
    pen.fillRect(0, top, w, h);
    clouds(pen, top);
  }
  pen.save();
  pen.translate(0, top);
  panel(pen, w, h, relief);
  print(pen, w, h, relief);
  slot(pen, w, h, relief);
  if (relief) dents(pen, w, h);
  else wear(pen, w, h);
  pen.restore();
}

/** Draws all of it first and blurs it once: a blur for every stroke takes ten times as long. */
function softly(pen: CanvasRenderingContext2D, blur: number, draw: (layer: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [pen.canvas.width, pen.canvas.height];
  const layer = canvas.getContext('2d')!;
  layer.setTransform(pen.getTransform());
  draw(layer);
  pen.save();
  pen.resetTransform();
  pen.filter = `blur(${blur}px)`;
  pen.drawImage(canvas, 0, 0);
  pen.restore();
}

/** Lighter and darker patches, too soft to see one by one. */
function clouds(pen: CanvasRenderingContext2D, top: number) {
  const { width: w, height: all } = pen.canvas;
  pen.save();
  pen.beginPath();
  pen.rect(0, top, w, all - top);
  pen.clip();
  softly(pen, w * 0.09, (layer) => {
    for (let n = 0; n < 26; n++) {
      const light = chance(n + 5) > 0.5;
      layer.fillStyle = light ? `rgba(150,170,132,${0.1 + 0.12 * chance(n)})` : `rgba(48,58,40,${0.1 + 0.14 * chance(n)})`;
      layer.beginPath();
      layer.ellipse(chance(n * 2) * w, top + chance(n * 3 + 1) * (all - top), w * (0.1 + 0.16 * chance(n + 9)), w * (0.1 + 0.3 * chance(n + 7)), chance(n + 2) * 3, 0, 7);
      layer.fill();
    }
    layer.fillStyle = 'rgba(122,98,62,0.42)'; // where it was held
    layer.beginPath();
    layer.ellipse(w * 0.27, top + (all - top) * 0.55, w * 0.13, w * 0.42, 0.1, 0, 7);
    layer.fill();
  });
  pen.restore();
}

/** The pressed line that runs along the edge, twice. */
function panel(pen: CanvasRenderingContext2D, w: number, h: number, relief: boolean) {
  for (const [inset, wide, strength] of [[0.07, 0.022, 0.5], [0.098, 0.01, 0.34]] as const) {
    const [i, r] = [w * inset, w * 0.075];
    for (const [shift, tone] of relief ? [[0, `rgba(235,235,235,${strength})`]] as const : ([[-1.2, `rgba(205,222,186,${strength * 0.34})`], [1.2, `rgba(20,30,18,${strength * 0.5})`]] as const)) {
      pen.strokeStyle = tone;
      pen.lineWidth = w * wide * (relief ? 1 : 0.4);
      pen.beginPath();
      pen.roundRect(i + shift, i + shift, w - 2 * i, h - 2 * i, r);
      pen.stroke();
    }
  }
}

/** Three lines of print that ran along the tin, rubbed away except for a few bright scraps. */
function print(pen: CanvasRenderingContext2D, w: number, h: number, relief: boolean) {
  pen.save();
  pen.translate(w * 0.36, h * 0.28);
  pen.rotate(Math.PI / 2);
  pen.lineCap = 'round';
  [[0, 0.05, 0.36, 11], [-0.115, 0.075, 0.42, 9], [-0.2, 0.034, 0.3, 16]].forEach(([line, tall, long, many], row) => {
    for (let n = 0; n < many; n++) {
      const id = row * 40 + n;
      const x = ((n + 0.5) / many) * long * h;
      const [size, y] = [tall * w, line * w];
      // Every letter is one or two strokes of a letter; which one you cannot say any more.
      const left = chance(id + 3);
      if (left < 0.34) continue;
      pen.strokeStyle = relief ? 'rgba(185,185,185,0.4)' : left > 0.9 ? 'rgba(232,234,216,0.8)' : `rgba(190,200,170,${0.05 + 0.2 * left})`;
      pen.lineWidth = size * 0.2;
      pen.beginPath();
      const kind = Math.floor(chance(id + 11) * 4);
      if (kind !== 1) {
        pen.moveTo(x, y - size / 2);
        pen.lineTo(x, y + size * (left > 0.9 ? 0.1 : 0.5));
      }
      if (kind === 1) pen.arc(x, y, size * 0.4, chance(id) * 3, 3 + chance(id + 1) * 3);
      if (kind === 2) pen.arc(x + size * 0.05, y - size * 0.2, size * 0.28, -1.5, 1.6);
      if (kind === 3) pen.lineTo(x + size * 0.45, y + size * 0.5);
      pen.stroke();
    }
  });
  pen.restore();
}

/** The slot by the hinge, half way up. */
function slot(pen: CanvasRenderingContext2D, w: number, h: number, relief: boolean) {
  const [x, y, wide, tall] = [w * 0.085, h * 0.405, w * 0.036, h * 0.19];
  if (!relief) {
    pen.fillStyle = 'rgba(198,212,178,0.5)';
    pen.beginPath();
    pen.roundRect(x + 1.6, y + 1.6, wide, tall, wide / 2);
    pen.fill();
  }
  pen.fillStyle = relief ? '#2a2a2a' : '#262d20';
  pen.beginPath();
  pen.roundRect(x, y, wide, tall, wide / 2);
  pen.fill();
}

function dents(pen: CanvasRenderingContext2D, w: number, h: number) {
  softly(pen, w * 0.02, (layer) => {
    for (let n = 0; n < 7; n++) {
      layer.fillStyle = chance(n) > 0.4 ? 'rgba(60,60,60,0.34)' : 'rgba(200,200,200,0.3)';
      layer.beginPath();
      layer.ellipse((0.15 + 0.75 * chance(n + 31)) * w, (0.06 + 0.88 * chance(n + 47)) * h, w * (0.02 + 0.05 * chance(n + 3)), w * (0.02 + 0.03 * chance(n + 4)), chance(n) * 3, 0, 7);
      layer.fill();
    }
  });
}

/** Scratches, and bright metal where the enamel has gone: along the edge, and most at the corners. */
function wear(pen: CanvasRenderingContext2D, w: number, h: number) {
  for (let n = 0; n < 34; n++) {
    const [x, y, turn, long] = [chance(n + 60) * w, chance(n + 80) * h, 1.2 + chance(n + 70) * 0.9, w * (0.02 + 0.13 * chance(n + 90) ** 3)];
    pen.strokeStyle = chance(n) > 0.35 ? `rgba(206,216,190,${0.1 + 0.25 * chance(n + 4)})` : `rgba(30,38,26,${0.12 + 0.2 * chance(n + 4)})`;
    pen.lineWidth = 0.7 + chance(n + 5) * 0.7;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.quadraticCurveTo(x + Math.cos(turn) * long * 0.5 + 2, y + Math.sin(turn) * long * 0.5, x + Math.cos(turn) * long, y + Math.sin(turn) * long);
    pen.stroke();
  }
  const edge = (on: CanvasRenderingContext2D, wide: number, tone: string, from = 0, long = 1) => {
    on.strokeStyle = tone;
    on.lineWidth = wide;
    on.beginPath();
    on.roundRect(0, 0, w, h, w * 0.11);
    on.setLineDash([long * w, (1 - long) * w + 0.001]);
    on.lineDashOffset = -from * w;
    on.stroke();
  };
  softly(pen, 1.5, (layer) => edge(layer, w * 0.05, 'rgba(172,190,152,0.55)'));
  softly(pen, 0.6, (layer) => {
    for (let n = 0; n < 15; n++) edge(layer, w * (0.014 + 0.022 * chance(n + 21)), `rgba(${n % 3 ? '214,190,132' : '232,226,204'},${0.45 + 0.5 * chance(n + 22)})`, chance(n + 23) * 5.8, 0.03 + 0.16 * chance(n + 24) ** 2);
    for (const [cx, cy] of [[0.035, 0.018], [0.965, 0.018], [0.035, 0.982], [0.965, 0.982]]) {
      layer.fillStyle = 'rgba(214,190,134,0.6)';
      layer.beginPath();
      layer.ellipse(cx * w, cy * h, w * (0.02 + 0.02 * chance(cx * 9 + cy)), w * 0.02, 0.8, 0, 7);
      layer.fill();
    }
  });
}
