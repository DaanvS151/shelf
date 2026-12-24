/** All books of a bookcase in one draw call, each with its own place, size and picture. */
import {
  Box3,
  BufferAttribute,
  CanvasTexture,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Quaternion,
  Ray,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  Vector4,
  type Texture,
} from 'three';
import { inkOn } from '../components/Cover';
import type { Id } from '../data/types';
import { chance, type Pose, type Solid, type Space } from './arrange';
import { looksOf, meanOf, type Looks } from './exposure';
import { GOLD, LIGHT, nothing } from './light';
import type { Taken } from './occupied';
import { PROBES } from './probes';
import { CASTER_FRAGMENT } from './sun';
import type { RoomModel } from './room';

export interface Atlas {
  image: string;
  width: number;
  height: number;
  at: Record<Id, [x: number, y: number, w: number, h: number]>;
}

/** Where a picture is on its sheet: its corner and its size, as parts of the whole. */
export type Place = [x: number, y: number, wide: number, high: number];

/**
 * One book, one unit in every direction: the spine is at z = 0 and slightly round, the pages
 * run back to z = -1. `face`: 0 spine, 1 front cover, 2 back cover, 3 head, 4 tail, 5 fore edge.
 */
export function bookShape(geometry = new InstancedBufferGeometry()): InstancedBufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const face: number[] = [];
  const index: number[] = [];
  const corner = (p: number[], n: number[], f: number) => {
    position.push(...p);
    normal.push(...n);
    face.push(f);
    return face.length - 1;
  };
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const x = i / steps - 0.5;
    corner([x, -0.5, 0], [0, 0, 1], 0);
    corner([x, 0.5, 0], [0, 0, 1], 0);
    if (i) index.push(2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i - 1);
  }
  const quad = (corners: number[][], n: number[], f: number) => {
    const [a, b, c, d] = corners.map((p) => corner(p, n, f));
    index.push(a, b, c, a, c, d);
  };
  const h = 0.5;
  quad([[h, -h, 0], [h, -h, -1], [h, h, -1], [h, h, 0]], [1, 0, 0], 1);
  quad([[-h, -h, -1], [-h, -h, 0], [-h, h, 0], [-h, h, -1]], [-1, 0, 0], 2);
  quad([[-h, h, 0], [h, h, 0], [h, h, -1], [-h, h, -1]], [0, 1, 0], 3);
  quad([[-h, -h, -1], [h, -h, -1], [h, -h, 0], [-h, -h, 0]], [0, -1, 0], 4);
  quad([[h, -h, -1], [-h, -h, -1], [-h, h, -1], [h, h, -1]], [0, 0, -1], 5);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('face', new BufferAttribute(new Float32Array(face), 1));
  geometry.setIndex(index);
  return geometry;
}

