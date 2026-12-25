/**
 * What the ornaments are made of: the light on them, and the small effects they share.
 *
 * An ornament stands with its foot at the origin, in the middle, and looks towards +z. Metres.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  SrcAlphaFactor,
  Vector2,
  Vector3,
  ZeroFactor,
  type PerspectiveCamera,
  type Ray,
  type Texture,
} from 'three';
import { colour3, LIGHT, nothing, type Moods } from '../light';
import { picture } from '../picture';
import { PROBES } from '../probes';
import type { Id, Slip } from '../../data/types';
import type { Table, Wish } from './chess/levels';
import type { Sounds } from './sound';

/** What a maker needs to know about the thing it makes. */
export interface Spec {
  /** Which ornament: 'owl', 'clock', 'chess'. */
  kind: string;
  /** What the library calls it; empty for what belongs to the room. */
  label: string;
  /** As measured from the front: width and height. */
  size: [width: number, height: number];
  /** How deep it can be where it stands. */
  deepest: number;
  /** How much room there is above it, up to the next shelf. */
  over?: number;
  colour?: string;
  /** For one of the librarians: what they wrote about books near them, whether they look to the left, and which of them it is. */
  notes?: Slip[];
  left?: boolean;
  turn?: number;
  /** Address of its photo, cut out of the photo of the shelf. */
  photo?: string;
}

export interface Ornament {
  group: Group;
  /** What it really measures: for the finger, and for the place it needs on the shelf. */
  size: [width: number, height: number, depth: number];
  /** Somebody taps it. Again while it plays: up to the ornament. */
  play: () => void;
  /** Somebody turned to something else: finish soon and go back to how you stood. */
  stop?: () => void;
  /** Moves on by `dt` seconds; true as long as something moves. Called for every picture that is drawn. */
  step: (dt: number, seen: Seen) => boolean;
  /** From where it is best seen while it plays; otherwise straight from the front. */
  view?: Angle;
  /** We stay with it, also while nothing moves: somebody has a game going. */
  readonly holds?: boolean;
  /** A finger on it while it holds us, in the metres of the room; false: that was beside it. */
  tap?: (ray: Ray) => boolean;
  /** A button beside it was pressed. */
  ask?: (wish: Wish) => void;
  /** Where whoever spoke last has their mouth, in the room. */
  mouth?: () => Vector3 | undefined;
}

/** What one of the librarians says, in a bubble beside their figure. */
export interface Speech {
  who: string;
  text: string;
  /** The slip of paper on which they wrote this about a book. */
  slip?: Id;
}

export type Maker = (spec: Spec, kit: Kit) => Ornament | Promise<Ornament>;

/** What the ornament can know about whoever looks at it. */
export interface Seen {
  camera: PerspectiveCamera;
  /** 0 by day, 1 in the evening. */
  evening: number;
}

/** A point to look at, from how far and from which side (radians). In the room's metres. */
export interface Angle {
  x: number;
  y: number;
  z: number;
  d: number;
  yaw: number;
  pitch: number;
  /** Points that have to be in the picture, clear of the panels: where they aren't, you stand further off. */
  shows?: [x: number, y: number, z: number][];
}

/** The light it stands in. */
export interface Where {
  mood: Moods;
  unit: { width: number; height: number };
  /** The way to where most of the light at this point comes from: the window, a lamp. */
  towards: (at: Vector3) => Vector3;
  /** On its own page: no shelf round it. */
  alone: boolean;
  /** It stands in the room before the bookcase, and fades when we come close to the shelves. */
  front?: boolean;
}

/** The books, when there are any near. */
export interface Company {
  /** A bump that runs along the shelves from this point. */
  hop: (x: number, y: number, strength?: number) => void;
  /** Books on the shelf at this point rock to and fro: 0 stops them. `beat` runs up by 1 for every swing. */
  sway: (x: number, y: number, strength: number, beat: number) => void;
  /** Lets the time of day run to this hour; without one it goes back to what it was. */
  light: (hour?: number) => void;
}

export type Shade = string | readonly [r: number, g: number, b: number];

