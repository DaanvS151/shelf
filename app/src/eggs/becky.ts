/** A leaving present from the academy goes out of the carriage window. It is a heavy one. */
import { at, chance, clamp, cut, ease, mix, PAPER, shape, type Scene } from './draw';

const INK = '#12293b';
const [COVER, BACK, GILT] = ['#7c3a22', '#5a2817', '#eebf57'];
const [LAND, LAND2] = [1.05, 1.62];

const scene: Scene = {
  lasts: 5.2,
  paint(c, t, { w, ground, ink }) {
    const floor = ground - 42;
    const x = t < LAND ? mix(w + 90, w * 0.46, t / LAND) : mix(w * 0.46, w * 0.36, ease(t, LAND, LAND2 + 0.2));
    const fall = clamp(t / LAND);
    const y = t < LAND ? mix(ground * 0.16, floor, fall * fall) - Math.sin(fall * Math.PI) * 46 : floor - Math.sin(clamp((t - LAND) / (LAND2 - LAND)) * Math.PI) * 52;
    const turn = t < LAND ? mix(-7.4, -0.5, fall) : mix(-0.5, 0, ease(t, LAND, LAND2));
    const spin = t < LAND2 ? Math.cos(Math.min(t, LAND2) * 11) : 1;
    const flat = ease(t, LAND2 - 0.25, LAND2);
    const gone = 1 - ease(t, 4.6, 5.2);
    c.globalAlpha = gone;
    for (const [k, when] of [LAND, LAND2].entries()) {
      const s = t - when;
      if (s < 0 || s > 1.1) continue;
      c.fillStyle = ink;
      c.globalAlpha = (1 - s / 1.1) * (k ? 0.6 : 0.95);
      for (let i = 0; i < 18; i++) {
        const a = Math.PI + (i / 17) * Math.PI;
        const near = (46 + 92 * ease(s, 0, 0.8)) * (0.85 + 0.35 * chance(i + k * 20));
        cut(c, w * 0.42 + Math.cos(a) * near * 1.35, ground - 6 + Math.sin(a) * near * 0.42, w * 0.42 + Math.cos(a) * (near + 26 * (1 - s)) * 1.35, ground - 6 + Math.sin(a) * (near + 26 * (1 - s)) * 0.42, 4.4, 0.4);
      }
    }
    c.globalAlpha = gone;
    at(c, x, y, turn, 1.25, () => {
      const wide = 38 * mix(Math.max(0.28, Math.abs(spin)), 1, flat);
      const thick = mix(24 * Math.sqrt(1 - spin * spin) + 6, 12, flat);
      // the pages, then the cover, seen from wherever it is in its fall
      shape(c, [-wide + 2, -27, wide + thick - 3, -24, wide + thick - 3, 27, -wide + 2, 29], PAPER, INK, 2);
      c.fillStyle = INK;
      for (let i = 0; i < 5; i++) cut(c, wide + 1 + (i * thick) / 6, -23, wide + 1 + (i * thick) / 6, 26, 1.1, 0.5);
      shape(c, [-wide - 3, 26, wide + thick, 25, wide + thick, 31, -wide - 3, 32], BACK, INK, 2);
      shape(c, [-wide - 3, -30, wide, -31, wide + 1, 29, -wide - 3, 30], spin > 0 || flat > 0.5 ? COVER : BACK, INK, 2.4);
      c.save();
      c.scale(wide / 38, 1);
      shape(c, [-33, -25, 33, -25, 33, 24, -33, 24], undefined, GILT, 1.6);
      if (spin > 0 || flat > 0.5) {
        c.fillStyle = GILT;
        c.textAlign = 'center';
        c.font = '700 10.5px "Literata Variable", Literata, Georgia, serif';
        c.fillText('DICTIONARY', 0, -7, 60);
        cut(c, -20, -1, 20, -1, 1.6, 1.2);
        shape(c, [0, 4, 5, 10, 0, 16, -5, 10], GILT);
      }
      c.restore();
      c.fillStyle = '#b8683f';
      for (let i = 0; i < 6; i++) cut(c, -wide + 2 + i * 2, 25 - i * 3, -wide + 7 + i * 2, 19 - i * 3, 1.6, 0);
    });
    c.globalAlpha = 1;
  },
};
export default scene;
