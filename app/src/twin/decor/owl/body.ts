/** The owl without its feathers: body, feet, skull, the two dishes of its face, beak, eyes and lids. */
import { Color, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mix, shaded, smooth, type Shade } from '../kit';
import { limb, skin, through } from './shapes';

/** The body from the feet up: half its width, half its depth, and how far its middle lies forward. */
const wide = through([[0.0088, 0.0001], [0.0096, 0.0215], [0.0112, 0.0285], [0.02, 0.0355], [0.034, 0.0395], [0.05, 0.0378], [0.064, 0.0325], [0.076, 0.024]]);
const deep = through([[0.0088, 0.0001], [0.0096, 0.0185], [0.0112, 0.0255], [0.02, 0.0315], [0.034, 0.0345], [0.05, 0.0325], [0.064, 0.0275], [0.076, 0.021]]);
const forward = through([[0.0088, -0.001], [0.034, 0.0015], [0.076, -0.003]]);

/** A point on the body: `round` is 0 in front and runs to the right, `y` is the height, `off` how far above the skin. */
export function onBody(round: number, y: number, off: number, out: Vector3): Vector3 {
  return out.set(Math.sin(round) * (wide(y) + off), y, forward(y) + Math.cos(round) * (deep(y) + off));
}

export const SKULL = { at: new Vector3(0, 0.0785, 0.001), wide: 0.0362, tall: 0.0272, front: 0.0272, back: 0.0305 };
/** The owl turns its head round this point. */
export const NECK = new Vector3(0, 0.064, 0);

/** A point on the skull, `away` radians from the middle of the face and `round` counted from straight up. */
export function onSkull(away: number, round: number, off: number, out: Vector3): Vector3 {
  const z = Math.cos(away);
  const y = Math.sin(away) * Math.cos(round);
  const x = Math.sin(away) * Math.sin(round);
  return out.set(x * (SKULL.wide + off), y * (SKULL.tall + off), z * ((z > 0 ? SKULL.front : SKULL.back) + off)).add(SKULL.at);
}

/** One of the two dishes of the face: its middle and its own axes. */
export interface Dish {
  middle: Vector3;
  x: Vector3;
  y: Vector3;
  out: Vector3;
}
export const DISH = 0.0174;
export const EYE = 0.0104;

export const dishes: Dish[] = [-1, 1].map((side) => {
  const out = new Vector3(side * 0.24, 0.03, 1).normalize();
  const x = new Vector3(0, 1, 0).cross(out).normalize();
  return { middle: new Vector3(side * 0.0152, 0.0805, 0.0236), x, y: new Vector3().crossVectors(out, x), out };
});

/** Where the eyeball turns. */
export const socket = (dish: Dish) => dish.middle.clone().addScaledVector(dish.out, -0.0076);

const dip = through([[0.46, -0.0032], [0.62, -0.0021], [0.84, 0.0002], [0.97, 0.001], [1.03, 0.0002], [1.1, -0.0034]]);

const HORN = '#a98552';
const CLAW = '#3a2a1e';
const DARK = '#3b2415';

const tone = (a: string, b: string, t: number): Shade => {
  const c = new Color(a).lerp(new Color(b), t);
  return [c.r, c.g, c.b];
};

export function body(): BufferGeometry {
  const trunk = shaded(
    skin(18, 11, (u, v, out) => onBody((u - 0.5) * Math.PI * 2, v < 0.12 ? mix(0.0088, 0.0096, v / 0.12) : mix(0.0096, 0.076, (v - 0.12) / 0.88), 0, out)),
    (at) => [tone('#7d664c', DARK, smooth(0.0095, 0.014, at.y)), 0.35 + 0.4 * smooth(0.01, 0.04, at.y)],
  );
  const toes = [-1, 1].flatMap((side) =>
    [-0.0068, 0, 0.0068].map((aside, n) => {
      const x = side * 0.0145 + aside * 0.62;
      const reach = n === 1 ? 0.0405 : 0.038;
      const toe = limb([[x, 0.0095, 0.02, 0.0036], [x + aside * 0.18, 0.0066, 0.0285, 0.0036], [x + aside * 0.36, 0.0036, reach - 0.005, 0.003], [x + aside * 0.42, 0.0024, reach - 0.001, 0.0017], [x + aside * 0.46, 0.0004, reach + 0.0028, 0.0003]], 7, 8);
      return shaded(toe, (at, normal) => [at.z > reach - 0.0022 ? CLAW : tone(HORN, DARK, 0.25 + 0.3 * Math.max(0, -normal.y)), 0.35 + 0.65 * smooth(0.024, 0.034, at.z)]);
    }),
  );
  return mergeGeometries([trunk, ...toes])!;
}

