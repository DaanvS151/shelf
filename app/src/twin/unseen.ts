/**
 * What nobody can see from where they stand isn't drawn: what is wholly beside the picture, behind a piece of wall,
 * turned away, stepped aside, or in the floor under the rug. Every single thing that is drawn costs a slow processor
 * time, also when nothing of it reaches the screen.
 *
 * All of it follows from where things stand at this moment, and is asked again for every picture; so nothing has to be
 * told when something is moved. In doubt it is drawn.
 */
import { Box3, type BufferGeometry, FrontSide, type Material, Matrix4, Mesh, type Object3D, type PerspectiveCamera, Plane, type ShaderMaterial, Vector3 } from 'three';

/** From corner to corner. */
export interface Solid {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

/** An ornament. While nobody plays with it, it stays within its size round its foot, though it may turn its head. */
export interface Living {
  ornament: { group: Object3D; size: readonly [width: number, height: number, depth: number]; holds?: boolean };
  kit: { shades: readonly Mesh[] };
  playing: boolean;
  /** 1 in its place, 0 put away. */
  there: number;
}

interface Known {
  mesh: Mesh;
  /** The eight corners of the box round it, in the room. */
  corners?: Float32Array;
  /** It is flat, and looks this way. */
  plane?: Plane;
}

interface Rug {
  to: Matrix4;
  box: Box3;
}

const ROUND = 0.03; // metres that a wall may be less than its box: rounded edges
const WIDER = 0.012; // and that a thing may be more than its own: wires get thicker with distance
const SWAYS = 0.25; // part of its size that an ornament at rest may reach beyond it: its shade, a branch
const GONE = 0.99; // from here on what steps aside isn't drawn by its material either
const LIES = 0.02; // metres: up to here something may be part of the rug
const FEW = 400; // triangles of something flat

export class Unseen {
  private known: Known[] = [];
  private rugs: Rug[] = [];
  private readonly walls: Float32Array[];
  private readonly hidden: Object3D[] = [];

  constructor(solids: Solid[] = []) {
    this.walls = solids.map(({ x, y, z }) => new Box3(new Vector3(x[0] + ROUND, y[0], z[0] + ROUND), new Vector3(x[1] - ROUND, y[1] - ROUND, z[1] - ROUND))).filter((b) => !b.isEmpty()).map(({ min, max }) => Float32Array.of(...min, ...max));
  }

  /** What stands still in the room; again when something was placed. */
  know(standing: Object3D[]) {
    this.known = [];
    this.rugs = [];
    for (const each of standing)
      each.traverseVisible((mesh) => { // a rug that was taken away covers nothing
        if (!(mesh instanceof Mesh)) return;
        mesh.updateWorldMatrix(true, false);
        const geometry = mesh.geometry as BufferGeometry;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        const box = geometry.boundingBox!;
        // Straight with the room, and a little wider.
        const turns = Object.hasOwn(mesh, 'onBeforeRender'); // the hands of a clock
        const plane = facing(geometry, mesh.matrixWorld);
        this.known.push({ mesh, ...(!turns && { corners: corners(round.copy(box).applyMatrix4(mesh.matrixWorld).expandByScalar(WIDER), straight) }), ...(plane && { plane }) });
        // The underside of a rug covers what the floor would show there.
        if (mesh.userData.covers) this.rugs.push({ to: mesh.matrixWorld.clone().invert(), box });
      });
  }

  /** Draws without what this camera can't see. `below`: it hangs under the floor, for what the floor shows. */
  without(camera: PerspectiveCamera, living: readonly Living[], draw: () => void, below = false) {
    const { hidden } = this;
    eye.setFromMatrixPosition(camera.matrixWorld);
    toScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const hide = (o: Object3D) => {
      if (!o.visible) return;
      o.visible = false;
      hidden.push(o);
    };
    for (const { mesh, corners: at, plane } of this.known)
      if (aside(mesh) || (plane && (mesh.material as Material).side === FrontSide && plane.distanceToPoint(eye) < 0) || (at && this.hides(at, below))) hide(mesh);
    for (const { ornament: { group, size, holds }, kit, playing, there } of living) {
      if (!there) {
        hide(group); // put away
        continue;
      }
      if (!playing && !holds && there === 1) {
        const x = size[0] * (0.5 + SWAYS) + WIDER, y = size[1] * SWAYS + WIDER, z = size[2] * (0.5 + SWAYS) + WIDER;
        own.min.set(-x, -y, -z);
        own.max.set(x, size[1] + y, z);
        if (this.hides(corners(own, group.matrixWorld, spare), below)) {
          hide(group);
          continue;
        }
      }
      for (const shade of kit.shades) {
        const e = shade.matrixWorld.elements;
        if (e[8] * (eye.x - e[12]) + e[9] * (eye.y - e[13]) + e[10] * (eye.z - e[14]) < 0) hide(shade);
      }
    }
    try {
      draw();
    } finally {
      for (const o of hidden.splice(0)) o.visible = true;
    }
  }

