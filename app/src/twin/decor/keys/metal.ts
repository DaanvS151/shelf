/**
 * Three keys on a ring. Each key lies flat with the hole it hangs by at the origin and its blade along +x;
 * the ring lies flat round the origin.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, ExtrudeGeometry, Path, ShaderMaterial, Shape, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { chance, lathe, shaded, type Shade } from '../kit';
import { skin } from '../owl/shapes';

const NICKEL = [0.34, 0.34, 0.33] as const;
const BRASS = [0.5, 0.33, 0.1] as const;
const IRON = [0.2, 0.165, 0.13] as const;
const STEEL = [0.4, 0.4, 0.4] as const;

export const RING = 0.0135;

/** What the picture of the metal covers, in metres: a strip for each key, from its bow to its tip. */
const LONG = 0.068;
const STRIP = 0.024;
const LEFT = 0.013;

/** Gives it its colour, darker in the corners, and its place in the picture (strip 0, 1 or 2). */
function metal(geometry: BufferGeometry, tint: readonly number[], strip: number, worn: (n: Vector3) => number = () => 1): BufferGeometry {
  const whole = geometry.index ? geometry : mergeVertices(geometry, 1e-6);
  const position = whole.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) uv.set([(position.getX(i) + LEFT) / LONG, (strip + 0.5 - position.getZ(i) / STRIP) / 3], i * 2);
  whole.setAttribute('uv', new BufferAttribute(uv, 2));
  return shaded(whole, (_, n) => {
    const w = worn(n);
    return [tint.map((c) => c * w) as unknown as Shade, Math.min(1, 0.2 + 0.8 * w)];
  });
}

/** A plate of this outline, `thick` metres, lying flat. Its edges are worn bright, its sides are dull. */
function plate(outline: Shape, thick: number, tint: readonly number[], strip: number, bevel = 0.00028): BufferGeometry {
  const flat = new ExtrudeGeometry(outline, { depth: thick - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 14, steps: 1 }).translate(0, 0, -thick / 2 + bevel).rotateX(-Math.PI / 2);
  const done = metal(flat, tint, strip, (n) => (Math.abs(n.y) > 0.99 ? 1 : Math.abs(n.y) < 0.15 ? 0.5 : 1.7));
  // Light falls on it as if it is a little rounded, like metal that has been in a pocket for years.
  const [position, normal] = [done.getAttribute('position'), done.getAttribute('normal')];
  const n = new Vector3();
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i);
    if (Math.abs(n.y) < 0.99) continue;
    n.x += (position.getX(i) - 0.011) * 14;
    n.z += position.getZ(i) * 58;
    normal.setXYZ(i, ...n.normalize().toArray());
  }
  return done;
}

/** Years in a pocket: scratches, dull patches, and what the maker stamped into the key of the front door. As colour, or as relief. */
export function handled(pen: CanvasRenderingContext2D, relief: boolean) {
  const { width: w, height: h } = pen.canvas;
  pen.fillStyle = relief ? '#999' : '#d8d6d2';
  pen.fillRect(0, 0, w, h);
  for (let n = 0; n < 60 && !relief; n++) {
    const [x, y, r] = [chance(n) * w, chance(n + 0.3) * h, w * (0.015 + 0.05 * chance(n + 0.6))];
    const patch = pen.createRadialGradient(x, y, 0, x, y, r);
    const tone = chance(n + 0.8) > 0.5 ? '255,253,248' : '104,88,66';
    patch.addColorStop(0, `rgba(${tone},0.42)`);
    patch.addColorStop(1, `rgba(${tone},0)`);
    pen.fillStyle = patch;
    pen.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let n = 0; n < 420; n++) {
    const [x, y, turn, long] = [chance(n + 0.1) * w, chance(n + 0.4) * h, (chance(n + 0.7) - 0.5) * (n % 3 ? 0.5 : 3), w * (0.01 + 0.09 * chance(n + 0.9) ** 3)];
    pen.strokeStyle = relief ? `rgba(0,0,0,${0.2 + 0.4 * chance(n)})` : chance(n + 0.2) > 0.5 ? `rgba(255,255,252,${0.2 + 0.4 * chance(n)})` : `rgba(60,48,34,${0.15 + 0.3 * chance(n)})`;
    pen.lineWidth = 0.6 + 0.9 * chance(n + 0.5);
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
    pen.stroke();
  }
  // An open book.
  const [x, y, size] = [((0.0108 + LEFT) / LONG) * w, h / 2, (0.0031 / LONG) * w];
  pen.strokeStyle = relief ? '#000' : 'rgba(48,38,28,0.6)';
  pen.lineWidth = size * 0.15;
  pen.lineCap = pen.lineJoin = 'round';
  pen.beginPath();
  for (const side of [-1, 1]) {
    pen.moveTo(x, y - size * 0.45);
    pen.quadraticCurveTo(x + side * size * 0.5, y - size * 0.85, x + side * size, y - size * 0.5);
    pen.lineTo(x + side * size, y + size * 0.45);
    pen.quadraticCurveTo(x + side * size * 0.5, y + size * 0.1, x, y + size * 0.5);
  }
  pen.lineTo(x, y - size * 0.45);
  pen.stroke();
}