export interface Stuff {
  /** '#rrggbb', or linear light. */
  colour?: Shade;
  map?: Texture;
  /** 0 is a mirror, 1 is chalk. */
  rough?: number;
  /** How much a lamp glints in it, 1 if it isn't said: little on something large and flat, where a glint would cover all of it. */
  glint?: number;
  metal?: number;
  /** Light of its own: eyes, fireflies. */
  glow?: Shade;
  /** The geometry has a `color` of four numbers: a tint, and how open the spot is (see `shaded`). */
  tinted?: boolean;
  /** Relief from a grey picture; `height` in metres from black to white. */
  relief?: { map: Texture; height: number };
  both?: boolean;
  /** Cut out of paper along the edge of `map`: the edge is drawn soft, one pixel wide, however near or far it is. */
  cut?: boolean;
  /** Below 1 it is see-through. Change `material.uniforms.solid.value` to fade. */
  solid?: number;
}

const VERTEX = /* glsl */ `
#ifdef TINTED
attribute vec4 color;
#endif
varying vec2 vUv;
varying vec3 vWorld, vNormal, vTint;
varying vec3 vLit, vWay;
varying float vOpen;
${PROBES}
uniform sampler2D front;
uniform vec2 unitSize;
uniform float alone;
void main() {
  vUv = uv;
  vTint = vec3(1.0);
  vOpen = 1.0;
  #ifdef TINTED
  vTint = color.rgb;
  vOpen = color.a;
  #endif
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vTint *= instanceColor.rgb;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = transpose(inverse(mat3(m))) * normal; // also right when it is squashed
  // How much light there is here: out in the room, or on the shelf, where the picture of its front knows it finer.
  vec3 n = normalize(vNormal);
  vLit = lightFrom(w.xyz + n * 0.02, n, vWay);
  float away = max(alone, max(smoothstep(-0.01, 0.25, w.z), smoothstep(-0.004, 0.03, w.y - unitSize.y)));
  if (away < 1.0) {
    vec3 guessed;
    vec3 against = againstFront(vLit, w.xyz, guessed);
    vec3 shelf = (textureLod(front, clamp(w.xy / unitSize, 0.004, 0.996), 0.0).rgb + guessed) * against;
    vLit = mix(shelf * exp(min(w.z + 0.03, 0.0) * 3.0), vLit, away);
  }
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */ `
${LIGHT}
uniform vec3 colour, glow;
uniform float rough, glint, metal, solid, alone, back;
#ifdef STEPS_ASIDE
uniform float aside;
#endif
#ifdef HAS_MAP
uniform sampler2D map;
#endif
#ifdef RELIEF
uniform sampler2D relief;
uniform float high;
#endif
uniform vec2 unitSize;
varying vec2 vUv;
varying vec3 vWorld, vNormal, vTint, vLit, vWay;
varying float vOpen;

#ifdef RELIEF
vec3 dented(vec3 n) {
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
  float h = texture2D(relief, vUv).r;
  float hx = texture2D(relief, vUv + dFdx(vUv)).r - h;
  float hy = texture2D(relief, vUv + dFdy(vUv)).r - h;
  vec3 a = cross(dy, n), b = cross(n, dx);
  float det = dot(dx, a);
  return normalize(abs(det) * n - sign(det) * (hx * a + hy * b) * high);
}
#endif

