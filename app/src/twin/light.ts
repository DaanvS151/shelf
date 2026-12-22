/** Shader pieces shared by the room and the books, and the values that all of them follow. */
import { DataTexture, Vector2, Vector3, Vector4, type Texture } from 'three';

export type Time = 'day' | 'evening';

export const nothing = new DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
nothing.needsUpdate = true;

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
  };
}
export type Moods = ReturnType<typeof moods>;

export const colour3 = (c: readonly number[]) => new Vector3(c[0], c[1], c[2]);

export const LIGHT = /* glsl */ `
uniform float evening;
uniform sampler2D dayAround, eveningAround;
uniform vec2 aroundScale;
uniform vec4 shade;

// Light is stored as a cube root, so the dark corners have enough steps.
vec3 unpack(vec4 t, float scale) { return t.rgb * t.rgb * t.rgb * scale; }

// Sunlight is many times brighter than the rest of a room. An eye adapts; so does this.
vec3 seenLight(vec3 day, vec3 night) {
  vec3 l = mix(day, night * vec3(1.18, 1.46, 1.86), evening);
  float m = max(max(l.r, l.g), max(l.b, 1e-4));
  return l * (1.75 * (1.0 - exp(-m / 1.2)) / m);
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
