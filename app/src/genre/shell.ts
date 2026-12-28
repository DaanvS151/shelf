/** The room itself: a picture from one spot, laid over what it shows, so that it shifts a little as you move. What burns, falls and floats in it moves. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, Group, HalfFloatType, LinearFilter, DataUtils, Mesh, Points, RedFormat, ShaderMaterial, Vector2, Vector3 } from 'three';
import { chance } from '../twin/arrange';
import type { Pack } from './pack';
import { SEEN, squareFrom, TONE, type Values } from './shading';

const RAD = Math.PI / 180;
/** Where a direction in degrees goes. */
export const wayTo = (lon: number, lat: number, far = 1, into = new Vector3()) => into.set(Math.sin(lon * RAD) * Math.cos(lat * RAD), Math.sin(lat * RAD), -Math.cos(lon * RAD) * Math.cos(lat * RAD)).multiplyScalar(far);

/** How far something is in that direction, by the measured grid. */
export function farAt({ depth, grid: [across, down], room: { span } }: Pack, lon: number, lat: number): number {
  const x = Math.round(((lon - span.lon[0]) / (span.lon[1] - span.lon[0])) * (across - 1));
  const y = Math.round(((span.lat[1] - lat) / (span.lat[1] - span.lat[0])) * (down - 1));
  return depth[Math.max(0, Math.min(down - 1, y)) * across + Math.max(0, Math.min(across - 1, x))];
}

const VERTEX = /* glsl */ `
uniform vec3 eye;
varying vec3 vFrom;
varying vec2 vOn;
attribute vec2 on;
void main() {
  vFrom = position - eye;
  vOn = on;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const ROOM = /* glsl */ `
