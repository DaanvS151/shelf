/** The walnut box itself: walls with a small bevel, an inlaid line, a lid, velvet, and what is made of brass. */
import { BoxGeometry, CircleGeometry, CylinderGeometry, PlaneGeometry, type BufferGeometry, type ShaderMaterial } from 'three';
import { chance, clamp, lathe, shaded, smooth, type Kit, type Shade } from '../kit';
import { join, walls, type Point } from './shapes';

export const WALL = 0.007;

export interface Sizes {
  w: number;
  d: number;
  /** The rim of the box, and the height of its lid. */
  rim: number;
  lid: number;
  /** Where the wood starts, below the foot: a shelf may lie lower than was measured. */
  low: number;
}

// The picture: front (with the lid above it), top, side; all of them as wide as the box.
const [WIDE, HIGH] = [768, 1152];
const PARTS = { front: [0, 450], top: [450, 345], side: [795, 357] } as const;
const OVER = 0.008; // wood above the upper edge, for what bends over

export function wood({ w, d, rim, lid, low }: Sizes): { body: BufferGeometry; cover: BufferGeometry } {
  const high = rim + lid + OVER - low;
  const spot = (part: keyof typeof PARTS, x: number, share: number): [number, number] => [0.5 + (x / w) * 0.998, 1 - (PARTS[part][0] + clamp(share, 0.003, 0.997) * PARTS[part][1]) / HIGH];
  const on = (from: number, bend: number) => (side: number, along: number, up: number, path: number) => {
    const y = from + up + bend * path;
    return side % 2 ? spot('side', along - (w - d) / 2, 1 - (y - low) / high) : spot('front', along, 1 - (y - low) / high);
  };
  const outside: Point[] = [[0.0016, low], [0.0004, low + 0.0006], [0, low + 0.002], [0, low + 0.004], [0, rim - 0.004], [0, rim - 0.0018], [0.0005, rim - 0.0005], [0.0018, rim], [0.003, rim]];
  const inside: Point[] = [[0.003, rim], [0.0058, rim], [WALL, rim - 0.0011], [WALL, rim - 0.004]];
  const r = 0.005;
  const edge = Array.from({ length: 6 }, (_, n): Point => [r * (1 - Math.cos((n / 5) * (Math.PI / 2))), lid - r * (1 - Math.sin((n / 5) * (Math.PI / 2)))]);
  const over = 0.0004; // a hair between lid and box
  const top = new PlaneGeometry(w - 2 * r - 0.004, d - 2 * r - 0.004);
  top.rotateX(-Math.PI / 2).translate(0, lid, 0);
  const at = top.getAttribute('position');
  const uv = top.getAttribute('uv');
  for (let n = 0; n < at.count; n++) uv.setXY(n, ...spot('top', at.getX(n), 0.5 + at.getZ(n) / d));
  const flat = walls(w, d, 0.003, [[r, lid], [r + 0.002, lid]], (side, along, _up, path) => {
    const out = (side % 2 ? w : d) / 2 - r - path;
    const [x, z] = [[along, out], [out, -along], [-along, -out], [-out, along]][side];
    return spot('top', x, 0.5 + z / d);
  });
  return {
    body: join(walls(w, d, 0.003, outside, on(0, 0)), walls(w, d, 0.003, inside, on(0, 0.6))),
    cover: join(
      walls(w, d, 0.003, [[WALL, 0.004], [WALL, over + 0.0011], [0.0058, over], [0.003, over], [0.0018, over]], on(rim, -0.4)),
      walls(w, d, 0.003, [[0.0018, over], [0.0005, over + 0.0005], [0, over + 0.0018], [0, over + 0.004], [0, lid - r - 0.002], ...edge], on(rim, 0)),
      flat,
      top,
    ),
  };
}

