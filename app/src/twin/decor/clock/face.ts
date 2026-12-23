/** The printed face: tall numerals drawn with a broad pen, an oval ring of minutes, and the maker's name. */
import { clamp, mix } from '../kit';

type Way = readonly (readonly [x: number, y: number, wide: number])[];

/** Figures in a box of 0.7 by 1, as the lines a pen makes and how broad it is on its way. */
const FIGURES: Record<string, readonly Way[]> = {
  0: [[[0.35, 0.01, 0.02], [0.13, 0.12, 0.076], [0.09, 0.5, 0.137], [0.13, 0.88, 0.076], [0.35, 0.99, 0.02], [0.57, 0.88, 0.076], [0.61, 0.5, 0.137], [0.57, 0.12, 0.076], [0.35, 0.01, 0.02]]],
  1: [[[0.4, 0.02, 0.2], [0.4, 0.5, 0.2], [0.4, 0.98, 0.2]], [[0.42, 0.03, 0.03], [0.26, 0.12, 0.022], [0.12, 0.27, 0.03], [0.09, 0.3, 0.06]], [[0.14, 0.985, 0.025], [0.4, 0.985, 0.03], [0.66, 0.985, 0.025]]],
  2: [[[0.16, 0.27, 0.099], [0.1, 0.2, 0.05], [0.18, 0.06, 0.022], [0.36, 0.02, 0.03], [0.54, 0.12, 0.106], [0.57, 0.27, 0.142], [0.46, 0.47, 0.099], [0.24, 0.72, 0.035], [0.09, 0.93, 0.025]], [[0.09, 0.93, 0.02], [0.22, 0.88, 0.085], [0.42, 0.93, 0.121], [0.58, 0.92, 0.063], [0.67, 0.78, 0.02]]],
  3: [[[0.17, 0.2, 0.098], [0.12, 0.13, 0.05], [0.22, 0.03, 0.022], [0.38, 0.03, 0.04], [0.5, 0.12, 0.104], [0.5, 0.29, 0.118], [0.38, 0.44, 0.04], [0.26, 0.47, 0.02]], [[0.26, 0.47, 0.02], [0.44, 0.49, 0.05], [0.58, 0.62, 0.126], [0.58, 0.79, 0.133], [0.44, 0.95, 0.062], [0.26, 0.98, 0.022], [0.1, 0.89, 0.05], [0.14, 0.79, 0.104]]],
  4: [[[0.5, 0.02, 0.03], [0.3, 0.34, 0.024], [0.04, 0.69, 0.022]], [[0.04, 0.69, 0.03], [0.36, 0.69, 0.034], [0.68, 0.69, 0.03]], [[0.49, 0.03, 0.19], [0.49, 0.5, 0.19], [0.49, 0.98, 0.19]], [[0.26, 0.985, 0.025], [0.49, 0.985, 0.03], [0.7, 0.985, 0.025]]],
  5: [[[0.17, 0.05, 0.02], [0.14, 0.26, 0.022], [0.12, 0.49, 0.02]], [[0.16, 0.05, 0.03], [0.3, 0.09, 0.106], [0.48, 0.09, 0.099], [0.62, 0.0, 0.02]], [[0.12, 0.49, 0.02], [0.28, 0.39, 0.035], [0.48, 0.44, 0.106], [0.58, 0.65, 0.157], [0.5, 0.88, 0.099], [0.31, 0.98, 0.025], [0.11, 0.92, 0.03], [0.1, 0.8, 0.07], [0.16, 0.78, 0.099]]],
  6: [[[0.53, 0.2, 0.083], [0.58, 0.13, 0.05], [0.5, 0.03, 0.022], [0.35, 0.05, 0.035], [0.17, 0.27, 0.094], [0.09, 0.6, 0.123], [0.17, 0.87, 0.088], [0.35, 0.985, 0.03], [0.53, 0.89, 0.071], [0.6, 0.69, 0.094], [0.52, 0.48, 0.06], [0.37, 0.42, 0.024], [0.22, 0.52, 0.022], [0.2, 0.66, 0.024], [0.27, 0.74, 0.05]]],
  7: [[[0.07, 0.27, 0.02], [0.08, 0.1, 0.03], [0.09, 0.02, 0.02]], [[0.08, 0.13, 0.03], [0.22, 0.06, 0.14], [0.44, 0.12, 0.15], [0.64, 0.04, 0.02]], [[0.65, 0.03, 0.02], [0.5, 0.33, 0.035], [0.34, 0.63, 0.12], [0.28, 0.98, 0.19]]],
  8: [[[0.36, 0.015, 0.02], [0.18, 0.07, 0.053], [0.12, 0.22, 0.087], [0.22, 0.38, 0.104], [0.4, 0.51, 0.109], [0.58, 0.65, 0.098], [0.62, 0.8, 0.076], [0.5, 0.95, 0.05], [0.33, 0.985, 0.022], [0.13, 0.92, 0.05], [0.06, 0.77, 0.059], [0.15, 0.62, 0.035], [0.36, 0.49, 0.022], [0.54, 0.36, 0.03], [0.6, 0.21, 0.053], [0.53, 0.07, 0.045], [0.36, 0.015, 0.02]]],
};

