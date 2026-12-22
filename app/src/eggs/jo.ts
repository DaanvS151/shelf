/** Somebody left the garret window open while she was writing. */
import { at, chance, cut, ease, PAPER, shape, type Scene } from './draw';

const INK = '#12293b';

const scene: Scene = {
  lasts: 6.2,
  paint(c, t, { w, h }) {
    // ink where the pot went over
    for (const [n, [px, py, big, when]] of ([[0.24, 0.3, 1, 0.35], [0.7, 0.56, 0.72, 0.6], [0.45, 0.72, 0.5, 0.8]] as const).entries()) {
      const s = t - when;
      if (s < 0) continue;
      c.globalAlpha = 1 - ease(t, 4.4, 5.8);
      c.fillStyle = INK;
      const r = 34 * big * ease(s, -0.05, 0.13);
      const [x, y] = [px * w, py * h];
      c.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const edge = r * (1 + 0.1 * Math.sin(a * 3 + n) + 0.07 * Math.sin(a * 7 + n * 2));
        c.lineTo(x + Math.cos(a) * edge, y + Math.sin(a) * edge);
      }
      c.fill();
      for (let i = 0; i < 15; i++) {
        const a = chance(n * 19 + i) * Math.PI * 2;
        const far = r * (1.1 + 1.25 * chance(n * 23 + i));
        const drop = (1.5 + 5 * chance(n * 29 + i) ** 2) * big;
        cut(c, x + Math.cos(a) * far, y + Math.sin(a) * far, x + Math.cos(a) * (far - drop * 3), y + Math.sin(a) * (far - drop * 3), drop * 2, drop * 0.3);
      }
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 15; i++) {
      const s = t - chance(i) * 1.9;
      const u = s / (2.5 + 1.3 * chance(i + 20));
      if (u < 0 || u > 1) continue;
      const x = -70 + (w + 140) * u ** 1.15;
      const y = h * (0.14 + 0.72 * chance(i + 3)) - 130 * u + Math.sin(s * 3.1 + i) * 42;
      const [flip, big] = [Math.cos(s * (3.2 + 2 * chance(i + 8)) + i), 0.8 + 0.55 * chance(i + 12)];
      at(c, x, y, -0.5 + s * (0.7 * chance(i + 6) - 0.1) + Math.sin(s * 2.2 + i) * 0.35, [big * (Math.abs(flip) * 0.9 + 0.1), big], () => {
        c.shadowColor = 'rgb(6 18 28 / 0.28)';
        c.shadowBlur = 12;
        c.shadowOffsetY = 6;
        const curl = 5 * flip;
        c.beginPath();
        c.moveTo(-27, -36);
        c.quadraticCurveTo(0, -36 - curl, 27, -35);
        c.quadraticCurveTo(27 + curl, 0, 26, 36);
        c.quadraticCurveTo(0, 36 + curl, -27, 35);
        c.quadraticCurveTo(-27 + curl, 0, -27, -36);
        c.fillStyle = flip > 0 ? PAPER : '#e6d7b6';
        c.fill();
        c.shadowColor = 'transparent';
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.stroke();
        if (flip < 0) return;
        // her hand is quick, and she crosses out
        c.beginPath();
        for (let row = 0; row < 8; row++) {
          const long = row === 7 ? 18 : 38 + 6 * chance(i * 9 + row);
          for (let k = 0; k <= long; k += 1.6) {
            const wobble = (k * 7 + row * 5) % 11 < 1.6 ? NaN : Math.sin(k * 2.3 + row + i) * 1.7;
            if (Number.isNaN(wobble)) c.moveTo(-21 + k + 1.6, -27 + row * 7.6);
            else c.lineTo(-21 + k, -27 + row * 7.6 + wobble);
          }
          c.moveTo(-21, -27 + (row + 1) * 7.6);
        }
        c.lineWidth = 1.05;
        c.stroke();
        c.fillStyle = INK;
        if (i % 3 === 0) cut(c, -20, -11.6, 16, -12.6, 2.6, 1.6);
        if (i % 4 === 1) shape(c, [12, 21, 17, 18, 21, 22, 18, 27, 13, 26], INK);
      });
    }
  },
};
export default scene;
