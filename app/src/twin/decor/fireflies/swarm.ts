/** The fireflies: where each of them is at any moment, and how it blinks. */
import { BufferAttribute, BufferGeometry, Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, OneFactor, PlaneGeometry, Quaternion, SphereGeometry, SrcAlphaFactor, Vector3, ZeroFactor, type Texture } from 'three';
import { chance, clamp, mix, shaded, smooth, type Kit } from '../kit';

/** Where they may fly: round this point, and how far from it. */
export interface Air {
  middle: Vector3;
  reach: Vector3;
  /** How large they are: from across the room they have to be more than life-size. */
  size: number;
}

interface Fly {
  /** Its place in the tin. */
  home: Vector3;
  /** When it leaves, and when it is back. */
  out: number;
  back: number;
  /** Its own way round: how wide, how high, from where, how fast. */
  wide: number;
  high: number;
  from: number;
  speed: number;
  /** Its own rhythm. */
  beat: number;
  phase: number;
  size: number;
  colour: Color;
  before: Vector3;
}

export const MANY = 46;
/** The one that comes out first, and nearly gets shut out. */
const LAST = 0;

export interface Times {
  first: number;
  /** All are out by now, */
  out: number;
  /** the first goes back, */
  back: number;
  /** and the last one is in. */
  home: number;
}

/** Light that only adds: nothing behind it gets darker, not even the page behind the picture. */
export const light = (kit: Kit, map: Texture | null, vertexColors = false) =>
  kit.keep(new MeshBasicMaterial({ map, vertexColors, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }));

/** A soft spot of light with a bright heart. */
export const spot = (kit: Kit, heart: number) =>
  kit.drawn(64, 64, (pen) => {
    const fall = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    fall.addColorStop(0, 'rgba(255,255,255,1)');
    fall.addColorStop(heart, 'rgba(255,255,255,0.86)');
    fall.addColorStop(heart * 2.2, 'rgba(255,255,255,0.3)');
    fall.addColorStop(0.55, 'rgba(255,255,255,0.09)');
    fall.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = fall;
    pen.fillRect(0, 0, 64, 64);
  });

/** Light in the air, without a heart: it is nowhere brighter than just round about. */
export const haziness = (kit: Kit) =>
  kit.drawn(128, 128, (pen) => {
    const fall = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let n = 0; n <= 8; n++) fall.addColorStop(n / 8, `rgba(255,255,255,${(1 - (n / 8) ** 2) ** 2 * Math.exp(-2 * (n / 8) ** 2)})`);
    pen.fillStyle = fall;
    pen.fillRect(0, 0, 128, 128);
  });

/** Up quickly, and slowly out again: `v` runs from 0 to 1. */
const flash = (v: number) => smooth(0, 0.14, v) * (1 - smooth(0.2, 0.72, v));

const LONG = 0.0046;

/** A small dark beetle whose tail is a lamp. It flies towards +z. */
function beetle(): BufferGeometry {
  const shape = new SphereGeometry(1, 7, 6).rotateX(Math.PI / 2).scale(0.0017, 0.0015, LONG);
  shape.deleteAttribute('uv');
  shape.setAttribute('uv', new BufferAttribute(new Float32Array(shape.getAttribute('position').count * 2), 2));
  return shaded(shape, (at) => [at.z > 0.0022 ? '#8a5a24' : at.z > -0.0002 ? '#d0923a' : '#ffd86a', 1]);
}

/** Two wings in a V. Squeezing them flat makes them beat. */
function wings(): BufferGeometry {
  const one = [[0.0006, 0.1, 0.002], [0.0042, 0.9, 0.0016], [0.0062, 1.2, -0.0014], [0.0036, 0.7, -0.0044]];
  const position = [1, -1].flatMap((side) => one.flatMap(([x, y, z]) => [side * x, y * 0.0045, z]));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(16), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
  geometry.computeVertexNormals();
  return geometry;
}

const GOLD = ['#ffce54', '#ffe08a', '#e9ea6a', '#ffbf47'];
const [p, side, up, away] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [m, flat] = [new Matrix4(), new Matrix4()];
const [turn, none] = [new Quaternion(), new Vector3()];
const c = new Color();

export class Swarm {
  readonly parts: InstancedMesh[];
  private readonly flies: Fly[];
  private readonly bodies: InstancedMesh;
  private readonly wings: InstancedMesh;
  private readonly halos: InstancedMesh;
  /** Share of them that is in the tin: their light stays with them. */
  inside = 1;

