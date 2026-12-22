/** A fountain pen of dark lacquer with gold fittings. It lies along x, its nib to the right, inside the cap. */
import { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lathe, mix, shaded, smooth, type Shade } from '../kit';
import { limb, skin } from '../owl/shapes';

/** The point of the nib. */
export const TIP = 0.0585;
/** Where the cap ends, on the left. */
export const LIP = 0.008;

type Profile = [r: number, x: number][];

const INK: Shade = '#181a23';
const GOLD: Shade = '#cb9640';

/** Turned on a lathe, lying down. */
const turned = (profile: Profile, tint: Shade, open: (x: number) => number = () => 1): BufferGeometry =>
  shaded(lathe(profile, 28).rotateZ(-Math.PI / 2), (at) => [tint, open(at.x)]);

const ring = (x: number, r: number, wide: number) => turned([[r - 0.0004, x - wide], [r, x - wide * 0.7], [r + 0.0002, x], [r, x + wide * 0.7], [r - 0.0004, x + wide]], GOLD);

/** Barrel, the part one holds, and the black feed under the nib. */
export function barrel(): BufferGeometry {
  const wood = turned([[0.0036, -0.046], [0.0042, -0.036], [0.0047, -0.018], [0.0048, 0.002], [0.0047, 0.0085], [0.0045, 0.009], [0.0041, 0.0095], [0.00425, 0.0105], [0.0041, 0.0115], [0.00425, 0.0125], [0.0041, 0.0135], [0.0041, 0.0155], [0.0037, 0.025], [0.0034, 0.032], [0.0037, 0.0352], [0.0036, 0.0362], [0.0001, 0.0364]], INK, (x) => 0.7 + 0.3 * smooth(0.012, 0.009, x));
  const feed = shaded(limb([[0.035, -0.0008, 0, 0.0022], [0.044, -0.0011, 0, 0.0018], [0.053, -0.0013, 0, 0.0007], [0.0545, -0.0013, 0, 0.0001]], 8, 6), () => ['#101014', 0.6]);
  return mergeGeometries([wood, feed])!;
}

/** The tapering end, two rings, and the nib with its slit and breather. */
export function fittings(): BufferGeometry {
  const end = turned([[0.0001, -0.0695], [0.0011, -0.0693], [0.0015, -0.0685], [0.0018, -0.064], [0.0029, -0.052], [0.0035, -0.0475], [0.0038, -0.0468], [0.0038, -0.0458], [0.0035, -0.045]], GOLD);
  const nib = shaded(
    skin(10, 12, (u, v, out) => {
      const x = mix(0.034, TIP, v);
      const wide = v < 0.34 ? mix(1.15, 1.5, smooth(0, 0.34, v)) : mix(1.5, 0.03, ((v - 0.34) / 0.66) ** 0.86);
      const turn = (0.5 - u) * wide;
      const r = mix(0.0031, 0.0034, v);
      return out.set(x, Math.cos(turn) * r - 0.0004 - 0.0021 * smooth(0.25, 1, v), -Math.sin(turn) * r);
    }),
    (at) => {
      const hole = Math.hypot(at.x - 0.0455, at.z) < 0.0011;
      const slit = at.x > 0.0455 && at.x < TIP - 0.0006 && Math.abs(at.z) < 0.0001;
      const steel = Math.abs(at.z) < 0.0013 && at.x < 0.043;
      return [hole || slit ? '#1a1208' : steel ? '#e9e2cf' : GOLD, 1];
    },
  );
  return mergeGeometries([end, ring(-0.0445, 0.0038, 0.0005), ring(0.0088, 0.0047, 0.0004), nib])!;
}

export function cap(): BufferGeometry {
  return turned([[0.0001, 0.0125], [0.0044, 0.0122], [0.0046, LIP], [0.0053, LIP], [0.0055, LIP + 0.0008], [0.0055, 0.034], [0.0051, 0.048], [0.0046, 0.0545]], INK);
}

/** Band and rings, the round end, and the clip on its spring. */
export function trimmings(): BufferGeometry {
  const end = turned([[0.0045, 0.0535], [0.005, 0.0542], [0.005, 0.0552], [0.0045, 0.0559], [0.0047, 0.0575], [0.0045, 0.062], [0.0036, 0.066], [0.002, 0.0688], [0.0001, 0.0695]], GOLD);
  const clip = shaded(limb([[0.0555, 0.0045, 0, 0.0011], [0.054, 0.0071, 0, 0.0012], [0.045, 0.0074, 0, 0.0011], [0.03, 0.0067, 0, 0.0009], [0.0235, 0.0064, 0, 0.0013], [0.0215, 0.0067, 0, 0.0002]], 8, 16, 0.6), () => [GOLD, 1]);
  return mergeGeometries([ring(LIP + 0.0026, 0.0056, 0.0012), ring(LIP + 0.0052, 0.0056, 0.0005), ring(0.031, 0.0054, 0.0004), end, clip])!;
}
