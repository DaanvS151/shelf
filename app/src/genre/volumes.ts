/** All books of a genre in one draw: in their row at home, in the air, and on the boards of their new room. */
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3, Vector4, CustomBlending, ZeroFactor, SrcColorFactor, AddEquation, Vector2, type Texture } from 'three';
import { chance } from '../twin/arrange';
import type { Placed } from './choose';
import type { Look, Prints } from './prints';
import { nothing, SEEN, TONE, type Values } from './shading';
import { quatOf, type Pose } from './turn';
import { OPENED, wingedBook } from './wings';

const VERTEX = /* glsl */ `
attribute float face;
attribute vec4 place;  // the middle of it; how far it is in its new room
attribute vec4 turn;   // as a quaternion
attribute vec4 dims;   // thickness, height, depth; how far it is out of its row
attribute vec4 spine, cover; // where they are on their sheets
attribute vec4 cloth;  // its colour; how many times lighter its spine has to be than its picture
attribute vec4 has;    // spine, cover, that it is lit, a steady random number
attribute vec4 home, homeTurn; // where it stood; whether its spine is in the kept picture
attribute vec4 homeDims; // and how much lighter it has to be in its new place to be read
attribute vec4 held;   // 1 or 2: in your hand, from that half of the sheet; how far its sharp spine has come up; how far each cover is open, in radians, and how much it bends
attribute vec4 fine;   // where that is
uniform mat4 toCase; // from here to the bookcase as it stood
varying vec3 vAt, vNormal, vLocal, vSize, vRest, vCase;
varying vec4 vSpine, vCover, vCloth, vHas, vState;
varying float vFace, vHeld, vFront, vNear;
varying vec4 vFine;
vec3 turned(vec3 p, vec4 q) { return p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
${OPENED}
void main() {
  vec3 p = position + vec3(0.0, 0.0, 0.5);
  // Which way it faces follows from its face: a graphics chip takes no more than sixteen things for each corner.
  vec3 n = face < 0.5 ? vec3(0.0, 0.0, 1.0) : face < 2.5 ? vec3(sign(position.x), 0.0, 0.0) : face < 4.5 ? vec3(0.0, 7.0 - 2.0 * face, 0.0) : face < 5.5 ? vec3(0.0, 0.0, -1.0) : vec3(-sign(position.x), 0.0, 0.0);
  float round_ = 0.0;
  if (face < 0.5) { // a gentle curve
    float off = position.x * 2.0;
    round_ = off * off * min(dims.x * 0.13, 0.005);
    n = normalize(vec3(position.x * 0.85, 0.0, 1.0));
  }
  vec3 size = p * dims.xyz - vec3(0.0, 0.0, round_);
  if (held.z > 0.0 && face > 0.5) opened(size, n, position, dims.xyz, held.zw);
  else if (face > 5.5) size = vec3(0.0); // shut: no pages to be seen
  vec3 at = place.xyz + turned(size, turn);
  vAt = at;
  vNormal = turned(n, turn);
  vLocal = position + vec3(0.5, 0.5, 1.0);
  vSize = dims.xyz;
  vFace = face;
  vSpine = spine;
  vCover = cover;
  vCloth = cloth;
  vHas = has;
  vHeld = held.x;
  vNear = held.y;
  vFine = fine;
  vState = vec4(place.w, dims.w, home.w, homeDims.w);
  vec3 rest = home.xyz + turned(p * homeDims.xyz, homeTurn);
  vRest = rest;
  vFront = home.z + (abs(turned(vec3(0.0, 0.0, 1.0), homeTurn).z) > 0.5 ? homeDims.z : homeDims.x) * 0.5;
  vCase = (toCase * vec4(at, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;

/** `STILL`: how a point of the bookcase lies on its kept picture. */
export const STILLED = /* glsl */ `
uniform sampler2D still;
uniform vec4 stillEye;  // where it was taken from, and how it was turned
uniform vec4 stillLay;  // slope to part of the picture: how much, and where straight ahead is
vec3 onStill(vec3 p) {
  vec3 d = p - stillEye.xyz;
  float s = sin(stillEye.w), c = cos(stillEye.w);
  float deep = d.x * s - d.z * c;
  return vec3(stillLay.z + stillLay.x * (d.x * c + d.z * s) / deep, stillLay.w - stillLay.y * d.y / deep, deep);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D spines, covers, hand, sharp;
uniform vec2 handHas; // how far the sharp cover on each half has come up
uniform float homeLight, homeDim;
varying vec3 vAt, vNormal, vLocal, vSize, vRest, vCase;
varying vec4 vSpine, vCover, vCloth, vHas, vState;
varying float vNear;
varying vec4 vFine;
varying float vFace, vHeld, vFront; // how far the front of it was behind that of the bookcase
${SEEN}
${TONE}
${STILLED}
float grain(float x) { return fract(sin(floor(x) * 12.9898) * 43758.5453); }
vec2 shutTo(vec2 x, vec2 deep) { vec2 t = min(x / deep, 1.0); return deep * t * (1.0 - t * t * (1.0 - 0.5 * t)); }

void main() {
  float there = vState.x, out_ = vState.y;
  // What is still in its row is behind the front of the bookcase, and the others hide it.
  if (out_ < 0.999 && vCase.z < vFront - 0.012 && there < 0.01) discard;
  if (vFace > 0.5 && out_ < 0.01 && there < 0.01) discard; // of one that stands there still only the spine is new
  vec3 seen = vAt - eye;
  float far = length(seen);
  vec2 spot = spotOf(seen);
  if (there > 0.4 && vHeld < 0.5 && texture2D(depth, spot).r + 0.3 < far) discard; // something of the room stands before it

  vec3 paper = vec3(0.70, 0.62, 0.48) * (0.82 + 0.3 * fract(vHas.w * 7.0));
  vec3 cloth = vCloth.rgb;
  vec3 base;
  if (vFace < 0.5) {
    vec2 on = vec2(vLocal.x, 1.0 - vLocal.y);
    base = texture2D(spines, vSpine.xy + on * vSpine.zw).rgb;
    if (vNear > 0.0) base = mix(base, texture2D(sharp, vFine.xy + on * vFine.zw).rgb, vNear);
    base = mix(cloth, base * vCloth.a, vHas.x);
  } else if (vFace < 1.5) {
    vec2 on = vec2(1.0 - vLocal.z, 1.0 - vLocal.y);
    vec3 small = texture2D(covers, vCover.xy + on * vCover.zw).rgb;
    if (vHeld > 0.5) {
      vec2 half_ = vec2((vHeld - 1.0) * 0.375 + on.x * 0.375, on.y);
      small = mix(small, texture2D(hand, half_).rgb, vHeld < 1.5 ? handHas.x : handHas.y);
    }
    base = mix(cloth, small * 0.72, vHas.y);
  } else if (vFace < 2.5) {
    // What stands on the back: a few lines about it, and the code of the shop.
    base = cloth;
    vec2 on = vec2(vLocal.z, 1.0 - vLocal.y);
    vec2 at = vec2((on.x - 0.16) / 0.68, on.y * 34.0);
    float line = floor(at.y);
    float long_ = grain(line * 3.0 + vHas.w * 91.0);
    bool ends = grain(floor(line / 5.0) + vHas.w * 17.0) * 5.0 > mod(line, 5.0) + 3.6;
    float words = step(0.18, fract(at.x * 9.0 + long_ * 7.0 + 0.3 * sin(at.x * 23.0 + line)));
    float text = step(0.0, at.x) * step(at.x, ends ? 0.45 : 0.86 + 0.14 * long_) * step(4.0, line) * step(line, 12.0 + 9.0 * fract(vHas.w * 13.0)) * smoothstep(0.3, 0.42, fract(at.y)) * smoothstep(0.86, 0.74, fract(at.y)) * words;
    float dark = dot(cloth, vec3(0.3, 0.6, 0.1));
    vec3 ink = dark > 0.16 ? cloth * 0.32 : cloth * 1.4 + 0.16;
    float seen_ = clamp(1.6 - fwidth(at.y) * 1.1, 0.0, 1.0);
    base = mix(base, ink, 0.62 * mix(step(4.0, line) * step(line, 18.0) * step(0.0, at.x) * step(at.x, 1.0) * 0.3, text, seen_));
    vec2 code = (on - vec2(0.62, 0.855)) / vec2(0.24, 0.085);
    if (code.x > 0.0 && code.y > 0.0 && code.x < 1.0 && code.y < 1.0) base = vec3(mix(0.62, 0.1, step(0.45, grain(code.x * 60.0)) * step(0.1, code.x) * step(code.x, 0.9) * step(code.y, 0.75) * step(0.12, code.y)));
  }
  else if (vFace > 5.5) {
    // An open page: lines of print, darker towards the back.
    vec2 on = vec2(vLocal.z, 1.0 - vLocal.y);
    float row = on.y * 30.0;
    float line = grain(floor(row) + vHas.w * 37.0);
    float text = step(0.14, on.x) * step(on.x, line > 0.82 ? 0.55 : 0.87) * step(3.0, row) * step(row, 27.0) * smoothstep(0.28, 0.42, fract(row)) * smoothstep(0.86, 0.72, fract(row));
    float seen_ = clamp(1.5 - fwidth(row), 0.0, 1.0);
    base = paper * 1.12 * (1.0 - 0.42 * mix(0.3 * step(0.14, on.x) * step(on.x, 0.87) * step(3.0, row) * step(row, 27.0), text, seen_));
    base *= mix(0.45, 1.0, smoothstep(1.0, 0.72, on.x));
  }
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
    base = mix(cloth * 0.8, base * mix(0.72, 1.0, smoothstep(0.0, 0.12, min(across, 1.0 - across))), inside);
  }

  vec3 n = normalize(vNormal);
  vec3 v = -seen / far;
  // In its new place: the light that was measured there for a white book.
  vec3 lit = decoded(texture2D(light, spot).rgb, lightMax) * vState.w;
  float burns = fire(spot);
  vec3 toLamp = lamp - vAt;
  float near_ = 1.0 / (1.0 + 0.35 * dot(toLamp, toLamp));
  toLamp = normalize(toLamp);
  lit *= mix(1.0, burns, clamp(near_ * 1.3, 0.0, 0.5));
  // The side that faces you was measured; the others get more or less of it.
  lit *= vFace < 1.5 ? 0.97 + 0.08 * dot(n, toLamp) : 0.86 + 0.3 * dot(n, toLamp) + 0.1 * n.y;
  if (vFace < 0.5) {
    // Where two books touch hardly any light gets in, nor where one stands on its board.
    vec2 edge = max(vec2(min(vLocal.x, 1.0 - vLocal.x) * vSize.x, vLocal.y * vSize.y), 0.0);
    vec2 deep = vec2(min(0.0035, vSize.x * 0.13), 0.014);
    vec2 wide = fwidth(vLocal.xy) * vSize.xy * 0.5 + 1e-5, from = max(edge - wide, 0.0);
    vec2 shut = (shutTo(edge + wide, deep) - shutTo(from, deep)) / (edge + wide - from);
    lit *= (1.0 - 0.55 * shut.x) * (1.0 - 0.4 * shut.y);
  } else lit *= mix(1.0, mix(0.35, 0.8, vLocal.z), step(2.5, vFace));

  // In the air: what comes from the room ahead, from behind you, and a little from everywhere.
  vec3 warm = pow(colour / max(max(colour.r, colour.g), max(colour.b, 0.2)), vec3(0.62));
  float front = max(dot(n, v), 0.0);
  vec3 air = vec3(0.62, 0.6, 0.58) * (0.35 + 0.65 * front) * homeLight * mix(1.0, 1.7, out_) * mix(vec3(1.0), 0.45 + 0.6 * warm, up);
  float rim = pow(1.0 - front, 2.5);
  air += warm * up * (0.28 * max(dot(n, normalize(vec3(ahead.x, 0.35, ahead.z))), 0.0) + 0.5 * rim + 0.26);
  air += warm * vHas.z * (0.5 + 0.35 * vLocal.y);
  // In your hand you hold it to the light.
  if (vHeld > 0.5) air *= 1.55 + 0.35 * (vLocal.y - vLocal.z);
  // The pictures of the spines were taken by daylight, and the tone of the room takes colour away: give some of both back.
  float settled = there * (1.0 - step(0.5, vHeld));
  base = max(mix(vec3(dot(base, vec3(0.2126, 0.7152, 0.0722))), base, 1.0 + 0.4 * settled), 0.0) * mix(vec3(1.0), vec3(1.08, 0.98, 0.8), settled);
  vec3 lightNow = mix(air, lit, there);
  vec3 seenNow = base * lightNow;

  // a little sheen
  vec3 h = normalize(toLamp + v);
  float shine = pow(max(dot(n, h), 0.0), 38.0) * (vFace < 2.5 ? 1.0 : 0.0);
  seenNow += lightNow * shine * mix(0.10, 0.05, there);
  vec3 c = toned(seenNow);

  // Until it moves it is what the kept picture shows of it.
  if (there < 0.01 && vState.z > 0.5 && out_ < 0.999 && vFace < 0.5) {
    vec3 at = onStill(vRest);
    vec3 was = texture2D(still, at.xy).rgb;
    float up_ = vHas.z;
    // Its lamp comes on in the picture of it: what is light on the spine lights up first.
    was = was * mix(homeDim, 1.0, up_) * (1.0 + 2.6 * up_) * mix(vec3(1.0), warm, 0.5 * up_) + warm * up_ * 0.05 * smoothstep(0.02, 0.1, was.r + was.g);
    c = mix(min(was, vec3(1.0)), c, smoothstep(0.12, 0.75, out_));
  }
  // The lamp on one that is pointed at.
  if (there > 0.5 && vHas.z > 0.0) {
    vec2 rimAt = min(vLocal.xy, 1.0 - vLocal.xy) * vSize.xy / max(vec2(0.0022), fwidth(vLocal.xy) * vSize.xy * 0.9);
    float edge = vFace < 0.5 ? max(exp(-rimAt.x * rimAt.x), exp(-rimAt.y * rimAt.y)) : 0.0;
    c += vHas.z * (c * 0.7 + vec3(1.0, 0.75, 0.42) * edge * 0.35);
  }
  c *= mix(1.0, 0.34, dusk * (1.0 - step(0.5, vHeld)));
  gl_FragColor = shown(min(c, vec3(1.0)));
}`;

/** The dark under and behind a book: without it they float. */
const SHADE_VERTEX = /* glsl */ `
attribute vec4 place, turn, dims;
attribute float amount;
attribute float part; // 0 on the board, 1 on what is behind it
varying vec2 vOn;
varying vec4 vDims;
varying float vMuch, vPart;
vec3 turned(vec3 p, vec4 q) { return p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
void main() {
  vec2 soft = part < 0.5 ? vec2(0.02 + 0.1 * dims.y, 0.02 + 0.15 * dims.y) : vec2(0.035, 0.06);
  vec2 half_ = (part < 0.5 ? dims.xz : dims.xy) * 0.5 + soft;
  vOn = position.xy * half_;
  vDims = vec4((part < 0.5 ? dims.xz : dims.xy) * 0.5, soft);
  vMuch = amount * (part < 0.5 ? 1.0 : dims.w);
  vPart = part;
  vec3 p = part < 0.5 ? vec3(vOn.x, 0.0015, vOn.y) : vec3(vOn.x, vOn.y + dims.y * 0.5, -dims.z * 0.5 - 0.012);
  gl_Position = projectionMatrix * viewMatrix * vec4(place.xyz + turned(p, turn), 1.0);
}`;
const SHADE_FRAGMENT = /* glsl */ `
varying vec2 vOn;
varying vec4 vDims;
varying float vMuch, vPart;
void main() {
  vec2 past = max(abs(vOn) - vDims.xy, 0.0) / vDims.zw;
  float near_ = max(0.0, 1.0 - length(past));
  float dark = near_ * mix(near_, 1.0, 0.25) * (vPart < 0.5 ? 0.78 : 0.5) * vMuch;
  gl_FragColor = vec4(vec3(1.0 - dark), 1.0);
}`;

export interface Start {
  /** As it stood in its row, seen from here; without, it came from elsewhere. */
  home?: Pose;
  size: [thick: number, high: number, deep: number];
  colour: [number, number, number];
}

const moving = (count: number, size: number) => {
  const a = new InstancedBufferAttribute(new Float32Array(count * size), size);
  a.setUsage(DynamicDrawUsage);
  return a;
};

export class Volumes {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly shades: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly a: Record<'place' | 'turn' | 'dims' | 'spine' | 'cover' | 'cloth' | 'has' | 'home' | 'homeTurn' | 'homeDims' | 'held' | 'fine', InstancedBufferAttribute>;
  private readonly amount: InstancedBufferAttribute;
  private placed: (Placed | undefined)[] = [];
  /** How far each of them has its spine and its cover by now, and is lit. */
  private readonly comes: { spine: number; cover: number; near: number; lit: number; goal: number }[];
  private readonly q = new Quaternion();
  /** The picture of the bookcase at home, and what is known of it. */
  readonly home = {
    still: { value: nothing as Texture },
    stillEye: { value: new Vector4() },
    stillLay: { value: new Vector4() },
    handHas: { value: new Vector2() },
    toCase: { value: new Matrix4() },
    homeLight: { value: 1 },
    homeDim: { value: 1 },
  };

  constructor(readonly starts: Start[], ids: string[], private readonly prints: Prints, seen: Values) {
    const count = starts.length;
    const geometry = wingedBook(new InstancedBufferGeometry());
    geometry.instanceCount = count;
    this.a = {
      place: moving(count, 4), turn: moving(count, 4), dims: moving(count, 4), has: moving(count, 4), spine: moving(count, 4), cover: moving(count, 4),
      cloth: moving(count, 4), home: moving(count, 4), homeTurn: moving(count, 4), homeDims: moving(count, 4), held: moving(count, 4), fine: moving(count, 4),
    };
    for (const [name, at] of Object.entries(this.a)) geometry.setAttribute(name, at);
    this.comes = starts.map(() => ({ spine: 0, cover: 0, near: 0, lit: 0, goal: 0 }));
    starts.forEach((s, n) => {
      this.a.cloth.setXYZW(n, ...s.colour, 1);
      this.a.has.setXYZW(n, 0, 0, 0, chance(ids[n]));
      this.a.homeDims.setXYZW(n, ...s.size, 1);
      if (!s.home) return;
      this.a.home.setXYZW(n, ...s.home.p, 1);
      quatOf(s.home.e, this.q);
      this.a.homeTurn.setXYZW(n, this.q.x, this.q.y, this.q.z, this.q.w);
    });
    const material = new ShaderMaterial({
      uniforms: { ...seen, ...this.home, spines: { value: prints.spines }, covers: { value: prints.covers }, hand: { value: prints.hand }, sharp: { value: nothing } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true, // it isn't: but then it is drawn after the old room, which is while it goes
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;

    // The shade of every book, where it will stand.
    const flat = new InstancedBufferGeometry();
    flat.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    flat.setAttribute('part', new BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 1, 1, 1]), 1));
    flat.setIndex([4, 5, 6, 4, 6, 7, 0, 1, 2, 0, 2, 3]);
    flat.instanceCount = count;
    this.amount = moving(count, 1);
    flat.setAttribute('amount', this.amount);
    this.shades = new Mesh(flat, new ShaderMaterial({ vertexShader: SHADE_VERTEX, fragmentShader: SHADE_FRAGMENT, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: ZeroFactor, blendDst: SrcColorFactor }));
    this.shades.frustumCulled = false;
    this.shades.renderOrder = 1;
    this.shades.visible = false;
  }

  /** Where each will stand is known. One without a place stays in the air. */
  stand(placed: (Placed | undefined)[], /** Something is right behind it, that its shade falls on. */ backed: (p: Placed) => boolean) {
    this.placed = placed;
    const count = placed.length;
    const [place, turn, dims] = [new Float32Array(count * 4), new Float32Array(count * 4), new Float32Array(count * 4)];
    placed.forEach((p, n) => {
      if (!p) return;
      const [t, h] = [this.starts[n].size[0] * p.scale, this.starts[n].size[1] * p.scale];
      // Its box as it stands there, whichever way it lies: how wide and high it is from the front.
      const wayOut = quatOf(p.e);
      const box = [new Vector3(t, 0, 0), new Vector3(0, h, 0), new Vector3(0, 0, p.deep)].map((v) => v.applyQuaternion(wayOut));
      const yaw = p.on === 'stand' ? p.e[0] + Math.PI / 2 : p.e[0];
      const across = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const along = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const size = (v: Vector3) => box.reduce((sum, b) => sum + Math.abs(b.dot(v)), 0);
      const [w, tall, deep] = [size(across), size(new Vector3(0, 1, 0)), size(along)];
      place.set([p.p[0], p.p[1] - tall / 2, p.p[2], 0], n * 4);
      this.q.setFromAxisAngle(new Vector3(0, 1, 0), yaw);
      turn.set([this.q.x, this.q.y, this.q.z, this.q.w], n * 4);
      dims.set([w, tall, deep, backed(p) ? 1 : 0], n * 4);
    });
    const { geometry } = this.shades;
    geometry.setAttribute('place', new InstancedBufferAttribute(place, 4));
    geometry.setAttribute('turn', new InstancedBufferAttribute(turn, 4));
    geometry.setAttribute('dims', new InstancedBufferAttribute(dims, 4));
    this.shades.visible = true;
  }

  /** The pictures of this one have come. */
  pictured(n: number) {
    const look: Look = this.prints.looks[n];
    if (look.spine) this.a.spine.setXYZW(n, ...look.spine);
    if (look.cover) this.a.cover.setXYZW(n, ...look.cover);
    const colour = look.cloth ?? this.starts[n].colour;
    this.a.cloth.setXYZW(n, ...(look.cloth ? (colour.map((v) => v * look.light) as [number, number, number]) : colour), look.light || 1);
    if (look.fine) this.a.fine.setXYZW(n, ...look.fine);
    else (this.comes[n].near = 0), this.a.held.setY(n, 0);
    this.a.fine.needsUpdate = this.a.held.needsUpdate = true;
    this.a.spine.needsUpdate = this.a.cover.needsUpdate = this.a.cloth.needsUpdate = true;
  }

  /** Puts one somewhere. `out`: how far it is out of its row, `there`: how far in its new place. */
  set(n: number, p: Vector3, q: Quaternion, out: number, there: number, shade = there, grow = 1, open = 0, bend = 0) {
    this.a.place.setXYZW(n, p.x, p.y, p.z, there);
    this.a.turn.setXYZW(n, q.x, q.y, q.z, q.w);
    const [t, h, d] = this.starts[n].size;
    const { scale, deep } = this.placed[n] ?? { scale: 1, deep: d };
    const k = (1 + (scale - 1) * there) * grow;
    this.a.dims.setXYZW(n, t * k, h * k, (d + (deep - d) * there) * grow, out);
    this.a.held.setZ(n, open);
    this.a.held.setW(n, bend);
    this.amount.setX(n, this.placed[n] ? shade : 0);
  }

  /** How much lighter each has to be in its new place. */
  lift(by: (n: number) => number) {
    for (let n = 0; n < this.starts.length; n++) this.a.homeDims.setW(n, by(n));
    this.a.homeDims.needsUpdate = true;
  }

  /** In your hand, from that half of the sheet; 0: no longer. */
  hold(n: number, half: 0 | 1 | 2) {
    this.a.held.setX(n, half);
    this.a.held.needsUpdate = true;
  }

  /** How strongly a book is lit; it goes there by itself. */
  light(n: number, goal: number) {
    this.comes[n].goal = goal;
  }

  /** What has come fades in, and lamps go up and down. Whether anything changed. */
  step(dt: number): boolean {
    let moves = false;
    const to = (v: number, goal: number, speed: number) => (Math.abs(goal - v) < 0.004 ? goal : v + (goal - v) * Math.min(1, dt * speed));
    this.comes.forEach((c, n) => {
      const look = this.prints.looks[n];
      const [spine, cover, near, lit] = [look.spine ? to(c.spine, 1, 9) : 0, look.cover ? to(c.cover, 1, 9) : 0, look.fine ? to(c.near, 1, 6) : 0, to(c.lit, c.goal, c.goal > c.lit ? 11 : 5)];
      if (spine === c.spine && cover === c.cover && near === c.near && lit === c.lit) return;
      Object.assign(c, { spine, cover, near, lit });
      this.a.has.setX(n, spine);
      this.a.has.setY(n, cover);
      this.a.has.setZ(n, lit);
      if (near) this.a.held.setY(n, near), (this.a.held.needsUpdate = true);
      moves = true;
    });
    if (moves) this.a.has.needsUpdate = true;
    return moves;
  }

  /** What has come is there without fading in: nobody saw it without. */
  now() {
    this.comes.forEach((c, n) => {
      const look = this.prints.looks[n];
      Object.assign(c, { spine: look.spine ? 1 : 0, cover: look.cover ? 1 : 0 });
      this.a.has.setXY(n, c.spine, c.cover);
    });
    this.a.has.needsUpdate = true;
  }

  /** The sheet with the sharp spines is there. */
  sharpen(sheet: Texture) {
    this.mesh.material.uniforms.sharp.value = sheet;
  }

  /** Everything that was `set` goes to the graphics chip. */
  flush() {
    this.a.place.needsUpdate = this.a.turn.needsUpdate = this.a.dims.needsUpdate = this.a.held.needsUpdate = this.amount.needsUpdate = true;
  }

  dispose() {
    for (const mesh of [this.mesh, this.shades]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
