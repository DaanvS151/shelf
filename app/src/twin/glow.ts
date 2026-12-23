/**
 * The light on the shell of a room, put together on the phone.
 *
 * Light adds up, so every source has pictures of light of its own, baked in the empty room. When the
 * hour changes, or a lamp, a book or a chair, they are added here into one picture per part of the
 * room, and the soft shade of what stands there is worked into it. A wall then reads one picture
 * per pixel, however many sources there are, and nothing of this is done again while you walk about.
 */
import { BufferGeometry, CustomBlending, DataTexture, DoubleSide, Float32BufferAttribute, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, OneFactor, OrthographicCamera, RepeatWrapping, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget, ZeroFactor, type Texture, type WebGLRenderer } from 'three';
import { nothing } from './light';
import type { Occupied } from './occupied';
import type { Shares } from './probes';

/** A picture of light: the cube root of the light, what it has to be multiplied with, and how much stronger its colours are than they should be (publish.py). */
export interface Layer {
  texture: Texture;
  scale: [number, number, number];
  vivid: number;
}

const MOST = 7; // sources with a picture that can shine at the same time
const BLOCKS = 32;

const flat = new BufferGeometry();
flat.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const FLAT_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const MIX = /* glsl */ `
varying vec2 vUv;
uniform sampler2D layers[${MOST}];
uniform vec4 shares[${MOST}]; // how much of it, and which lamp it is (0: none)
uniform float vivid[${MOST}];
uniform sampler2D shade, more; // of two lamps each
uniform float shaded; // 0: not at all, 1: two lamps, 2: four
/** The shade on this spot. Between the pieces of the picture nothing was drawn: there the nearest edge goes on. */
vec4 shadeAt(sampler2D shade) {
  vec4 open = texture2D(shade, vUv);
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(shade, 0) - 1;
  if (texelFetch(shade, at, 0).r > 0.0) return open;
  open = vec4(0.0);
  float n = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec4 t = texelFetch(shade, clamp(at + ivec2(x, y), ivec2(0), last), 0);
    if (t.r > 0.0) { open += t; n += 1.0; }
  }
  return n > 0.0 ? open / n : vec4(1.0);
}
vec3 lightOf(vec3 t, vec3 share, float vivid) {
  t = max(mix(vec3(dot(t, vec3(0.299, 0.587, 0.114))), t, 1.0 / vivid), 0.0);
  return t * t * t * share;
}
void main() {
  vec4 open = shaded > 0.5 ? shadeAt(shade) : vec4(1.0);
  vec2 others = min(shaded > 1.5 ? shadeAt(more).gb : open.rr, open.r) * open.a;
  open.rgb = min(open.rgb, open.r) * open.a;
  vec3 sum = vec3(0.0);
  ${Array.from({ length: MOST }, (_, n) => `if (shares[${n}].r + shares[${n}].b > 0.0) sum += lightOf(texture2D(layers[${n}], vUv).rgb, shares[${n}].rgb, vivid[${n}]) * (shares[${n}].a < 0.5 ? open.r : shares[${n}].a < 1.5 ? open.g : shares[${n}].a < 2.5 ? open.b : shares[${n}].a < 3.5 ? others.x : others.y);`).join('\n  ')}
  gl_FragColor = vec4(sum, open.r);
}`;

/** The shell laid out flat, as its light map is. */
const LAID_VERTEX = /* glsl */ `
attribute vec2 glow;
varying vec3 vWorld, vNormal;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = vec4(glow * 2.0 - 1.0, 0.0, 1.0);
}`;