/** Dark walnut with a thin line of maple let into it. */
export function walnut(kit: Kit, { w, d, rim, lid, low }: Sizes) {
  const across = WIDE / w;
  return kit.drawn(WIDE, HIGH, (pen) => {
    const part = (name: keyof typeof PARTS, tall: number, seed: number, draw: () => void) => {
      const [top, height] = PARTS[name];
      pen.save();
      pen.beginPath();
      pen.rect(0, top, WIDE, height);
      pen.clip();
      pen.translate(0, top);
      grain(pen, WIDE, height, seed);
      pen.scale(across, height / tall); // from here on in metres, from the upper left corner
      draw();
      pen.restore();
    };
    const high = rim + lid + OVER - low;
    const sides = (wide: number) => () => {
      const edge = lid + OVER;
      line(pen, 0, edge - 0.009, wide, edge - 0.009);
      frame(pen, 0.009, edge + 0.0095, wide - 0.018, rim - 0.019, 0.0055);
    };
    part('front', high, 3, sides(w));
    part('side', high, 31, sides(d));
    part('top', d, 57, () => {
      frame(pen, 0.011, 0.011, w - 0.022, d - 0.022, 0.008);
      star(pen, w / 2, d / 2, 0.0125);
    });
  });
}

const MAPLE = '#b98a4e';
const EBONY = '#0d0705';

function both(pen: CanvasRenderingContext2D) {
  pen.lineJoin = 'miter';
  for (const [tone, wide] of [[EBONY, 0.002], [MAPLE, 0.001]] as const) {
    pen.strokeStyle = tone;
    pen.lineWidth = wide;
    pen.stroke();
  }
}

function line(pen: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  pen.beginPath();
  pen.moveTo(x0, y0);
  pen.lineTo(x1, y1);
  both(pen);
}

/** A rectangle whose corners are taken out in a quarter circle. */
function frame(pen: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, notch: number) {
  pen.beginPath();
  pen.arc(x, y, notch, Math.PI / 2, 0, true);
  pen.arc(x + w, y, notch, Math.PI, Math.PI / 2, true);
  pen.arc(x + w, y + h, notch, -Math.PI / 2, Math.PI, true);
  pen.arc(x, y + h, notch, 0, -Math.PI / 2, true);
  pen.closePath();
  both(pen);
}

/** A star of eight points in two kinds of wood. */
function star(pen: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (let n = 0; n < 8; n++) {
    const long = n % 2 ? r * 0.68 : r;
    const at = (turn: number, far: number): [number, number] => [x + Math.cos(turn) * far, y + Math.sin(turn) * far];
    const turn = (n * Math.PI) / 4;
    for (const [side, tone] of [[-1, MAPLE], [1, '#5f2f1a']] as const) {
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(...at(turn, long));
      pen.lineTo(...at(turn + (side * Math.PI) / 8, r * 0.36));
      pen.closePath();
      pen.fillStyle = tone;
      pen.fill();
    }
  }
}