/** The stamp of the maker: a low round boss with a rim, on both sides. */
function stamp(x: number, r: number, thick: number): BufferGeometry {
  const h = thick / 2;
  return lathe([[0.00001, -h], [r * 0.72, -h - 0.00004], [r * 0.8, -h - 0.0003], [r, -h - 0.0003], [r * 1.06, -h + 0.0001], [r * 1.06, h - 0.0001], [r, h + 0.0003], [r * 0.8, h + 0.0003], [r * 0.72, h + 0.00004], [0.00001, h]], 24).translate(x, 0, 0);
}

const hole = (x: number, y: number, r: number) => new Path().absarc(x, y, r, 0, Math.PI * 2, true);

/** The key of the front door: round head, a groove along the blade, teeth. */
export function doorKey(): BufferGeometry {
  const head = new Shape().absarc(0.0072, 0, 0.0112, 0.36, Math.PI * 2 - 0.36, false);
  head.lineTo(0.019, -0.0042);
  head.lineTo(0.0215, -0.0042);
  const cuts = [0.0036, 0.0012, 0.0028, 0.0006, 0.0022, 0.0014, 0.0031];
  cuts.forEach((deep, n) => {
    const x = 0.0235 + n * 0.0031;
    head.lineTo(x, -0.0042 + deep * 0.55);
    head.lineTo(x + 0.0012, -0.0042 + deep * 0.55);
    head.lineTo(x + 0.0021, -0.0036);
  });
  head.lineTo(0.0475, -0.0008);
  head.lineTo(0.0462, 0.0036);
  head.lineTo(0.0215, 0.0042);
  head.lineTo(0.019, 0.0042);
  head.closePath();
  head.holes.push(hole(0, 0, 0.0026));
  const groove = new Shape().moveTo(0.021, 0.0004).lineTo(0.045, 0.0004).lineTo(0.045, 0.0018).lineTo(0.021, 0.0018);
  return mergeGeometries([plate(head, 0.0021, NICKEL, 1), metal(stamp(0.0108, 0.0052, 0.0022), NICKEL, 1), plate(groove, 0.00225, [0.13, 0.13, 0.14], 1, 0.0001)])!;
}

/** A small brass one, for a cupboard or a diary. */
export function smallKey(): BufferGeometry {
  const head = new Shape().absarc(0.0036, 0, 0.0068, 0.3, Math.PI * 2 - 0.3, false);
  for (const [x, y] of [[0.026, -0.002], [0.0262, -0.0058], [0.0278, -0.0058], [0.0278, -0.0036], [0.0292, -0.0036], [0.0292, -0.0058], [0.031, -0.0058], [0.031, 0.0016], [0.0304, 0.002]] as const) head.lineTo(x, y);
  head.closePath();
  head.holes.push(hole(0, 0, 0.0024));
  head.holes.push(hole(0.0062, 0, 0.0012));
  return plate(head, 0.0018, BRASS, 2);
}