const SHADE = /* glsl */ `
varying vec3 vWorld, vNormal;
uniform mat4 blocks[${BLOCKS}]; // from the room to a box from -1 to 1
uniform vec4 halves[${BLOCKS}]; // and how much of the light it keeps
uniform int count;
uniform vec4 lamps[2]; // where, and how large

/** The share of the light on a surface that a box takes away: how much of its sky it covers. */
float covered(vec3 p, vec3 n, vec3 h) {
  float sum = 0.0;
  for (int k = 0; k < 3; k++) {
    int i = (k + 1) % 3, j = (k + 2) % 3;
    if (abs(p[k]) <= h[k]) continue;
    vec3 c[4];
    float above = 0.0;
    for (int m = 0; m < 4; m++) {
      vec3 q;
      q[k] = p[k] > 0.0 ? h[k] : -h[k];
      q[i] = m == 0 || m == 3 ? -h[i] : h[i];
      q[j] = m < 2 ? -h[j] : h[j];
      q -= p;
      above = max(above, dot(q, n));
      q -= n * min(dot(q, n), 0.0); // what lies under the surface covers nothing
      c[m] = normalize(q + n * 1e-4);
    }
    if (above < 1e-4) continue; // a rug doesn't shade its own top
    float side = 0.0;
    for (int m = 0; m < 4; m++) {
      vec3 a = c[m], b = c[(m + 1) % 4], across = cross(a, b);
      float far = length(across);
      if (far > 1e-5) side += dot(n, across) / far * atan(far, dot(a, b));
    }
    sum += abs(side);
  }
  return clamp(sum / 6.2831853, 0.0, 1.0);
}

/** How much of a lamp is seen past a box: less, the longer its light would have to go through it. */
float past(vec3 p, vec3 to, vec3 h, float large, bool rod) {
  vec3 m = 1.0 / to, a = -m * p, k = abs(m) * h;
  vec3 t0 = a - k, t1 = a + k;
  if (rod) { // a round bar along its y
    vec2 q = p.xz / h.xz, d = to.xz / h.xz;
    float dd = max(dot(d, d), 1e-6), b = dot(q, d) / dd, root = b * b - (dot(q, q) - 1.0) / dd;
    if (root <= 0.0) return 1.0;
    t0.xz = vec2(-b - sqrt(root));
    t1.xz = vec2(-b + sqrt(root));
  }
  float from = max(max(t0.x, t0.y), max(t0.z, 0.0)), until = min(min(t1.x, t1.y), min(t1.z, 1.0));
  float inside = (until - from) * length(to);
  return 1.0 - smoothstep(0.0, min(0.04, 2.0 * min(h.x, min(h.y, h.z))) + 4.0 * large * from / max(1.0 - from, 0.15), inside); // softer, the further what stands there is from its shadow
}

void main() {
  vec3 n = normalize(vNormal);
  float open = 1.0;
  vec2 lit = vec2(1.0);
  for (int b = 0; b < count; b++) {
    vec3 p = (blocks[b] * vec4(vWorld, 1.0)).xyz, h = halves[b].xyz;
    float solid = abs(halves[b].w);
    vec3 q = normalize(mat3(blocks[b]) * n);
    float reach = length(h);
    if (length(max(abs(p) - h, 0.0)) < reach * 3.0) open *= 1.0 - solid * covered(p + q * 0.002, q, halves[b].w < 0.0 ? h * vec3(0.8, 1.0, 0.8) : h); // the square in a round
    for (int l = 0; l < 2; l++) {
      if (lamps[l].w <= 0.0) continue;
      vec3 to = (blocks[b] * vec4(lamps[l].xyz, 1.0)).xyz - p;
      vec3 far = max(abs(p + to) - h, 0.0);
      if (dot(far, far) > 0.0025) lit[l] *= 1.0 - solid + solid * past(p + q * 0.004, to, h, lamps[l].w, halves[b].w < 0.0); // not the thing that holds the lamp
    }
  }
  // In the shadow of a lamp there is still what the walls give back of it.
  gl_FragColor = vec4(max(open, 0.01), 0.4 + 0.6 * lit, 1.0);
}`;

const SHELVES = /* glsl */ `
varying vec3 vWorld, vNormal;
uniform sampler2D taken;
uniform vec2 unitSize;
void main() {
  float open = 1.0;
  if (vWorld.z < 0.004) {
    // In the bookcase: what stands beside it, over it and before it. Looked up just clear of the wood itself.
    vec4 t = texture2D(taken, (vWorld.xy + normalize(vNormal).xy * 0.012) / unitSize);
    float deep = -vWorld.z, front = t.b * 0.5, back = t.a * 0.5;
    float behind = smoothstep(front - 0.015, front + 0.05, deep);
    // Behind the books only what comes over them arrives; before them they stand like a wall.
    open = mix(1.0 - 0.45 * t.r * smoothstep(0.05, 0.0, front - deep), 1.0 - 0.93 * smoothstep(0.0, 0.95, mix(t.g, t.r, 0.2)), behind);
  }
  gl_FragColor = vec4(max(open, 0.01));
}`;

/** A box of something that stands in the room. */
export interface Block {
  /** From the room to where the middle of the box is the origin. */
  to: Matrix4;
  half: Vector3;
  /** How much of the light it keeps: 1 for wood, less for cloth and leaves. */
  solid: number;
  /** Round, along its y. */
  rod?: boolean;
}

/** One part of the room, or a sheet of light that has no shape. */
export class Glow {
  readonly target: WebGLRenderTarget;
  readonly layers = new Map<string, Layer>();
  private readonly shade?: WebGLRenderTarget;
  /** For a third and a fourth lamp; only a room that has them gets it. */
  private more?: WebGLRenderTarget;
  private readonly laid = new Scene();
  private readonly paint: ShaderMaterial;
  /** What draws the shade of the things into its colours, and that of the books into its fourth channel: so each can change alone. */
  private readonly look?: ShaderMaterial;
  private readonly fill?: ShaderMaterial;

