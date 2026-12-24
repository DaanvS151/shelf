/**
 * The sun in the room: what stands in its way, and the air it lights up.
 *
 * What stands in its way is drawn once from where the sun is, looking in through the window, and
 * again only when the sun or something in the room has moved.
 */
import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, type Camera, DepthTexture, DoubleSide, Group, LessEqualCompare, LinearFilter, Mesh, NearestFilter, type Object3D, OrthographicCamera, Points, type Scene, ShaderMaterial, type Texture, UnsignedIntType, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { Bounds } from './room';
import { nothing, SUN, type Moods } from './light';

const SIDE = 1024; // the window fills it, so a pixel is a millimetre and a half
const DEEP = 9; // metres from the window that sunlight can reach

/** Only its shape counts. Before the window there is nothing: its frame and bars are worked out in the shader. */
const CASTER_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const CASTER_FRAGMENT = /* glsl */ `
uniform vec3 windowAt, windowAcross, windowUp;
varying vec3 vWorld;
void main() {
  if (dot(vWorld - windowAt, cross(windowAcross, windowUp)) < 0.012) discard;
  gl_FragColor = vec4(1.0);
}`;

/** Light itself, painted shadows and glass. Furniture that can step aside is see-through only then. */
function castsNone(o: Object3D): boolean {
  const { material } = o as Mesh<BufferGeometry, ShaderMaterial>;
  return Boolean(material?.transparent && !material.defines?.STEPS_ASIDE);
}

export class Shadows {
  private readonly target = new WebGLRenderTarget(SIDE, SIDE, { minFilter: NearestFilter, magFilter: NearestFilter });
  private readonly eye = new OrthographicCamera();
  private readonly plain: ShaderMaterial;
  private readonly was = new Vector3();

  constructor(private readonly renderer: WebGLRenderer, private readonly scene: Scene, private readonly mood: Moods) {
    const depth = new DepthTexture(SIDE, SIDE, UnsignedIntType);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter; // the chip mixes four neighbours for the price of one
    this.target.depthTexture = depth;
    this.plain = new ShaderMaterial({ uniforms: mood, vertexShader: CASTER_VERTEX, fragmentShader: CASTER_FRAGMENT, side: DoubleSide });
  }

  /** `moved`: something in the room did. `books` are drawn in their own way. */
  draw(books: Mesh, caster: ShaderMaterial, moved: boolean) {
    const { mood, eye, renderer, scene, plain } = this;
    if (mood.sun.value.x + mood.sun.value.z < 0.001) return;
    const way = mood.sunWay.value;
    if (!moved && this.was.distanceToSquared(way) < 1e-7) return;
    this.was.copy(way);
    const corner = mood.windowAt.value;
    const across = mood.windowAcross.value.clone().multiplyScalar(mood.windowSize.value.x);
    const up = mood.windowUp.value.clone().multiplyScalar(mood.windowSize.value.y);
    // It looks along the light, and just the window fits in what it sees.
    eye.position.copy(corner).addScaledVector(across, 0.5).addScaledVector(up, 0.5).addScaledVector(way, 2);
    eye.up.set(0, 1, 0);
    eye.lookAt(eye.position.clone().sub(way));
    eye.updateMatrixWorld();
    const seen = [0, 1, 2, 3].map((n) => corner.clone().addScaledVector(across, n & 1).addScaledVector(up, n >> 1).applyMatrix4(eye.matrixWorldInverse));
    const [xs, ys] = [seen.map((p) => p.x), seen.map((p) => p.y)];
    Object.assign(eye, { left: Math.min(...xs) - 0.03, right: Math.max(...xs) + 0.03, bottom: Math.min(...ys) - 0.03, top: Math.max(...ys) + 0.03, near: 0.5, far: 2 + DEEP });
    eye.updateProjectionMatrix();
    mood.toSun.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    const before = [books.material, renderer.autoClear] as const;
    mood.sunMap.value = null; // it can't be read while it is being drawn
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.autoClear = false;
    books.visible = false;
    const hidden: Object3D[] = [];
    scene.traverseVisible((o) => void (castsNone(o) && hidden.push(o)));
    for (const o of hidden) o.visible = false;
    scene.overrideMaterial = plain;
    renderer.render(scene, eye);
    scene.overrideMaterial = null;
    for (const o of [books, ...hidden]) o.visible = true;
    books.material = caster;
    renderer.render(books, eye);
    [books.material, renderer.autoClear] = before;
    renderer.setRenderTarget(null);
    mood.sunMap.value = this.target.depthTexture;
  }