void main() {
  vec3 base = colour * vTint;
  #ifdef HAS_MAP
  #ifdef CUT_OUT
  vec4 drawn = texture2D(map, vUv, 0.4); // a fine print, seen small: a little softer than the sharpest that fits
  float edge = clamp((drawn.a - 0.5) / max(fwidth(drawn.a), 0.004) + 0.5, 0.0, 1.0);
  if (edge < 0.01) discard;
  #else
  vec4 drawn = texture2D(map, vUv);
  if (drawn.a < 0.5) discard;
  #endif
  base *= drawn.rgb;
  #endif
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  #ifdef RELIEF
  n = dented(n);
  #endif
  vec3 v = normalize(cameraPosition - vWorld);

  vec3 light = seenLight(vLit) * shadeAt(vWorld);
  // The light knows the shape; what is finer than the shape (a dent, a fold) turns towards it or away.
  float side = min(length(vWay), 1.0);
  vec3 l = normalize(vWay + vec3(0.0, 0.05, 0.1));
  float turned = dot(n, l);
  float direct = max(turned * 0.8 + 0.2, 0.0);
  float hidden = mix(0.25, 1.0, vOpen);
  float sunny = dot(n, sunWay);
  vec3 sunlit = sunny > 0.0 ? sunAt(vWorld, n) : vec3(0.0);
  vec3 seen = base * (light * (1.0 + 0.8 * side * (turned - dot(normalize(vNormal), l))) * hidden + sunlit * sunny) * (1.0 - metal);

  // What it mirrors.
  float gloss = 1.0 - rough;
  float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0) * gloss;
  float bright = smoothstep(0.0, 0.22, dot(light, vec3(0.333))) * hidden;
  float away = max(alone, smoothstep(-0.01, 0.25, vWorld.z));
  vec3 room = mirror(vWorld, reflect(-v, n), 0.6 + rough * 4.4) * mix(mix(0.25, 1.0, max(n.z, 0.0)), 1.0, away) * bright;
  float spot = pow(max(dot(normalize(l + v), n), 0.0), mix(420.0, 7.0, sqrt(rough))) * mix(1.5, 0.06, sqrt(rough)) * smoothstep(0.0, 0.25, turned) * side * glint;
  seen += mix(min(room, 3.0) * f * gloss, room * base * 1.5, metal); // in polish no window blazes: you stand before it yourself
  seen += base * light * metal * (0.35 + 0.5 * direct) * hidden;
  seen += light * spot * mix(vec3(1.0), base * 3.0, metal) * hidden;
  seen += sunlit * pow(max(dot(normalize(sunWay + v), n), 0.0), mix(420.0, 7.0, sqrt(rough))) * mix(1.5, 0.06, sqrt(rough)) * mix(vec3(1.0), base * 3.0, metal);
  seen += glow * vTint;
  // Looking for something else: it steps back, as the books do, however brightly it is lit.
  seen = mix(seen, min(seen, 1.0) * 0.14 + min(dot(seen, vec3(0.3, 0.55, 0.15)), 1.0) * 0.12, max(back, 0.0));
  if (back < 0.0) seen -= back * underLamp(base, n, v) * hidden;
  gl_FragColor = vec4(seen, solid);
  #ifdef CUT_OUT
  gl_FragColor.a *= edge;
  #endif
  #ifdef STEPS_ASIDE
  float gone = aside * smoothstep(0.02, 0.06, vWorld.z); // what waits on the shelves stays there
  if (gone > 0.99) discard;
  gl_FragColor.a *= 1.0 - gone;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const linear = (shade: Shade): readonly number[] => {
  if (typeof shade !== 'string') return shade;
  const c = new Color(shade);
  return [c.r, c.g, c.b];
};

/** Lets a picture be drawn between two jobs, so that none has to wait for a whole ornament. */
export const pause = () => new Promise<void>((go) => setTimeout(go));

export class Kit {
  private readonly kept: { dispose: () => void }[] = [];
  private readonly stopper = new AbortController();
  /** 1: it steps back, because something else is being looked for. -1: it is what was found. */
  readonly back = { value: 0 };
  /** The soft shadows under it: they lie, and are seen from above only. */
  readonly shades: Mesh[] = [];
  /** What can be asked while a game is on; nothing takes the buttons away. */
  table: (table?: Table) => void = () => {};

  /** Somebody says something; nothing: they are silent again. */
  speak: (speech?: Speech) => void = () => {};
  /** Something changed without a finger: draw again. */
  wake: () => void = () => {};

  constructor(
    readonly where: Where,
    /** Quiet when somebody has switched the sounds off. */
    readonly sound: Sounds,
    /** The person prefers less movement: no flying about, only light and colour. */
    readonly calm: boolean,
    /** One short line under the picture; nothing takes it away. */
    readonly say: (text?: string) => void,
    readonly books?: Company,
  ) {}

  /** Anything made for this ornament that has to be cleaned up with it. */
  keep<T extends { dispose: () => void }>(thing: T): T {
    this.kept.push(thing);
    return thing;
  }