  constructor(width: number, height: number, shell?: BufferGeometry[], private readonly size = new Vector3(1, 1, 1)) {
    // Only the room all round, which is mirrored, is ever wanted less sharp.
    this.target = new WebGLRenderTarget(width, height, { type: HalfFloatType, generateMipmaps: !shell, minFilter: shell ? LinearFilter : LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false });
    if (!shell) this.target.texture.wrapS = RepeatWrapping; // the room all round
    this.paint = new ShaderMaterial({
      uniforms: { layers: { value: Array.from({ length: MOST }, () => nothing) }, shares: { value: Array.from({ length: MOST }, () => new Vector4()) }, vivid: { value: Array(MOST).fill(1) }, shade: { value: nothing }, more: { value: nothing }, shaded: { value: 0 } },
      vertexShader: FLAT_VERTEX,
      fragmentShader: MIX,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    if (!shell) return;
    this.shade = new WebGLRenderTarget(width, height, { depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
    this.paint.uniforms.shade.value = this.shade.texture;
    const laid = { vertexShader: LAID_VERTEX, blending: CustomBlending, depthTest: false, depthWrite: false, side: DoubleSide };
    this.fill = new ShaderMaterial({ ...laid, uniforms: { taken: { value: nothing }, unitSize: { value: new Vector2(1, 1) } }, fragmentShader: SHELVES, blendSrc: ZeroFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: ZeroFactor });
    this.look = new ShaderMaterial({
      ...laid,
      uniforms: {
        blocks: { value: Array.from({ length: BLOCKS }, () => new Matrix4()) },
        halves: { value: Array.from({ length: BLOCKS }, () => new Vector4()) },
        count: { value: 0 },
        lamps: { value: [new Vector4(), new Vector4()] },
      },
      fragmentShader: SHADE,
      blendSrc: OneFactor,
      blendDst: ZeroFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    });
    for (const geometry of shell) {
      const mesh = new Mesh(geometry, this.look);
      mesh.frustumCulled = false;
      mesh.scale.copy(this.size);
      this.laid.add(mesh);
    }
  }

  /** Works out the shade of what stands in the room; that of the books has to be filled in again after it. */
  darken(renderer: WebGLRenderer, blocks: Block[], lamps: Vector4[]) {
    const { shade, look } = this;
    if (!shade || !look) return;
    const { uniforms } = look;
    const used = blocks.slice(0, BLOCKS);
    used.forEach(({ to, half, solid, rod }, n) => {
      uniforms.blocks.value[n].copy(to);
      uniforms.halves.value[n].set(...half.toArray(), rod ? -solid : solid);
    });
    uniforms.count.value = used.length;
    if (lamps.length > 2 && !this.more) this.paint.uniforms.more.value = (this.more = shade.clone()).texture;
    this.laid.overrideMaterial = null;
    renderer.setClearColor(0, 1);
    [shade, this.more].forEach((target, pair) => {
      if (!target) return;
      uniforms.lamps.value.forEach((l: Vector4, n: number) => l.copy(lamps[pair * 2 + n] ?? none));
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(this.laid, eye);
    });
    this.paint.uniforms.shaded.value = this.more ? 2 : 1;
  }

  /** The shade of the books, which costs next to nothing: they may fly. */
  shelve(renderer: WebGLRenderer, taken: Texture, unit: { width: number; height: number }) {
    const { shade, fill } = this;
    if (!shade || !fill) return;
    fill.uniforms.taken.value = taken;
    fill.uniforms.unitSize.value.set(unit.width, unit.height);
    renderer.setRenderTarget(shade);
    this.laid.overrideMaterial = fill;
    renderer.render(this.laid, eye);
  }

  /** Adds up the sources that shine; `lamps` are those with a shade of their own. */
  mix(renderer: WebGLRenderer, shares: Shares, lamps: string[]) {
    const { layers, shares: much, vivid } = this.paint.uniforms;
    let n = 0;
    for (const [name, { texture, scale, vivid: colours }] of this.layers) {
      const share = shares.get(name);
      if (!share?.some((s) => s > 0) || n === MOST) continue;
      layers.value[n] = texture;
      vivid.value[n] = colours;
      much.value[n++].set(share[0] * scale[0], share[1] * scale[1], share[2] * scale[2], lamps.indexOf(name) + 1);
    }
    for (; n < MOST; n++) {
      layers.value[n] = nothing;
      much.value[n].set(0, 0, 0, 0);
    }
    sheet.material = this.paint;
    renderer.setRenderTarget(this.target);
    renderer.render(page, eye);
  }

  /** The sum is all that is looked at: the graphics chip lets go of the parts, and gets them again when the light changes. */
  rest() {
    for (const { texture } of this.layers.values()) texture.dispose();
  }

  dispose() {
    this.rest();
    for (const thing of [this.target, this.shade, this.more, this.paint, this.look, this.fill]) thing?.dispose();
  }
}

const eye = new OrthographicCamera();
const none = new Vector4();
const sheet = new Mesh<BufferGeometry, ShaderMaterial>(flat);
sheet.frustumCulled = false;
const page = new Scene().add(sheet);

export function takenOf({ width, height, data }: Occupied): DataTexture {
  const texture = new DataTexture(data, width, height);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
