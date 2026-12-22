/** Stiff parts that move, in one draw call: they are put in place here instead of by the graphics card. */
import { DynamicDrawUsage, type BufferAttribute, type BufferGeometry, type Matrix4, type Mesh, type ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Kit } from '../kit';

export class Puppet {
  readonly mesh: Mesh;
  /** Every corner as it was made. */
  private readonly place: Float32Array;
  private readonly facing: Float32Array;
  private readonly starts: number[] = [0];

  constructor(kit: Kit, parts: readonly BufferGeometry[], material: ShaderMaterial) {
    this.mesh = kit.mesh(mergeGeometries([...parts])!, material);
    this.mesh.frustumCulled = false;
    for (const part of parts) this.starts.push(this.starts.at(-1)! + part.getAttribute('position').count);
    const [position, normal] = [this.attribute('position'), this.attribute('normal')];
    this.place = Float32Array.from(position.array);
    this.facing = Float32Array.from(normal.array);
    position.setUsage(DynamicDrawUsage);
    normal.setUsage(DynamicDrawUsage);
  }

  private attribute(name: 'position' | 'normal') {
    return this.mesh.geometry.getAttribute(name) as BufferAttribute;
  }

  /** Puts part `n` where this says. Written out in numbers: it does this for thousands of corners in every picture. */
  put(n: number, at: Matrix4) {
    const [position, normal] = [this.attribute('position'), this.attribute('normal')];
    const [to, look, { place, facing }] = [position.array, normal.array, this];
    const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = at.elements;
    for (let k = this.starts[n] * 3; k < this.starts[n + 1] * 3; k += 3) {
      const px = place[k];
      const py = place[k + 1];
      const pz = place[k + 2];
      to[k] = a * px + d * py + g * pz + x;
      to[k + 1] = b * px + e * py + h * pz + y;
      to[k + 2] = c * px + f * py + i * pz + z;
      const nx = facing[k];
      const ny = facing[k + 1];
      const nz = facing[k + 2];
      look[k] = a * nx + d * ny + g * nz;
      look[k + 1] = b * nx + e * ny + h * nz;
      look[k + 2] = c * nx + f * ny + i * nz;
    }
    position.needsUpdate = normal.needsUpdate = true;
  }
}