/** Long waves with arches in the middle, and fine dark pores. */
function grain(pen: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  pen.fillStyle = '#38231a';
  pen.fillRect(0, 0, w, h);
  for (let n = 0; n < 12; n++) {
    const [at, r] = [chance(seed + n) * h, h * (0.1 + 0.2 * chance(seed + n + 0.5))];
    const tone = n % 2 ? '96,60,39' : '18,9,7';
    const band = pen.createLinearGradient(0, at - r, w * 0.04, at + r);
    band.addColorStop(0, `rgba(${tone},0)`);
    band.addColorStop(0.5, `rgba(${tone},0.34)`);
    band.addColorStop(1, `rgba(${tone},0)`);
    pen.fillStyle = band;
    pen.fillRect(0, at - r, w, 2 * r);
  }
  const middle = h * (0.4 + 0.24 * chance(seed + 20));
  for (let n = -30; n < 15; n++) {
    // In the middle they turn round in an arch, further out they run nearly straight.
    const tip = w * (n < 0 ? 0.13 * n : 0.055 * n + 0.05 * chance(seed + n * 0.7));
    const open = h * (0.33 + 0.03 * chance(seed + n * 0.3));
    pen.beginPath();
    for (const side of [-1, 1]) {
      for (let k = 0; k <= 26; k++) {
        const far = (k / 26) ** 2 * (w - Math.max(tip, 0)) + Math.max(0, -tip);
        const x = tip + far;
        const y = middle + side * open * (far / w) ** 0.55 + 4 * Math.sin(x / 97 + seed) + 1.6 * Math.sin(x / 31 + seed * 2) + 0.8 * Math.sin(x / 13 + n * 0.4);
        if (k) pen.lineTo(x, y);
        else pen.moveTo(x, y);
      }
    }
    pen.strokeStyle = `rgba(16,8,6,${0.22 + 0.36 * chance(seed + n * 1.7)})`;
    pen.lineWidth = 0.7 + 2.1 * chance(seed + n * 2.3) ** 2;
    pen.stroke();
  }
  for (const [tone, count] of [['rgba(10,5,4,0.42)', 900], ['rgba(140,92,60,0.2)', 420]] as const) {
    pen.beginPath();
    for (let n = 0; n < count; n++) {
      const [x, y] = [chance(seed + n * 0.37 + count) * w, chance(seed + n * 0.73 + count) * h];
      pen.moveTo(x, y);
      pen.lineTo(x + 5 + 18 * chance(n * 0.19 + seed), y + chance(n) - 0.5);
    }
    pen.strokeStyle = tone;
    pen.lineWidth = 0.8;
    pen.stroke();
  }
}

// ------------------------------------------------------------------------------------ velvet

/** Velvet: dark where you look straight at it, with a sheen where it turns away. */
export function velvet(kit: Kit): ShaderMaterial {
  const cloth = kit.surface({ colour: '#5c0c1b', tinted: true, rough: 1 });
  cloth.fragmentShader = cloth.fragmentShader.replace(
    'gl_FragColor = vec4(seen, solid);',
    /* glsl */ `
  float edge = pow(1.0 - max(dot(n, v), 0.0), 2.2);
  float pile = 0.9 + 0.2 * fract(sin(dot(floor(vUv * vec2(420.0, 260.0)), vec2(12.98, 78.23))) * 43758.5);
  seen = seen * vec3(0.7, 0.4, 0.45) * pile + base * light * hidden * edge * vec3(2.4, 2.6, 2.8) + glow * vTint * edge * 0.8;
  gl_FragColor = vec4(seen, solid);`,
  );
  return cloth;
}

/** The soft lining of the box down to `floor`, and of its lid. */
export function lining({ w, d, rim, lid }: Sizes, floor: number): { box: BufferGeometry; cover: BufferGeometry } {
  const cloth = (side: number, along: number, up: number): [number, number] => [along * 5 + side * 0.13, up * 5];
  const box = walls(w, d, 0.004, [[WALL - 0.0002, rim - 0.0036], [WALL + 0.0006, rim - 0.0026], [WALL + 0.002, rim - 0.0024], [WALL + 0.0034, rim - 0.0036], [WALL + 0.004, rim - 0.006], [WALL + 0.0032, floor + 0.004], [WALL + 0.0032, floor]], cloth);
  const ground = new PlaneGeometry(w - 2 * WALL, d - 2 * WALL);
  ground.rotateX(-Math.PI / 2).translate(0, floor, 0);
  const deep = lid - 0.0075;
  const pad = new PlaneGeometry(w - 2 * WALL, d - 2 * WALL, 22, 14);
  const at = pad.getAttribute('position');
  for (let n = 0; n < at.count; n++) {
    const [x, y] = [(at.getX(n) / (w / 2 - WALL)) ** 6, (at.getY(n) / (d / 2 - WALL)) ** 6];
    at.setZ(n, 0.0032 * (1 - x) * (1 - y));
  }
  pad.computeVertexNormals();
  pad.rotateX(Math.PI / 2).translate(0, deep, 0);
  const rise = walls(w, d, 0.004, [[WALL + 0.0004, deep], [WALL + 0.0004, 0.006], [WALL - 0.0002, 0.0036]], cloth);
  return {
    box: shaded(join(box, ground), (p) => [[0.5, 0.5, 0.5], smooth(floor - 0.006, rim + 0.004, p.y)]),
    // Brightest just above the works.
    cover: shaded(join(pad, rise), (p) => {
      const near = Math.exp(-((p.x / (w * 0.42)) ** 2 + ((p.z + d * 0.3) / (d * 0.6)) ** 2));
      return [[0.34 + 0.66 * near, 0.34 + 0.66 * near, 0.34 + 0.66 * near], 0.55 + 0.4 * near];
    }),
  };
}

