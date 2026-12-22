/** Three miles across the fields after rain, and straight through the drawing room. */
import { at, chance, cut, ease, type Scene } from './draw';

const MUD = ['#5d4128', '#70502f'];
const STEPS = 13;

const scene: Scene = {
  lasts: 7.2,
  paint(c, t, { w, h, ground }) {
    const way = (u: number): [number, number] => [w * (0.12 + 0.76 * u + 0.1 * Math.sin(u * 7)), ground - 30 - (ground - h * 0.12) * u];
    for (let i = 0; i < STEPS; i++) {
      const since = t - 0.25 - i * 0.3;
      if (since < 0) continue;
      const u = i / (STEPS - 1);
      const [[x, y], [nx, ny]] = [way(u), way(u + 0.02)];
      const turn = Math.atan2(ny - y, nx - x) + Math.PI / 2;
      const side = i % 2 ? 1 : -1;
      c.globalAlpha = 0.94 * (1 - ease(since, 2.9, 3.6));
      c.fillStyle = MUD[i % 2];
      at(c, x + Math.cos(turn) * 15 * side, y + Math.sin(turn) * 15 * side, turn + side * 0.12, 1.12 * (1 + 0.12 * (1 - ease(since, 0, 0.12))), () => {
        // the sole of a half boot, with the nails left bare
        c.beginPath();
        c.moveTo(0, -31);
        c.bezierCurveTo(10, -31, 13, -19, 11, -8);
        c.bezierCurveTo(10, 0, 7, 4, 6.5, 9);
        c.lineTo(-6, 9);
        c.bezierCurveTo(-7, 3, -11, -2, -11, -11);
        c.bezierCurveTo(-11, -23, -9, -31, 0, -31);
        c.fill();
        c.beginPath();
        c.moveTo(-7.5, 14);
        c.lineTo(7.5, 14);
        c.bezierCurveTo(9, 24, 5, 29, 0, 29);
        c.bezierCurveTo(-5, 29, -9, 24, -7.5, 14);
        c.fill();
        c.globalCompositeOperation = 'destination-out';
        for (let k = 0; k < 9; k++) cut(c, -6 + (k % 3) * 6, -23 + Math.floor(k / 3) * 9, -3.5 + (k % 3) * 6, -22 + Math.floor(k / 3) * 9, 2.2, 1);
        cut(c, -4, 20, 4, 20.5, 2.2, 1);
        c.globalCompositeOperation = 'source-over';
        // what flew off
        for (let k = 0; k < 9; k++) {
          const a = chance(i * 11 + k) * Math.PI * 2;
          const far = (19 + 25 * chance(i * 5 + k)) * ease(since, 0, 0.16);
          const big = 1.2 + 4 * chance(i * 3 + k * 2) ** 2;
          cut(c, Math.cos(a) * far, Math.sin(a) * far * 1.2, Math.cos(a) * (far + big * 2.4), Math.sin(a) * (far + big * 2.4) * 1.2, big * 1.5, big * 0.3);
        }
      });
    }
    c.globalAlpha = 1;
  },
};
export default scene;
