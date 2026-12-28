/**
 * The bookcase in the house, as its kept picture shows it, with room to move in it: the picture lies on simple walls and a
 * floor, so that they go past you when you walk in. Where a book left there is a hole, with the light of the other room
 * behind it. Then the bookcase turns out to be a door.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Shape, ShapeGeometry, Vector2, Vector3, type Object3D,
} from 'three';
import type { Walls } from './home';
import { TONE, type Values } from './shading';
import { STILLED, type Volumes } from './volumes';

const WALL_VERTEX = /* glsl */ `
varying vec3 vRest, vAt;
void main() {
  vRest = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vAt = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const WALL_FRAGMENT = /* glsl */ `
uniform vec3 colour;
uniform vec2 screen;
uniform float homeDim, leak, wide, seam, open_, isDoor, gone, time;
varying vec3 vRest, vAt;
${TONE}
${STILLED}
void main() {
  vec3 at = onStill(vRest);
  vec2 past = max(abs(at.xy - 0.5) - 0.5, 0.0); // beyond the edge of the picture its last dots go on, and darken
  vec3 c = at.z > 0.0 ? textureLod(still, clamp(at.xy, 0.001, 0.999), min(6.0, length(past) * 90.0)).rgb : vec3(0.0);
  c *= homeDim * exp(-9.0 * length(past));
  // the lights go down; what is before the bookcase stays the longest
  vec2 s = gl_FragCoord.xy / screen;
  float edge = smoothstep(0.0, 0.3, s.y) * smoothstep(0.0, 0.26, 1.0 - s.y);
  c *= mix(1.0, mix(0.35, 1.0, edge), clamp((1.0 - homeDim) * 1.8, 0.0, 1.0));
  vec3 warm = pow(colour / max(max(colour.r, colour.g), max(colour.b, 0.2)), vec3(0.62));
  // light through the seam between the two doors, and over the floor before them
  float off = abs(vRest.x - seam);
  float glow = isDoor > 0.5 ? leak * leak * (0.55 * exp(-off * 26.0) + 0.16 * exp(-off * 4.0)) + open_ * 0.14 * exp(-off * 2.4) : 0.0;
  if (isDoor < 0.5) {
    float before = max(vRest.z, 0.0);
    float spread = 0.12 + before * 0.75 * max(open_, 0.08) + open_ * wide * 0.5;
    glow = (leak * 0.5 + open_ * 1.6) * exp(-before * 0.7) * exp(-pow(off / spread, 2.0)) * smoothstep(0.25, 0.0, vRest.y);
  }
  c += (c * 1.4 + 0.05) * warm * glow;
  gl_FragColor = shown(min(c, vec3(1.0)));
  gl_FragColor.a = 1.0 - gone;
}`;

/** The hole that a book leaves: you look into it as into a small box, with the light of the new room at the back. */
const HOLE_VERTEX = /* glsl */ `
attribute vec4 at;    // the middle of it on the front of the bookcase, how it is turned, its share of the light
attribute vec3 size;  // wide, high, how far the book is out
uniform vec3 stands;  // the eye, before this door
uniform float seam;
varying vec2 vOn;
varying vec3 vRay;
varying vec4 vHole;
vec2 turned(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void main() {
  vec2 on = position.xy * size.xy * 0.5;
  vec3 p = vec3(at.xy + turned(on, at.z), -0.022); // where the spines are
  vOn = on;
  vRay = vec3(turned((p - stands).xy, -at.z), p.z - stands.z);
  vHole = vec4(size, at.w * mix(0.62, 1.0, exp(-0.9 * abs(at.x - seam))));
  gl_Position = size.z > 0.0 ? projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const HOLE_FRAGMENT = /* glsl */ `
uniform vec3 colour;
uniform float homeDim, leak, gone;
varying vec2 vOn;
varying vec3 vRay;
varying vec4 vHole;
${TONE}
void main() {
  vec3 d = normalize(vRay);
  vec2 half_ = vHole.xy * 0.5;
  float deep = 0.17;
  float to = (sign(d.y) * half_.y - vOn.y) / d.y; // to the board under it, or what is above
  float back = -deep / d.z;
  bool behind = back <= to; // what is beside it has gone too, more often than not
  vec3 p = vec3(vOn, 0.0) + d * min(to, back);
  float in_ = clamp(-p.z / deep, 0.0, 1.0);
  vec3 wood = vec3(0.020, 0.016, 0.013) * (1.0 - 0.8 * in_) * homeDim;
  vec3 warm = colour / max(max(colour.r, colour.g), max(colour.b, 0.2));
  // The back lets the light through, the more the longer it is open; the board catches it.
  float light = leak * leak * leak * vHole.w;
  // As something that begins to glow: deep in colour at first, nearly white in the end.
  float l = light * (behind ? 0.8 + 0.8 * exp(-3.0 * (p.y / half_.y * 0.5 + 0.5)) : 0.5 * in_ * in_);
  wood += l * pow(warm, vec3(1.0 - 0.62 * min(l, 1.0)));
  gl_FragColor = shown(min(wood, vec3(1.0)));
  gl_FragColor.a = (1.0 - gone) * smoothstep(0.0, 0.12, vHole.z);
}`;

/** Light that comes through the opening towards you. */
const FLOOD_VERTEX = /* glsl */ `varying vec2 vOn; void main() { vOn = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FLOOD_FRAGMENT = /* glsl */ `
uniform vec3 colour;
uniform vec2 middle, screen, spread; // where the opening is on the screen, in halves of it
uniform float much, time, rays;
varying vec2 vOn;
${TONE}
float hash(float n) { return fract(sin(n) * 43758.5453); }
float wave(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
void main() {
  vec2 d = (vOn - middle) * vec2(screen.x / screen.y, 1.0);
  vec2 open_ = spread * vec2(screen.x / screen.y, 1.0);
  float far = length(max(abs(d) - open_, 0.0));
  float round_ = atan(d.y, d.x);
  float ray = 0.6 * wave(round_ * 7.0 + 20.0 + time * 0.5) + 0.4 * wave(round_ * 17.0 + 50.0 - time * 0.8);
  float glow = exp(-far * 2.6) * 0.55 + exp(-far * 1.1) * rays * ray * ray * 0.9;
  vec3 warm = pow(colour / max(max(colour.r, colour.g), max(colour.b, 0.2)), vec3(0.62));
  gl_FragColor = vec4(warm * glow * much, 1.0);
}`;

export interface Hole {
  x: number;
  y: number;
  wide: number;
  high: number;
  roll: number;
}

/** Cuts a shape at a height of x: what is to the left of it, or to the right. */
export function cut(outline: [number, number][], at: number, left: boolean): [number, number][] {
  const inside = ([x]: [number, number]) => (left ? x <= at : x >= at);
  return outline.flatMap((p, n) => {
    const q = outline[(n + 1) % outline.length];
    const out: [number, number][] = inside(p) ? [p] : [];
    if (inside(p) !== inside(q) && Math.abs(q[0] - p[0]) > 1e-9) out.push([at, p[1] + ((q[1] - p[1]) * (at - p[0])) / (q[0] - p[0])]);
    return out;
  });
}

export class Case {
  readonly group = new Group();
  readonly flood: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly doors: { mesh: Object3D; hinge: number; way: number; holes: Mesh<InstancedBufferGeometry, ShaderMaterial>; which: number[]; stands: Vector3; sizes: InstancedBufferAttribute }[] = [];
  private readonly own = {
    leak: { value: 0 }, open_: { value: 0 }, wide: { value: 1 }, seam: { value: 0 }, gone: { value: 0 },
  };
  readonly seam: number;

  /** `holes`: for each book where it stands here, if it does. */
  constructor(outline: [number, number][], walls: Walls | undefined, holes: (Hole | undefined)[], books: Volumes, seen: Values, posts: number[] = []) {
    const w = Math.max(...outline.map((p) => p[0]));
    const h = Math.max(...outline.map((p) => p[1]));
    // It opens where it is divided already, nearest to the middle.
    this.seam = [...posts, w / 2].sort((a, b) => Math.abs(a - w / 2) - (posts.includes(a) ? w * 0.2 : 0) - (Math.abs(b - w / 2) - (posts.includes(b) ? w * 0.2 : 0)))[0];
    this.own.seam.value = this.seam;
    this.own.wide.value = w;
    const uniforms = { ...this.own, still: books.home.still, stillEye: books.home.stillEye, stillLay: books.home.stillLay, homeDim: books.home.homeDim, colour: seen.colour, screen: seen.screen, time: seen.time };
    const wall = (isDoor: number) => new ShaderMaterial({ uniforms: { ...uniforms, isDoor: { value: isDoor } }, vertexShader: WALL_VERTEX, fragmentShader: WALL_FRAGMENT, side: DoubleSide, transparent: true, depthWrite: isDoor < 0.5 }); // the books stand behind the front of it, and are drawn over it

    const { left, right, back, ceiling, slope } = walls ?? { left: -0.9, right: w + 0.9, back: 5, ceiling: h + 0.3, slope: 0 };
    const [l, r] = [Math.min(left, -0.01), Math.max(right, w + 0.01)];
    const top = (x: number) => Math.max(h * 0.2, ceiling - slope * (x - left));
    const around = new Shape([[l, 0], [r, 0], [r, top(r)], [l, top(l)]].map((p) => new Vector2(...(p as [number, number]))));
    around.holes.push(new Shape(outline.map((p) => new Vector2(...p))));
    const room = new Mesh(new ShapeGeometry(around), wall(0));
    const quads = new BufferGeometry();
    const f = back;
    const corners = [
      [l, 0, 0], [r, 0, 0], [r, 0, f], [l, 0, f], // the floor
      [l, top(l), 0], [r, top(r), 0], [r, top(r), f], [l, top(l), f],
      [l, 0, 0], [l, top(l), 0], [l, top(l), f], [l, 0, f],
      [r, 0, 0], [r, top(r), 0], [r, top(r), f], [r, 0, f],
    ];
    quads.setAttribute('position', new BufferAttribute(new Float32Array(corners.flat()), 3));
    quads.setIndex([0, 4, 8, 12].flatMap((n) => [n, n + 1, n + 2, n, n + 2, n + 3]));
    const box = new Mesh(quads, room.material);
    for (const m of [room, box]) (m.frustumCulled = false), (m.renderOrder = 3), this.group.add(m);

    for (const way of [-1, 1]) {
      const leaf = cut(outline, this.seam, way < 0);
      if (leaf.length < 3) continue;
      const mesh = new Mesh(new ShapeGeometry(new Shape(leaf.map((p) => new Vector2(...p)))), wall(1));
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      mesh.matrixAutoUpdate = false;
      const which = holes.flatMap((o, n) => (o && (way < 0 ? o.x <= this.seam : o.x > this.seam) ? [n] : []));
      const geometry = new InstancedBufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      geometry.instanceCount = which.length;
      const sizes = new InstancedBufferAttribute(new Float32Array(which.length * 3), 3);
      const at = new InstancedBufferAttribute(new Float32Array(which.length * 4), 4);
      which.forEach((n, i) => {
        const o = holes[n]!;
        at.setXYZW(i, o.x, o.y, o.roll, 0.94 + 0.06 * Math.sin(n * 12.9898));
        sizes.setXYZ(i, o.wide + 0.001, o.high + 0.002, 0);
      });
      geometry.setAttribute('at', at);
      geometry.setAttribute('size', sizes);
      const stands = new Vector3();
      const shown = new Mesh(geometry, new ShaderMaterial({ uniforms: { ...uniforms, stands: { value: stands } }, vertexShader: HOLE_VERTEX, fragmentShader: HOLE_FRAGMENT, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }));
      shown.frustumCulled = false;
      shown.renderOrder = 5;
      mesh.add(shown);
      this.group.add(mesh);
      this.doors.push({ mesh, hinge: way < 0 ? 0 : w, way, holes: shown, which, stands, sizes });
    }
    this.group.matrixAutoUpdate = false;
    this.flood = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: { colour: seen.colour, screen: seen.screen, time: seen.time, middle: { value: new Vector2() }, spread: { value: new Vector2() }, much: { value: 0 }, rays: { value: 1 } },
      vertexShader: FLOOD_VERTEX, fragmentShader: FLOOD_FRAGMENT, depthTest: false, depthWrite: false, transparent: true, blending: AdditiveBlending,
    }));
    this.flood.frustumCulled = false;
    this.flood.renderOrder = 6;
  }

  /** How far each book is out of its hole. */
  emptied(out: (n: number) => number) {
    for (const { which, sizes } of this.doors) {
      which.forEach((n, i) => sizes.setZ(i, out(n)));
      sizes.needsUpdate = true;
    }
  }

  /** `leak`: how much light comes through the holes and the seam; `open`: how far the doors are, in radians; `gone`: how much of the old room has faded. */
  set(leak: number, open: number, gone: number, eye: Vector3) {
    this.own.leak.value = leak;
    this.own.open_.value = Math.min(1, open / 1.2);
    this.own.gone.value = gone;
    this.group.visible = gone < 1;
    const inside = new Matrix4();
    for (const { mesh, hinge, way, stands } of this.doors) {
      // Its free edge goes away from you, into the other room.
      mesh.matrix.makeTranslation(hinge, 0, 0).multiply(new Matrix4().makeRotationY(-way * open)).multiply(new Matrix4().makeTranslation(-hinge, 0, 0));
      mesh.updateMatrixWorld(true);
      inside.copy(mesh.matrixWorld).invert();
      stands.copy(eye).applyMatrix4(inside);
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      (o.material as ShaderMaterial).dispose();
    });
    this.flood.geometry.dispose();
    this.flood.material.dispose();
  }
}