// ------------------------------------------------------------------------------------- brass

const painted = (shape: BufferGeometry, tint: Shade, open = 1) => shaded(shape, () => [tint, open]);
export const BRASS = '#bd8543';

/** Metal somebody has rubbed bright: it lives by what it mirrors. */
export function polished(kit: Kit, rough: number, colour?: Shade): ShaderMaterial {
  const metal = kit.surface({ colour, tinted: !colour, metal: 1, rough });
  metal.fragmentShader = metal.fragmentShader.replace('(0.35 + 0.5 * direct)', '(0.05 + 0.36 * direct * direct)').replace('bright = smoothstep(', 'bright = pow(max(0.5 + 0.5 * n.y + 0.2 * n.z, 0.0), 2.3) * smoothstep(');
  return metal;
}

/** The keyhole plate in front and the hinges behind; and the half of the hinges that goes up with the lid. */
export function fittings({ w, d, rim }: Sizes): { fixed: BufferGeometry; moving: BufferGeometry } {
  const plate = lathe([[0, 0.0013], [0.0052, 0.0012], [0.0058, 0.0015], [0.0064, 0.0013], [0.0068, 0.0002], [0.0068, 0]].reverse() as [number, number][], 40);
  const [y, front] = [rim - 0.0165, d / 2];
  plate.rotateX(Math.PI / 2).scale(0.76, 1.2, 1).translate(0, y, front);
  const hole = new CircleGeometry(0.0013, 16);
  hole.translate(0, y + 0.0014, front + 0.00145);
  const slit = new CylinderGeometry(0.0004, 0.0009, 0.0042, 4, 1);
  slit.scale(1, 1, 0.05).translate(0, y - 0.0008, front + 0.00145);
  const nails = [-1, 1].map((side) => {
    const nail = new CircleGeometry(0.0005, 8);
    nail.translate(0, y + side * 0.0056, front + 0.00145);
    return painted(nail, '#7a5b28');
  });
  const half = (way: number) =>
    [-1, 1].flatMap((side) => {
      const leaf = new BoxGeometry(0.017, 0.0006, 0.0048);
      leaf.translate(side * 0.062, way * 0.0002, 0.0036);
      const screws = [-1, 1].map((s) => {
        const screw = new CylinderGeometry(0.001, 0.001, 0.0002, 10);
        screw.translate(side * 0.062 + s * 0.005, way * 0.00055, 0.0038);
        return painted(screw, '#6d5327');
      });
      return [painted(leaf, BRASS), ...screws];
    });
  const barrels = [-1, 1].flatMap((side) =>
    [-1, 0, 1].map((n) => {
      const barrel = new CylinderGeometry(0.0019, 0.0019, 0.0054, 12);
      barrel.rotateZ(Math.PI / 2).translate(side * 0.062 + n * 0.0057, rim, -d / 2 - 0.0012);
      return painted(barrel, BRASS);
    }),
  );
  const fixed = join(...half(1)).translate(0, rim, -d / 2);
  const joint = painted(new BoxGeometry(w - 0.008, 0.004, 0.0014).translate(0, rim - 0.0008, 0.0008 - d / 2), '#0c0604', 0.3); // no daylight between the hinges
  return { fixed: join(joint, painted(plate, BRASS), painted(hole, '#050302', 0), painted(slit, '#050302', 0), ...nails, fixed, ...barrels), moving: join(...half(-1)) };
}
