/** The shape of a book that can open: one unit in every direction, the spine at z = 0, and two halves that turn round it. */
import { BufferAttribute, type InstancedBufferGeometry } from 'three';

const PARTS = 5; // a cover bends in so many places
/** The halves meet in the middle; so little beside it says which half a corner belongs to. */
const INNER = 1e-4;

/** `face`: 0 spine, 1 front cover, 2 back cover, 3 head, 4 tail, 5 fore edge, 6 the pages where it is open. */
export function wingedBook(geometry: InstancedBufferGeometry): InstancedBufferGeometry {
  const [position, face, index]: number[][] = [[], [], []];
  const corner = (p: number[], f: number) => (position.push(...p), face.push(f), face.length - 1);
  const quad = (corners: number[][], f: number, turned: boolean) => {
    const [a, b, c, d] = corners.map((p) => corner(p, f));
    index.push(...(turned ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
  };
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const x = i / steps - 0.5;
    corner([x, -0.5, 0], 0);
    corner([x, 0.5, 0], 0);
    if (i) index.push(2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i - 1);
  }
  const h = 0.5;
  for (const side of [1, -1]) {
    const [out, in_, left] = [h * side, INNER * side, side < 0];
    for (let i = 0; i < PARTS; i++) {
      const [a, b] = [-i / PARTS, -(i + 1) / PARTS];
      quad([[out, -h, a], [out, -h, b], [out, h, b], [out, h, a]], side > 0 ? 1 : 2, left);
      quad([[in_, h, a], [out, h, a], [out, h, b], [in_, h, b]], 3, left);
      quad([[in_, -h, b], [out, -h, b], [out, -h, a], [in_, -h, a]], 4, left);
      quad([[in_, -h, b], [in_, -h, a], [in_, h, a], [in_, h, b]], 6, left);
    }
    quad([[out, -h, -1], [in_, -h, -1], [in_, h, -1], [out, h, -1]], 5, left);
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('face', new BufferAttribute(new Float32Array(face), 1));
  geometry.setIndex(index);
  return geometry;
}

/** Opens it, for a shader: `size` in metres from its middle, `n` its normal, `dims` its thickness, height and depth. */
export const OPENED = /* glsl */ `
void opened(inout vec3 size, inout vec3 n, vec3 at, vec3 dims, vec2 wings) {
  // Each half turns round its own edge of the spine, and bends on the way to its end.
  float side = sign(at.x);
  float far = -at.z * dims.z;
  float k = wings.y / dims.z;
  float a = wings.x, b = a + k * far;
  vec2 run = abs(k) > 0.01 ? vec2(cos(a) - cos(b), sin(a) - sin(b)) / k : far * vec2(sin(a), -cos(a));
  float in_ = (0.5 - abs(at.x)) * dims.x; // how far inside of the cover
  float c = cos(b), s = sin(b);
  vec2 on = vec2(dims.x * 0.5, 0.0) + run - in_ * vec2(c, s);
  on.x -= in_ * (1.0 - c) * exp(-far * 40.0); // the pages stay together at the back
  size = vec3(on.x * side, size.y, on.y + dims.z * 0.5);
  n = vec3(c * n.x - s * n.z * side, n.y, s * n.x * side + c * n.z);
}`;
