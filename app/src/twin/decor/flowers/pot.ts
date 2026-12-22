/** The plaster pot: wide at the top, narrow at the foot, a little crooked, with a dark heart where the stems are. */
import { type BufferGeometry, type Mesh, type Texture } from 'three';
import { clamp, lathe, mix, shaded, smooth, type Kit, type Shade } from '../kit';

/** A multiple of four: the plaster covers the front half, the back is its mirror image. */
const AROUND = 48;
/** Half its width at each height, in millimetres. */
const WALL: [r: number, y: number][] = [[36, 0], [38.6, 1.2], [40.6, 5], [43.4, 11.5], [48.2, 21.6], [52.8, 34], [56.4, 46.5], [59, 59], [61, 71], [62.3, 83], [63.1, 95.5], [63.8, 108], [64.3, 117], [64.6, 122.6], [64.1, 124.6], [62.6, 125.4]];
const RIM: [r: number, y: number][] = [[62.6, 125.4], [60.4, 125.2], [59.2, 123.8], [58.4, 116]];
const HEART: [r: number, y: number][] = [[58, 112], [52, 128], [38, 142], [20, 149], [0, 151]];
export const HIGH = 0.1254;
/** Heights between which the picture of the plaster lies. */
const [LOW, TOP] = [0.0049, 0.125];
const MM = 0.001;

/** Hand-made: nothing about it is quite round. */
const crooked = (a: number, y: number) => 0.0006 * Math.sin(a * 2 + 1 + y * 20) + 0.0004 * Math.sin(a * 5 + y * 90) + 0.00028 * Math.sin(a * 11 + y * 160 + 2);

export function pot(kit: Kit, plaster: Texture): Mesh {
  const steps = (rows: [number, number][]) => rows.map(([r, y]) => [r * MM, y * MM] as const);
  const profile = [...steps(WALL), ...steps(RIM), ...steps(RIM.slice(-1)), ...steps(HEART)];
  const geometry: BufferGeometry = lathe(profile, AROUND);
  const [position, uv] = [geometry.getAttribute('position'), geometry.getAttribute('uv')];
  const inner = WALL.length + RIM.length;
  for (let i = 0; i < position.count; i++) {
    const row = i % profile.length;
    const turn = Math.floor(i / profile.length) / AROUND;
    const [r, y] = profile[row];
    const a = turn * Math.PI * 2;
    if (r > 0 && row < inner) {
      const wide = r + crooked(a, y);
      position.setXYZ(i, Math.sin(a) * wide, y + (row > 9 ? 0.0007 * Math.sin(a * 3 + 0.6) + 0.0004 * Math.sin(a * 7) : 0), Math.cos(a) * wide);
    }
    const seen = turn <= 0.25 ? turn : turn <= 0.75 ? 0.5 - turn : turn - 1;
    // The heart has no plaster: one pale spot is enough for it.
    uv.setXY(i, row < inner ? seen * 2 + 0.5 : 0.5, row < inner ? clamp((y - LOW) / (TOP - LOW), 0.01, 0.99) : 0.72);
  }
  geometry.computeVertexNormals();
  // The seam where the round closes keeps one normal.
  const normal = geometry.getAttribute('normal');
  for (let row = 0; row < profile.length; row++) {
    const last = AROUND * profile.length + row;
    const [x, y, z] = [normal.getX(row) + normal.getX(last), normal.getY(row) + normal.getY(last), normal.getZ(row) + normal.getZ(last)];
    const long = Math.hypot(x, y, z) || 1;
    [row, last].forEach((i) => normal.setXYZ(i, x / long, y / long, z / long));
  }
  const brown: Shade = [0.5, 0.36, 0.25];
  shaded(geometry, (at) => {
    const wide = Math.hypot(at.x, at.z);
    if (at.y > 0.111 && wide < 0.0583) return [[0.09, 0.006, 0.01], mix(0.5, 0.1, smooth(0.03, 0.056, wide))];
    const worn = smooth(0.1215, 0.1242, at.y) * (0.75 + 0.25 * Math.sin(Math.atan2(at.x, at.z) * 9));
    const foot = 1 - smooth(0, 0.007, at.y);
    const rub = Math.max(worn * 0.85, foot * 0.4);
    return [[mix(1, brown[0], rub), mix(1, brown[1], rub), mix(1, brown[2], rub)], mix(0.45, 1, smooth(0, 0.03, at.y)) * (wide < 0.0595 && at.y > 0.115 ? 0.4 : 1)];
  });
  return kit.mesh(geometry, kit.surface({ map: plaster, relief: { map: plaster, height: 0.0034 }, colour: '#e6dccd', tinted: true, rough: 0.96 }));
}
