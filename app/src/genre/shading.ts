/** Shader pieces that the room and the books share, and the values they all follow. */
import { DataTexture, Matrix3, Vector2, Vector3, Vector4, type Texture } from 'three';

export const nothing = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
nothing.needsUpdate = true;

export const values = () => ({
  /** The pictures of the room, from its eye: what is seen, what flickers, how light it is, how far everything is. */
  picture: { value: nothing as Texture },
  glow: { value: nothing as Texture },
  light: { value: nothing as Texture },
  depth: { value: nothing as Texture },
  glowMax: { value: 0 },
  lightMax: { value: 1 },
  /** From radians to a part of the pictures: where they begin on the left and at the top, and how far they go. */
  span: { value: new Vector4(-1, 1, 2, 2) },
  eye: { value: new Vector3() },
  /** Seconds, for what moves by itself. */
  time: { value: 0 },
  /** How far the lamps are up, from 0 to 1, and what is in your hand gets: then the rest goes down. */
  up: { value: 0 },
  dusk: { value: 0 },
  /** 0: nothing flickers. */
  flicker: { value: 1 },
  /** The colour of the light in the room, linear. */
  colour: { value: new Vector3(1, 0.6, 0.3) },
  /** From where most of it comes. */
  lamp: { value: new Vector3(0, 1, 0) },
  /** The way ahead of whoever looks. */
  ahead: { value: new Vector3(0, 0, -1) },
  screen: { value: new Vector2(1, 1) },
});
export type Values = ReturnType<typeof values>;

/** How bright light becomes a colour, as in the pictures of the rooms (Blender's AgX), and back to what a screen wants. */
export const TONE = /* glsl */ `
const mat3 AGX_IN = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859);
const mat3 AGX_OUT = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
const mat3 TO_WIDE = mat3(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956);
const mat3 FROM_WIDE = mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187);
/** Light to the linear value of a colour on the screen. */
vec3 toned(vec3 c) {
  c = AGX_IN * (TO_WIDE * c);
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 c2 = c * c, c4 = c2 * c2;
  c = 15.5 * c4 * c2 - 40.14 * c4 * c + 31.96 * c4 - 6.868 * c2 * c + 0.4298 * c2 + 0.1191 * c - 0.00232;
  c = pow(max(AGX_OUT * c, 0.0), vec3(2.2));
  return clamp(FROM_WIDE * c, 0.0, 1.0);
}
vec4 shown(vec3 c) { return vec4(mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0); }`;

export const SEEN = /* glsl */ `
uniform sampler2D picture, glow, light, depth;
uniform vec4 span;
uniform vec3 eye, colour, lamp, ahead;
uniform vec2 screen;
uniform float glowMax, lightMax, time, up, dusk, flicker;

/** Where a direction from the eye is on the pictures, from their top left. */
vec2 spotOf(vec3 d) { return (vec2(atan(d.x, -d.z), atan(d.y, length(d.xz))) - span.xy) * vec2(1.0, -1.0) / span.zw; }

float hash(float n) { return fract(sin(n) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float wave(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }

/** How bright the fire burns now, against how it does on average; not quite the same everywhere. */
float fire(vec2 at) {
  float side = sin(at.x * 5.0) * 0.6;
  float v = 0.55 * wave(time * 2.3 + side) + 0.3 * wave(time * 6.1 + 40.0 + side * 2.0) + 0.15 * wave(time * 13.0 + 90.0);
  return 1.0 + flicker * (v - 0.5) * 0.85;
}
vec3 decoded(vec3 c, float most) { return pow(c, vec3(2.2)) * most; }`;

/** From four corners (from the top left, clockwise) to the unit square, as a matrix for a shader. */
export function squareFrom(q: [number, number][]): Matrix3 {
  const [a, b, c, d] = q;
  const [dx1, dx2, sx] = [b[0] - c[0], d[0] - c[0], a[0] - b[0] + c[0] - d[0]];
  const [dy1, dy2, sy] = [b[1] - c[1], d[1] - c[1], a[1] - b[1] + c[1] - d[1]];
  const det = dx1 * dy2 - dx2 * dy1;
  const [g, h] = [(sx * dy2 - dx2 * sy) / det, (dx1 * sy - sx * dy1) / det];
  return new Matrix3().set(b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1], g, h, 1).invert();
}
