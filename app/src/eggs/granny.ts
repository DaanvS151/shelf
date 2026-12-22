/** She sometimes lies very still. So that nobody gets ideas, she hangs out a card. */
import { at, chance, cut, ease, PAPER, shape, type Scene } from './draw';

const INK = '#12293b';
const LETTERS: Record<string, number[][]> = {
  I: [[0.35, 0, 0.35, 1]],
  A: [[0.38, 0, 0, 1], [0.38, 0, 0.8, 1], [0.12, 0.64, 0.68, 0.6]],
  T: [[0, 0.03, 0.85, 0], [0.42, 0, 0.4, 1]],
  E: [[0, 0, 0.03, 1], [0, 0, 0.66, 0.02], [0, 0.5, 0.52, 0.47], [0.02, 1, 0.7, 0.96]],
  "'": [[0.24, 0, 0.12, 0.27]],
  N: [[0.02, 0, 0, 1], [0.02, 0, 0.68, 1], [0.68, 1, 0.7, 0]],
  D: [[0.02, 0, 0, 1], [0, 0, 0.5, 0.16], [0.5, 0.16, 0.6, 0.6], [0.6, 0.6, 0, 1]],
};
const WIDE: Record<string, number> = { I: 0.72, "'": 0.42, ' ': 0.55 };

function write(c: CanvasRenderingContext2D, words: string, x: number, y: number, size: number, seed: number) {
  for (const [n, letter] of [...words].entries()) {
    const [dy, tall] = [(chance(seed + n) - 0.5) * size * 0.14, size * (0.92 + 0.2 * chance(seed + n * 3))];
    for (const [k, [x0, y0, x1, y1]] of (LETTERS[letter] ?? []).entries())
      cut(c, x + x0 * size, y + dy + y0 * tall, x + x1 * size, y + dy + y1 * tall, size * (0.15 + 0.06 * chance(seed + n * 5 + k)), size * 0.09);
    x += size * (WIDE[letter] ?? 1);
  }
}

const scene: Scene = {
  lasts: 6,
  paint(c, t, { w, h, ink }) {
    const down = ease(t, 0, 0.5) * (1 - ease(t, 5.2, 6));
    const swing = 0.2 * Math.exp(-0.75 * t) * Math.sin(t * 4.6 + 0.4);
    const [x, y] = [w / 2, Math.min(h * 0.34, 260)];
    at(c, x, (down - 1) * (y + 150), swing, 1, () => {
      c.fillStyle = ink;
      cut(c, 0, -60, 0, y - 60, 2.6, 2.6);
      cut(c, 0, y - 62, -92, y + 1, 2.6, 2.6);
      cut(c, 0, y - 62, 92, y + 1, 2.6, 2.6);
      c.shadowColor = 'rgb(6 18 28 / 0.35)';
      c.shadowBlur = 22;
      c.shadowOffsetY = 9;
      shape(c, [-128, y - 8, -40, y - 4, 60, y - 10, 127, y - 5, 131, y + 60, 126, y + 128, 20, y + 133, -70, y + 127, -130, y + 131, -126, y + 60], PAPER);
      c.shadowColor = 'transparent';
      shape(c, [-120, y - 1, 119, y + 1, 121, y + 121, -121, y + 123], undefined, INK, 3.4);
      c.fillStyle = INK;
      write(c, "I ATE'NT", -103, y + 17, 33, 3);
      write(c, 'DEAD', -62, y + 70, 34, 11);
      for (let i = 0; i < 9; i++) cut(c, -116 + i * 3, y + 118 - i * 5, -108 + i * 3.4, y + 112 - i * 5, 1.8, 0);
      c.beginPath();
      c.arc(-92, y + 6, 3.4, 0, 7);
      c.arc(92, y + 7, 3.4, 0, 7);
      c.fill();
    });
    for (let i = 0; i < 6; i++) bee(c, t, i, x, y + 60, down, ink);
  },
};
export default scene;

/** Her bees go where they please, and mostly round her. */
function bee(c: CanvasRenderingContext2D, t: number, i: number, x: number, y: number, here: number, ink: string) {
  const place = (s: number): [number, number] => {
    const a = s * (1.1 + 0.35 * chance(i)) * (i % 2 ? 1 : -1) + i * 1.7;
    const come = 1 - ease(s, 0.1, 1.5) + ease(s, 4.8, 6);
    return [x + Math.cos(a) * (150 + 26 * chance(i + 5)) + Math.sin(s * 5 + i) * 13 + come * 330 * (i % 2 ? 1 : -1), y + Math.sin(a * 1.25) * 122 + Math.cos(s * 6.2 + i) * 12 - come * 60];
  };
  c.fillStyle = ink;
  for (let k = 3; k < 15; k++) {
    const [px, py] = place(t - k * 0.055);
    c.globalAlpha = 0.5 * (1 - k / 15) * here;
    c.beginPath();
    c.arc(px, py, 1.2, 0, 7);
    if (k % 2) c.fill();
  }
  c.globalAlpha = 1;
  const [[bx, by], [ax]] = [place(t), place(t - 0.03)];
  at(c, bx, by, Math.sin(t * 6 + i) * 0.3, [bx < ax ? -1 : 1, 1], () => {
    c.fillStyle = 'rgb(214 230 236 / 0.92)';
    c.strokeStyle = INK;
    c.lineWidth = 1.1;
    for (const tilt of [-0.5, 0.35]) {
      c.beginPath();
      c.ellipse(-2 + tilt * 5, -7, 3.6, 7 * (0.55 + 0.45 * Math.abs(Math.sin(t * 60 + i))), tilt, 0, 7);
      c.fill();
      c.stroke();
    }
    c.fillStyle = '#efb526';
    c.beginPath();
    c.ellipse(0, 0, 8, 5.4, 0, 0, 7);
    c.fill();
    c.stroke();
    c.fillStyle = INK;
    cut(c, -3.6, -4.6, -3.6, 4.6, 2.4, 2.4);
    cut(c, 1, -5.2, 1, 5.2, 2.4, 2.4);
    c.beginPath();
    c.arc(7, -0.5, 3.1, 0, 7);
    c.fill();
  });
}
