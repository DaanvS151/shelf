/** The soft shadows of the men: each is a pill on the wood, from under the foot to where the light throws the head. */
import { DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { Kit } from '../kit';

const VERTEX = /* glsl */ `
attribute vec4 pill; // length, height of either end above the wood, radius of the foot
attribute float dark;
varying vec2 at;
varying vec4 how;
varying vec4 spot; // where it falls, and how far before the bookcase
varying float much;
void main() {
  how = pill;
  much = dark;
  float soft = pill.w * 1.5 + max(pill.y, pill.z) * 0.4;
  at = vec2(mix(-soft, pill.x + soft, position.x + 0.5), position.y * 2.0 * soft);
  spot = instanceMatrix * vec4(at.x, 0.0, at.y, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * spot;
  spot.w = (modelMatrix * spot).z;
}`;

const FRAGMENT = /* glsl */ `
uniform float solid, edge, aside;
varying vec2 at;
varying vec4 how, spot;
varying float much;
void main() {
  // Not past the edge of the table, or of a shelf.
  if (spot.y < 0.002 ? max(abs(spot.x), abs(spot.z)) > edge : spot.w > -0.0005) discard;
  float along = clamp(at.x / max(how.x, 1e-4), 0.0, 1.0);
  float high = mix(how.y, how.z, along);
  float wide = how.w * mix(0.95, 0.5, along);
  float soft = 0.0015 + high * 0.36; // the light is no point, so further up the edge is softer
  float thrown = (1.0 - smoothstep(wide - soft, wide + soft, length(vec2(at.x - along * how.x, at.y)))) / (1.0 + high * 14.0);
  float under = (1.0 - smoothstep(how.w * 0.8, how.w * 1.45, length(at))) * (1.0 - smoothstep(0.0, 0.014, how.y));
  gl_FragColor = vec4(0.0, 0.0, 0.0, (1.0 - (1.0 - 0.62 * thrown) * (1.0 - 0.5 * under)) * much * solid * (spot.y < 0.002 ? 1.0 - aside : 1.0));
}`;

export class Shadows {
  readonly mesh: InstancedMesh;
  readonly material: ShaderMaterial;
  private readonly pills: InstancedBufferAttribute;
  private readonly dark: InstancedBufferAttribute;

  constructor(kit: Kit, count: number, edge: number) {
    const flat = kit.keep(new PlaneGeometry(1, 1));
    this.pills = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.dark = new InstancedBufferAttribute(new Float32Array(count), 1);
    flat.setAttribute('pill', this.pills).setAttribute('dark', this.dark);
    this.material = kit.keep(new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { solid: { value: 1 }, edge: { value: edge }, aside: kit.where.mood.aside }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: DoubleSide }));
    this.mesh = kit.keep(new InstancedMesh(flat, this.material, count));
    this.mesh.frustumCulled = false;
  }

  /** @param light the way to the light, from here. */
  set(n: number, foot: Vector3, head: Vector3, floor: number, radius: number, light: Vector3, dark: number) {
    const fall = (p: Vector3, into: Vector3) => into.copy(p).addScaledVector(light, (floor - p.y) / Math.max(light.y, 0.2)).setY(floor);
    fall(foot, a);
    fall(head, b);
    const long = b.sub(a).length();
    if (long > 1e-5) b.divideScalar(long);
    else b.set(1, 0, 0);
    a.y += 0.0005;
    this.mesh.setMatrixAt(n, place.makeBasis(b, up, across.crossVectors(b, up)).setPosition(a));
    this.pills.setXYZW(n, long, Math.max(0, foot.y - floor), Math.max(0, head.y - floor), radius);
    this.dark.setX(n, dark);
  }

  done() {
    this.mesh.instanceMatrix.needsUpdate = this.pills.needsUpdate = this.dark.needsUpdate = true;
  }
}
const [a, b, across, up] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(0, 1, 0)];
const place = new Matrix4();
