/** Shader pieces shared by the room and the books, and the values that all of them follow. */
import { DataTexture, ShaderChunk, Vector2, Vector3, Vector4, type Texture } from 'three';
import { skies } from './hours';
import { probing } from './probes';

/** The two pictures that are kept of a room (see lib/view.ts). */
export type Time = 'day' | 'evening';

export const nothing = new DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
nothing.needsUpdate = true;

/**
 * How bright light becomes a colour on the screen (three's CustomToneMapping): as its neutral one,
 * but without taking the darkest channel away. That turned the dark inside of a shelf into a hole
 * and dark blue into ink.
 */
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  /* glsl */ `
vec3 CustomToneMapping(vec3 color) {
  color *= toneMappingExposure;
  float x = min(color.r, min(color.g, color.b));
  color -= 0.25 * (x < 0.08 ? x - 6.25 * x * x : 0.04);
  float peak = max(color.r, max(color.g, color.b));
  if (peak < 0.76) return color;
  float newPeak = 1.0 - 0.0576 / (peak - 0.52);
  return mix(color * newPeak / peak, vec3(newPeak), 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0));
}`,
);

/** For the shots that make a photo of the picture at rest (see settle.ts). */
export const shot = { crisp: { value: 0 }, stray: { value: new Vector2() } };

/** One set for a whole scene: change a value here and every surface follows. */
export function moods() {
  return {
    ...skies(),
    ...probing(),
    evening: { value: 0 },
    /** Two, divided by how many pixels high the picture is. */
    pixel: { value: 0.0015 },
    /** The room all round, for what mirrors it: from where it was taken, and the walls it is painted on. */
    around: { value: nothing as Texture },
    aroundAt: { value: new Vector3(0, 1.25, 1) },
    roomLow: { value: new Vector3(-50, -50, -50) },
    roomHigh: { value: new Vector3(50, 50, 50) },
    /** The light on the front of the shelves. */
    front: { value: nothing as Texture },
    /** And just above the floor. */
    floor: { value: nothing as Texture },
    unitSize: { value: new Vector2(1, 1) },
    /** The shadow of the book in your hand: x, y, reach, strength. */
    shade: { value: new Vector4(0, 0, 1, 0) },
    /** How far a thing before the bookcase has stepped aside: each has its own (see room.ts). */
    aside: { value: 0 },
    /** 1: right before a shelf, where the eye gets used to the dusk. */
    near: { value: 0 },
    /** 1: something was found, and the light of the room goes down for the lamp on that. */
    dusk: { value: 0 },
    /** That lamp glows a little brighter, once, when you are there. */
    swell: { value: 0 },
    ...shot,
  };
}
export type Moods = ReturnType<typeof moods>;
/** What is mirrored in one part of the room: the values of `moods` that differ there. */
export type Mirrored = Pick<Moods, 'around' | 'aroundAt' | 'roomLow' | 'roomHigh'>;

export const colour3 = (c: readonly number[]) => new Vector3(c[0], c[1], c[2]);

/** Where the sun comes in: through the panes of a window, past its bars, and past whatever stands in the way. */
export const SUN = /* glsl */ `
uniform vec3 sun, sunWay, windowAt, windowAcross, windowUp, panes;
uniform vec2 windowSize, bars;
uniform vec4 gateWood, gateStep; // half a bar, where the leaves meet, the wood there, the frame; on both sides the first bar and how far apart they are

/** How much of the sun's face is seen from here through the window; \`far\` is the way to it. */
float throughWindow(vec3 p, out float far) {
  vec3 inwards = cross(windowAcross, windowUp);
  far = dot(windowAt - p, inwards) / dot(sunWay, inwards);
  if (far < 0.0) return 0.0;
  vec3 q = p + sunWay * far - windowAt;
  vec2 at = vec2(dot(q, windowAcross), dot(q, windowUp));
  float soft = 0.004 + 0.011 * far; // the sun is no point: further from the window its edge is softer
  vec2 rim = clamp(min(at, windowSize - at) / soft + 0.5, 0.0, 1.0);
  if (rim.x * rim.y == 0.0) return 0.0;
  vec2 wood = abs(fract(at / panes.xy - 0.5) - 0.5) * panes.xy;
  rim *= clamp((wood - panes.z) / soft + 0.5, 0.0, 1.0);
  if (bars.x > 0.0) {
    vec2 slant = at.x + vec2(0.72, -0.72) * at.y;
    vec2 off = abs(fract(slant / bars.x) - 0.5) * bars.x * 0.81;
    vec2 dark = min(bars.y * 1.6 / soft, 1.0) * smoothstep(soft + bars.y, 0.0, off);
    rim *= 1.0 - dark;
  }
  if (gateWood.x > 0.0) {
    vec2 step_ = at.x < gateWood.y ? gateStep.xy : gateStep.zw;
    float upright = abs(fract((at.x - step_.x) / step_.y - 0.5) - 0.5) * step_.y - gateWood.x;
    float edge = min(min(at.x, windowSize.x - at.x), windowSize.y - at.y) - gateWood.w;
    rim *= clamp(vec2(min(upright, edge), abs(at.x - gateWood.y) - gateWood.z) / soft + 0.5, 0.0, 1.0);
  }
  return rim.x * rim.y;
}
`;

