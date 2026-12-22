/**
 * Three keys on a ring. Each key lies flat with the hole it hangs by at the origin and its blade along +x;
 * the ring lies flat round the origin.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, ExtrudeGeometry, Path, ShaderMaterial, Shape, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { chance, lathe, shaded, type Shade } from '../kit';
import { skin } from '../owl/shapes';

const NICKEL: Shade = '#8c8b88';
const BRASS: Shade = '#a08652';
const IRON: Shade = '#8b8378';

export const RING = 0.0135;

/** Handled metal: a little uneven, dull in the corners. */
const metal = (geometry: BufferGeometry, tint: Shade): BufferGeometry =>
  shaded(geometry.index ? geometry : mergeVertices(geometry, 1e-6), (at) => [tint, 0.88 + 0.12 * chance(Math.round(at.x * 900) + Math.round(at.z * 700) * 13)]);

/** A plate of this outline, `thick` metres, lying flat. Light falls on it as if it is a little rounded, like metal that has been in a pocket for years. */
function plate(outline: Shape, thick: number, bevel = 0.00022): BufferGeometry {
  const flat = new ExtrudeGeometry(outline, { depth: thick - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 14, steps: 1 }).translate(0, 0, -thick / 2 + bevel).rotateX(-Math.PI / 2);
  const [position, normal] = [flat.getAttribute('position'), flat.getAttribute('normal')];
  const n = new Vector3();
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i);
    if (Math.abs(n.y) < 0.99) continue;
    n.x += (position.getX(i) - 0.011) * 9;
    n.z += position.getZ(i) * 34;
    normal.setXYZ(i, ...n.normalize().toArray());
  }
  return flat;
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
  return mergeGeometries([metal(plate(head, 0.0021), NICKEL), metal(stamp(0.0108, 0.0052, 0.0022), NICKEL), metal(plate(groove, 0.00225, 0.0001), '#77757a')])!;
}

/** A small brass one, for a cupboard or a diary. */
export function smallKey(): BufferGeometry {
  const head = new Shape().absarc(0.0036, 0, 0.0068, 0.3, Math.PI * 2 - 0.3, false);
  for (const [x, y] of [[0.026, -0.002], [0.0262, -0.0058], [0.0278, -0.0058], [0.0278, -0.0036], [0.0292, -0.0036], [0.0292, -0.0058], [0.031, -0.0058], [0.031, 0.0016], [0.0304, 0.002]] as const) head.lineTo(x, y);
  head.closePath();
  head.holes.push(hole(0, 0, 0.0024));
  head.holes.push(hole(0.0062, 0, 0.0012));
  return metal(plate(head, 0.0018), BRASS);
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
    metal(loop(0.0024, 0, 0.0046, 0.0044, 0.0011), IRON),
    metal(loop(0.0095, 0.0043, 0.0039, 0.0034, 0.001), IRON),
    metal(loop(0.0095, -0.0043, 0.0039, 0.0034, 0.001), IRON),
    metal(shank, IRON),
    metal(plate(bit, 0.0019), IRON),
  ])!;
}

/** A split ring: wire wound round twice. */
export function ring(): BufferGeometry {
  const coil = skin(7, 72, (u, v, out) => {
    const [a, b] = [v * Math.PI * 4, u * Math.PI * 2];
    const r = RING + 0.00085 * Math.cos(b);
    return out.set(Math.cos(a) * r, (v - 0.5) * 0.0036 + 0.00085 * Math.sin(b), Math.sin(a) * r);
  });
  return metal(coil, NICKEL);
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
