/**
 * The light that falls round what was found: a pool of it on the shelf for each find, and dusk over the rest of the bookcase.
 *
 * One sheet just before the front of the shelves, drawn only while something is found. How light it is where stands in a
 * small picture that is made here, so one find costs the graphics chip as much as sixty. The sheet keeps back a part of
 * what is behind it, less in a pool, and lays a little warmth over that.
 */
import { CustomBlending, DataTexture, LinearFilter, Mesh, OneFactor, PlaneGeometry, RedFormat, ShaderMaterial, SrcAlphaFactor } from 'three';
import type { Moods } from './light';

/** Something found on the shelves: its middle, and how wide and high it is, in metres. */
export interface Find {
  x: number;
  y: number;
  wide: number;
  high: number;
}

const SIDE = 128; // dots
const ROUND = 0.12; // metres that the sheet goes on round the bookcase, to end softly
const WIDE = 0.075; // how far light falls beside a find, as the sigma of a bell
const TALL = 0.05; // and over and under it
const QUICK = 7; // how fast it comes and goes, as books do
const DONE = 0.004;

/** How light it is on each dot, from 0 to 1. Pools that meet flow together: many books in a row are no lighter than one. */
export function poolsOf(finds: Find[], width: number, height: number, side = SIDE): Float32Array {
  const dark = new Float32Array(side * side).fill(1);
  const [w, h] = [(width + 2 * ROUND) / side, (height + 2 * ROUND) / side];
  const dot = (metres: number, size: number) => Math.min(side - 1, Math.max(0, Math.round((metres + ROUND) / size - 0.5)));
  for (const { x, y, wide, high } of finds) {
    const [across, up] = [Math.hypot(WIDE, wide * 0.6), Math.hypot(TALL, high * 0.55)];
    for (let j = dot(y - 3 * up, h); j <= dot(y + 3 * up, h); j++) {
      for (let i = dot(x - 3 * across, w); i <= dot(x + 3 * across, w); i++) {
        const [dx, dy] = [((i + 0.5) * w - ROUND - x) / across, ((j + 0.5) * h - ROUND - y) / up];
        dark[j * side + i] *= 1 - 0.94 * Math.exp(-(dx * dx + dy * dy) / 2);
      }
    }
  }
  return dark.map((d) => 1 - d);
}

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() { vAt = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;

const FRAGMENT = /* glsl */ `
uniform sampler2D pools;
uniform vec2 size;
uniform float dusk, swell, near, few;
varying vec2 vAt;
void main() {
  float lit = texture2D(pools, vAt).r;
  // From across the room a book is a few dots wide: then the light round it is what you see, and it reaches further.
  float far = (1.0 - near) * few;
  lit = pow(lit, 1.0 - 0.55 * far);
  vec2 rim = min(vAt, 1.0 - vAt) * size / float(${2 * ROUND});
  float there = dusk * smoothstep(0.0, 1.0, min(rim.x, rim.y));
  float grain = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; // no rings in so soft a light
  gl_FragColor = vec4(vec3(0.27, 0.165, 0.07) * pow(lit, 1.5) * there * (1.0 + 0.7 * far + 0.5 * swell) + grain * there, 1.0 - 0.42 * there * (1.0 - lit));
}`;

export class Pool {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly now = new Float32Array(SIDE * SIDE);
  private aim: Float32Array = new Float32Array(SIDE * SIDE);
  private readonly dots = new Uint8Array(SIDE * SIDE);
  private readonly picture = new DataTexture(this.dots, SIDE, SIDE, RedFormat);
  private fades = false;
  /** Among many finds each needs less light round it to be seen, or the bookcase drowns in it. */
  private readonly few = { value: 1 };

  constructor(mood: Moods, private readonly unit: { width: number; height: number }) {
    const [wide, high] = [unit.width + 2 * ROUND, unit.height + 2 * ROUND];
    this.picture.magFilter = this.picture.minFilter = LinearFilter;
    const material = new ShaderMaterial({
      uniforms: { dusk: mood.dusk, swell: mood.swell, near: mood.near, few: this.few, pools: { value: this.picture }, size: { value: [wide, high] } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: SrcAlphaFactor,
    });
    this.mesh = new Mesh(new PlaneGeometry(wide, high), material);
    this.mesh.position.set(unit.width / 2, unit.height / 2, 0.003);
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  /** Lays the light round these. */
  lay(finds: Find[]) {
    this.few.value = 1 / (1 + finds.length / 24);
    this.aim = poolsOf(finds, this.unit.width, this.unit.height);
    // From nothing it is there at once, and comes with the dusk.
    if (!this.mesh.visible) this.now.set(this.aim);
    this.fades = true;
  }

  /** From one search to the next the light goes along. Says whether it still does. */
  step(dt: number, dusk: number): boolean {
    this.mesh.visible = dusk > 0;
    if (!this.fades) return false;
    const much = 1 - Math.exp(-dt * QUICK);
    let most = 0;
    for (let n = 0; n < this.now.length; n++) {
      const off = this.aim[n] - this.now[n];
      most = Math.max(most, Math.abs(off));
      this.now[n] += off * much;
    }
    this.fades = most > DONE;
    if (!this.fades) this.now.set(this.aim);
    this.now.forEach((v, n) => (this.dots[n] = Math.round(v * 255)));
    this.picture.needsUpdate = true;
    return this.fades;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.picture.dispose();
  }
}
