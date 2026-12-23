/** The room is under water for a moment, and the Nautilus comes by with her lamp on. */
import { at, chance, cut, ease, mix, shape, type Scene } from './draw';

const HULL = '#0a1f2b';
const LAMP = '#ffe9a8';

/** Lying along x, with her nose at 0 and her screw at -300. */
function nautilus(c: CanvasRenderingContext2D, t: number) {
  c.fillStyle = HULL;
  c.beginPath();
  c.moveTo(34, 2);
  c.bezierCurveTo(-10, -4, -40, -40, -120, -42);
  c.bezierCurveTo(-200, -42, -250, -16, -296, -4);
  c.lineTo(-296, 6);
  c.bezierCurveTo(-250, 18, -200, 42, -120, 42);
  c.bezierCurveTo(-40, 40, -10, 8, 34, 2);
  c.fill();
  shape(c, [-150, -38, -142, -60, -98, -60, -86, -38], HULL); // the wheelhouse
  shape(c, [-272, -8, -300, -40, -312, -38, -296, 0, -312, 38, -300, 40, -272, 8], HULL);
  const blade = Math.cos(t * 13) * 24;
  shape(c, [-300, 0, -306, -blade, -312, -blade, -309, 0, -312, blade, -306, blade], HULL);
  // plates and rivets, cut out of the ink
  c.fillStyle = '#4fa7a6';
  cut(c, -22, -14, -112, -34, 0.6, 3);
  cut(c, -112, -34, -236, -15, 3, 0.4);
  for (let i = 0; i < 15; i++) {
    c.beginPath();
    c.arc(-44 - i * 15, 25 - Math.abs(i - 6) * 1.7, 1.5, 0, 7);
    c.fill();
  }
  // the big window of the saloon, with somebody in it
  c.fillStyle = LAMP;
  c.beginPath();
  c.ellipse(-124, 0, 27, 17, 0, 0, 7);
  c.fill();
  c.fillStyle = HULL;
  c.beginPath();
  c.arc(-124, -4, 5, 0, 7);
  c.fill();
  shape(c, [-134, 16, -132, 4, -124, 1, -116, 4, -114, 16], HULL);
  c.fillStyle = LAMP;
  for (const x of [-72, -178, -204]) {
    c.beginPath();
    c.arc(x, -2, 5, 0, 7);
    c.fill();
  }
}

function fish(c: CanvasRenderingContext2D, t: number, n: number) {
  c.fillStyle = n % 3 ? '#8fd0c6' : '#f0b45a';
  const tail = Math.sin(t * 11 + n) * 3;
  c.beginPath();
  c.moveTo(13, 0);
  c.quadraticCurveTo(2, -8, -9, -1);
  c.lineTo(-17, -6 + tail);
  c.lineTo(-15, tail * 0.6);
  c.lineTo(-17, 6 + tail);
  c.lineTo(-9, 1);
  c.quadraticCurveTo(2, 8, 13, 0);
  c.fill();
  c.fillStyle = HULL;
  c.beginPath();
  c.arc(7, -1.5, 1.4, 0, 7);
  c.fill();
}

const scene: Scene = {
  lasts: 7.6,
  paint(c, t, { w, h }) {
    const full = ease(t, 0, 1.3) - ease(t, 6.3, 7.6);
    const top = mix(h + 30, -30, full);
    // the water comes up from below, and goes down again
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 12; x += 12) c.lineTo(x, top + Math.sin(x / 47 + t * 3.1) * 8 + Math.sin(x / 21 - t * 2.3) * 3);
    c.lineTo(w, h);
    c.closePath();
    c.save();
    c.clip();
    const water = c.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, 'rgb(22 118 124 / 0.9)');
    water.addColorStop(1, 'rgb(5 40 52 / 0.97)');
    c.fillStyle = water;
    c.fillRect(0, 0, w, h);
    // light from above
    const ray = c.createLinearGradient(0, 0, 0, h * 0.85);
    ray.addColorStop(0, 'rgb(214 246 226 / 0.15)');
    ray.addColorStop(1, 'rgb(214 246 226 / 0)');
    for (let i = 0; i < 5; i++) {
      const x = w * (0.08 + i * 0.22) + Math.sin(t * 0.5 + i * 2) * 26;
      shape(c, [x, -10, x + 26 + i * 5, -10, x - 60 + i * 10, h, x - 150 + i * 10, h], ray);
    }
    const size = Math.min(1.25, Math.max(0.72, w / 520));
    const x = mix(-60, w + 420 * size, (t - 0.7) / 5.6);
    const y = h * 0.42 + Math.sin(t * 1.3) * 9;
    at(c, x, y, Math.sin(t * 1.3 + 0.8) * 0.025, size, () => {
      const beam = c.createLinearGradient(20, 0, 430, 0);
      beam.addColorStop(0, 'rgb(255 238 178 / 0.72)');
      beam.addColorStop(1, 'rgb(255 238 178 / 0)');
      c.beginPath();
      c.moveTo(-84, -52);
      c.lineTo(430, -128);
      c.lineTo(430, 84);
      c.lineTo(-84, -46);
      c.closePath();
      c.fillStyle = beam;
      c.fill();
      nautilus(c, t);
    });
    // a shoal that is in no hurry until the lamp comes
    for (let n = 0; n < 16; n++) {
      const [fx, fy] = [w * (0.5 + 0.42 * chance(n)) + t * 9, h * (0.2 + 0.5 * chance(n + 40))];
      const fright = ease(x, fx - 90, fx + 70);
      at(c, fx + fright * (30 + 120 * chance(n + 9)), fy + (fy < y ? -1 : 1) * fright * 120 + Math.sin(t * 2 + n) * 4, (fy < y ? -0.5 : 0.5) * fright * (1 - fright) * 2, 0.8 + 0.7 * chance(n + 3), () => fish(c, t * (1 + fright), n));
    }
    c.strokeStyle = 'rgb(226 250 240 / 0.75)';
    c.lineWidth = 1.6;
    for (let n = 0; n < 34; n++) {
      const born = 0.4 + 5.4 * chance(n + 70);
      const since = t - born;
      if (since < 0) continue;
      const from = n % 2 ? mix(-60, w + 420 * size, (born - 0.7) / 5.6) - 300 * size : w * chance(n + 12);
      const by = (n % 2 ? h * 0.42 : h + 10) - since * (90 + 70 * chance(n + 5));
      c.beginPath();
      c.arc(from + Math.sin(since * 4 + n) * 6, by, 1.6 + 4.5 * chance(n + 21) ** 2, 0, 7);
      c.stroke();
    }
    c.restore();
  },
};
export default scene;