/** The old one: a round shank with collars, an open bow of three rings, and a bit with a cross cut in it. */
export function oldKey(): BufferGeometry {
  const loop = (x: number, z: number, wide: number, long: number, thick: number) =>
    skin(22, 7, (u, v, out) => {
      const [a, b] = [u * Math.PI * 2, -v * Math.PI * 2];
      const r = 1 + (Math.cos(b) * thick) / Math.min(wide, long);
      return out.set(x + Math.cos(a) * long * r, Math.sin(b) * thick, z + Math.sin(a) * wide * r);
    });
  const turned = (profile: [number, number][]) => lathe(profile, 14).rotateZ(-Math.PI / 2);
  const shank = turned([[0.0014, 0.0125], [0.0026, 0.0132], [0.0026, 0.0142], [0.0016, 0.0149], [0.0022, 0.0156], [0.0022, 0.0163], [0.0015, 0.0172], [0.0016, 0.035], [0.0023, 0.0357], [0.0023, 0.0366], [0.0015, 0.0374], [0.0015, 0.0505], [0.0011, 0.0515], [0.0001, 0.0517]]);
  const bit = new Shape();
  bit.moveTo(0.0402, 0.001);
  for (const [x, y] of [[0.0402, 0.0098], [0.0425, 0.0098], [0.0425, 0.0078], [0.0437, 0.0078], [0.0437, 0.0098], [0.0462, 0.0098], [0.0462, 0.0066], [0.0474, 0.0066], [0.0474, 0.0098], [0.0494, 0.0098], [0.0494, 0.001]] as const) bit.lineTo(x, y);
  bit.closePath();
  bit.holes.push(hole(0.0448, 0.0045, 0.0009));
  return mergeGeometries([
    metal(loop(0.0024, 0, 0.0046, 0.0044, 0.0011), IRON, 0),
    metal(loop(0.0095, 0.0043, 0.0039, 0.0034, 0.001), IRON, 0),
    metal(loop(0.0095, -0.0043, 0.0039, 0.0034, 0.001), IRON, 0),
    metal(shank, IRON, 0),
    plate(bit, 0.0019, IRON, 0),
  ])!;
}

/** A split ring: wire wound round twice. */
export function ring(): BufferGeometry {
  const coil = skin(7, 72, (u, v, out) => {
    const [a, b] = [v * Math.PI * 4, u * Math.PI * 2];
    const r = RING + 0.00085 * Math.cos(b);
    return out.set(Math.cos(a) * r, (v - 0.5) * 0.0036 + 0.00085 * Math.sin(b), Math.sin(a) * r);
  });
  return metal(coil, STEEL, 0);
}

/** The outline of a keyhole round the origin, from the top right round to the left. One unit is its height. */
export function keyhole(many: number): Vector3[] {
  const out: Vector3[] = [];
  const [r, foot] = [0.235, 0.17];
  const open = 0.42;
  for (let n = 0; n <= many; n++) {
    const a = -Math.PI / 2 + open + (n / many) * (Math.PI * 2 - open * 2);
    out.push(new Vector3(Math.cos(a) * r, 0.24 + Math.sin(a) * r, 0));
  }
  out.push(new Vector3(-foot, -0.5, 0), new Vector3(foot, -0.5, 0));
  return out;
}

/** Light coming through a keyhole at the origin, along +z: it widens and fades. `long` in keyhole heights. */
export function beam(long: number): BufferGeometry {
  const edge = keyhole(18);
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const steps = 6;
  for (let j = 0; j <= steps; j++) {
    const far = j / steps;
    for (const p of [...edge, edge[0]]) {
      position.push(p.x * (1 + far * 1.5), p.y * (1 + far * 1.5) - far * 0.25, far * long);
      uv.push(0, far);
    }
  }
  const row = edge.length + 1;
  for (let j = 0; j < steps; j++) for (let n = 0; n + 1 < row; n++) index.push(j * row + n, j * row + n + 1, (j + 1) * row + n + 1, j * row + n, (j + 1) * row + n + 1, (j + 1) * row + n);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** What the beam looks like: thick where you look through much of it, and gone at its sides. */
export const airy = () =>
  new ShaderMaterial({
    uniforms: { bright: { value: 0 } },
    vertexShader: /* glsl */ `
varying vec3 vNormal, vEye;
varying float vFar;
void main() {
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalMatrix * normal;
  vEye = -at.xyz;
  vFar = uv.y;
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: /* glsl */ `
uniform float bright;
varying vec3 vNormal, vEye;
varying float vFar;
void main() {
  float deep = pow(abs(dot(normalize(vNormal), normalize(vEye))), 1.6);
  float light = bright * deep * pow(1.0 - vFar, 1.7);
  gl_FragColor = vec4(mix(vec3(1.0, 0.70, 0.32), vec3(1.0, 0.90, 0.66), light), light);
}`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });

/** The keyhole itself, with its glow round it. */
export function drawHole(pen: CanvasRenderingContext2D) {
  const { width: w, height: h } = pen.canvas;
  const shape = () => {
    pen.beginPath();
    for (const p of keyhole(30)) pen.lineTo(w / 2 + p.x * h * 0.42, h / 2 - p.y * h * 0.42);
    pen.closePath();
  };
  for (const [blur, tone] of [[h * 0.09, 'rgba(255,150,50,0.9)'], [h * 0.04, 'rgba(255,186,90,0.8)'], [h * 0.012, 'rgba(255,220,150,1)'], [1, '#fff6dc']] as const) {
    pen.filter = `blur(${blur}px)`;
    pen.fillStyle = tone;
    shape();
    pen.fill();
  }
  pen.filter = 'none';
}
