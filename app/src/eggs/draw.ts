/** For the small surprises: everything is cut like the portraits, in ink and paper, and is a function of time alone. */
export interface View {
  w: number;
  h: number;
  /** Where the ground is: the top of the text field. */
  ground: number;
  /** Dark on a light screen, light on a dark one. */
  ink: string;
}
export interface Scene {
  /** In seconds. */
  lasts: number;
  paint(c: CanvasRenderingContext2D, t: number, view: View): void;
}

export const NIGHT = '#0a1b29';
export const PAPER = '#f6ead0';

/** Chance, but the same one every time. */
export const chance = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const mix = (a: number, b: number, x: number) => a + (b - a) * x;
/** From 0 to 1 between two moments, gently at both ends. */
export const ease = (t: number, from: number, to: number) => {
  const x = clamp((t - from) / (to - from));
  return x * x * (3 - 2 * x);
};

/** One push of the gouge: from thick to thin, a little fuller on one side. */
export function cut(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, from: number, to = 0) {
  const a = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2;
  const [dx, dy] = [Math.cos(a), Math.sin(a)];
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const middle = (from + to) / 2;
  c.beginPath();
  c.moveTo(x0 + (dx * from) / 2, y0 + (dy * from) / 2);
  c.quadraticCurveTo(mx + dx * middle * 0.8, my + dy * middle * 0.8, x1 + (dx * to) / 2, y1 + (dy * to) / 2);
  c.lineTo(x1 - (dx * to) / 2, y1 - (dy * to) / 2);
  c.quadraticCurveTo(mx - dx * middle * 0.35, my - dy * middle * 0.35, x0 - (dx * from) / 2, y0 - (dy * from) / 2);
  c.fill();
}

/** A shape through points, x and y in turn. */
export function shape(c: CanvasRenderingContext2D, points: number[], fill?: string | CanvasGradient, line?: string, width = 2.5) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.stroke();
  }
}

/** Draws with its own place, turn and size. */
export function at(c: CanvasRenderingContext2D, x: number, y: number, turn: number, size: number | [number, number], draw: () => void) {
  const [sx, sy] = typeof size === 'number' ? [size, size] : size;
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(sx, sy);
  draw();
  c.restore();
}

export function night(c: CanvasRenderingContext2D, { w, h }: View, how: number) {
  c.globalAlpha = how;
  c.fillStyle = NIGHT;
  c.fillRect(0, 0, w, h);
  c.globalAlpha = 1;
}
