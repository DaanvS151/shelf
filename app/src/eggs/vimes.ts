/** Night, and somebody comes by on his round with a lantern. */
import { at, cut, ease, night, shape, type Scene } from './draw';

const scene: Scene = {
  lasts: 6.4,
  paint(c, t, view) {
    const { w, h } = view;
    night(c, view, 0.94 * ease(t, 0, 0.6) * (1 - ease(t, 5.5, 6.4)));
    const step = t * 4.1;
    const x = w * (-0.25 + 1.5 * ((t - 0.3) / 5.4));
    const y = h * 0.4 + Math.abs(Math.sin(step)) * -7;
    const swing = Math.sin(step) * 0.13;
    const [fx, fy] = [x - Math.sin(swing) * 62, y + Math.cos(swing) * 62];
    const wide = Math.min(w, 560) * 0.56 + 5 * Math.sin(t * 23) * Math.sin(t * 7.1);
    c.globalCompositeOperation = 'destination-out';
    const light = c.createRadialGradient(fx, fy, 0, fx, fy, wide);
    light.addColorStop(0, '#000');
    light.addColorStop(0.42, 'rgb(0 0 0 / 0.93)');
    light.addColorStop(1, 'rgb(0 0 0 / 0)');
    c.fillStyle = light;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    const warm = c.createRadialGradient(fx, fy, 0, fx, fy, wide);
    warm.addColorStop(0, 'rgb(255 205 92 / 0.55)');
    warm.addColorStop(0.5, 'rgb(250 184 60 / 0.2)');
    warm.addColorStop(1, 'rgb(250 184 60 / 0)');
    c.fillStyle = warm;
    c.fillRect(0, 0, w, h);

    const ink = '#0c1f2f';
    at(c, x, y, swing, 1, () => {
      c.fillStyle = ink;
      for (let i = 0; i < 40; i++) {
        c.beginPath();
        c.ellipse(0, -14 - i * 15, i % 2 ? 2.2 : 4.6, 8.5, 0, 0, 7);
        c.strokeStyle = ink;
        c.lineWidth = 2.6;
        c.stroke();
      }
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 4, 13, Math.PI * 0.95, Math.PI * 2.05);
      c.stroke();
      shape(c, [-7, 4, 7, 4, 12, 14, 30, 27, 28, 33, -28, 33, -30, 27, -12, 14], ink);
      shape(c, [-24, 33, 24, 33, 18, 90, -18, 90], '#ffd766');
      shape(c, [-22, 90, 22, 90, 26, 99, -26, 99], ink);
      // the flame, and the bars before it
      const lick = Math.sin(t * 19) * 1.6;
      shape(c, [-7, 80, -10, 68, -4 + lick, 56, lick * 1.5, 42, 5 + lick, 57, 10, 68, 7, 80], '#fff8df');
      shape(c, [-4, 80, -4, 71, lick, 61, 4, 71, 4, 80], '#f08a24');
      c.fillStyle = ink;
      cut(c, -23, 32, -18, 91, 4.5, 4.5);
      cut(c, 23, 32, 18, 91, 4.5, 4.5);
      cut(c, -8, 32, -6, 91, 2.4, 2.4);
      cut(c, 8, 32, 6, 91, 2.4, 2.4);
      cut(c, -22, 60, 22, 60, 2.4, 2.4);
      c.fillStyle = '#ffd766';
      cut(c, -8, 17, -20, 28, 3, 0);
      cut(c, 2, 9, 4, 13, 2.4, 0);
    });
  },
};
export default scene;
