/**
 * The bookcase in the house, as its kept picture shows it, with room to move in it: the picture lies on the things that it
 * shows, so that they go past you when you walk in. Where a book left you see what stood behind it. Then the bookcase
 * turns out to be a door.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Camera, DepthTexture, DoubleSide, Group, Matrix4, Mesh, PlaneGeometry, Scene, ShaderMaterial, Shape, ShapeGeometry, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { STILL } from '../lib/view';
import { halvesOf, type Faces } from './halves';
import { postsOf, type Home, type Walls } from './home';
import { TONE, type Values } from './shading';
import { STILLED, type Volumes } from './volumes';

const VERTEX = /* glsl */ `
#ifdef SOLID
attribute vec4 tint;
attribute vec2 fall; // how far, and when
uniform float time;
varying vec4 vTint;
varying vec3 vFaces, vNow;
#endif
varying vec3 vRest, vAt;
void main() {
  vRest = position;
  vec3 p = position;
  #ifdef SOLID
  float s = max(0.0, time - fall.y);
  p.y -= min(fall.x, 4.9 * s * s);
  #endif
  vec4 w = modelMatrix * vec4(p, 1.0);
  vAt = w.xyz;
  #ifdef SOLID
  vTint = tint;
  vFaces = normal;
  vNow = mat3(modelMatrix) * normal;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SHARED = /* glsl */ `
