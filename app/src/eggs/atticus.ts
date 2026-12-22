/** A mockingbird comes to sit for a while and sings whatever it has heard. Nobody shoots at it. */
import { at, chance, clamp, cut, ease, mix, PAPER, shape, type Scene } from './draw';

const [COME, SING, GO] = [1.35, 1.9, 5.1];
const PHRASES = [0, 0.34, 0.68, 1.3, 1.55, 1.8, 2.05]; // it says everything a few times over

const scene: Scene = {
  lasts: 6.4,
  paint(c, t, { w, ground, ink }) {
    const [px, py] = [w * 0.66, ground - 24];
    const come = ease(t, 0, COME);
    const go = ease(t, GO, 6.4);
    const flying = t < COME || t > GO;
    const x = mix(w + 70, px, come) - go * (px + 90);
    const y = mix(py - 330, py, come ** 1.4) - Math.sin(come * Math.PI) * 24 - go * 380 * (0.35 + go * 0.65);
    const beat = Math.sin(t * 27);
    const song = PHRASES.findIndex((p) => t > SING + p && t < SING + p + 0.24);
    const hop = !flying ? Math.abs(Math.sin(clamp((t - 4.62) / 0.34) * Math.PI)) * 9 : 0;
    const nod = song >= 0 ? -0.16 : Math.sin(t * 2.3) * 0.05;
    at(c, x, y - hop, flying ? (go > 0 ? 0.24 : -0.12) : 0, 1.32, () => {
      if (!flying) {
        c.fillStyle = ink;
        cut(c, 0, 8, -3, 21, 2, 1.6);
        cut(c, 7, 8, 5, 21, 2, 1.6);
        for (const toe of [-3, 5]) {
          cut(c, toe, 20.5, toe - 7, 22, 1.8, 0.6);
          cut(c, toe, 20.5, toe + 5, 22, 1.8, 0.6);
        }
      }
      const tail = flying ? 0.02 : -0.42 + (song >= 0 ? 0.12 : 0);
      at(c, 15, -1, tail, 1, () => {
        shape(c, [0, -4, 24, -5, 45, -3, 46, 2, 24, 5, 0, 5], ink);
        c.fillStyle = PAPER;
        cut(c, 18, 3.6, 44, 1.6, 2.4, 1);
      });
      if (flying) wing(c, beat * 0.9 + 0.25, ink, 0.86);
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(-22, -11);
      c.bezierCurveTo(-26, 2, -14, 13, 2, 12);
      c.bezierCurveTo(12, 11, 19, 6, 20, -1);
      c.bezierCurveTo(12, -8, 2, -13, -8, -16);
      c.fill();
      c.fillStyle = PAPER;
      c.beginPath();
      c.moveTo(-22, -7);
      c.bezierCurveTo(-24, 4, -13, 11.5, 0, 10.6);
      c.bezierCurveTo(-8, 6, -13, 1, -14, -8);
      c.fill();
      c.fillStyle = ink;
      for (let i = 0; i < 5; i++) cut(c, -19 + i * 3.6, -1 + i * 2.6, -17 + i * 3.8, 2.4 + i * 2.2, 1.3, 0);
      at(c, -17, -15, nod, 1, () => {
        c.fillStyle = ink;
        c.beginPath();
        c.ellipse(0, -2, 9, 7.8, -0.2, 0, 7);
        c.fill();
        const open = song >= 0 ? 0.3 : 0.03;
        at(c, -7, -2, open, 1, () => shape(c, [0, -2.6, -13, -0.6, 0, 1.4], ink));
        at(c, -7, -1, -open, 1, () => shape(c, [0, -1, -11, 0.8, 0, 2.2], ink));
        c.fillStyle = PAPER;
        c.beginPath();
        c.arc(-3, -4, 2.1, 0, 7);
        c.fill();
        c.fillStyle = '#0c1f2f';
        c.beginPath();
        c.arc(-3.4, -4, 1.1, 0, 7);
        c.fill();
      });
      if (flying) wing(c, beat, ink, 1);
      else {
        shape(c, [-9, -9, 4, -10, 20, -2, 31, 4, 16, 5, 0, 3], ink, PAPER, 1.4);
        c.fillStyle = PAPER;
        cut(c, 0, -4.6, 11, -0.4, 3.2, 1.6);
        cut(c, 3, 0.6, 15, 2.6, 2.4, 1);
      }
    });
    if (song >= 0) {
      const age = t - SING - PHRASES[song];
      c.fillStyle = ink;
      for (let i = 0; i < 4; i++) {
        const a = Math.PI + 0.62 - i * 0.36 + (chance(song * 7 + i) - 0.5) * 0.12;
        const near = 17 + age * 74 + (i % 2) * 6;
        const [bx, by] = [x - 40, y - 25 - hop];
        cut(c, bx + Math.cos(a) * near, by + Math.sin(a) * near, bx + Math.cos(a) * (near + 15), by + Math.sin(a) * (near + 15), 4 * (1 - age / 0.26), 0.6);
      }
    }
  },
};
export default scene;

function wing(c: CanvasRenderingContext2D, up: number, ink: string, size: number) {
  at(c, -4, -9, 0, [size, size * (0.2 + 0.8 * up)], () => {
    shape(c, [-5, 3, -1, -14, 12, -34, 34, -52, 33, -40, 38, -37, 32, -28, 33, -20, 24, -12, 20, 0, 6, 6], ink, PAPER, 1.2);
    c.fillStyle = PAPER;
    shape(c, [9, -18, 22, -34, 26, -25, 15, -11], PAPER);
  });
}