varying vec3 vFrom;
varying vec2 vOn;
${SEEN}
${TONE}
vec3 roomAt(vec2 at) {
  vec3 c = texture2D(picture, at).rgb;
  // What flickers is in the picture as it is on average.
  vec3 g = decoded(texture2D(glow, at).rgb, glowMax);
  float burns = fire(at) - 1.0;
  return max(c + burns * min(g * 0.45, c * 1.3 + 0.02) * (1.0 - 0.6 * c), 0.0);
}
vec3 finished(vec3 c, vec2 at) {
  // Past the edge of the picture nothing is known: it gets dark there.
  vec2 past = max(abs(at - 0.5) - 0.494, 0.0);
  c *= exp(-60.0 * (past.x + past.y));
  c *= mix(1.0, 0.34, dusk);
  return min(c, vec3(1.0));
}`;

const WHOLE = /* glsl */ `
${ROOM}
void main() {
  vec2 at = spotOf(vFrom);
  gl_FragColor = shown(finished(roomAt(clamp(at, 0.0005, 0.9995)), at));
}`;

/** A flame in the picture licks: what is there is drawn from a little lower or higher, more so at its top. */
const FLAME = /* glsl */ `
${ROOM}
void main() {
  vec2 at = spotOf(vFrom);
  float inside = smoothstep(1.0, 0.45, length(vOn * vec2(1.0, 0.92)));
  float high = vOn.y * 0.5 + 0.5;
  vec2 q = vec2(vOn.x * 2.4 + at.x * 60.0, vOn.y * 1.7 - time * 2.6);
  float n = cloud(q) + 0.5 * cloud(q * 2.3 + 7.0) - 0.75;
  float m = cloud(q.yx * 1.3 + 31.0) - 0.5;
  float size = abs(dFdx(at.x)) / max(abs(dFdx(vOn.x)), 1e-4); // the picture's width of half a flame
  vec2 to = at + vec2(n * 0.34, m * 0.4) * size * vec2(1.0, span.z / span.w) * inside * flicker * (0.25 + high);
  vec3 c = roomAt(to);
  vec3 g = decoded(texture2D(glow, to).rgb, glowMax);
  c += c * inside * flicker * n * 0.35 * smoothstep(0.2, 0.7, max(c.r, c.g));
  gl_FragColor = shown(finished(max(c, 0.0), at));
}`;

const RAIN = /* glsl */ `
${ROOM}
uniform mat3 toPane;
uniform vec2 pane; // its size, roughly in metres
/** Drops that run down: how the glass bends the light here. */
vec3 drops(vec2 p, float scale, float speed, float seed) {
  p *= scale;
  float column = floor(p.x);
  float r = hash(column + seed);
  p.y += time * speed * (0.6 + 0.8 * r) + r * 31.0;
  p.y += 0.35 * sin(p.y * 0.7 + r * 6.0); // they stop and go
  float row = floor(p.y);
  float s = hash2(vec2(column, row) + seed);
  if (s < 0.45) return vec3(0.0);
  vec2 f = vec2(fract(p.x) - 0.5, fract(p.y) - 0.5);
  f.x += (hash(s * 91.0) - 0.5) * 0.5 + 0.08 * sin(p.y * 5.0 + s * 9.0);
  vec2 d = f / vec2(0.13, 0.2 + 0.1 * s);
  float drop = smoothstep(1.0, 0.6, length(d));
  float trail = smoothstep(0.09, 0.02, abs(f.x)) * smoothstep(-0.05, 0.1, f.y) * smoothstep(0.5, 0.2, f.y);
  return vec3(-d * drop, drop + trail * 0.35);
}
void main() {
  vec2 at = spotOf(vFrom);
  vec3 q = toPane * vec3(at, 1.0);
  vec2 on = q.xy / q.z;
  float inside = smoothstep(0.0, 0.02, on.x) * smoothstep(0.0, 0.02, 1.0 - on.x) * smoothstep(0.0, 0.02, on.y) * smoothstep(0.0, 0.02, 1.0 - on.y);
  vec2 p = vec2(on.x, 1.0 - on.y) * pane;
  vec3 c = roomAt(at);
  // Bars and frames are lit from inside: only what has the colour of outside gets wet.
  #if WEATHER == 0
    vec3 d = drops(p, 13.0, 0.9, 3.0) + drops(p + 0.37, 24.0, 0.55, 17.0) * 0.6 + drops(p + 0.7, 41.0, 0.12, 29.0) * 0.45;
    vec2 to = at + d.xy * vec2(0.012, 0.018) * inside;
    c = roomAt(to);
    c *= 1.0 + inside * (d.y * 0.5 + d.z * 0.22);
    c += inside * d.z * 0.012;
    float falls = pow(cloud(vec2(p.x * 60.0 + p.y * 5.0, p.y * 3.0 + time * 9.0)), 9.0);
    c += c * inside * falls * 0.7;
  #elif WEATHER == 1
    float flakes = 0.0;
    for (int i = 0; i < 3; i++) { // near and large, middle, far and small
      float k = float(i);
      vec2 s = p * (4.5 + k * 4.0);
      s.y += time * (0.42 - k * 0.07);
      s.x += sin(time * 0.35 + s.y * 0.6 + k * 2.0) * 0.35;
      vec2 cell = floor(s);
      float r = hash2(cell + k * 13.0);
      vec2 f = fract(s) - 0.5 - (vec2(hash(r * 31.0), hash(r * 57.0)) - 0.5) * 0.7;
      float size = 0.05 + 0.09 * hash(r * 83.0);
      flakes += step(0.62, r) * smoothstep(size, size * 0.2, length(f)) * (0.75 - k * 0.18);
    }
    // Only where the night is seen: what is blue. So it follows any arch, and stays behind the lead and the bars.
    float outside = smoothstep(1.15, 1.6, c.b / max(c.r, 0.001));
    float light_ = dot(c, vec3(0.3, 0.6, 0.1));
    c += inside * outside * flakes * (0.08 + light_ * 0.8);
  #else
    vec2 s = p * 26.0;
    vec2 cell = floor(s);
    float r = hash2(cell);
    vec2 f = fract(s) - 0.5 - (vec2(hash(r * 31.0), hash(r * 57.0)) - 0.5) * 0.7;
    float star = step(0.86, r) * smoothstep(0.14, 0.0, length(f)) * (0.55 + 0.45 * sin(time * (1.0 + r * 3.0) + r * 40.0));
    c += inside * star * vec3(0.75, 0.85, 1.0) * smoothstep(0.12, 0.02, dot(c, vec3(0.4))) * 0.8;
  #endif
  gl_FragColor = shown(finished(max(c, 0.0), at));
}`;

const AIR_VERTEX = /* glsl */ `
attribute vec4 seed;
uniform float time, up, dusk, dots;
uniform vec3 eye, lamp, colour;
varying vec4 vColour;
float wave(float x) { return sin(x) * 0.6 + sin(x * 2.3 + 1.0) * 0.4; }
void main() {
  vec3 p = position;
  float life = 1.0;
  #if AIR == 1
    // Embers rise from the fire, and go out.
    float age = fract(time * (0.10 + 0.1 * seed.x) + seed.y);
    p = lamp + vec3((seed.z - 0.5) * 0.35 + wave(time * 1.3 + seed.w * 40.0) * 0.12 * age, age * (0.7 + seed.x * 0.8), (seed.w - 0.5) * 0.25 + 0.25 * age);
    life = smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.6) * (0.6 + 0.4 * sin(time * 9.0 + seed.y * 50.0));
    vColour = vec4(1.0, 0.36 + 0.2 * seed.x, 0.09, life * 1.4);
    float size = 0.005;
  #elif AIR == 2
    p += vec3(wave(time * 0.35 + seed.x * 30.0), wave(time * 0.28 + seed.y * 30.0) * 0.6, wave(time * 0.31 + seed.z * 30.0)) * 0.35;
    life = pow(max(0.0, sin(time * (0.8 + seed.w * 0.6) + seed.x * 40.0)), 3.0);
    vColour = vec4(0.75, 1.0, 0.28, life * 1.3);
    float size = 0.013;
  #else
    p += vec3(wave(time * 0.11 + seed.x * 30.0), wave(time * 0.08 + seed.y * 30.0) * 0.7 - 0.0, wave(time * 0.1 + seed.z * 30.0)) * 0.22;
    life = 0.35 + 0.65 * pow(max(0.0, sin(time * 0.5 * (0.5 + seed.w) + seed.x * 40.0)), 2.0);
    vColour = vec4(pow(colour / max(max(colour.r, colour.g), max(colour.b, 0.2)), vec3(0.45)), life * 0.17);
    float size = 0.0042;
  #endif
  vColour.a *= up * (1.0 - 0.6 * dusk);
  vec4 v = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * v;
  gl_PointSize = clamp(size * dots / -v.z, 1.5, 26.0) * 2.0;
}`;
const AIR_FRAGMENT = /* glsl */ `
varying vec4 vColour;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-r * r * 6.0) - 0.0025;
  gl_FragColor = vec4(vColour.rgb * vColour.a * a, 1.0);
}`;

/** Less sharp than it was measured: between two dots of the grid a straight line would bend. */
export function softened(depth: Float32Array, [w, h]: [number, number]): Float32Array {
  let now = Float32Array.from(depth, (v) => 1 / v);
  for (let round = 0; round < 3; round++) {
    const next = new Float32Array(now.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let [sum, many] = [0, 0];
        for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) (sum += now[j * w + i]), many++;
        next[y * w + x] = sum / many;
      }
    now = next;
  }
  return Float32Array.from(now, (v) => 1 / v);
}

export class Shell {
  readonly group = new Group();
  readonly dots = { value: 1000 };
  readonly depth: DataTexture;
  /** Something in it moves by itself. */
  readonly lives: boolean;

  constructor(pack: Pack, seen: Values) {
    const { room, grid } = pack;
    const [w, h] = grid;
    const { lon, lat } = room.span;
    const soft = softened(pack.depth, grid);
    const eye = new Vector3(...room.eye);
    const at = new Vector3();
    const place = new Float32Array(w * h * 3);
    const index: number[] = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const n = y * w + x;
        // One row more all round than there is a picture of: it runs out into the dark.
        const [a, b] = [x === 0 ? lon[0] - 12 : x === w - 1 ? lon[1] + 12 : lon[0] + ((lon[1] - lon[0]) * x) / (w - 1), y === 0 ? lat[1] + 14 : y === h - 1 ? lat[0] - 14 : lat[1] - ((lat[1] - lat[0]) * y) / (h - 1)];
        wayTo(a, b, soft[n], at).add(eye).toArray(place, n * 3);
        if (x && y) index.push(n - w - 1, n - 1, n, n - w - 1, n, n - w);
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    geometry.setAttribute('on', new BufferAttribute(new Float32Array(w * h * 2), 2));
    geometry.setIndex(index);
    this.add(geometry, new ShaderMaterial({ uniforms: seen, vertexShader: VERTEX, fragmentShader: WHOLE }), 0);

    // How far everything is, for what stands behind something.
    this.depth = new DataTexture(Uint16Array.from(pack.depth, (v) => DataUtils.toHalfFloat(v)), w, h, RedFormat, HalfFloatType);
    this.depth.minFilter = this.depth.magFilter = LinearFilter;
    this.depth.needsUpdate = true;

    const patch = (corners: [number, number][], far: number, fine: number) => {
      const g = new BufferGeometry();
      const [p, on] = [new Float32Array((fine + 1) ** 2 * 3), new Float32Array((fine + 1) ** 2 * 2)];
      const order: number[] = [];
      for (let j = 0; j <= fine; j++)
        for (let i = 0; i <= fine; i++) {
          const [u, v] = [i / fine, j / fine];
          const n = j * (fine + 1) + i;
          const mixAt = (k: 0 | 1) => (corners[0][k] * (1 - u) + corners[1][k] * u) * (1 - v) + (corners[3][k] * (1 - u) + corners[2][k] * u) * v;
          wayTo(mixAt(0), mixAt(1), far, at).add(eye).toArray(p, n * 3);
          on.set([u * 2 - 1, 1 - v * 2], n * 2);
          if (i && j) order.push(n - fine - 2, n - 1, n, n - fine - 2, n, n - fine - 1);
        }
      g.setAttribute('position', new BufferAttribute(p, 3));
      g.setAttribute('on', new BufferAttribute(on, 2));
      g.setIndex(order);
      return g;
    };
    const { window: pane } = room;
    const wet = pane && ['rain', 'snow', 'stars'].indexOf(pane.weather);
    if (pane && wet !== undefined && wet >= 0) {
      const far = farAt(pack, (pane.quad[0][0] + pane.quad[2][0]) / 2, (pane.quad[0][1] + pane.quad[2][1]) / 2);
      const onPicture = pane.quad.map(([a, b]): [number, number] => [(a - lon[0]) / (lon[1] - lon[0]), (lat[1] - b) / (lat[1] - lat[0])]);
      const side = (a: number, b: number) => wayTo(...pane.quad[a], Math.min(far, 8)).distanceTo(wayTo(...pane.quad[b], Math.min(far, 8)));
      this.add(patch(pane.quad, Math.min(far, 25), 8), new ShaderMaterial({ defines: { WEATHER: wet }, uniforms: { ...seen, toPane: { value: squareFrom(onPicture) }, pane: { value: new Vector2(side(0, 1), side(0, 3)) } }, vertexShader: VERTEX, fragmentShader: RAIN }), 0.1);
    }
    for (const [a, b, size] of room.flames) {
      const s = Math.max(1, size) * 0.75;
      this.add(patch([[a - s, b + s * 1.1], [a + s, b + s * 1.1], [a + s, b - s * 0.9], [a - s, b - s * 0.9]], farAt(pack, a, b), 1), new ShaderMaterial({ uniforms: seen, vertexShader: VERTEX, fragmentShader: FLAME }), 0.2);
    }
    const kind = ['dust', 'embers', 'fireflies'].indexOf(room.air);
    if (kind >= 0) {
      const many = [70, 34, 16][kind];
      const [p, seeds] = [new Float32Array(many * 3), new Float32Array(many * 4)];
      for (let n = 0; n < many; n++) {
        const r = [0, 1, 2, 3].map((k) => chance(`air${n}.${k}`));
        const a = lon[0] * 0.8 + (lon[1] - lon[0]) * 0.8 * r[0];
        const b = lat[0] * 0.8 + (lat[1] - lat[0]) * 0.8 * r[1];
        wayTo(a, b, Math.min(farAt(pack, a, b) * 0.9, 0.7 + 1.7 * r[2]), at).add(eye).toArray(p, n * 3);
        seeds.set(r, n * 4);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(p, 3));
      g.setAttribute('seed', new BufferAttribute(seeds, 4));
      const points = new Points(g, new ShaderMaterial({ defines: { AIR: kind }, uniforms: { ...seen, dots: this.dots }, vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT, blending: AdditiveBlending, transparent: true, depthTest: true, depthWrite: false }));
      points.frustumCulled = false;
      points.renderOrder = 12;
      this.group.add(points);
    }
    this.lives = room.flames.length > 0 || kind >= 0 || (wet !== undefined && wet >= 0);
  }

  private add(geometry: BufferGeometry, material: ShaderMaterial, order: number) {
    const mesh = new Mesh(geometry, material);
    material.depthTest = material.depthWrite = false; // a picture: everything else lies over it
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.group.add(mesh);
  }

  dispose() {
    this.depth.dispose();
    this.group.traverse((o) => {
      if (!(o instanceof Mesh || o instanceof Points)) return;
      o.geometry.dispose();
      (o.material as ShaderMaterial).dispose();
    });
  }
}