// A nine is a six that stands on its head.
FIGURES[9] = FIGURES[6].map((way) => way.map(([x, y, wide]) => [0.7 - x, 1 - y, wide] as const));

/** Fills in the way between the points and lays the breadth of the pen along it. */
function sweep(pen: CanvasRenderingContext2D, way: Way, dx: number) {
  const at = (n: number) => way[clamp(n, 0, way.length - 1)];
  const line: [number, number, number][] = [];
  for (let n = 0; n < way.length - 1; n++) {
    for (let k = 0; k < 7 || (k === 7 && n === way.length - 2); k++) {
      const t = k / 7;
      const [a, b, c, d] = [at(n - 1), at(n), at(n + 1), at(n + 2)];
      line.push([0, 1, 2].map((i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3)) as [number, number, number]);
    }
  }
  const [one, other]: [number, number][][] = [[], []];
  line.forEach(([x, y, wide], n) => {
    const [a, b] = [line[Math.max(0, n - 1)], line[Math.min(line.length - 1, n + 1)]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [u, v] = [((a[1] - b[1]) / long) * (wide / 2), ((b[0] - a[0]) / long) * (wide / 2)];
    one.push([x + u + dx, y + v]);
    other.push([x - u + dx, y - v]);
  });
  for (let n = 1; n < line.length; n++) {
    pen.moveTo(...one[n - 1]);
    pen.lineTo(...one[n]);
    pen.lineTo(...other[n]);
    pen.lineTo(...other[n - 1]);
    pen.closePath();
  }
  // Thick ends are round, as a drop of ink.
  for (const [x, y, wide] of [line[0], line[line.length - 1]]) {
    if (wide > 0.15) continue; // stems are cut straight
    pen.moveTo(x + dx + wide / 2, y);
    pen.arc(x + dx, y, wide / 2, 0, Math.PI * 2, true);
  }
}

/** Where a numeral stands, as shares of half the face; how wide and high, in metres; and how far it leans with the hour. */
const PLACES: Record<number, [x: number, y: number, wide: number, high: number, turn: number]> = {
  12: [0, -0.815, 0.136, 0.112, 0],
  1: [0.5, -0.762, 0.056, 0.146, 30],
  2: [0.75, -0.395, 0.086, 0.1, 60],
  3: [0.81, 0, 0.1, 0.068, 90],
  4: [0.735, 0.395, 0.08, 0.098, -60],
  5: [0.5, 0.762, 0.084, 0.16, -30],
  6: [0, 0.82, 0.086, 0.115, 0],
  7: [-0.5, 0.762, 0.084, 0.16, 30],
  8: [-0.75, 0.395, 0.088, 0.102, 60],
  9: [-0.81, 0, 0.1, 0.068, -90],
  10: [-0.745, -0.385, 0.132, 0.092, -60],
  11: [-0.53, -0.765, 0.098, 0.14, -30],
};

const INK = '#2a2721';

const TALL = 0.827; // metres: it was drawn for a face as high as this, and is pressed flat for a lower one

/** `w` metres wide, for whatever canvas it gets. It stops after every part, so others can go first. */
export const printed = (w: number, h = TALL) => function* (pen: CanvasRenderingContext2D): Generator<void> {
  const [W, H] = [pen.canvas.width, pen.canvas.height];
  const paper = pen.createLinearGradient(0, 0, W * 0.5, H);
  paper.addColorStop(0, '#d9d5bf');
  paper.addColorStop(0.5, '#d2cfb8');
  paper.addColorStop(1, '#c8c4aa');
  pen.fillStyle = paper;
  pen.fillRect(0, 0, W, H);
  pen.translate(W / 2, H / 2);
  pen.scale(W / w, H / h); // metres from the middle, y downwards

  const [a, b] = [0.645 * (w / 2), 0.645 * (h / 2)];
  const inner = 0.87;
  const oval = (share: number, wide: number) => {
    pen.beginPath();
    pen.ellipse(0, 0, a * share, b * share, 0, 0, Math.PI * 2);
    pen.lineWidth = wide;
    pen.stroke();
  };
  pen.strokeStyle = pen.fillStyle = INK;
  oval(1, 0.0021);
  oval(inner, 0.0017);
  pen.globalAlpha = 0.75;
  pen.lineWidth = 0.0009;
  pen.beginPath();
  for (let n = 0; n < 60; n++) {
    const turn = ((n + 0.5) / 60) * Math.PI * 2;
    pen.moveTo(Math.sin(turn) * a * inner, -Math.cos(turn) * b * inner);
    pen.lineTo(Math.sin(turn) * a, -Math.cos(turn) * b);
  }
  pen.stroke();
  pen.globalAlpha = 1;
  for (let hour = 0; hour < 12; hour++) {
    const [from, to] = [-0.36, 0.36].map((n) => ((hour * 5 + n) / 60) * Math.PI * 2);
    pen.beginPath();
    pen.ellipse(0, 0, a * 0.992, b * 0.992, 0, from - Math.PI / 2, to - Math.PI / 2);
    pen.ellipse(0, 0, a * (inner + 0.008), b * (inner + 0.008), 0, to - Math.PI / 2, from - Math.PI / 2, true);
    pen.fill();
  }

  yield;

  for (const [hour, [x, y, wide, high, turn]] of Object.entries(PLACES)) {
    pen.save();
    pen.translate((x * w) / 2, (y * h) / 2);
    pen.rotate((turn * Math.PI) / 180);
    pen.scale(wide / (0.72 * hour.length), high);
    pen.translate(0, -0.5);
    pen.beginPath();
    [...hour].forEach((figure, n) => FIGURES[figure].forEach((way) => sweep(pen, way, 0.01 + 0.72 * (n - hour.length / 2))));
    pen.fill();
    pen.restore();
    if (+hour % 3 === 0) yield;
  }

  // The name, in the condensed letters of a station.
  const say = (text: string, y: number, high: number, wide: number, weight: number, spread = 0) => {
    pen.save();
    pen.translate(0, y);
    pen.font = `${weight} 100px "Instrument Sans Variable", "Arial Narrow", Arial, sans-serif`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.letterSpacing = `${spread}px`;
    const across = pen.measureText(text).width;
    pen.scale(wide / across, high / 71);
    pen.fillText(text, 0, 5);
    pen.restore();
  };
  say('EST 1863', -0.163, 0.0135, 0.083, 500, 4);
  say('OLD TOWN', -0.127, 0.038, 0.172, 750, 2);
  say('CLOCKS', -0.0895, 0.0165, 0.073, 600, 6);
  say('LONDON', 0.142, 0.0165, 0.083, 550, 6);

  yield;

  // The frame keeps some light away from the edges.
  for (const [x0, y0, x1, y1, deep, much] of [[0, -h / 2, 0, h / 2, 0.026, 0.42], [-w / 2, 0, w / 2, 0, 0.02, 0.3], [w / 2, 0, -w / 2, 0, 0.02, 0.3], [0, h / 2, 0, -h / 2, 0.012, 0.22]] as const) {
    const fall = pen.createLinearGradient(x0, y0, mix(x0, x1, deep / Math.hypot(x1 - x0, y1 - y0)), mix(y0, y1, deep / Math.hypot(x1 - x0, y1 - y0)));
    fall.addColorStop(0, `rgba(30,24,16,${much})`);
    fall.addColorStop(0.4, `rgba(30,24,16,${much * 0.4})`);
    fall.addColorStop(1, 'rgba(30,24,16,0)');
    pen.fillStyle = fall;
    pen.fillRect(-w / 2, -h / 2, w, h);
  }
};