  surface(stuff: Stuff): ShaderMaterial {
    const { where } = this;
    const defines: Record<string, string> = {};
    if (stuff.map) defines.HAS_MAP = '';
    if (stuff.cut) defines.CUT_OUT = '';
    if (stuff.relief) defines.RELIEF = '';
    if (stuff.tinted) defines.TINTED = '';
    if (where.front) defines.STEPS_ASIDE = '';
    return this.keep(
      new ShaderMaterial({
        defines,
        uniforms: {
          ...where.mood,
          colour: { value: colour3(linear(stuff.colour ?? [1, 1, 1])) },
          glow: { value: colour3(linear(stuff.glow ?? [0, 0, 0])) },
          map: { value: stuff.map ?? nothing },
          relief: { value: stuff.relief?.map ?? nothing },
          high: { value: stuff.relief?.height ?? 0 },
          rough: { value: stuff.rough ?? 0.6 },
          glint: { value: stuff.glint ?? 1 },
          metal: { value: stuff.metal ?? 0 },
          solid: { value: stuff.solid ?? 1 },
          alone: { value: where.alone ? 1 : 0 },
          back: this.back,
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: stuff.both ? DoubleSide : FrontSide,
        transparent: stuff.solid !== undefined || stuff.cut || Boolean(where.front),
      }),
    );
  }

  /** A mesh whose geometry goes away with the ornament. */
  mesh(geometry: BufferGeometry, material: ShaderMaterial | MeshBasicMaterial): Mesh {
    return new Mesh(this.keep(geometry), material);
  }

  /** A picture to put on something. */
  async photo(address: string): Promise<Texture> {
    return this.keep(await picture(address, { colour: true, signal: this.stopper.signal }));
  }

  /** A texture drawn by hand; `colour: false` for relief. */
  drawn(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void, colour = true): CanvasTexture {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [width, height];
    draw(canvas.getContext('2d')!);
    const texture = this.keep(new CanvasTexture(canvas));
    if (colour) texture.colorSpace = 'srgb';
    texture.anisotropy = 8;
    return texture;
  }

  /** The soft shadow under something. Fade it with `.material.opacity` as the thing rises. */
  shadow(width: number, depth: number, strength = 0.55): Mesh<PlaneGeometry, MeshBasicMaterial> {
    const texture = this.drawn(64, 64, (pen) => {
      const fall = pen.createRadialGradient(32, 32, 4, 32, 32, 32);
      fall.addColorStop(0, 'rgba(0,0,0,1)');
      fall.addColorStop(0.55, 'rgba(0,0,0,0.55)');
      fall.addColorStop(1, 'rgba(0,0,0,0)');
      pen.fillStyle = fall;
      pen.fillRect(0, 0, 64, 64);
    });
    const plane = new Mesh(this.keep(new PlaneGeometry(width * 1.35, depth * 1.35)), this.keep(new MeshBasicMaterial({ map: texture, transparent: true, opacity: strength, depthWrite: false })));
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = 0.0008;
    plane.renderOrder = 1;
    this.shades.push(plane);
    return plane;
  }

  /** A haze of light. Fade it with `.material.opacity`. */
  halo(colour: string, size: number): Sprite {
    const texture = this.drawn(128, 128, (pen) => {
      const fall = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
      fall.addColorStop(0, 'rgba(255,255,255,0.9)');
      fall.addColorStop(0.2, 'rgba(255,255,255,0.36)');
      fall.addColorStop(0.5, 'rgba(255,255,255,0.09)');
      fall.addColorStop(1, 'rgba(255,255,255,0)');
      pen.fillStyle = fall;
      pen.fillRect(0, 0, 128, 128);
    });
    // Light only: on the page of an ornament, what lies behind the picture shows through.
    const light = { blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;
    const sprite = new Sprite(this.keep(new SpriteMaterial({ map: texture, color: new Color(colour), transparent: true, depthWrite: false, ...light })));
    sprite.scale.setScalar(size);
    sprite.renderOrder = 6;
    return sprite;
  }

  dispose() {
    this.stopper.abort();
    this.kept.splice(0).forEach((k) => k.dispose());
  }
}

// ------------------------------------------------------------------------ many small things

/** One of many: a petal, a butterfly, a spark. */
export interface Bit {
  at: Vector3;
  /** Metres per second. */
  go: Vector3;
  turn: Euler;
  /** Radians per second. */
  spin: Vector3;
  size: Vector3;
  age: number;
  life: number;
  /** For whoever flies it. */
  own: number[];
  n: number;
}

const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/** Many copies of one small thing, each flying its own way. */
export class Swarm {
  readonly mesh: InstancedMesh;
  readonly bits: Bit[] = [];
  private readonly free: number[];

  constructor(geometry: BufferGeometry, material: ShaderMaterial | MeshBasicMaterial, count: number, tinted = false) {
    this.mesh = new InstancedMesh(geometry, material, count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    if (tinted) this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
    this.free = Array.from({ length: count }, (_, n) => count - 1 - n);
    for (let n = 0; n < count; n++) this.mesh.setMatrixAt(n, HIDDEN);
  }

  /** Sends one off; nothing happens when all of them are flying already. */
  add(what: Partial<Omit<Bit, 'n' | 'age' | 'size'>> & { size?: number | Vector3; tint?: Color }): Bit | undefined {
    const n = this.free.pop();
    if (n === undefined) return undefined;
    const size = typeof what.size === 'number' ? new Vector3(what.size, what.size, what.size) : (what.size?.clone() ?? new Vector3(1, 1, 1));
    const bit: Bit = { at: what.at?.clone() ?? new Vector3(), go: what.go?.clone() ?? new Vector3(), turn: what.turn?.clone() ?? new Euler(), spin: what.spin?.clone() ?? new Vector3(), size, age: 0, life: what.life ?? Infinity, own: what.own ?? [], n };
    if (what.tint && this.mesh.instanceColor) {
      this.mesh.setColorAt(n, what.tint);
      this.mesh.instanceColor.needsUpdate = true;
    }
    this.bits.push(bit);
    return bit;
  }

  /** Moves them all; `fly` may steer each one, and ends it by returning false. True while any is there. */
  step(dt: number, fly?: (bit: Bit, dt: number) => boolean | void): boolean {
    const [m, q] = [new Matrix4(), new Quaternion()];
    for (const bit of [...this.bits]) {
      bit.age += dt;
      const on = bit.age < bit.life && fly?.(bit, dt) !== false;
      if (!on) {
        this.bits.splice(this.bits.indexOf(bit), 1);
        this.free.push(bit.n);
        this.mesh.setMatrixAt(bit.n, HIDDEN);
        continue;
      }
      bit.at.addScaledVector(bit.go, dt);
      bit.turn.x += bit.spin.x * dt;
      bit.turn.y += bit.spin.y * dt;
      bit.turn.z += bit.spin.z * dt;
      this.mesh.setMatrixAt(bit.n, m.compose(bit.at, q.setFromEuler(bit.turn), bit.size));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    return this.bits.length > 0;
  }
}

// --------------------------------------------------------------------------------- shapes

/** Turned on a lathe: [radius, height] from the foot up. Repeat a point for a sharp edge. */
export function lathe(profile: readonly (readonly [number, number])[], sides = 40): LatheGeometry {
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides);
}

/**
 * Gives every corner its tint and how open it lies (0 in a fold, 1 in the open), for `tinted` surfaces.
 * Several shapes with their own colours can then be one mesh.
 */
export function shaded(geometry: BufferGeometry, how: (at: Vector3, normal: Vector3) => readonly [tint: Shade, open: number]): BufferGeometry {
  const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
  const out = new Float32Array(position.count * 4);
  const [at, n] = [new Vector3(), new Vector3()];
  for (let i = 0; i < position.count; i++) {
    const [tint, open] = how(at.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i));
    out.set([...linear(tint), open], i * 4);
  }
  geometry.setAttribute('color', new BufferAttribute(out, 4));
  return geometry;
}

// --------------------------------------------------------------------------------- timing

export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before `a`, 1 after `b`, and gently between them. */
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Arrives, goes a little too far, and settles. */
export const spring = (t: number, bounce = 0.35) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(t * Math.PI * (1 + 3 * bounce)) * (1 - t));
/** A steady number from 0 to 1 for n. */
export const chance = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