  constructor(kit: Kit, private readonly air: Air, private readonly times: Times, room: { width: number; height: number }) {
    this.flies = Array.from({ length: MANY }, (_, n) => {
      const order = n / (MANY - 1);
      return {
        home: new Vector3((chance(n + 1) - 0.5) * room.width * 0.72, room.height * mix(0.1, 0.88, chance(n + 2)), mix(-0.012, 0.004, chance(n + 3))),
        out: n === LAST ? times.first : mix(times.first + 0.45, times.out, order ** 0.85) + 0.1 * chance(n + 4),
        back: n === LAST ? times.home : mix(times.back, times.home - 0.75, chance(n + 5)),
        wide: mix(0.28, 1, Math.sqrt(chance(n + 6))),
        high: (chance(n + 7) - 0.5) * 2,
        from: chance(n + 8) * Math.PI * 2,
        speed: mix(0.85, 1.5, chance(n + 9)),
        beat: mix(1.05, 2.1, chance(n + 10)),
        phase: chance(n + 11),
        size: mix(0.8, 1.2, chance(n + 12)),
        colour: new Color(GOLD[n % GOLD.length]),
        before: new Vector3(),
      };
    });
    const swarm = (geometry: BufferGeometry, material: ConstructorParameters<typeof InstancedMesh>[1], tinted: boolean) => {
      const mesh = new InstancedMesh(kit.keep(geometry), material, MANY);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      if (tinted) mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(MANY * 3), 3).setUsage(DynamicDrawUsage);
      mesh.frustumCulled = mesh.visible = false;
      return mesh;
    };
    this.bodies = swarm(beetle(), kit.surface({ tinted: true, rough: 0.35, glow: [1.5, 1.35, 0.8] }), true);
    this.wings = swarm(wings(), kit.surface({ colour: '#fff0c4', rough: 0.14, both: true, solid: 0.42, glow: [0.3, 0.2, 0.06] }), false);
    this.halos = swarm(new PlaneGeometry(1, 1), light(kit, spot(kit, 0.07)), true);
    this.halos.renderOrder = 7;
    this.wings.renderOrder = 5;
    this.parts = [this.bodies, this.wings, this.halos];
  }

  show(on: boolean) {
    for (const part of this.parts) part.visible = on;
  }

  /** Where a fly is at time `t` when nothing calls it home. */
  private wander(fly: Fly, t: number, out: Vector3): Vector3 {
    const { middle, reach } = this.air;
    const round = fly.from + t * fly.speed * mix(1.35, 0.85, fly.wide);
    const n = fly.phase * 40;
    return out.set(
      middle.x + reach.x * (fly.wide * Math.cos(round) + 0.14 * Math.sin(t * 1.9 + n)),
      middle.y + reach.y * (0.72 * fly.high + 0.24 * Math.sin(round * 0.7 + n) + 0.12 * Math.sin(t * 2.7 + n * 2)),
      middle.z + reach.z * (fly.wide * Math.sin(round) + 0.16 * Math.sin(t * 2.3 + n * 3)),
    );
  }

  /**
   * Puts them all where they are at time `t`. `there` runs to 0 when they have to come home at once;
   * `still` leaves them hanging in the air. `facing` is the turn towards whoever looks.
   */
  place(t: number, { there, evening, still, facing }: { there: number; evening: number; still: boolean; facing: Quaternion }) {
    const { air } = this;
    const { back } = this.times;
    let inside = 0;
    // For a moment they all blink together, as real ones do.
    const together = smooth(back - 1.75, back - 1.45, t) * (1 - smooth(back - 0.3, back + 0.1, t));
    const pulse = flash((((t - back + 1.5) / 0.72) % 1 + 1) % 1);
    this.flies.forEach((fly, n) => {
      const gone = (still ? smooth(0.2, 0.9, t) : smooth(fly.out, fly.out + mix(1.1, 1.5, fly.phase), t) * (1 - smooth(fly.back - mix(0.95, 1.25, fly.phase), fly.back, t))) * there;
      this.wander(fly, still ? 3 : t, p);
      if (!still) p.lerp(fly.home, 1 - gone);
      inside += (1 - gone) / MANY;
      // It crawls a little while it waits.
      p.x += (1 - gone) * 0.004 * Math.sin(t * 2.2 + n * 2);
      p.y += (1 - gone) * 0.006 * Math.sin(t * 1.7 + n);
      away.subVectors(p, fly.before);
      fly.before.copy(p);
      if (away.lengthSq() < 1e-10) away.set(Math.sin(fly.from), 0.2, Math.cos(fly.from));
      side.set(away.z, 0, -away.x).normalize();
      if (side.lengthSq() < 0.5) side.set(1, 0, 0);
      away.normalize().multiplyScalar(0.8).addScaledVector(none.set(0, 0.35, 0), 1).normalize(); // they hang a little in the air
      up.crossVectors(away, side).normalize();
      away.crossVectors(side, up);

      const own = flash((t / fly.beat + fly.phase) % 1);
      const bright = clamp(mix(0.16 + 0.84 * own, 0.12 + 0.88 * pulse, together));
      const seen = still ? gone * (1 - smooth(this.times.home - 1.2, this.times.home, t)) : 1;
      const size = air.size * fly.size * seen * (n === LAST ? 1.15 : 1);
      m.makeBasis(side, up, away).scale(none.setScalar(size)).setPosition(p);
      this.bodies.setMatrixAt(n, m);
      this.bodies.setColorAt(n, c.setScalar(0.4 + 0.6 * bright));
      flat.makeScale(1, still ? 0.6 : 0.25 + Math.sin(t * 74 + n * 1.9), 1);
      this.wings.setMatrixAt(n, m.multiply(flat));
      const wide = mix(0.038, 0.062, evening) * size * (0.55 + 0.6 * bright);
      m.compose(p.addScaledVector(away, -LONG * 0.7 * size), turn.copy(facing), none.set(wide, wide, wide));
      this.halos.setMatrixAt(n, m);
      this.halos.setColorAt(n, c.copy(fly.colour).multiplyScalar(mix(0.7, 0.95, evening) * bright * seen * mix(0.5, 1, gone)));
    });
    this.inside = inside;
    for (const part of this.parts) {
      part.instanceMatrix.needsUpdate = true;
      if (part.instanceColor) part.instanceColor.needsUpdate = true;
    }
  }
}
