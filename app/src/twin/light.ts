/** Shader pieces shared by the room and the books, and the values that all of them follow. */
import { DataTexture, ShaderChunk, Vector2, Vector3, Vector4, type Texture } from 'three';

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

/** One set for a whole scene: change a value here and every surface follows. */
export function moods() {
  return {
    evening: { value: 0 },
    dayAround: { value: nothing as Texture },
    eveningAround: { value: nothing as Texture },
    aroundScale: { value: new Vector2(1, 1) },
    /** The shadow of the book in your hand: x, y, reach, strength. */
    shade: { value: new Vector4(0, 0, 1, 0) },
    /** How far furniture before the bookcase has stepped aside. */
    aside: { value: 0 },
    /** 1: right before a shelf, where the eye gets used to the dusk. */
    near: { value: 0 },
  };
}
export type Moods = ReturnType<typeof moods>;

export const colour3 = (c: readonly number[]) => new Vector3(c[0], c[1], c[2]);

export const LIGHT = /* glsl */ `
uniform float evening, near;
uniform sampler2D dayAround, eveningAround;
uniform vec2 aroundScale;
uniform vec4 shade;

// Light is stored as a cube root, so the dark corners have enough steps.
vec3 unpack(vec4 t, float scale) { return t.rgb * t.rgb * t.rgb * scale; }

// Sunlight is many times brighter than the rest of a room, and a corner many times darker. An eye
// adapts to both; so does this.
vec3 seenLight(vec3 day, vec3 night) {
  vec3 l = mix(day, night * vec3(1.18, 1.46, 1.86), evening);
  float m = max(max(l.r, l.g), max(l.b, 1e-4));
  // In the evening it adapts less: round the lamp it is light, and further away it is evening.
  float dusk = evening * (1.0 - 0.75 * near);
  return l * (mix(1.75, 1.68, dusk) * (1.0 - exp(-pow(m / mix(1.2, 1.4, dusk), mix(0.78, 1.04, dusk)))) / m);
}

vec3 mirror(vec3 d, float blur) {
  vec2 at = vec2(0.5 + atan(d.x, -d.z) * 0.15915494, 0.5 + asin(clamp(d.y, -1.0, 1.0)) * 0.31830989);
  return mix(unpack(textureLod(dayAround, at, blur), aroundScale.x),
             unpack(textureLod(eveningAround, at, blur), aroundScale.y) * vec3(1.18, 1.46, 1.86), evening);
}

float shadeAt(vec3 p) {
  vec2 away = (p.xy - shade.xy) / shade.z;
  return 1.0 - shade.w * exp(-dot(away, away) * 2.2) * smoothstep(0.35, 0.0, abs(p.z));
}
`;

/** Gold on a spine is a colour in its picture; here it becomes metal. Needs LIGHT. `printed` is linear. */
export const GOLD = /* glsl */ `
vec3 gilded(vec3 seen, vec3 printed, vec3 n, vec3 v, float lit) {
  float gold = smoothstep(1.9, 3.4, printed.r / (printed.b + 0.012)) * smoothstep(0.52, 0.72, printed.g / (printed.r + 0.001)) * smoothstep(0.1, 0.3, printed.r);
  vec3 shine = mirror(reflect(-v, n), 2.6) * vec3(1.0, 0.78, 0.42);
  return mix(seen, seen * 0.62 + shine * 0.7 * lit, gold);
}
`;