uniform vec3 colour;
uniform vec2 screen;
uniform float homeDim, leak, wide, seam, open_, gone;
varying vec3 vRest, vAt;
${TONE}
${STILLED}
/** What the kept picture shows there. Beyond its edge its last dots go on, and darken. */
vec3 pictured(vec3 at) {
  vec2 past = max(abs(at.xy - 0.5) - 0.5, 0.0);
  return at.z > 0.0 ? textureLod(still, clamp(at.xy, 0.001, 0.999), min(6.0, length(past) * 90.0)).rgb * exp(-9.0 * length(past)) : vec3(0.0);
}
/** The lights go down; what is before the bookcase stays the longest. */
float dimmed() {
  vec2 s = gl_FragCoord.xy / screen;
  float edge = smoothstep(0.0, 0.3, s.y) * smoothstep(0.0, 0.26, 1.0 - s.y);
  return homeDim * mix(1.0, mix(0.35, 1.0, edge), clamp((1.0 - homeDim) * 1.8, 0.0, 1.0));
}
vec3 warmth() { return pow(colour / max(max(colour.r, colour.g), max(colour.b, 0.2)), vec3(0.62)); }`;

const WALL_FRAGMENT = /* glsl */ `
${SHARED}
void main() {
  // Before the first board begins the wall itself: it is as thick as the bookcase is deep.
  float into = max(-vRest.z, 0.0);
  vec3 c = pictured(onStill(vec3(vRest.xy, abs(vRest.z)))) * dimmed() * exp(-into * 4.0);
  // light over the floor before the opening, and on the sides of it
  float off = abs(vRest.x - seam);
  float before = max(vRest.z, 0.0);
  float spread = 0.12 + before * 0.75 * max(open_, 0.08) + open_ * wide * 0.5;
  float glow = (leak * 0.25 + open_ * 1.6) * exp(-before * 0.7) * exp(-pow(off / spread, 2.0)) * smoothstep(0.25, 0.0, vRest.y);
  if (into > 0.0) glow = max(glow, open_ * (0.5 + 3.5 * into));
  c += (c * 1.4 + 0.05) * warmth() * glow;
  gl_FragColor = shown(min(c, vec3(1.0)));
  gl_FragColor.a = 1.0 - gone;
}`;

const [NEAR, FAR] = [0.3, 14];
/** How far everything was from where the picture was taken: what lay behind something else is not on it. */
const MEASURE_VERTEX = /* glsl */ `
uniform vec4 stillEye, stillLay;
void main() {
  vec3 d = position - stillEye.xyz;
  float s = sin(stillEye.w), c = cos(stillEye.w);
  float deep = d.x * s - d.z * c;
  gl_Position = vec4((2.0 * stillLay.z - 1.0) * deep + 2.0 * stillLay.x * (d.x * c + d.z * s), (1.0 - 2.0 * stillLay.w) * deep + 2.0 * stillLay.y * d.y,
    (deep * ${(FAR + NEAR).toFixed(3)} - ${(2 * FAR * NEAR).toFixed(3)}) / ${(FAR - NEAR).toFixed(3)}, deep);
}`;

const SOLID_FRAGMENT = /* glsl */ `
${SHARED}
uniform sampler2D measured;
uniform vec2 dots;
uniform vec3 beyond; // where the light of the other room is
uniform float known;
varying vec4 vTint;
varying vec3 vFaces, vNow;
float farAt(vec2 at) { return ${(FAR * NEAR).toFixed(3)} / (${FAR.toFixed(3)} - texture2D(measured, vec2(at.x, 1.0 - at.y)).r * ${(FAR - NEAR).toFixed(3)}); }
void main() {
  vec3 at = onStill(vRest);
  // Was this on the picture, or did something stand before it?
  float facing = dot(vFaces, normalize(stillEye.xyz - vRest));
  float allow = 0.004 + 0.003 * min(sqrt(max(0.0, 1.0 - facing * facing)) / max(facing, 0.03), 9.0);
  float was = 0.0;
  for (int i = 0; i < 4; i++) was += 0.25 * step(at.z - allow, farAt(at.xy + (vec2(i & 1, i >> 1) - 0.5) * 1.4 * dots));
  was *= step(0.0, facing) * mix(1.0, smoothstep(0.03, 0.2, facing), min(1.0, open_ * 4.0)); // seen from aside it is only smeared
  was = max(was, 1.0 - known);
  vec3 print = pictured(at);
  float inside = vTint.a;
  vec3 own = vTint.rgb * inside * inside * 0.42;
  vec3 c = mix(own, print, was) * dimmed();
  // The light of the other room falls past the edge of each half as that turns.
  vec3 to = beyond - vAt;
  float far = length(to);
  float falls = max(dot(normalize(vNow), to / far), 0.0) * 1.5 + 0.12;
  c += mix(vTint.rgb * inside, print * 1.25, was) * warmth() * open_ * falls * 2.2 / (1.0 + 0.35 * far * far);
  // Just before it opens there is a line of light between the two.
  float off = abs(vRest.x - seam);
  c += warmth() * leak * leak * (1.0 - open_) * (0.5 * exp(-off * 90.0) + (0.02 + 0.5 * print) * exp(-off * 9.0)) * step(-0.01, vRest.z);
  gl_FragColor = shown(min(c, vec3(1.0)));
  gl_FragColor.a = 1.0 - gone;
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

export class Case {
  readonly group = new Group();
  readonly flood: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly doors: { mesh: Mesh<BufferGeometry, ShaderMaterial>; way: number; wide: number; waits: Faces['waits'] }[] = [];
  private readonly own = {
    leak: { value: 0 }, open_: { value: 0 }, wide: { value: 1 }, seam: { value: 0 }, gone: { value: 0 }, known: { value: 0 }, time: { value: 0 },
    beyond: { value: new Vector3() }, measured: { value: null as DepthTexture | null }, dots: { value: new Vector2() },
  };
  private readonly target: WebGLRenderTarget;
  readonly seam: number;
  private readonly deep: number;

  /** `gone`: the books that leave it. */
  constructor(renderer: WebGLRenderer, { unit, outline, stands }: Pick<Home, 'unit' | 'outline' | 'stands'>, walls: Walls | undefined, gone: Set<string>, books: Volumes, seen: Values) {
    const w = Math.max(...outline.map((p) => p[0]));
    const h = Math.max(...outline.map((p) => p[1]));
    // It opens where it is divided already, nearest to the middle.
    const posts = postsOf(unit);
    this.seam = [...posts, w / 2].sort((a, b) => Math.abs(a - w / 2) - (posts.includes(a) ? w * 0.2 : 0) - (Math.abs(b - w / 2) - (posts.includes(b) ? w * 0.2 : 0)))[0];
    const deep = (this.deep = unit.depth / 1000);
    this.own.seam.value = this.seam;
    this.own.wide.value = w;
    const { still, stillEye, stillLay, homeDim } = books.home;
    const uniforms = { ...this.own, still, stillEye, stillLay, homeDim, colour: seen.colour, screen: seen.screen };
    const material = (solid: boolean) => new ShaderMaterial({ defines: solid ? { SOLID: 1 } : {}, uniforms, vertexShader: VERTEX, fragmentShader: solid ? SOLID_FRAGMENT : WALL_FRAGMENT, side: DoubleSide, transparent: true });

    const { left, right, back, ceiling, slope } = walls ?? { left: -0.9, right: w + 0.9, back: 5, ceiling: h + 0.3, slope: 0 };
    const [l, r] = [Math.min(left, -0.01), Math.max(right, w + 0.01)];
    const top = (x: number) => Math.max(h * 0.2, ceiling - slope * (x - left));
    const around = new Shape([[l, 0], [r, 0], [r, top(r)], [l, top(l)]].map((p) => new Vector2(...(p as [number, number]))));
    around.holes.push(new Shape(outline.map((p) => new Vector2(...p))));
    const room = new Mesh(new ShapeGeometry(around), material(false));
    const quads = new BufferGeometry();
    const f = back;
    const corners = [
      [l, 0, 0], [r, 0, 0], [r, 0, f], [l, 0, f], // the floor
      [l, top(l), 0], [r, top(r), 0], [r, top(r), f], [l, top(l), f],
      [l, 0, 0], [l, top(l), 0], [l, top(l), f], [l, 0, f],
      [r, 0, 0], [r, top(r), 0], [r, top(r), f], [r, 0, f],
      // and round the opening
      ...outline.flatMap(([x, y], n) => {
        const [x2, y2] = outline[(n + 1) % outline.length];
        return [[x, y, 0], [x2, y2, 0], [x2, y2, -deep], [x, y, -deep]];
      }),
    ];
    quads.setAttribute('position', new BufferAttribute(new Float32Array(corners.flat()), 3));
    quads.setIndex(Array.from({ length: corners.length / 4 }, (_, n) => n * 4).flatMap((n) => [n, n + 1, n + 2, n, n + 2, n + 3]));
    const box = new Mesh(quads, room.material);
    for (const m of [room, box]) (m.frustumCulled = false), (m.renderOrder = 3), this.group.add(m);

    const halves = halvesOf(unit, stands, this.seam, gone);
    const solid = material(true);
    for (const way of [-1, 1]) {
      const half = way < 0 ? halves.left : halves.right;
      const mesh = new Mesh(half.geometry(), solid);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.doors.push({ mesh, way, wide: way < 0 ? this.seam : w - this.seam, waits: half.waits });
    }

    // Once, from where the picture was taken: how far away the first thing is that you see.
    const [across, down] = [2048, Math.min(2048, Math.round((2048 * STILL.height) / STILL.width))];
    this.target = new WebGLRenderTarget(across, down, { depthTexture: new DepthTexture(across, down, UnsignedIntType), generateMipmaps: false });
    const measure = new ShaderMaterial({ uniforms: { stillEye, stillLay }, vertexShader: MEASURE_VERTEX, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: DoubleSide });
    const all = new Scene();
    const once = halves.gone.geometry();
    for (const g of [...this.doors.map((d) => d.mesh.geometry), once]) all.add(Object.assign(new Mesh(g, measure), { frustumCulled: false }));
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(all, new Camera());
    renderer.setRenderTarget(null);
    once.dispose();
    measure.dispose();
    this.own.measured.value = this.target.depthTexture;
    this.own.dots.value.set(1 / across, 1 / down);

    this.group.matrixAutoUpdate = false;
    this.flood = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: { colour: seen.colour, screen: seen.screen, time: seen.time, middle: { value: new Vector2() }, spread: { value: new Vector2() }, much: { value: 0 }, rays: { value: 1 } },
      vertexShader: FLOOD_VERTEX, fragmentShader: FLOOD_FRAGMENT, depthTest: false, depthWrite: false, transparent: true, blending: AdditiveBlending,
    }));
    this.flood.frustumCulled = false;
    this.flood.renderOrder = 6;
  }

  /** What lay on a book falls when that has gone. */
  leaves(when: Map<string, number>) {
    for (const { mesh, waits } of this.doors) {
      const fall = mesh.geometry.getAttribute('fall') as BufferAttribute;
      for (const { from, to, on } of waits) {
        const at = Math.max(...on.map((id) => when.get(id) ?? 0)) + 0.02;
        for (let n = from; n < to; n++) fall.setY(n, at);
      }
      fall.needsUpdate = true;
    }
  }

  /** `t`: seconds since it began; `leak`: how much light comes through between the halves; `open`: how far they are, in radians; `gone`: how much of the old room has faded; `known`: whether what stood behind a book can show. */
  set(t: number, leak: number, open: number, gone: number, known: number) {
    this.own.time.value = t;
    this.own.leak.value = leak;
    this.own.open_.value = Math.min(1, open / 1.2);
    this.own.gone.value = gone;
    this.own.known.value = known;
    this.group.visible = gone < 1;
    const { deep } = this;
    this.own.beyond.value.set(this.seam, 1.5, -deep - 1.9).applyMatrix4(this.group.matrixWorld);
    for (const { mesh, way, wide } of this.doors) {
      // It hangs at the back of its outer side, as thick as it is, and its free edge goes into the other room. While
      // its front corner swings round it gives way a little, or the two would go through each other.
      const hinge = way < 0 ? 0 : this.seam + wide;
      const gives = Math.max(0, wide * Math.cos(open) + deep * Math.sin(open) - wide);
      mesh.matrix.makeTranslation(hinge + way * gives, 0, -deep).multiply(new Matrix4().makeRotationY(-way * open)).multiply(new Matrix4().makeTranslation(-hinge, 0, deep));
      mesh.updateMatrixWorld(true);
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      (o.material as ShaderMaterial).dispose();
    });
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.flood.geometry.dispose();
    this.flood.material.dispose();
  }
}
