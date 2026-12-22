/** Wet ink in the air: it glistens where the nib has just been, and dries to nothing. */
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';
import { clamp, mix, type Kit } from '../kit';
import { SLANT, STROKES } from './words';

/** How wide a real nib writes: thin along its edge, thick across it. */
const NIB = 0.7;
const [THIN, THICK] = [0.085, 0.26];
const STEP = 0.06;
/** Seconds the nib is off the paper between two strokes. */
const HOP = 0.13;

interface Spot {
  at: Vector3;
  when: number;
}

const VERTEX = /* glsl */ `
attribute float side, when;
varying float vSide, vWhen;
varying vec2 vAt;
void main() {
  vSide = side;
  vWhen = when;
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform float now, dry;
varying float vSide, vWhen;
varying vec2 vAt;
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
void main() {
  float age = now - vWhen;
  if (age < 0.0) discard;
  float wet = exp(-age * 1.1);
  float round = sqrt(max(0.0, 1.0 - vSide * vSide));
  // The line stands a little proud, so light runs along its upper edge.
  float edge = pow(max(0.0, 1.0 - abs(vSide + 0.34) * 1.9), 2.0);
  float sheen = exp(-pow((vAt.x + vAt.y * 0.5 - (now - 4.7) * 16.0) * 0.55, 2.0));
  vec3 ink = mix(vec3(0.94, 0.64, 0.24), vec3(1.0, 0.80, 0.44), round * 0.7 + wet * 0.3);
  ink *= mix(0.68, 1.0, round);
  ink += vec3(1.0, 0.95, 0.82) * edge * (0.22 + 0.7 * wet + 0.8 * sheen);
  // It dries from where it began, in patches.
  float gone = smoothstep(0.0, 0.42, dry * 1.75 - vAt.x / 14.0 - 0.33 * (grain(vAt * 6.0) * 0.6 + grain(vAt * 17.0) * 0.4));
  float solid = smoothstep(1.0, 0.8, abs(vSide)) * (1.0 - gone);
  if (solid < 0.01) discard;
  gl_FragColor = vec4(ink, solid);
}`;

export class Ink {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** How many seconds the writing takes. */
  readonly long: number;
  private readonly strokes: Spot[][] = [];

  /** `speed` is in small letters per second. */
  constructor(kit: Kit, private readonly from: number, speed: number) {
    const [position, side, when, index]: number[][] = [[], [], [], []];
    let clock = from;
    for (const line of STROKES) {
      const curve = new CatmullRomCurve3(line.map(([x, y]) => new Vector3(x + y * SLANT, y, 0)), false, 'centripetal');
      const long = curve.getLength();
      const many = Math.max(3, Math.ceil(long / STEP));
      const points = curve.getSpacedPoints(many);
      const spots = points.map((at, n) => ({ at, when: clock + (n / many) * Math.max(0.06, long / speed) }));
      this.strokes.push(spots);
      clock = spots[many].when + HOP;
      points.forEach((at, n) => {
        const go = points[Math.min(many, n + 1)].clone().sub(points[Math.max(0, n - 1)]).normalize();
        const full = mix(THIN, THICK, Math.abs(Math.sin(Math.atan2(go.y, go.x) - NIB))) / 2;
        const end = (Math.min(n, many - n) * long) / many;
        const wide = Math.max(0.012, full * Math.sqrt(1 - (1 - clamp(end / full)) ** 2)); // round ends
        for (const s of [-1, 0, 1]) {
          position.push(at.x + go.y * s * wide, at.y - go.x * s * wide, s ? 0 : wide * 0.4);
          side.push(s);
          when.push(spots[n].when);
        }
        const a = position.length / 3 - 6;
        if (n) index.push(a, a + 1, a + 4, a, a + 4, a + 3, a + 1, a + 2, a + 5, a + 1, a + 5, a + 4);
      });
    }
    this.long = clock - HOP - from;
    const geometry = kit.keep(new BufferGeometry());
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('side', new BufferAttribute(new Float32Array(side), 1));
    geometry.setAttribute('when', new BufferAttribute(new Float32Array(when), 1));
    geometry.setIndex(index);
    const material = kit.keep(new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide, transparent: true, depthWrite: false, uniforms: { now: { value: 0 }, dry: { value: 0 } } }));
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 4;
  }

  /** The end of the line at time `t`; between two strokes the nib makes a small hop. */
  nib(t: number, out: Vector3): Vector3 {
    let before = this.strokes[0][0];
    if (t <= this.from) return out.copy(before.at);
    for (const spots of this.strokes) {
      const [first, last] = [spots[0], spots[spots.length - 1]];
      if (t < first.when) {
        const share = (t - before.when) / (first.when - before.when);
        out.lerpVectors(before.at, first.at, share * share * (3 - 2 * share));
        out.z = 0.55 * Math.sin(Math.PI * share);
        return out;
      }
      if (t <= last.when) {
        const place = ((t - first.when) / (last.when - first.when)) * (spots.length - 1);
        const n = Math.min(spots.length - 2, Math.floor(place));
        return out.lerpVectors(spots[n].at, spots[n + 1].at, place - n);
      }
      before = last;
    }
    return out.copy(before.at);
  }

  show(t: number, dry: number) {
    this.mesh.visible = t > this.from && dry < 1;
    this.mesh.material.uniforms.now.value = t;
    this.mesh.material.uniforms.dry.value = dry;
  }
}