  private hides(at: Float32Array, below: boolean) {
    if (beside(at)) return true;
    for (const wall of this.walls) if (behind(wall, at)) return true;
    if (below) for (const rug of this.rugs) if (under(rug, at)) return true;
    return false;
  }
}

const [eye, point, toScreen, straight, own, round, spare] = [new Vector3(), new Vector3(), new Matrix4(), new Matrix4(), new Box3(), new Box3(), new Float32Array(24)];

function corners({ min, max }: Box3, { elements: e }: Matrix4, out = new Float32Array(24)) {
  for (let n = 0; n < 8; n++) {
    const x = n & 1 ? max.x : min.x, y = n & 2 ? max.y : min.y, z = n & 4 ? max.z : min.z;
    out[n * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
    out[n * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    out[n * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  return out;
}

/** Every corner lies beyond the same side of the picture. */
function beside(at: Float32Array) {
  const e = toScreen.elements;
  let out = 31;
  for (let n = 0; n < 24 && out; n += 3) {
    const x = at[n], y = at[n + 1], z = at[n + 2];
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    const h = e[0] * x + e[4] * y + e[8] * z + e[12], v = e[1] * x + e[5] * y + e[9] * z + e[13], d = e[2] * x + e[6] * y + e[10] * z + e[14];
    out &= (h > w ? 1 : 0) | (h < -w ? 2 : 0) | (v > w ? 4 : 0) | (v < -w ? 8 : 0) | (d < -w ? 16 : 0);
  }
  return out !== 0;
}

/** The way from the eye to every corner goes through this wall. What a box hides from one point has no dents, so the corners say it all. */
function behind(wall: Float32Array, at: Float32Array) {
  const ex = eye.x, ey = eye.y, ez = eye.z;
  const x0 = wall[0] - ex, y0 = wall[1] - ey, z0 = wall[2] - ez, x1 = wall[3] - ex, y1 = wall[4] - ey, z1 = wall[5] - ez;
  for (let n = 0; n < 24; n += 3) {
    // Divided by nothing it is endless, and that is right here.
    const x = 1 / (at[n] - ex), y = 1 / (at[n + 1] - ey), z = 1 / (at[n + 2] - ez);
    const from = Math.max(Math.min(x0 * x, x1 * x), Math.min(y0 * y, y1 * y), Math.min(z0 * z, z1 * z));
    const to = Math.min(Math.max(x0 * x, x1 * x), Math.max(y0 * y, y1 * y), Math.max(z0 * z, z1 * z));
    if (!(from > 0 && from <= to && from <= 1)) return false;
  }
  return true;
}

/** From under the floor: the way to every corner goes through the rug. */
function under({ to, box: { min, max } }: Rug, at: Float32Array) {
  if (eye.y >= 0) return false;
  for (let n = 0; n < 24; n += 3) {
    if (at[n + 1] <= LIES) return false;
    const share = -eye.y / (at[n + 1] - eye.y);
    point.set(eye.x + (at[n] - eye.x) * share, 0, eye.z + (at[n + 2] - eye.z) * share).applyMatrix4(to);
    if (point.x < min.x || point.x > max.x || point.z < min.z || point.z > max.z) return false;
  }
  return true;
}

function aside({ material, userData }: Mesh) {
  const { defines, uniforms } = material as ShaderMaterial;
  const much = (userData.aside as { value: number } | undefined) ?? (defines && 'STEPS_ASIDE' in defines ? uniforms.aside : undefined);
  return much !== undefined && much.value > GONE;
}

/** What is one flat piece can't be seen from behind. */
function facing(geometry: BufferGeometry, to: Matrix4): Plane | undefined {
  const { index } = geometry;
  if (!index || index.count > FEW * 3) return undefined;
  const at = geometry.getAttribute('position');
  const [a, b, c, next] = [new Vector3(), new Vector3(), new Vector3(), new Plane()];
  let plane: Plane | undefined;
  for (let n = 0; n < index.count; n += 3) {
    [a, b, c].forEach((p, k) => p.fromBufferAttribute(at, index.getX(n + k)).applyMatrix4(to));
    next.setFromCoplanarPoints(a, b, c);
    if (!next.normal.lengthSq()) continue; // a triangle without a surface
    if (plane && (plane.normal.dot(next.normal) < 0.9999 || Math.abs(plane.constant - next.constant) > 1e-4)) return undefined;
    plane ??= next.clone();
  }
  return plane;
}
