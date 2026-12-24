/**
 * Light for everything without a light map: a grid of points through the room, each with the light
 * that falls on the six sides of a tiny cube there. A book, a chair or the book in your hand asks
 * the nearest points, so it belongs where it stands, wherever somebody puts it.
 *
 * Every source of light has a grid of its own (baked, or estimated); they are added here for the hour it is.
 */
import { ClampToEdgeWrapping, Data3DTexture, DataUtils, FloatType, HalfFloatType, LinearFilter, RGBAFormat, Vector3, Vector4, type DataTexture } from 'three';

export type Three = [number, number, number];
/** How much of each source shines, by its name. */
export type Shares = Map<string, Three>;

export interface Grid {
  size: [across: number, up: number, deep: number];
  /** The first point and the last, across and up. */
  low: [number, number];
  high: [number, number];
  /** How deep they stand: the first, the step to the next, and how those steps grow. */
  deep: [first: number, step: number, grows: number];
}

/** The sides of a point's cube, in the order they are kept in. */
export const SIDES: Three[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** The same light everywhere, from each of the six sides. */
export function evenly(sides: Three[]): Data3DTexture {
  const texture = new Data3DTexture(new Float32Array(sides.flatMap((s) => [...s, 1])), 1, 1, 6);
  texture.type = FloatType;
  texture.needsUpdate = true;
  return texture;
}

const nowhere = evenly(SIDES.map(() => [0.3, 0.3, 0.3]));

export const probing = () => ({
  probes: { value: nowhere },
  /** The first point, and one over the way to the last. */
  probeBox: { value: new Vector4(0, 0, 1, 1) },
  probeDeep: { value: new Vector3(0, 1, 1) },
  /** Only the sources that nobody has baked: the shell of the room needs those as well. */
  guess: { value: nowhere },
  guessing: { value: 0 },
});
export type Probing = ReturnType<typeof probing>;

/** The light on a surface at \`p\` that faces \`n\`; cheap enough for every corner, not for every pixel. */
export const PROBES = /* glsl */ `
uniform sampler3D probes, guess;
uniform vec4 probeBox;
uniform vec3 probeDeep;
uniform float guessing;
vec3 probeAt(vec3 p) {
  vec3 size = vec3(textureSize(probes, 0));
  float deep = log2(max((p.z - probeDeep.x) / probeDeep.y + 1.0, 1.0)) / probeDeep.z;
  vec3 at = vec3((p.xy - probeBox.xy) * probeBox.zw * (size.xy - 1.0), deep);
  return (clamp(at, vec3(0.0), vec3(size.xy, size.z / 6.0) - 1.0) + 0.5) / size;
}
vec3 lightOnSide(sampler3D grid, vec3 at, float side) { return textureLod(grid, at + vec3(0.0, 0.0, side / 6.0), 0.0).rgb; }
vec3 lightOn(sampler3D grid, vec3 p, vec3 n) {
  vec3 at = probeAt(p), share = n * n;
  return share.x * lightOnSide(grid, at, n.x > 0.0 ? 0.0 : 1.0) + share.y * lightOnSide(grid, at, n.y > 0.0 ? 2.0 : 3.0) + share.z * lightOnSide(grid, at, n.z > 0.0 ? 4.0 : 5.0);
}
/** The same, and where most of it comes from: longer when it comes from one side. */
vec3 lightFrom(vec3 p, vec3 n, out vec3 way) {
  vec3 at = probeAt(p), share = n * n;
  vec3 r = lightOnSide(probes, at, 0.0), l = lightOnSide(probes, at, 1.0), u = lightOnSide(probes, at, 2.0), d = lightOnSide(probes, at, 3.0), f = lightOnSide(probes, at, 4.0), b = lightOnSide(probes, at, 5.0);
  const vec3 seen = vec3(0.3, 0.6, 0.1);
  way = vec3(dot(r - l, seen), dot(u - d, seen), dot(f - b, seen)) / (dot(r + l + u + d + f + b, seen) / 3.0 + 1e-4);
  return share.x * (n.x > 0.0 ? r : l) + share.y * (n.y > 0.0 ? u : d) + share.z * (n.z > 0.0 ? f : b);
}
/** What the points say of this spot, against what they say of the front of the shelves before it: the picture of the front knows it finer. */
vec3 againstFront(vec3 light, vec3 p, out vec3 guessed) {
  vec3 before = vec3(p.xy, 0.032);
  guessed = guessing > 0.5 ? lightOn(guess, before, vec3(0.0, 0.0, 1.0)) : vec3(0.0);
  return clamp(light / max(lightOn(probes, before, vec3(0.0, 0.0, 1.0)), 1e-4), 0.0, 3.0);
}
`;

/** How deep the points of a layer stand, in metres. */
export const deepOf = ({ deep: [first, step, grows] }: Grid, k: number) => first + step * (2 ** (grows * k) - 1);

export class Probes {
  /** The light of each source at every point: side after side, layer after layer, three numbers each. */
  readonly layers = new Map<string, Float32Array>();
  readonly texture: Data3DTexture;
  private readonly sum: Float32Array;

  constructor(readonly grid: Grid) {
    const [x, y, z] = grid.size;
    this.sum = new Float32Array(x * y * z * 6 * 3);
    this.texture = new Data3DTexture(new Uint16Array(x * y * z * 6 * 4), x, y, z * 6);
    Object.assign(this.texture, { format: RGBAFormat, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, wrapR: ClampToEdgeWrapping });
    this.texture.needsUpdate = true;
  }

  /** Tells the shaders where the points are. */
  place(to: Probing) {
    const { low, high, deep } = this.grid;
    to.probeBox.value.set(...low, 1 / (high[0] - low[0]), 1 / (high[1] - low[1]));
    to.probeDeep.value.set(...deep);
  }

  /** Adds up what shines now, and the estimates in `more`. */
  mix(shares: Shares, more?: { shares: Shares; layers: Map<string, Float32Array> }) {
    const { sum, texture } = this;
    sum.fill(0);
    for (const from of [{ shares, layers: this.layers }, ...(more ? [more] : [])])
      for (const [name, share] of from.shares) {
        const layer = from.layers.get(name);
        if (!layer || !share.some((s) => s > 0)) continue;
        const [r, g, b] = share;
        for (let i = 0; i < sum.length; i += 3) {
          sum[i] += layer[i] * r;
          sum[i + 1] += layer[i + 1] * g;
          sum[i + 2] += layer[i + 2] * b;
        }
      }
    const half = texture.image.data as Uint16Array;
    for (let i = 0, j = 0; i < sum.length; i += 3, j += 4) for (let c = 0; c < 3; c++) half[j + c] = DataUtils.toHalfFloat(Math.min(sum[i + c], 6e4));
    texture.needsUpdate = true;
  }

  /** The way to where most of the light at this point comes from. */
  towards(p: Vector3): Vector3 {
    const { size: [nx, ny, nz], low, high, deep } = this.grid;
    const near = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.round(v)));
    const x = near(((p.x - low[0]) / (high[0] - low[0])) * (nx - 1), nx);
    const y = near(((p.y - low[1]) / (high[1] - low[1])) * (ny - 1), ny);
    const z = near(Math.log2(Math.max((p.z - deep[0]) / deep[1] + 1, 1)) / deep[2], nz);
    const way = new Vector3(0, 0, 1e-6);
    SIDES.forEach((side, k) => {
      const i = (((k * nz + z) * ny + y) * nx + x) * 3;
      way.addScaledVector(to.set(...side), 0.3 * this.sum[i] + 0.6 * this.sum[i + 1] + 0.1 * this.sum[i + 2]);
    });
    return way.normalize();
  }

  /** What a mirror in the middle of the room would show, when nobody has taken a picture of it: soft light from every side. */
  paintAround(into: DataTexture) {
    const { size: [nx, ny, nz] } = this.grid;
    const { width, height, data } = into.image as { width: number; height: number; data: Float32Array };
    const middle = (Math.floor(nz / 2) * ny + Math.floor(ny / 2)) * nx + Math.floor(nx / 2);
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const [round, up] = [((i + 0.5) / width - 0.5) * 2 * Math.PI, ((j + 0.5) / height - 0.5) * Math.PI];
        const way = [Math.sin(round) * Math.cos(up), Math.sin(up), -Math.cos(round) * Math.cos(up)];
        SIDES.forEach((side, k) => {
          const share = Math.max(0, way[0] * side[0] + way[1] * side[1] + way[2] * side[2]) ** 2;
          for (let c = 0; c < 3; c++) data[(j * width + i) * 4 + c] = (k ? data[(j * width + i) * 4 + c] : 0) + share * this.sum[(k * nz * ny * nx + middle) * 3 + c];
        });
      }
    into.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}

const to = new Vector3();

/** The light of one source from its baked picture: a row of points for every side, layer above layer, the top row first. */
export function unpicked({ data, width, height }: { data: ArrayLike<number>; width: number; height: number }, { size: [nx, ny, nz] }: Grid, scale: number): Float32Array {
  const out = new Float32Array(nx * ny * nz * 18);
  for (let k = 0; k < 6; k++)
    for (let z = 0; z < nz; z++)
      for (let y = 0; y < ny; y++)
        for (let x = 0; x < nx; x++) {
          const from = ((height - 1 - y - z * ny) * width + x + k * nx) * 4;
          const to = (((k * nz + z) * ny + y) * nx + x) * 3;
          for (let c = 0; c < 3; c++) out[to + c] = (data[from + c] / 255) ** 3 * scale;
        }
  return out;
}