export const LIGHT = /* glsl */ `
uniform float evening, near, crisp, swell;
uniform vec2 stray;
uniform sampler2D around;
uniform vec3 aroundAt, roomLow, roomHigh;
uniform vec4 shade;
uniform vec3 eye;
uniform highp sampler2DShadow sunMap;
uniform mat4 toSun;
uniform vec2 sunTurn;
${SUN}
// Near a lamp or a window it is many times brighter than in a corner. An eye adapts to that; so does
// this, and right before a shelf it does so more.
vec3 seenLight(vec3 l) {
  float m = max(max(l.r, l.g), max(l.b, 1e-4));
  vec3 e = mix(eye, vec3(1.75, 1.2, 0.78), 0.75 * near);
  return l * (e.x * (1.0 - exp(-pow(m / e.y, e.z))) / m);
}

/** The sun on this spot, however it faces it. */
vec3 sunAt(vec3 p, vec3 n) {
  if (sun.r + sun.b < 0.001) return vec3(0.0);
  float far;
  float through = throughWindow(p, far);
  if (through < 0.004) return vec3(0.0);
  vec3 at = (toSun * vec4(p + n * 0.004, 1.0)).xyz;
  vec2 dot_ = sunTurn * (0.9 + 0.9 * far) / 1024.0; // further from the window an edge is softer
  float open = texture(sunMap, at + vec3(dot_.x, dot_.y, 0.0)) + texture(sunMap, at + vec3(-dot_.y, dot_.x, 0.0)) + texture(sunMap, at + vec3(-dot_.x, -dot_.y, 0.0)) + texture(sunMap, at + vec3(dot_.y, -dot_.x, 0.0));
  return sun * through * open * 0.25;
}

/** What is mirrored in this direction: seen from \`p\`, it lies on the walls of the room. */
vec3 mirror(vec3 p, vec3 d, float blur) {
  vec3 far = max((roomLow - p) / d, (roomHigh - p) / d);
  d = normalize(p + d * max(min(far.x, min(far.y, far.z)), 0.0) - aroundAt);
  vec2 at = vec2(0.5 + atan(d.x, -d.z) * 0.15915494, 0.5 + asin(clamp(d.y, -1.0, 1.0)) * 0.31830989);
  return textureLod(around, at, blur).rgb;
}

/**
 * A small warm lamp above and before what was found. It lights colours, but also draws a soft shine on what is black:
 * a dark cover has no colour to light up, and is seen by that alone.
 */
vec3 underLamp(vec3 base, vec3 n, vec3 v) {
  const vec3 warm = vec3(1.0, 0.76, 0.46);
  vec3 l = vec3(0.0, 0.64, 0.77);
  float falls = 0.3 + 0.7 * max(dot(n, l), 0.0);
  float shine = pow(max(dot(n, normalize(l + v)), 0.0), 9.0);
  return (warm * base * falls * 1.1 + vec3(0.16, 0.1, 0.045) * shine) * (1.0 + 0.45 * swell);
}

float shadeAt(vec3 p) {
  vec2 away = (p.xy - shade.xy) / shade.z;
  return 1.0 - shade.w * exp(-dot(away, away) * 2.2) * smoothstep(0.35, 0.0, abs(p.z));
}
`;

/** Gold on a spine is a colour in its picture; here it becomes metal. Needs LIGHT. `printed` is linear. */
export const GOLD = /* glsl */ `
vec3 gilded(vec3 seen, vec3 printed, vec3 p, vec3 n, vec3 v, float lit) {
  float gold = smoothstep(1.9, 3.4, printed.r / (printed.b + 0.012)) * smoothstep(0.52, 0.72, printed.g / (printed.r + 0.001)) * smoothstep(0.1, 0.3, printed.r);
  vec3 shine = mirror(p, reflect(-v, n), 2.6) * vec3(1.0, 0.78, 0.42);
  return mix(seen, seen * 0.62 + shine * 0.7 * lit, gold);
}
`;
