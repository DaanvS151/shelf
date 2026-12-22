/** Unpacks the figure: corners, triangles, how open each corner lies, and where the curls of his hair are. */
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { chance, pause } from '../kit';
import { FORM, SHAPE } from './shape';
import { unpacked } from './unpack';

const UP = new Vector3(0, 1, 0);
/** What the pictures cover, in metres: from his right knee to his left, and from the foot to the flame. */
const WIDE = 0.128;
const HIGH = 0.172;

export interface Form {
  body: BufferGeometry;
  curls: Matrix4[];
  high: number;
}

export async function form(): Promise<Form> {
  const stream = new Blob([unpacked(SHAPE)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let i = 0;
  const next = () => {
    let [value, shift] = [0, 0];
    for (;;) {
      const byte = bytes[i++];
      value |= (byte & 127) << shift;
      if (byte < 128) return value;
      shift += 7;
    }
  };
  const signed = () => {
    const n = next();
    return n & 1 ? -(n + 1) / 2 : n / 2;
  };
  /** Each number is the step from the one before it; x, y and z come one after the other. */
  const places = (count: number) => {
    const out = new Float32Array(count * 3);
    for (let axis = 0; axis < 3; axis++) for (let n = 0, at = 0; n < count; n++) out[n * 3 + axis] = FORM.low[axis] + (at += signed()) * FORM.unit;
    return out;
  };

  // In short jobs, so no picture has to wait for all of it.
  const position = places(FORM.corners);
  const open = new Float32Array(FORM.corners);
  for (let n = 0, at = 0; n < open.length; n++) open[n] = (at += signed()) / 255;
  await pause();
  const index = new Uint32Array((FORM.front + FORM.back + FORM.rest) * 3);
  for (let n = 0, met = 0; n < index.length; n++) {
    const back = next();
    index[n] = back ? met - back : met++;
  }
  await pause();
  const whole = new BufferGeometry();
  whole.setAttribute('position', new BufferAttribute(position, 3));
  whole.setIndex(new BufferAttribute(index, 1));
  whole.computeVertexNormals();
  await pause();
  const body = pictured(whole, open);
  await pause();

  const at = places(FORM.curls);
  const up = Array.from({ length: 3 }, () => Array.from({ length: FORM.curls }, signed));
  const [place, turn, about, size] = [new Vector3(), new Quaternion(), new Quaternion(), new Vector3()];
  const curls = Array.from({ length: FORM.curls }, (_, n) => {
    turn.setFromUnitVectors(UP, place.set(up[0][n], up[1][n], up[2][n]).normalize()).multiply(about.setFromAxisAngle(UP, chance(n) * 6));
    return new Matrix4().compose(place.fromArray(at, n * 3), turn, size.setScalar(0.94 + chance(n + 7) * 0.14));
  });
  whole.computeBoundingBox();
  return { body, curls, high: whole.boundingBox!.max.y };
}

/** Lays the pictures on it. A corner between front and back is there twice, once in each picture. */
function pictured(whole: BufferGeometry, open: Float32Array): BufferGeometry {
  const [from, normals, index] = [whole.getAttribute('position'), whole.getAttribute('normal'), whole.getIndex()!];
  const [position, normal, uv, colour]: number[][] = [[], [], [], []];
  const triangles: number[] = [];
  let corner = 0;
  const parts: [count: number, place: (x: number, y: number) => [number, number]][] = [
    [FORM.front, (x, y) => [((x / WIDE + 0.5) * 2) / 3, y / HIGH]],
    [FORM.back, (x, y) => [2 / 3 + (x / WIDE + 0.5) / 3, y / HIGH / 2]],
    [FORM.rest, () => [5 / 6, 0.75]],
  ];
  for (const [count, place] of parts) {
    const known = new Map<number, number>();
    for (let n = 0; n < count * 3; n++) {
      const v = index.getX(corner++);
      let to = known.get(v);
      if (to === undefined) {
        known.set(v, (to = position.length / 3));
        const [x, y] = [from.getX(v), from.getY(v)];
        position.push(x, y, from.getZ(v));
        normal.push(normals.getX(v), normals.getY(v), normals.getZ(v));
        uv.push(...place(x, y));
        colour.push(1, 1, 1, open[v]);
      }
      triangles.push(to);
    }
  }
  const out = new BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', colour, 4]] as const) out.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  out.setIndex(triangles);
  return out;
}

/** One tight curl: a small knob, 2.4 mm wide. */
export function curl(): BufferGeometry {
  const [r, h, sides] = [0.00122, 0.00086, 6];
  const [position, normal, colour]: number[][] = [[0, h, 0], [0, 1, 0], [1.35, 1.28, 1.2, 1]];
  const index: number[] = [];
  for (let n = 0; n < sides; n++) {
    const a = (n / sides) * Math.PI * 2;
    position.push(Math.sin(a) * r, -0.0001, Math.cos(a) * r);
    normal.push(Math.sin(a), 0.1, Math.cos(a));
    colour.push(0.8, 0.82, 0.8, 0.22);
    index.push(0, n + 1, ((n + 1) % sides) + 1);
  }
  const out = new BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['color', colour, 4], ['uv', new Array<number>((sides + 1) * 2).fill(0), 2]] as const) out.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  out.setIndex(index);
  return out;
}
