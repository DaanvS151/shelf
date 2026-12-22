/** The tiny white van, on its way to a client. It has done a great many kilometres. */
import { at, chance, cut, ease, shape, type Scene } from './draw';

const INK = '#12293b';
const [WHITE, SKY, DUST] = ['#fbf6e8', '#3b93c4', '#c9a26a'];

const scene: Scene = {
  lasts: 7.6,
  paint(c, t, { w, ground, ink }) {
    const size = Math.min(1.25, 0.9 + w / 2400);
    // she slows down half way, to have a look at something
    const go = (s: number) => {
      const u = s / 7.4;
      return -110 * size + (w + 260 * size) * (u + 0.115 * Math.sin(u * Math.PI * 2));
    };
    const x = go(t);
    const road = ground - 5;
    c.fillStyle = ink;
    c.globalAlpha = 0.75 * ease(t, 0, 0.5) * (1 - ease(t, 7, 7.6));
    for (let i = 0; i < w / 30; i++) cut(c, i * 32 + 14 * chance(i), road + 2 + 2.4 * chance(i + 40), i * 32 + 16 + 22 * chance(i + 9), road + 2 + 2.4 * chance(i + 41), 2.6, 0.4);
    for (let i = 0; i < 26; i++) {
      const born = i * 0.29;
      const age = t - born;
      if (age < 0 || age > 1.7) continue;
      const big = (6 + 24 * ease(age, 0, 1.3)) * (0.7 + 0.5 * chance(i)) * size;
      const [dx, dy] = [go(born) - 58 * size - age * 11, road - big * 0.55 - age * 13 * chance(i + 7)];
      c.globalAlpha = 0.85 * (1 - ease(age, 0.5, 1.7));
      c.fillStyle = DUST;
      c.beginPath();
      for (let k = 0; k < 7; k++) c.ellipse(dx + Math.cos(k * 0.9) * big * 0.55, dy + Math.sin(k * 0.9) * big * 0.34, big * 0.48, big * 0.4, 0, 0, 7);
      c.fill();
      c.fillStyle = ink;
      for (let k = 0; k < 3; k++) cut(c, dx - big * 0.5 + k * big * 0.4, dy + big * 0.2 - k * 3, dx - big * 0.2 + k * big * 0.4, dy - big * 0.1 - k * 3, 1.8, 0);
    }
    c.globalAlpha = 1;
    const jolt = Math.sin(t * 17) * 0.8 + (Math.sin(t * 5.3) > 0.93 ? -3.4 : 0);
    at(c, x, road, 0, size, () => {
      const wheel = (wx: number) =>
        at(c, wx, -12.5, (x / size - wx) / 12.5, 1, () => {
          c.fillStyle = INK;
          c.beginPath();
          c.arc(0, 0, 12.5, 0, 7);
          c.fill();
          c.fillStyle = WHITE;
          c.beginPath();
          c.arc(0, 0, 5.6, 0, 7);
          c.fill();
          c.fillStyle = INK;
          for (let k = 0; k < 4; k++) cut(c, 0, 0, Math.cos(k * 1.57) * 5.4, Math.sin(k * 1.57) * 5.4, 2, 1);
        });
      at(c, 0, jolt, -0.008 * jolt, 1, () => {
        c.fillStyle = WHITE;
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(-60, -16);
        c.lineTo(-60, -62);
        c.quadraticCurveTo(-59, -72, -48, -73);
        c.lineTo(22, -73);
        c.quadraticCurveTo(33, -72, 38, -62);
        c.lineTo(48, -42);
        c.quadraticCurveTo(61, -40, 63, -31);
        c.lineTo(63, -16);
        c.closePath();
        c.fill();
        c.stroke();
        // she drives with both hands on the wheel, in her good headscarf
        shape(c, [6, -66, 23, -66, 33, -60, 41, -43, 6, -42], '#cfe3ea', INK, 2.4);
        c.fillStyle = INK;
        c.beginPath();
        c.ellipse(17, -51, 6.2, 7, 0, 0, 7);
        c.fill();
        shape(c, [9, -43, 13, -48, 22, -48, 27, -43], SKY);
        c.fillStyle = SKY;
        c.beginPath();
        c.ellipse(15.5, -56.5, 7.6, 5.4, -0.25, 0, 7);
        c.fill();
        shape(c, [9, -57, 2, -61, 8, -53], SKY);
        shape(c, [-52, -66, -28, -66, -28, -46, -52, -46], '#1d4058', INK, 2);
        shape(c, [-22, -66, 0, -66, 0, -46, -22, -46], '#1d4058', INK, 2);
        c.fillStyle = WHITE;
        for (const wx of [-48, -18]) {
          cut(c, wx, -49, wx + 11, -63, 2.6, 0);
          cut(c, wx + 6, -48, wx + 14, -58, 1.8, 0);
        }
        c.fillStyle = INK;
        cut(c, 3, -42, 3, -17, 1.8, 1.2);
        cut(c, 8, -36, 14, -36, 2.2, 1.4);
        cut(c, -60, -30, 1, -29, 1.6, 0.6);
        cut(c, 7, -29, 60, -30, 1.6, 0.6);
        for (let i = 0; i < 8; i++) cut(c, -56 + i * 3.4, -17 - 1.4 * chance(i), -53 + i * 3.4, -25 + 6 * chance(i + 3), 1.7, 0);
        cut(c, -38, -37, -30, -34, 1.6, 0); // a dent nobody talks about
        cut(c, -34, -39, -28, -37, 1.4, 0);
        shape(c, [55, -36, 62, -34, 62, -27, 55, -27], '#ffd766', INK, 2);
        shape(c, [58, -19, 68, -19, 68, -13, 58, -13], INK);
        shape(c, [-66, -19, -56, -19, -56, -13, -66, -13], INK);
        c.fillStyle = '#c23b2a';
        c.fillRect(-60, -38, 3.5, 8);
      });
      wheel(-36);
      wheel(36);
    });
  },
};
export default scene;
