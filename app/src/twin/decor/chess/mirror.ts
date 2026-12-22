/** What the lacquer of the table shows of the men: the same men upside down below it, faint, and gone a little higher up. */
import { BackSide, ShaderMaterial, type Texture } from 'three';
import { LIGHT } from '../../light';
import type { Kit } from '../kit';

const VERTEX = /* glsl */ `
attribute vec4 color;
varying vec2 vUv;
varying vec3 at, eye, tint;
varying float up;
void main() {
  vUv = uv;
  tint = color.rgb * instanceColor * mix(0.4, 1.0, color.a);
  at = (instanceMatrix * vec4(position, 1.0)).xyz;
  up = normalize(mat3(instanceMatrix) * normal).y;
  at.y = -at.y;
  eye = (cameraPosition - modelMatrix[3].xyz) * mat3(modelMatrix);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform vec3 dayOpen, eveningOpen;
uniform float edge, solid, aside;
varying vec2 vUv;
varying vec3 at, eye, tint;
varying float up;
${LIGHT}
void main() {
  // Only where the eye meets the table on its way to it.
  vec3 on = mix(eye, at, eye.y / max(eye.y - at.y, 1e-4));
  if (at.y > 0.0 || eye.y < 0.0 || max(abs(on.x), abs(on.z)) > edge) discard;
  float low = 1.0 - normalize(eye - on).y; // seen from low down, lacquer is a mirror
  vec3 light = seenLight(dayOpen, eveningOpen) * (0.75 + 0.35 * up);
  gl_FragColor = vec4(texture2D(map, vUv).rgb * tint * light, solid * (1.0 - aside) * (0.14 + 0.6 * low * low * low) * exp(at.y * 20.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function lacquer(kit: Kit, map: Texture, edge: number): ShaderMaterial {
  const { mood, spines } = kit.where;
  return kit.keep(
    new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { ...mood, map: { value: map }, dayOpen: { value: spines.open.day }, eveningOpen: { value: spines.open.evening }, edge: { value: edge }, solid: { value: 1 } },
      side: BackSide, // upside down, so inside out
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
}
