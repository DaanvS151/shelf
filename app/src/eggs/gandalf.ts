/** What he is proudest of after a certain front door: fireworks, and last of all a dragon that flies over everybody's head. */
import { at, chance, cut, ease, night, PAPER, shape, type Scene } from './draw';

const [GOLD, RED, BLUE] = ['#f6c549', '#e2492f', '#8fc3dc'];
const BURSTS: [at: number, x: number, y: number, size: number, colour: string][] = [
  [0.9, 0.27, 0.25, 1, GOLD],
  [1.45, 0.75, 0.19, 0.8, BLUE],
  [2, 0.52, 0.37, 1.2, RED],
  [2.5, 0.17, 0.46, 0.7, PAPER],
  [2.85, 0.84, 0.43, 0.8, GOLD],
];

const scene: Scene = {
  lasts: 7.4,
  paint(c, t, view) {
    const { w, h } = view;
    night(c, view, 0.86 * ease(t, 0, 0.45) * (1 - ease(t, 6.7, 7.4)));
    const unit = Math.min(w, 620) / 412;
    for (const [n, [when, px, py, size, colour]] of BURSTS.entries()) {
      const [x, y] = [px * w, py * h];
      const up = (t - when + 0.75) / 0.75;
      c.fillStyle = colour;
      if (up > 0 && up < 1) {
        const high = 1 - (1 - up) ** 2;
        const [rx, ry] = [x + (1 - high) * 34 * (n % 2 ? 1 : -1), h + (y - h) * high];
        cut(c, rx, ry, rx + (n % 2 ? 5 : -5), ry + 70 * (1 - up * 0.6), 4.5, 0);
        for (let i = 0; i < 6; i++) cut(c, rx + (chance(n * 9 + i) - 0.5) * 16, ry + 30 + i * 15, rx + (chance(n * 7 + i) - 0.5) * 20, ry + 38 + i * 16, 2, 0);
      }
      const s = t - when;
      if (s < 0 || s > 1.9) continue;
      const wide = 118 * size * unit * (1 - Math.exp(-3.4 * s));
      const left = 1 - ease(s, 0.8, 1.9);
      const rays = Math.round(30 * size) + 6;
      if (s < 0.14) {
        c.beginPath();
        c.arc(x, y, 16 * size * (1 - s / 0.14), 0, 7);
        c.fill();
      }
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + chance(n * 31 + i) * 0.14;
        const far = wide * (0.72 + 0.42 * chance(n * 17 + i));
        const near = far * (0.25 + 0.6 * ease(s, 0.05, 1.2));
        const drop = 46 * s * s;
        c.fillStyle = i % 5 === 2 ? PAPER : colour;
        cut(c, x + Math.cos(a) * far, y + Math.sin(a) * far + drop, x + Math.cos(a) * near, y + Math.sin(a) * near + drop * 0.7, 5.2 * left * size, 0);
        if (i % 2) cut(c, x + Math.cos(a) * far * 1.16, y + Math.sin(a) * far * 1.16 + drop, x + Math.cos(a) * far * 1.2, y + Math.sin(a) * far * 1.2 + drop + 5, 3.4 * left, 0.5);
      }
    }
    dragon(c, t - 3.35, w, h, unit * 1.15);
  },
};
export default scene;

function dragon(c: CanvasRenderingContext2D, t: number, w: number, h: number, unit: number) {
  if (t < 0 || t > 3.9) return;
  const along = (u: number): [number, number] => [w * (-0.42 + 1.95 * u), h * (0.4 - 0.17 * Math.sin(u * 4.4 - 0.5) + 0.018 * Math.sin(u * 21))];
  const head = t / 3.3;
  const body = Array.from({ length: 46 }, (_, k) => along(head - k * 0.0105 * unit * (412 / w)));
  const facing = (k: number) => {
    const [a, b] = [body[Math.max(0, k - 1)], body[Math.min(45, k + 1)]];
    return Math.atan2(a[1] - b[1], a[0] - b[0]);
  };
  // what falls off it goes out on the way down
  for (let i = 0; i < 70; i++) {
    const born = chance(i) * 3;
    const age = t - born;
    if (age < 0 || age > 1.1) continue;
    const [x, y] = along(born / 3.3 - 0.12 * chance(i + 50));
    c.fillStyle = i % 3 ? GOLD : RED;
    c.globalAlpha = 1 - age / 1.1;
    cut(c, x + (chance(i + 9) - 0.5) * 30, y + 26 * age + 95 * age * age, x + (chance(i + 9) - 0.5) * 34, y + 15 * age + 80 * age * age, 3.2, 0);
  }
  c.globalAlpha = 1;
  const wing = (side: 1 | -1, k: number) => {
    const flap = Math.sin(t * 8.5 - (side < 0 ? 0.5 : 0));
    at(c, ...body[k], facing(k), unit, () => {
      const tips = [0, 1, 2, 3, 4].map((i) => {
        const a = -Math.PI / 2 + 0.5 - i * 0.46 + (side < 0 ? 0.22 : 0);
        const far = (112 - i * 9) * (side < 0 ? 0.8 : 1);
        return [Math.cos(a) * far, Math.sin(a) * far * (0.3 + 0.7 * flap)];
      });
      shape(c, [6, 0, ...tips.flatMap(([x, y], i) => (i ? [(x + tips[i - 1][0]) / 2, ((y + tips[i - 1][1]) / 2) * 0.78, x, y] : [x, y])), -46, 2], side < 0 ? '#8e2a1c' : RED);
      c.fillStyle = GOLD;
      for (const [x, y] of tips) cut(c, 4, 0, x, y, 5, 1);
    });
  };
  wing(-1, 11);
  for (let k = 45; k >= 0; k--) {
    const thick = (k < 4 ? 11 + k * 1.6 : 17 * (1 - k / 47) ** 0.8 + 1.5) * unit;
    const a = facing(k);
    const [x, y] = body[k];
    c.fillStyle = k % 3 === 0 ? GOLD : RED;
    c.beginPath();
    c.ellipse(x, y, 8 * unit, thick * 0.62, a, 0, 7);
    c.fill();
    if (k % 3 === 1 && k > 3) {
      c.fillStyle = GOLD;
      cut(c, x + Math.sin(a) * thick * 0.5, y - Math.cos(a) * thick * 0.5, x + Math.sin(a) * thick * 1.35 - Math.cos(a) * 9, y - Math.cos(a) * thick * 1.35 - Math.sin(a) * 9, 6 * unit, 0);
    }
  }
  wing(1, 9);
  at(c, ...body[0], facing(0), unit, () => {
    shape(c, [-12, -9, 8, -11, 33, -5, 35, 0, 12, 1, 33, 6, 28, 10, 4, 10, -12, 8], GOLD);
    shape(c, [-8, -8, -26, -22, -14, -4], GOLD);
    shape(c, [2, -9, -12, -25, -3, -7], RED);
    c.fillStyle = '#0a1b29';
    c.beginPath();
    c.arc(10, -5, 2.4, 0, 7);
    c.fill();
    c.fillStyle = PAPER;
    for (let i = 0; i < 5; i++) cut(c, 36, 2 + i, 58 + 26 * chance(i + Math.floor(t * 14)), -8 + i * 7, 5, 0);
  });
}
