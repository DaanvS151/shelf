/** The round tin: a lid and a foot that meet in a seam, painted outside and golden inside. */
import { BufferAttribute, Group, Matrix4, Vector3, type BufferGeometry, type Mesh, type ShaderMaterial, type Texture } from 'three';
import { lathe, mix, shaded, smooth, type Kit } from '../kit';

/** Degrees below the equator of the painting where the lid begins. */
const SEAM = -1.66;
/** Corners of a full turn; a multiple of four, because the painting is mirrored at a quarter and three quarters. */
const AROUND = 64;
/** The piece of the painting where the two butterflies sit: longitude and latitude. */
const PATCH = { left: -20, right: 34, low: -22 };

const rad = (degrees: number) => (degrees * Math.PI) / 180;
export const onBall = (longitude: number, latitude: number, out = new Vector3()) =>
  out.set(Math.cos(rad(latitude)) * Math.sin(rad(longitude)), Math.sin(rad(latitude)), Math.cos(rad(latitude)) * Math.cos(rad(longitude)));

type Row = readonly [r: number, y: number];

/** The painting covers the front half; the back half is its mirror image. */
function painted(geometry: BufferGeometry, r: number): BufferGeometry {
  const [position, uv] = [geometry.getAttribute('position'), geometry.getAttribute('uv')];
  const rows = position.count / (AROUND + 1);
  for (let i = 0; i < position.count; i++) {
    const turn = (Math.floor(i / rows) / AROUND) * 360;
    const longitude = turn <= 90 ? turn : turn <= 270 ? 180 - turn : turn - 360;
    const latitude = Math.asin(Math.max(-1, Math.min(1, position.getY(i) / r))) / rad(1);
    uv.setXY(i, (longitude + 90) / 180, (latitude + 90) / 180);
  }
  return geometry;
}

export interface Tin {
  /** Leans back a little, as it stands on the shelf; its own up is through the middle of the lid. */
  group: Group;
  lid: Group;
  /** The same paint without its two butterflies. */
  bare: Mesh;
  gold: { inside: ShaderMaterial; meshes: Mesh[] };
  paint: ShaderMaterial;
}

export function tin(kit: Kit, r: number, painting: Texture, without: Texture, stands: Matrix4): Tin {
  const group = new Group();
  group.applyMatrix4(stands);
  const lid = new Group();
  const seam = r * Math.sin(rad(SEAM));
  const arc = (from: number, to: number, count: number, size = r): Row[] => Array.from({ length: count + 1 }, (_, n) => {
    const at = rad(mix(from, to, n / count));
    return [Math.max(0, size * Math.cos(at)), size * Math.sin(at)];
  });

  const paint = kit.surface({ map: painting, tinted: true, rough: 0.36 });
  const point = new Vector3();
  /** Darker towards the shelf it stands on, and in the seam. */
  const lit = (geometry: BufferGeometry, dark: (y: number, r: number) => number) =>
    shaded(painted(geometry, r), (at) => [[1, 1, 1], dark(at.y, Math.hypot(at.x, at.z)) * mix(0.42, 1, smooth(-1, -0.4, point.copy(at).applyMatrix4(stands).y / r - 1))]);

  const edge = 0.0003;
  const upper = lit(lathe([[r - 4 * edge, seam + edge], [r - edge, seam], [r - edge, seam], [r + 0.2 * edge, seam + 0.6 * edge], [r + 0.9 * edge, seam + 2 * edge], [r + edge, seam + 4 * edge], ...arc(5, 90, 18)], AROUND), (y) => smooth(seam, seam + 3 * edge, y));
  const lower = lit(lathe([...arc(-90, -5, 18), [r + 0.4 * edge, seam - 5 * edge], [r, seam - 2.6 * edge], [r - edge, seam - 1.6 * edge], [r - 4 * edge, seam - 1.6 * edge]], AROUND), (y) => smooth(seam - 1.6 * edge, seam - 5 * edge, y) * 0.9 + 0.1);
  lid.add(kit.mesh(upper, paint));
  group.add(lid, kit.mesh(lower, paint));

  // Inside: only drawn while it stands open.
  const inside = kit.surface({ colour: '#a9752e', metal: 0.85, rough: 0.34, tinted: true });
  const neck = 0.0042;
  const deep = r - 0.0011;
  const deeper = r - 0.0016;
  /** `lit`: how much of the light inside falls on it. */
  const golden = (geometry: BufferGeometry, lit: (y: number) => number) => kit.mesh(shaded(geometry, (at) => {
    const l = lit(at.y);
    return [[l, l * mix(0.8, 1, l), l * mix(0.6, 1, l)], mix(0.3, 1, l)];
  }), inside);
  const cup = golden(lathe(arc(90, SEAM, 12, deep), 48), (y) => mix(1, 0.06, smooth(0.02, 0.5, y / r)));
  const bowl = golden(lathe([[deep, seam - edge], [deep, seam + neck], [deep, seam + neck], [deeper, seam + neck], [deeper, seam + neck], [deeper, seam], ...arc(-6, -90, 9, deeper)], 48), (y) => mix(1, 0.24, smooth(seam - 0.002, seam + neck, y)));
  lid.add(cup);
  group.add(bowl);
  [cup, bowl].forEach((mesh) => (mesh.visible = false));

  const { left, right, low } = PATCH;
  const [across, down] = [18, 7];
  const patch = lathe(arc(low, SEAM - 0.55, down, r * 1.0012), across);
  const [position, normal, uv] = ['position', 'normal', 'uv'].map((name) => patch.getAttribute(name) as BufferAttribute);
  for (let i = 0; i < position.count; i++) {
    const [u, v] = [Math.floor(i / (down + 1)) / across, (i % (down + 1)) / down];
    onBall(mix(left, right, u), mix(low, SEAM - 0.55, v), point);
    normal.setXYZ(i, point.x, point.y, point.z);
    position.setXYZ(i, point.x * r * 1.0012, point.y * r * 1.0012, point.z * r * 1.0012);
    uv.setXY(i, u, (mix(low, SEAM - 0.55, v) - low) / (SEAM - low));
  }
  const bare = kit.mesh(shaded(patch, (at) => [[1, 1, 1], mix(0.42, 1, smooth(-1, -0.4, point.copy(at).applyMatrix4(stands).y / r - 1))]), kit.surface({ map: without, tinted: true, rough: 0.36, solid: 0 }));
  bare.visible = false;
  group.add(bare);
  return { group, lid, bare, gold: { inside, meshes: [cup, bowl] }, paint };
}
