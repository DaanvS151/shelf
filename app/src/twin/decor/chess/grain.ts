/** Wood grain, drawn once and used for everything here: it runs up the picture, and its left side fits its right. */
import { RepeatWrapping, type CanvasTexture } from 'three';
import { chance, mix, type Kit } from '../kit';

const SIZE = 256;

/** Smooth hills and dales on a circle: `count` of them, values from 0 to 1. */
function rolling(count: number, seed: number): Float32Array {
  return Float32Array.from({ length: SIZE * 4 }, (_, i) => {
    const at = (i / (SIZE * 4)) * count;
    const [n, t] = [Math.floor(at), at % 1];
    return mix(chance(seed + (n % count)), chance(seed + ((n + 1) % count)), t * t * (3 - 2 * t));
  });
}

export function grainOf(kit: Kit): CanvasTexture {
  const [broad, lines, fine] = [rolling(11, 3), rolling(46, 100), rolling(150, 400)];
  const texture = kit.drawn(SIZE, SIZE, (pen) => {
    const picture = pen.createImageData(SIZE, SIZE);
    const { data } = picture;
    for (let y = 0; y < SIZE; y++) {
      const v = (y / SIZE) * Math.PI * 2;
      const bend = 26 * Math.sin(v + 1) + 9 * Math.sin(3 * v + 4); // no tree is quite straight
      for (let x = 0; x < SIZE; x++) {
        const at = (Math.round(x * 4 + bend) + SIZE * 8) % (SIZE * 4);
        const streak = lines[at];
        const dark = 0.16 * broad[at] ** 1.5 + 0.19 * streak ** 4 + 0.15 * fine[at];
        const i = (y * SIZE + x) * 4;
        data[i] = 255 * (1 - 0.5 * dark);
        data[i + 1] = 255 * (1 - 0.62 * dark);
        data[i + 2] = 255 * (1 - 0.7 * dark);
        data[i + 3] = 255;
      }
    }
    pen.putImageData(picture, 0, 0);
    // pores: short dark strokes along the grain
    pen.strokeStyle = 'rgba(38,16,8,0.16)';
    for (let n = 0; n < 420; n++) {
      const [x, y, long] = [chance(n + 0.1) * SIZE, chance(n + 0.5) * SIZE, 3 + 9 * chance(n + 0.7)];
      pen.lineWidth = 0.5 + 0.6 * chance(n + 0.3);
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x + 0.4, y + long);
      pen.stroke();
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}
