/** The mist, and the light in it: soft layers that fray as they get older, with a bow of colours in the fine drops. */
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { chance, mix, smooth, type Kit } from '../kit';

/** One layer: when it leaves, where to, how far and how large it grows. */
interface Layer {
  born: number;
  way: Vector3;
  far: number;
  size: number;
  angle: number;
  turns: number;
  fades: number;
}

const BORN = 0.34;

export class Mist {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly layers: Layer[];
  private readonly place: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;

  /** `wide`: how far it comes, in metres. */
  constructor(kit: Kit, count: number, wide: number) {
    this.layers = Array.from({ length: count }, (_, n) => {
      const [a, b, c, d] = [chance(n), chance(n + 0.31), chance(n + 0.57), chance(n + 0.83)];
      const round = a * Math.PI * 2;
      const open = 0.34 * Math.sqrt(b);
      return {
        born: (n / count) * BORN,
        way: new Vector3(Math.cos(round) * open * 1.25, Math.sin(round) * open + 0.16, 1).normalize(),
        far: wide * mix(0.42, 1, c),
        size: wide * mix(0.42, 0.78, d),
        angle: a * 9,
        turns: (b - 0.5) * 0.9,
        fades: mix(1.8, 3.3, (c + d) / 2),
      };
    });
    const quad = kit.keep(new InstancedBufferGeometry());
    const plane = new PlaneGeometry(1, 1);
    quad.setAttribute('position', plane.getAttribute('position'));
    quad.setIndex(plane.getIndex());
    quad.instanceCount = count;
    this.place = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
    this.look = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
    quad.setAttribute('place', this.place);
    quad.setAttribute('look', this.look);
    const { mood, from } = kit.where;
    const material = kit.keep(
      new ShaderMaterial({
        uniforms: {
          evening: mood.evening,
          dayFrom: { value: from.day },
          eveningFrom: { value: from.evening },
          cloud: { value: kit.drawn(128, 128, lumps, false) },
          middle: { value: new Vector3(0.04, -0.12, 0.72).multiplyScalar(wide) },
          round: { value: new Vector2(0.4 * wide, 0.19 * wide) },
          bow: { value: 0 },
        },
        vertexShader: /* glsl */ `
attribute vec4 place; // x, y, z, size
attribute vec3 look;  // turned, how dense, how frayed
uniform vec3 dayFrom, eveningFrom, middle;
uniform float evening;
varying vec2 vAt, vUv, vLook, vBow;
varying vec3 vLight;
void main() {
  vec4 at = modelViewMatrix * vec4(place.xyz, 1.0);
  vec3 w = (modelMatrix * vec4(place.xyz, 1.0)).xyz;
  vLight = normalize(mat3(viewMatrix) * (mix(dayFrom, eveningFrom, evening) - w));
  float c = cos(look.x), s = sin(look.x);
  vAt = position.xy * 2.0;
  vUv = mat2(c, s, -s, c) * position.xy * 0.7 + 0.5;
  vLook = look.yz;
  at.xy += position.xy * place.w;
  vBow = at.xy - (modelViewMatrix * vec4(middle, 1.0)).xy;
  gl_Position = projectionMatrix * at;
}`,
        fragmentShader: /* glsl */ `
uniform sampler2D cloud;
uniform float evening, bow;
uniform vec2 round; // the bow: how far from its middle it starts, and how broad it is
varying vec2 vAt, vUv, vLook, vBow;
varying vec3 vLight;
float hill(float x, float at, float wide) { float d = (x - at) / wide; return exp(-d * d); }
void main() {
  float inside = 1.0 - dot(vAt, vAt);
  if (inside <= 0.0) discard;
  vec2 lump = texture2D(cloud, vUv).rg;
  float thick = inside * (0.25 + 1.25 * lump.r);
  float a = smoothstep(vLook.y, vLook.y + 0.8, thick) * vLook.x;
  // Lit as if it were round and lumpy: bright where the light comes from.
  vec3 n = normalize(vec3(vAt + (lump - 0.5) * 1.5, sqrt(inside) + 0.2));
  float lit = smoothstep(-0.4, mix(0.95, 1.1, evening), dot(n, vLight));
  vec3 bright = mix(vec3(0.98, 0.97, 0.95), vec3(0.96, 0.84, 0.70), evening);
  vec3 dim = mix(vec3(0.34, 0.44, 0.56), vec3(0.36, 0.31, 0.36), evening);
  vec3 seen = mix(dim, bright, lit);
  // Violet inside, red outside; in the evening it is paler, with some silver in it.
  float s = (length(vBow) - round.x) / round.y;
  vec3 c = vec3(hill(s, 0.80, 0.22) + 0.38 * hill(s, 0.06, 0.13), hill(s, 0.53, 0.19), hill(s, 0.24, 0.20));
  c = mix(c, vec3(0.80, 0.90, 1.10) * hill(s, 0.5, 0.27) * 0.8, evening * 0.3);
  float shown = 0.5 * bow * smoothstep(-0.12, 0.24, s) * smoothstep(1.18, 0.8, s) * smoothstep(1.75, 0.7, abs(atan(vBow.x, vBow.y)));
  seen = mix(seen, seen * 0.42 + c * 0.85, shown);
  gl_FragColor = vec4(seen, min(1.0, a * (mix(1.0, 0.78, evening) + 0.5 * shown)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh = new Mesh(quad, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }

  /** The cloud `t` seconds after the puff; `there` below 1 takes it away sooner. */
  draw(t: number, there: number): boolean {
    let any = false;
    this.layers.forEach((l, n) => {
      const age = t - l.born;
      const life = age / l.fades;
      const on = age > 0 && life < 1 && there > 0;
      any ||= on || age <= 0;
      const gone = 1 - Math.exp(-3.4 * Math.max(0, age));
      const far = l.far * gone;
      const drift = Math.max(0, age) * 0.012;
      this.place.setXYZW(n, l.way.x * far + drift, l.way.y * far + drift * (1.4 - age), l.way.z * far, on ? mix(0.012, l.size, 1 - Math.exp(-2.6 * age)) : 0);
      this.look.setXYZ(n, l.angle + l.turns * age, 0.5 * smooth(0, 0.12, age) * mix(1, 0.72, gone) * (1 - smooth(0.7, 1, life)) * there, 0.75 * smooth(0.25, 1, life));
    });
    this.place.needsUpdate = this.look.needsUpdate = true;
    this.mesh.visible = any;
    return any;
  }

  /** How much of the bow is seen. */
  set bow(much: number) {
    this.mesh.material.uniforms.bow.value = much;
  }

  /** Somewhere in the cloud, for what is born there. */
  spot(n: number, out: Vector3): Vector3 {
    const l = this.layers[Math.floor(chance(n) * this.layers.length)];
    return out.copy(l.way).multiplyScalar(l.far * mix(0.75, 1, chance(n + 0.4)));
  }
}

/** Soft lumps, large and small, in two different patterns. */
function lumps(pen: CanvasRenderingContext2D) {
  const size = pen.canvas.width;
  const image = pen.createImageData(size, size);
  const layers = [4, 8, 16, 32].map((cells, n) => ({ cells, much: 0.52 / 1.9 ** n }));
  // Every height is needed hundreds of times: work it out once.
  const heights = new Map(layers.flatMap(({ cells }) => [0, 4001].map((seed) => [cells + seed, Float32Array.from({ length: cells * cells }, (_, n) => chance(n + cells * 77 + seed))] as const)));
  const at = (cells: number, x: number, y: number, seed: number) => heights.get(cells + seed)![(x % cells) + (y % cells) * cells];
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [(i % size) / size, Math.floor(i / size) / size];
    for (const [c, seed] of [[0, 0], [1, 4001]] as const) {
      let v = 0;
      for (const { cells, much } of layers) {
        const [u, w] = [x * cells, y * cells];
        const [a, b] = [Math.floor(u), Math.floor(w)];
        const [s, t] = [smooth(0, 1, u - a), smooth(0, 1, w - b)];
        v += much * mix(mix(at(cells, a, b, seed), at(cells, a + 1, b, seed), s), mix(at(cells, a, b + 1, seed), at(cells, a + 1, b + 1, seed), s), t);
      }
      image.data[i * 4 + c] = Math.min(255, Math.max(0, (v - 0.22) * 1.75 * 255));
    }
    image.data[i * 4 + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
}