export function skull(): BufferGeometry {
  const bone = shaded(
    skin(20, 11, (u, v, out) => {
      const [round, up] = [(u - 0.5) * Math.PI * 2, (v - 0.5) * Math.PI];
      const z = Math.cos(up) * Math.cos(round);
      return out.set(Math.cos(up) * Math.sin(round) * SKULL.wide, Math.sin(up) * SKULL.tall, z * (z > 0 ? SKULL.front - 0.008 : SKULL.back)).add(SKULL.at); // hollow behind the face
    }),
    () => [DARK, 0.5],
  );
  const flutes = 26;
  const faces = dishes.map(({ middle, x, y, out: up }) => {
    const round = flutes * 2;
    return shaded(
      skin(round, 5, (u, v, out) => {
        const share = mix(1.1, 0.46, v);
        const turn = u * Math.PI * 2;
        const groove = Math.cos(turn * flutes) * 0.00034 * smooth(0.5, 0.75, share) * smooth(1.1, 1, share);
        return out.copy(middle).addScaledVector(x, Math.cos(turn) * share * DISH).addScaledVector(y, Math.sin(turn) * share * DISH).addScaledVector(up, dip(share) + groove);
      }),
      (at) => {
        const flat = at.clone().sub(middle);
        const turn = Math.atan2(flat.dot(y), flat.dot(x));
        const share = Math.hypot(flat.dot(x), flat.dot(y)) / DISH;
        const ridge = 0.5 + 0.5 * Math.cos(turn * flutes);
        const pale = tone('#4e3220', '#d3b78d', smooth(0.5, 0.64, share) * (0.82 + 0.18 * Math.cos((share - 0.7) * 34)));
        return [share > 1.01 ? DARK : pale, (0.5 + 0.5 * ridge) * (0.6 + 0.4 * smooth(0.5, 0.75, share))];
      },
    );
  });
  const beak = shaded(
    limb([[0, 0.084, 0.0262, 0.0016], [0, 0.0805, 0.0302, 0.0029], [0, 0.0752, 0.0334, 0.0031], [0, 0.0698, 0.0346, 0.0021], [0, 0.0658, 0.0332, 0.0002]], 9, 9, 1.1),
    (at) => [tone('#a8855a', CLAW, smooth(0.0765, 0.0675, at.y) * 0.85), 0.45 + 0.55 * smooth(0.029, 0.033, at.z)],
  );
  return mergeGeometries([bone, ...faces, beak])!;
}

/** How the rings of an eye lie, from the middle out: share of the way, tint. The first two are the pupil. */
const IRIS: [ring: number, tint: string][] = [[0, '#010101'], [1, '#020101'], [1.04, '#6b3208'], [1.25, '#e29a24'], [1.7, '#d57f16'], [2.1, '#8a4209'], [2.2, '#1a0c06'], [3.2, '#0c0705']];
const SPOKES = 30;

/** A glass eye, looking along +z. `pupil` is half its angle. */
export function eye(): { shape: BufferGeometry; widen: (pupil: number) => void } {
  const shape = skin(SPOKES, IRIS.length - 1, (u, v, out) => {
    const [turn, away] = [u * Math.PI * 2, (1 - v) * 1.5];
    return out.set(Math.sin(away) * Math.cos(turn), Math.sin(away) * Math.sin(turn), Math.cos(away)).multiplyScalar(EYE);
  });
  const position = shape.getAttribute('position');
  const normal = shape.getAttribute('normal');
  const count = position.count;
  const shade = new Map<number, number>();
  shaded(shape, () => ['#000000', 1]);
  const colour = shape.getAttribute('color');
  const c = new Color();
  for (let n = 0; n < count; n++) {
    const [ring, tint] = IRIS[IRIS.length - 1 - Math.floor(n / (SPOKES + 1))];
    const spoke = n % (SPOKES + 1) % SPOKES;
    const streak = ring > 1 && ring < 2.15 ? 0.78 + 0.34 * ((spoke * 7) % 5) * 0.25 + (spoke % 2) * 0.12 : 1;
    c.set(tint).multiplyScalar(streak);
    colour.setXYZW(n, c.r, c.g, c.b, 1);
    shade.set(n, ring);
  }
  const p = new Vector3();
  return {
    shape,
    widen(pupil) {
      const edge = 1.12; // the iris always ends here
      for (let n = 0; n < count; n++) {
        const ring = shade.get(n)!;
        const away = ring <= 1 ? ring * pupil : ring <= 2.1 ? mix(pupil, edge, (ring - 1) / 1.1) : mix(edge, 1.7, (ring - 2.1) / 1.1);
        const turn = ((n % (SPOKES + 1)) / SPOKES) * Math.PI * 2;
        p.set(Math.sin(away) * Math.cos(turn), Math.sin(away) * Math.sin(turn), Math.cos(away));
        normal.setXYZ(n, p.x, p.y, p.z);
        position.setXYZ(n, p.x * EYE, p.y * EYE, p.z * EYE);
      }
      position.needsUpdate = normal.needsUpdate = true;
    },
  };
}

/** A lid: a wedge of shell that turns round the line through both corners of the eye. Its edge looks along +z, and it covers what is above. */
export function lid(): BufferGeometry {
  const r = EYE * 1.06;
  return shaded(
    skin(12, 7, (u, v, out) => {
      const [across, up] = [(u - 0.5) * Math.PI * 0.99, v * 2.7];
      return out.set(Math.sin(across), Math.cos(across) * Math.sin(up), Math.cos(across) * Math.cos(up)).multiplyScalar(r);
    }),
    (at) => [tone('#2c1a0f', '#8f6c4a', at.z > 0 ? smooth(0.0002, 0.0014, at.y) : 1), 1],
  );
}