const VERTEX = /* glsl */ `
attribute float face;
attribute vec4 place;  // x, y, z, roll
attribute vec4 dims;   // thickness, height, depth, yaw
attribute vec4 spot;   // where its picture is on the sheet
attribute vec4 cloth;  // colour of the cover; kind of picture
attribute vec4 near0, near1; // where its picture is on both halves of the sheet for close by (see close.ts), if it is
attribute vec3 tint0, tint1; // what makes that as light as the one on the large sheet
attribute float skin;  // what it is bound in
attribute vec3 mark;   // -1 steps back .. 0 .. 1 found; a steady random number; how much light its photo lacked
uniform vec4 hop;      // a bump runs along the shelves: from where, for how long already, how high
uniform vec4 rock;     // one shelf dances: its left, right and floor, and how far they lean
uniform float beat;
varying vec3 vWorld, vNormal, vLocal;
varying vec2 vPicture;
varying vec4 vClose, vTint0, vTint1; // the last of each tint: whether there is one
varying vec3 vMark;
varying vec4 vCloth;
varying float vFace, vSkin;
varying vec3 vSize;
varying vec3 vLit, vAgainst, vGuess;
${PROBES}

vec2 turned(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

void main() {
  vec3 p = position * dims.xyz;
  vec3 n = normal;
  if (face < 0.5) { // a gentle curve
    float off = position.x * 2.0;
    p.z -= off * off * min(dims.x * 0.13, 0.005);
    n = normalize(vec3(position.x * 0.85, 0.0, 1.0));
  }
  vec2 q = turned(vec2(p.z, p.x), dims.w); // round its own height
  p.zx = q;
  n.zx = turned(vec2(n.z, n.x), dims.w);
  p.xy = turned(p.xy, place.w);
  n.xy = turned(n.xy, place.w);
  float away = distance(place.xy, hop.xy);
  float late = hop.z - away * 0.3;
  if (hop.w > 0.0 && late > 0.0 && late < 0.36) {
    float up = sin(late / 0.36 * 3.14159) * hop.w * exp(-away * 0.8) * (0.65 + 0.7 * fract(mark.y * 13.0));
    p.xy = turned(p.xy, up * 3.0 * (fract(mark.y * 29.0) - 0.5));
    p.y += up;
  }
  if (rock.w > 0.0 && abs(place.w) < 0.6 && place.x > rock.x && place.x < rock.y && abs(place.y - dims.y * 0.5 - rock.z) < 0.03) {
    float lean = rock.w * sin(beat * 3.14159 - place.x * 1.4);
    vec2 foot = vec2(0.0, dims.y * 0.5);
    p.xy = turned(p.xy + foot, lean) - foot;
    p.y += abs(cos(beat * 3.14159 - place.x * 1.4)) * rock.w * 0.05;
  }
  vec4 w = modelMatrix * vec4(p + place.xyz, 1.0);
  vWorld = w.xyz;
  vNormal = n;
  vLit = lightOn(probes, w.xyz + n * 0.02, n);
  vAgainst = againstFront(vLit, w.xyz, vGuess);
  vLocal = position + vec3(0.5, 0.5, 1.0);
  vSize = dims.xyz;
  vFace = face;
  vCloth = cloth;
  vMark = mark;
  // the picture: a spine standing up, a spine photographed lying down, or a front cover
  vec2 on = vLocal.xy;
  if (cloth.w > 1.5 && cloth.w < 2.5) on = vec2(1.0 - vLocal.z, vLocal.y);
  else if (cloth.w > 0.5 && cloth.w < 1.5) on = vec2(1.0 - vLocal.y, vLocal.x);
  vPicture = spot.xy + on * spot.zw;
  vClose = vec4(near0.xy + on * near0.zw, near1.xy + on * near1.zw);
  vTint0 = vec4(tint0, step(1e-6, near0.z));
  vTint1 = vec4(tint1, step(1e-6, near1.z));
  vSkin = skin;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D sheet, own, close;
uniform vec3 shares; // how much of each half is seen; which one lies on top
uniform sampler2D front;
uniform vec2 unitSize;
varying vec3 vLit, vAgainst, vGuess;
varying vec3 vWorld, vNormal, vLocal, vSize;
varying vec2 vPicture;
varying vec4 vClose, vTint0, vTint1;
varying vec3 vMark;
varying vec4 vCloth;
varying float vFace, vSkin;
${LIGHT}

${GOLD}
// A sharp spine over what is there. From further away it steps back: it has no smaller versions of itself, and would crawl.
vec3 sharper(vec3 c, vec2 at, vec4 tint, float share) {
  vec2 dots = at * vec2(textureSize(close, 0));
  float all = max(length(dFdx(dots)), length(dFdy(dots)));
  float much = share * share * (3.0 - 2.0 * share) * tint.a * (1.0 - smoothstep(1.6, 2.8, all));
  return much > 0.0 ? mix(c, texture2D(close, at).rgb * tint.rgb, much) : c;
}

// How dark it gets from the edge to here, added up.
vec2 shutTo(vec2 x, vec2 deep) { vec2 t = min(x / deep, 1.0); return deep * t * (1.0 - t * t * (1.0 - 0.5 * t)); }

float grain(float x) { return fract(sin(floor(x) * 12.9898) * 43758.5453); }

void main() {
  vec3 cover = vCloth.rgb * vMark.z;
  vec3 paper = vec3(0.70, 0.62, 0.48) * (0.82 + 0.3 * fract(vMark.y * 7.0));
  vec3 base;
  bool pictured = vCloth.w > 1.5 && vCloth.w < 2.5 ? vFace > 0.5 && vFace < 1.5 : vFace < 0.5;
  if (pictured) {
    base = vCloth.w > 2.5 ? texture2D(own, vPicture, crisp).rgb : texture2D(sheet, vPicture, crisp).rgb;
    vec3 much = crisp < 0.0 ? ceil(shares) : shares; // the sharp picture has all of what is still coming up
    if (much.z > 0.5) base = sharper(sharper(base, vClose.xy, vTint0, much.x), vClose.zw, vTint1, much.y);
    else base = sharper(sharper(base, vClose.zw, vTint1, much.y), vClose.xy, vTint0, much.x);
    base *= vMark.z;
  }
  else if (vFace < 2.5) base = cover;
  else {
    // pages between two boards
    float across = vFace > 4.5 ? 1.0 - vLocal.x : vLocal.x;
    float board = min(0.0024 / vSize.x, 0.16);
    float leaf = grain(across * vSize.x * 2600.0);
    float sharp = clamp(1.0 - fwidth(across * vSize.x * 2600.0) * 0.7, 0.0, 1.0);
    base = paper * (0.9 + 0.16 * (leaf - 0.5) * sharp);
    float aa = fwidth(across) + 1e-5;
    float inside = smoothstep(board - aa, board + aa, across) * smoothstep(board - aa, board + aa, 1.0 - across);
    if (vFace < 4.5) inside *= smoothstep(0.0, 0.004 / vSize.z + fwidth(vLocal.z), 1.0 - vLocal.z);
    base = mix(cover * 0.8, base * mix(0.72, 1.0, smoothstep(0.0, 0.12, min(across, 1.0 - across))), inside);
  }
  // out in the room, or on top of the bookcase
  float out_ = max(smoothstep(0.02, 0.22, vWorld.z), smoothstep(-0.004, 0.004, vWorld.y - unitSize.y));
  vec3 light = mix((texture2D(front, clamp(vWorld.xy / unitSize, 0.004, 0.996)).rgb + vGuess) * vAgainst, vLit, out_);
  light = seenLight(light);
  vec3 n = normalize(vNormal);
  // between the others less light arrives, the deeper the less; tops catch more than sides
  float facing = mix(exp(min(vWorld.z + 0.03, 0.0) * mix(11.0, 5.0, max(n.y, 0.0))), 1.0, out_);
  if (vFace < 0.5) {
    // where two books touch hardly any light gets in, nor where one stands on its shelf
    vec2 edge = max(vec2(min(vLocal.x, 1.0 - vLocal.x) * vSize.x, vLocal.y * vSize.y), 0.0);
    vec2 deep = vec2(min(0.0035, vSize.x * 0.13), 0.014);
    // the mean over the part of this dot that lies on the book, so that thin books don't get darker than they are
    vec2 wide = fwidth(vLocal.xy) * vSize.xy * 0.5 + 1e-5, from = max(edge - wide, 0.0);
    vec2 shut = (shutTo(edge + wide, deep) - shutTo(from, deep)) / (edge + wide - from);
    facing *= (1.0 - 0.5 * shut.x * (1.0 - out_)) * (1.0 - 0.35 * shut.y * (1.0 - out_));
  }
  light *= facing * shadeAt(vWorld);
  float sunny = dot(n, sunWay);
  vec3 sunlit = sunny > 0.0 ? sunAt(vWorld, n) * sunny : vec3(0.0);
  light += sunlit;
  vec3 seen = base * light;
  // a little sheen on the cloth
  vec3 v = normalize(cameraPosition - vWorld);
  float f = 0.035 + 0.5 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  float glossy = vSkin > 0.5 && vSkin < 1.5 ? 1.7 : vSkin > 1.5 && vSkin < 2.5 ? 0.5 : 1.0;
  if (vFace < 2.5) seen += mirror(vWorld, reflect(-v, n), 3.4) * f * 0.45 * glossy * (vFace < 0.5 ? 1.0 : out_) * smoothstep(0.0, 0.25, light.g);
  // gold on cloth and leather catches what is before it
  if (vFace < 0.5 && vSkin > 1.5) seen = gilded(seen, base / vMark.z, vWorld, n, v, smoothstep(0.0, 0.3, light.g));
  // looking for something: the rest steps back
  float back = max(-vMark.x, 0.0);
  float grey = dot(seen, vec3(0.3, 0.55, 0.15));
  seen = mix(seen, mix(seen, vec3(grey), 0.45) * 0.68 / (1.0 + 1.8 * grey), back); // where the sun falls too
  float found = max(vMark.x, 0.0);
  if (found > 0.0) {
    // The lamp on it. Along its edges the light catches: from afar that is all of it that you see.
    vec2 rim = max(vec2(0.0028), fwidth(vLocal.xy) * vSize.xy * 0.9);
    vec2 to = min(vLocal.xy, 1.0 - vLocal.xy) * vSize.xy / rim;
    float edge = vFace < 0.5 ? max(exp(-to.x * to.x), exp(-to.y * to.y)) * mix(0.2, 1.0, vLocal.y) : 0.0;
    seen += found * (underLamp(base, n, v) * mix(0.6, 1.3, vLocal.y) + vec3(1.0, 0.7, 0.36) * edge * mix(0.5, 0.26, near) * (1.0 + 0.6 * swell));
  }
  gl_FragColor = vec4(seen, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** What a book can be bound in, by its number in the shader. */
const BOUND = ['matt', 'gloss', 'cloth', 'leather'];

const OUT = 0.05; // metres that a found book comes forward
const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);

interface Flight {
  from: Pose;
  to: Pose;
  start: number;
  span: number;
  lift: number;
}

export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const between = (a: number, b: number, t: number) => a + (b - a) * t;

export class Books {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** What they are drawn with to know where their shadows fall. */
  readonly caster: ShaderMaterial;
  /** Where each book is right now. */
  readonly poses = new Map<Id, Pose>();
  private readonly place: InstancedBufferAttribute;
  private readonly dims: InstancedBufferAttribute;
  private readonly mark: InstancedBufferAttribute;
  private readonly flights = new Map<number, Flight>();
  private readonly marks: Float32Array;
  private readonly slot = new Map<Id, number>();
  /** Where each is on both halves of the sheet for close by, and what makes it as light as on the large one. */
  private readonly near: InstancedBufferAttribute[];
  private readonly tints: InstancedBufferAttribute[];
  private readonly mean = new Map<Id, [number, number, number]>();
  /** How much of each half is seen, and which one lies on top. */
  readonly shares = { value: new Vector3() };
  private readonly fine = new Map<Id, number>();
  private readonly textures: Texture[];
  private readonly looks: Looks;
  private fading = false;
  private away?: Id;
  private readonly hopping = { value: new Vector4(0, 0, 9, 0) };
  private readonly rocking = { value: new Vector4(0, 0, 0, 0) };
  private readonly beat = { value: 0 };

  constructor(readonly solids: Solid[], room: RoomModel, atlas: Atlas | undefined, sheet: Texture | undefined, titles: (s: Solid) => string) {
    const count = solids.length;
    const geometry = bookShape();
    geometry.instanceCount = count;
    const spot = new Float32Array(count * 4);
    const cloth = new Float32Array(count * 4);
    const colour = new Color();
    const without = solids.filter((s) => !atlas?.at[s.id]);
    const own = without.length ? new OwnSpines(without, titles) : undefined;
    this.marks = new Float32Array(count);
    this.place = moving(count, 4);
    this.dims = moving(count, 4);
    this.mark = moving(count, 3);
    this.near = [moving(count, 4), moving(count, 4)];
    this.tints = [moving(count, 3), moving(count, 3)];
    const skin = new Float32Array(count);
    this.looks = atlas && sheet ? looksOf(solids, atlas, sheet.image as ImageBitmap) : { light: new Map(), edge: new Map() };
    solids.forEach((s, n) => {
      this.slot.set(s.id, n);
      const rect = atlas?.at[s.id];
      const kind = rect ? (s.faceOut ? 2 : s.item.flat && !s.item.art ? 1 : 0) : 3;
      if (rect && atlas) {
        const [x, y, w, h] = rect;
        this.fine.set(s.id, Math.max(w, h) / Math.max(s.size[0], s.size[1]));
        spot.set([(x + 0.5) / atlas.width, 1 - (y + h - 0.5) / atlas.height, (w - 1) / atlas.width, (h - 1) / atlas.height], n * 4);
      } else spot.set(own!.at(s.id), n * 4);
      const edge = this.looks.edge.get(s.id);
      if (edge) colour.setRGB(...edge);
      else colour.set(s.colour);
      skin[n] = BOUND.indexOf(s.item.art?.finish ?? 'matt');
      cloth.set([colour.r, colour.g, colour.b, kind], n * 4);
      this.dims.setXYZW(n, ...s.size, 0);
      this.mark.setXYZ(n, 0, chance(s.id), this.lightOf(s.id));
    });
    geometry.setAttribute('place', this.place);
    geometry.setAttribute('dims', this.dims);
    geometry.setAttribute('mark', this.mark);
    geometry.setAttribute('spot', new InstancedBufferAttribute(spot, 4));
    for (const half of [0, 1]) {
      geometry.setAttribute(`near${half}`, this.near[half]);
      geometry.setAttribute(`tint${half}`, this.tints[half]);
    }
    geometry.setAttribute('skin', new InstancedBufferAttribute(skin, 1));
    geometry.setAttribute('cloth', new InstancedBufferAttribute(cloth, 4));
    this.textures = [sheet, own?.texture].filter((t) => t !== undefined);
    const material = new ShaderMaterial({
      uniforms: {
        ...room.mood,
        sheet: { value: sheet ?? nothing },
        own: { value: own?.texture ?? nothing },
        close: { value: nothing },
        shares: this.shares,
        hop: this.hopping,
        rock: this.rocking,
        beat: this.beat,
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.caster = new ShaderMaterial({ uniforms: material.uniforms, vertexShader: VERTEX, fragmentShader: CASTER_FRAGMENT, side: DoubleSide });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    // The browser makes smaller versions of the sheet once, the first time it is measured: now, while nobody moves yet.
    const first = solids.findIndex((s) => atlas?.at[s.id]);
    if (sheet && first >= 0) this.meanLight(first);
  }

  /** The space that each book takes up, for the shade behind and between them. */
  get taken(): Taken[] {
    return this.solids.flatMap((s) => {
      const p = this.poses.get(s.id);
      if (!p || s.id === this.away) return [];
      const [t, h, deep] = [p.thick ?? s.size[0], s.size[1], s.size[2]];
      const [c, n] = [Math.cos(p.yaw), Math.sin(p.yaw)];
      // Turned round its own height, seen from the front: from its spine it runs back, and to one side.
      return [{ x: p.x - (n * deep) / 2, y: p.y, wide: Math.abs(c) * t + Math.abs(n) * deep, high: h, roll: p.roll, front: Math.max(0, -p.z - (Math.abs(n) * t) / 2), back: -p.z + Math.abs(c) * deep + (Math.abs(n) * t) / 2 }];
    });
  }

  /** How many times brighter this book is than its photo (see exposure.ts). */
  lightOf(id: Id): number {
    return this.looks.light.get(id) ?? 1;
  }

  /** How many pixels per metre the picture of this book has on the large sheet. */
  fineness(id: Id): number {
    return this.fine.get(id) ?? Infinity;
  }

  /** The sheet with the pictures for close by (see close.ts). */
  set closeUps(texture: Texture) {
    this.mesh.material.uniforms.close.value = texture;
  }

  /** On this half of that sheet this book is there. Its `light` is the mean one of that picture: it comes out as light as the one on the large sheet. */
  closer(half: number, id: Id, place: Place, light: [number, number, number]) {
    const n = this.slot.get(id);
    if (n === undefined) return;
    if (!this.mean.has(id)) this.mean.set(id, this.meanLight(n));
    const mean = this.mean.get(id)!;
    this.near[half].setXYZW(n, ...place);
    this.tints[half].setXYZ(n, ...(mean.map((v, c) => (v + 0.002) / (light[c] + 0.002)) as [number, number, number]));
    this.near[half].needsUpdate = this.tints[half].needsUpdate = true;
  }

  /** Nothing is on this half any more. */
  without(half: number) {
    this.near[half].array.fill(0);
    this.near[half].needsUpdate = true;
  }

  private meanLight(n: number) {
    const { spot } = this.mesh.geometry.attributes;
    const sheet = this.textures[0].image as ImageBitmap; // it stands on its head, as the graphics chip wants it
    return meanOf(sheet, spot.getX(n) * sheet.width - 0.5, spot.getY(n) * sheet.height - 0.5, spot.getZ(n) * sheet.width + 1, spot.getW(n) * sheet.height + 1);
  }

  /** Puts every book in its place, at once or in flight. */
  arrange(poses: Map<Id, Pose>, now: number, fly: boolean) {
    let n = 0;
    for (const s of this.solids) {
      const to = poses.get(s.id);
      const slot = this.slot.get(s.id)!;
      const from = this.poses.get(s.id);
      if (!to) {
        this.dims.setXYZW(slot, 0, 0, 0, 0);
        continue;
      }
      this.dims.setXYZW(slot, to.thick ?? s.size[0], s.size[1], s.size[2], this.dims.getW(slot));
      const far = from && Math.hypot(to.x - from.x, to.y - from.y);
      if (!fly || !from || !far || (far < 0.004 && to.roll === from.roll && to.yaw === from.yaw)) {
        this.flights.delete(slot);
        this.set(slot, to);
        this.poses.set(s.id, to);
        continue;
      }
      // Each sets off a moment after the one before it, so you see the order appear.
      const wait = (to.x * 0.12 + (2.6 - to.y) * 0.34 + chance(s.id) * 0.35) * 1000;
      this.flights.set(slot, { from: { ...from }, to, start: now + Math.max(0, wait), span: 850 + far * 260, lift: 0.16 + chance(`${s.id}z`) * 0.42 });
      n++;
    }
    this.place.needsUpdate = this.dims.needsUpdate = true;
    if (this.away) this.takeOut(this.away); // it is still in your hand
    return n;
  }

  /** Found books glow and come forward a little; the others step back. Nothing found: all as usual. */
  seek(found: Set<Id> | undefined) {
    this.solids.forEach((s, n) => (this.marks[n] = !found ? 0 : found.has(s.id) ? 1 : -1));
    this.fading = true;
  }

  /** A bump runs along the shelves from this point; `strength` is how high the nearest books jump, in metres. */
  hop(x: number, y: number, strength: number) {
    this.hopping.value.set(x, y, 0, strength);
  }

  /** The standing books of one shelf rock to and fro. */
  sway(shelf: { left: number; right: number; floor: number } | undefined, strength: number, beat: number) {
    if (shelf) this.rocking.value.set(shelf.left, shelf.right, shelf.floor, strength);
    this.beat.value = beat;
  }

  /** Leaves a gap where the chosen book was. */
  takeOut(id: Id | undefined) {
    for (const [key, there] of [[this.away, true], [id, false]] as const) {
      const n = key && this.slot.get(key);
      if (n === undefined || n === '') continue;
      const [t, h, deep] = this.solids[n].size;
      if (there) this.dims.setXYZW(n, this.poses.get(key as Id)?.thick ?? t, h, deep, this.dims.getW(n));
      else this.dims.setXYZW(n, 0, 0, 0, this.dims.getW(n));
    }
    this.away = id;
    this.dims.needsUpdate = true;
  }

  /** Moves everything on; says whether anything still moves. */
  step(now: number, dt: number): boolean {
    for (const [n, f] of this.flights) {
      const t = Math.min(1, Math.max(0, (now - f.start) / f.span));
      const e = ease(t);
      const pose = {
        x: between(f.from.x, f.to.x, e),
        y: between(f.from.y, f.to.y, e) + Math.sin(Math.PI * e) * 0.05,
        z: between(f.from.z, f.to.z, e) + Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.7 * f.lift,
        roll: between(f.from.roll, f.to.roll, ease(Math.min(1, t * 1.15))),
        yaw: between(f.from.yaw, f.to.yaw, e),
        thick: f.to.thick,
      };
      if (t >= 1) {
        this.flights.delete(n);
        Object.assign(pose, f.to);
      }
      this.set(n, pose);
      this.poses.set(this.solids[n].id, pose);
      this.place.needsUpdate = true;
      this.dims.needsUpdate = true;
    }
    if (this.fading) {
      let moving = false;
      for (let n = 0; n < this.marks.length; n++) {
        const now_ = this.mark.getX(n);
        const next = Math.abs(this.marks[n] - now_) < 0.01 ? this.marks[n] : now_ + (this.marks[n] - now_) * Math.min(1, dt * 9);
        if (next !== now_) {
          moving = true;
          this.mark.setX(n, next);
          const pose = this.poses.get(this.solids[n].id);
          if (pose && !this.flights.has(n)) this.set(n, pose);
        }
      }
      this.mark.needsUpdate = this.place.needsUpdate = moving;
      this.fading = moving;
    }
    const hop = this.hopping.value;
    if (hop.w > 0 && (hop.z += dt) > 1.6) hop.w = 0;
    return this.flights.size > 0 || this.fading || hop.w > 0;
  }

  /** The book on this shelf that a line of sight meets first, whichever side of it you see. */
  under(ray: Ray, shelf: Space): Solid | undefined {
    const [box, line, turn, hit] = [new Box3(), new Ray(), new Quaternion(), new Vector3()];
    let best: Solid | undefined;
    let nearest = Infinity;
    for (const s of this.solids) {
      const p = this.poses.get(s.id);
      if (!p || s.id === this.away || p.x < shelf.left - 0.03 || p.x > shelf.right + 0.03 || p.y < shelf.floor || p.y > shelf.tallest) continue;
      const [, h, deep] = s.size;
      const t = p.thick ?? s.size[0];
      box.min.set(-t / 2, -h / 2, -deep);
      box.max.set(t / 2, h / 2, 0);
      turn.setFromAxisAngle(FORWARD, p.roll).multiply(new Quaternion().setFromAxisAngle(UP, p.yaw)).invert();
      line.origin.copy(ray.origin).sub(hit.set(p.x, p.y, p.z)).applyQuaternion(turn);
      line.direction.copy(ray.direction).applyQuaternion(turn);
      const far = line.intersectBox(box, hit)?.distanceTo(line.origin) ?? Infinity;
      if (far < nearest) [best, nearest] = [s, far];
    }
    return best;
  }

  /** The book at this spot on the front of the shelves; `slack` in metres for a thick finger, `only`: one of these. */
  at(x: number, y: number, slack: number, only?: Set<Id>): Solid | undefined {
    let best: Solid | undefined;
    let nearest = slack;
    let front = -Infinity; // of the ones right under the finger, the one you see
    for (const s of this.solids) {
      const p = this.poses.get(s.id);
      if (!p || s.id === this.away || (only && !only.has(s.id))) continue;
      let [dx, dy] = [x - p.x, y - p.y];
      let [w, h] = [p.thick ?? s.size[0], s.size[1]];
      if (p.yaw < -0.5) [dx, w] = [dx - s.size[2] / 2, s.size[2]];
      else if (p.roll) {
        const [c, sn] = [Math.cos(-p.roll), Math.sin(-p.roll)];
        [dx, dy] = [c * dx - sn * dy, sn * dx + c * dy];
      }
      const off = Math.hypot(Math.max(0, Math.abs(dx) - w / 2), Math.max(0, Math.abs(dy) - h / 2));
      const z = p.yaw < -0.5 ? p.z + s.size[0] / 2 : p.z;
      if (off < nearest || (off === 0 && z > front)) [best, nearest, front] = [s, off, off ? front : z];
    }
    return best;
  }

  private set(n: number, p: Pose) {
    this.place.setXYZW(n, p.x, p.y, p.z + OUT * Math.max(0, this.mark.getX(n)), p.roll);
    this.dims.setW(n, p.yaw);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.caster.dispose();
    this.textures.forEach((t) => t.dispose());
  }
}

function moving(count: number, size: number) {
  const attribute = new InstancedBufferAttribute(new Float32Array(count * size), size);
  attribute.setUsage(DynamicDrawUsage);
  return attribute;
}

/** How large the sheet is and each spine on it, so that all of them fit: a larger sheet first, then smaller letters. */
export function sheetFor(count: number) {
  let [side, w, h] = [1024, 48, 340];
  while (Math.floor(side / w) * Math.floor(side / h) < count) {
    if (side < 2048) side *= 2;
    else [w, h] = [w / 2, h / 2];
  }
  return { side, w, h, across: Math.floor(side / w) };
}

/** Spines set in type, for books without a photo, or for all of them when their pictures didn't arrive. */
class OwnSpines {
  readonly texture: CanvasTexture;
  private readonly spots = new Map<Id, [number, number, number, number]>();

  constructor(solids: Solid[], titles: (s: Solid) => string) {
    const { side, w, h, across } = sheetFor(solids.length);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const draw = canvas.getContext('2d')!;
    solids.forEach((s, n) => {
      const [x, y] = [(n % across) * w, Math.floor(n / across) * h];
      paintSpine(draw, x, y, w, h, s.colour, titles(s));
      this.spots.set(s.id, [(x + 1) / side, 1 - (y + h - 1) / side, (w - 2) / side, (h - 2) / side]);
    });
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  at(id: Id) {
    return this.spots.get(id)!;
  }
}

export function paintSpine(draw: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string, title: string) {
  draw.save();
  draw.beginPath();
  draw.rect(x, y, w, h);
  draw.clip();
  draw.fillStyle = colour;
  draw.fillRect(x, y, w, h);
  draw.fillStyle = inkOn(colour);
  draw.globalAlpha = 0.5;
  for (const at of [0.06, 0.075, 0.925, 0.94]) draw.fillRect(x, y + h * at, w, Math.max(1, h * 0.004));
  draw.globalAlpha = 1;
  draw.translate(x + w / 2, y + h * 0.5);
  draw.rotate(Math.PI / 2);
  draw.textAlign = 'center';
  draw.textBaseline = 'middle';
  let size = w * 0.5;
  draw.font = `600 ${size}px "Literata Variable", Georgia, serif`;
  const wide = draw.measureText(title).width;
  if (wide > h * 0.8) {
    size = Math.max(w * 0.24, (size * h * 0.8) / wide);
    draw.font = `600 ${size}px "Literata Variable", Georgia, serif`;
  }
  draw.fillText(title, 0, 0, h * 0.82);
  draw.restore();
}