  dispose() {
    this.mood.sunMap.value = null;
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.plain.dispose();
  }
}

/** A corner of the beam: x and y on the window, z the way the light has gone. */
const BEAM = /* glsl */ `
uniform vec3 sunWay, windowAt, windowAcross, windowUp;
uniform vec2 windowSize;
vec3 inBeam(vec3 p) { return windowAt + windowAcross * p.x * windowSize.x + windowUp * p.y * windowSize.y - sunWay * p.z; }
`;

const SHAFT_VERTEX = /* glsl */ `
${BEAM}
varying vec3 vWorld;
void main() {
  vec3 p = position + 0.5;
  vWorld = inBeam(vec3(p.xy, p.z * ${DEEP}.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;
const SHAFT_FRAGMENT = /* glsl */ `
uniform vec3 low, high;
uniform float strength;
varying vec3 vWorld;
${SUN}
const float AIR = 0.0025;
void main() {
  // Where the line of sight goes into the beam and where it comes out, inside the room.
  vec3 inwards = cross(windowAcross, windowUp);
  vec3 d = normalize(vWorld - cameraPosition);
  float slope = dot(sunWay, inwards);
  // the beam made straight: along the window, up it, and the way from it
  vec3 o = cameraPosition - windowAt;
  float o3 = dot(o, inwards), d3 = dot(d, inwards);
  vec3 a = vec3(dot(o - sunWay * (o3 / slope), windowAcross), dot(o - sunWay * (o3 / slope), windowUp), o3);
  vec3 b = vec3(dot(d - sunWay * (d3 / slope), windowAcross), dot(d - sunWay * (d3 / slope), windowUp), d3);
  vec3 t0 = (vec3(0.0) - a) / b, t1 = (vec3(windowSize, 9.0) - a) / b;
  vec3 r0 = (low - cameraPosition) / d, r1 = (high - cameraPosition) / d;
  vec3 near_ = max(min(t0, t1), min(r0, r1)), far_ = min(max(t0, t1), max(r0, r1));
  float from = max(max(near_.x, near_.y), max(near_.z, 0.0)), to = min(far_.x, min(far_.y, far_.z));
  if (to <= from) discard;
  // The light in the air between the two, thinner the further it is from the window. At its sides the
  // line of sight only touches the beam, so it has no hard edge.
  float mid = a.z + b.z * mix(from, to, 0.5);
  float ahead = dot(d, sunWay);
  float haze = (1.0 - exp(-(to - from) * 0.9)) * exp(-mid * 0.35) * (0.7 + 0.6 * ahead * ahead);
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  gl_FragColor = vec4(sun * haze * strength * AIR, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += noise / 255.0; // less than one step of the screen: no bands
}`;

const DUST_VERTEX = /* glsl */ `
${BEAM}
uniform float time, tall, strength;
uniform vec3 low, high;
attribute float seed;
varying vec3 vWorld;
varying float vBright;
void main() {
  // Each drifts its own way and comes back in at the other side.
  float a = fract(seed * 91.7), b = fract(seed * 47.3);
  vec3 p = fract(position + time * vec3(0.006 * (a - 0.5), -0.004 - 0.006 * b, 0.003 * (b - 0.5)));
  p.xy += 0.02 * sin(time * vec2(0.31, 0.23) * (0.6 + a) + seed * 40.0);
  vWorld = inBeam(vec3(p.xy, 0.25 + p.z * 3.2));
  vec4 v = viewMatrix * vec4(vWorld, 1.0);
  gl_Position = projectionMatrix * v;
  // It turns, and catches the light now and then.
  vBright = strength * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(time * (0.5 + 1.3 * b) + seed * 80.0), 3.0)) * step(0.0, min(min(vWorld.x - low.x, high.x - vWorld.x), min(vWorld.y - low.y, vWorld.z - low.z))) * smoothstep(0.25, 0.7, -v.z);
  float size = tall * (0.0011 + 0.0016 * a * a) / -v.z;
  gl_PointSize = max(size, 1.5);
  vBright *= min(1.0, size * size / 2.25); // smaller than a pixel: that much fainter
}`;
const DUST_FRAGMENT = /* glsl */ `
uniform highp sampler2D depth;
uniform float hides; // 1: what stands before it is only known from that picture
varying vec3 vWorld;
varying float vBright;
${SUN}
void main() {
  if (hides > 0.5 && gl_FragCoord.z > texelFetch(depth, ivec2(gl_FragCoord.xy), 0).r) discard;
  vec2 at = gl_PointCoord - 0.5;
  float way;
  float seen = smoothstep(0.5, 0.05, length(at)) * throughWindow(vWorld, way) * vBright;
  gl_FragColor = vec4(sun * seen, 1.0);
  #include <colorspace_fragment>
}`;

const COMES = 0.8; // seconds

/** The air in the sunlight: a faint shaft, and a little dust in it. */
export class Air {
  readonly group = new Group();
  /** This phone can't keep up with it: it clears, and then costs nothing. */
  tires = false;
  private there = 0; // 0 to 1
  private late = 0; // how much older the dust is than on the screen
  private readonly dust: Points;
  private readonly own: { strength: { value: number }; time: { value: number }; tall: { value: number }; depth: { value: Texture }; hides: { value: number }; low: { value: Vector3 }; high: { value: Vector3 } };
  private readonly parts: { dispose: () => void }[];

  constructor(private readonly mood: Moods, bounds: Bounds, count = 90) {
    this.own = { strength: { value: 0 }, time: { value: 0 }, tall: { value: 1 }, depth: { value: nothing }, hides: { value: 0 }, low: { value: new Vector3(bounds.left, 0, 0) }, high: { value: new Vector3(bounds.right, bounds.ceiling, bounds.back) } };
    const look = { transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false };
    const uniforms = { ...mood, ...this.own };
    const shaft = new Mesh(new BoxGeometry(), new ShaderMaterial({ uniforms, vertexShader: SHAFT_VERTEX, fragmentShader: SHAFT_FRAGMENT, side: BackSide, depthTest: false, ...look }));
    const grains = new BufferGeometry();
    const random = (n: number) => ((Math.sin(n * 127.1) * 43758.5453) % 1 + 1) % 1;
    grains.setAttribute('position', new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, n) => random(n + 1)), 3));
    grains.setAttribute('seed', new BufferAttribute(Float32Array.from({ length: count }, (_, n) => random(n + 0.5)), 1));
    const dust = (this.dust = new Points(grains, new ShaderMaterial({ uniforms, vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT, ...look })));
    shaft.frustumCulled = dust.frustumCulled = false; // they stand where the shader puts them
    shaft.renderOrder = dust.renderOrder = 4;
    this.group.add(shaft, dust);
    this.parts = [shaft.geometry, shaft.material, grains, dust.material as ShaderMaterial];
  }

  /** Whether there is any sunlight to see it in. */
  get lit() {
    return this.mood.sun.value.x + this.mood.sun.value.z > 0.001;
  }

  /** `speed` of the dust and `strength`: 0 to 1. Tells whether it is still coming or going. */
  step(dt: number, speed: number, strength: number): boolean {
    const seen = strength > 0.01 && this.lit;
    this.there = Math.min(1, Math.max(0, this.there + (this.tires ? -dt : dt) / COMES));
    this.late = Math.min(this.late + dt * speed, 0.06); // when nothing was drawn for a while it goes on from where it was
    this.own.strength.value = strength * this.there * (1 - 0.8 * this.mood.dusk.value); // it never outshines what was found
    this.group.visible = seen && this.there > 0;
    return seen && this.there !== Number(!this.tires);
  }

  /** Before it is drawn. `tall`: pixels per metre at one metre from the camera. */
  stir(dust: boolean, tall: number) {
    this.dust.visible = dust;
    if (!dust) return;
    this.own.tall.value = tall;
    this.own.time.value += this.late;
    this.late = 0;
  }

  /** The dust alone, over a picture that is on the screen. */
  drawOver(renderer: WebGLRenderer, camera: Camera, tall: number, depth: Texture | null) {
    if (!this.group.visible) return;
    this.stir(true, tall);
    this.own.depth.value = depth ?? nothing;
    this.own.hides.value = depth ? 1 : 0;
    (this.dust.material as ShaderMaterial).depthTest = false;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.render(this.dust, camera);
    renderer.autoClear = autoClear;
    (this.dust.material as ShaderMaterial).depthTest = true;
    this.own.depth.value = nothing; // it can't be read while it is being drawn
    this.own.hides.value = 0;
  }

  dispose() {
    this.parts.forEach((p) => p.dispose());
  }
}
