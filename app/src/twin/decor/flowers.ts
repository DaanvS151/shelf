/** Red silk roses in a plaster pot. They breathe in and bloom: buds come up between them and open petal by petal, a few petals fall and end in light, and everything goes back. */
import { AdditiveBlending, Color, Euler, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { pictured } from './buddha/unpack';
import { petal, rose, silk, type Leaf } from './flowers/petals';
import { PLASTER } from './flowers/plaster';
import { HIGH, pot } from './flowers/pot';
import { chance, mix, smooth, Swarm, type Bit, type Kit, type Ornament, type Spec } from './kit';

interface Rose {
  leaves: Leaf[];
  /** Where its heart sits, and which way it looks. */
  at: Vector3;
  looks: Vector3;
  size: number;
  /** A bud stays hidden until this moment. */
  comes?: number;
  tone: number;
}

const MM = 0.001;
const UP = new Vector3(0, 1, 0);

/** Round the pot (0 is in front, to the right is positive), how far from upright, and the length of a petal, in millimetres. */
const ROSES: [round: number, tilt: number, size: number, tone: number][] = [
  [0.1, 0.84, 35, 1.06], [-0.86, 0.98, 31, 1], [1.08, 0.94, 32, 0.96], [-0.4, 0.2, 33, 0.98], [2.2, 0.62, 31, 0.9], [-2.1, 0.7, 32, 0.92], [3.2, 0.98, 31, 0.95], [-1.62, 1.1, 27, 0.9], [1.75, 1.1, 27, 0.92],
];
/** Smaller ones that fill the front. */
const FILLS: typeof ROSES = [[-0.36, 1.08, 28, 0.94], [0.58, 0.94, 28, 0.98], [0.62, 0.42, 27, 0.9]];
/** They open outside the others, where they are seen: to the front and to the sides. */
const BUDS: [round: number, tilt: number, size: number, comes: number][] = [[0.62, 0.86, 34, 1], [-0.5, 0.74, 37, 1.25], [-1.3, 0.82, 31, 1.55], [1.5, 0.8, 32, 1.8], [0.12, 0.3, 36, 2.1]];
/** Single petals that stand along the rim, and how far each leans over it: in front less, or we would only see their edge. The last is the dark satin one that sticks out to the right. */
const LOOSE: [round: number, leans: number, size: number, tone: number][] = [
  [-0.5, 0.42, 27, 0.92], [-0.18, 0.3, 25, 0.8], [0.16, 0.46, 28, 1], [0.5, 0.34, 25, 0.84], [0.8, 0.5, 27, 0.9], [-0.84, 0.5, 25, 0.86], [-1.2, 0.8, 27, 0.95], [1.16, 0.8, 26, 0.86], [2, 0.95, 27, 0.9], [2.7, 0.95, 27, 0.9], [-2.7, 0.95, 27, 0.9], [-2, 0.95, 27, 0.9], [1.42, 0.8, 37, 0.4],
];

/** When the buds close again, and when all is still. */
const CLOSES = 6.3;
const END = 8.6;

export default async function flowers(spec: Spec, kit: Kit): Promise<Ornament> {
  const plaster = kit.keep(await pictured(PLASTER));
  const s = spec.size[1] / 0.172;
  const { alone } = kit.where;
  /** The shelf above, from its own foot. */
  const roof = (spec.size[1] + (spec.over ?? 1)) / s;
  const group = new Group();
  const stands = new Group();
  stands.scale.setScalar(s);
  group.add(kit.shadow(0.082 * s, 0.078 * s, 0.6), stands);
  stands.add(pot(kit, plaster));

  const on = (round: number, tilt: number) => new Vector3(Math.sin(tilt) * Math.sin(round), Math.cos(tilt), Math.sin(tilt) * Math.cos(round));
  /** The bunch is a flat dome: this far out under a rose that looks this way. */
  const heart = (looks: Vector3, deep = 1) => new Vector3(looks.x * 43 * deep, HIGH / MM - 8 + looks.y * 27 * deep, looks.z * 43 * deep).multiplyScalar(MM);
  const roses: Rose[] = [
    ...ROSES.map(([round, tilt, size, tone], n) => ({ leaves: rose(n + 1), looks: on(round, tilt), at: heart(on(round, tilt)), size: size * MM, tone })),
    ...FILLS.map(([round, tilt, size, tone], n) => ({ leaves: rose(n + 20, 3), looks: on(round, tilt), at: heart(on(round, tilt), 1.06), size: size * MM, tone })),
    ...LOOSE.map(([round, leans, size, tone], n) => ({ leaves: [{ round, leans: 0.12, size: 1, wide: size > 30 ? 0.6 : 1.2, out: 0, twist: (chance(n + 9) - 0.5) * 0.5, tone: 1, turn: 0 }], looks: on(round, leans), at: heart(on(round, 1.45), 1.02), size: size * MM, tone })),
    ...BUDS.map(([round, tilt, size, comes], n) => ({ leaves: rose(n + 40), looks: on(round, tilt + (alone ? 0 : 0.22)), at: heart(on(round, tilt)), size: size * MM, comes, tone: 1.45 })),
  ];

  const fabric = silk(kit);
  const red = kit.surface({ colour: '#c80f1c', map: fabric, tinted: true, both: true, rough: 0.94, glow: [0, 0, 0] });
  const shapes = [petal(0.4), petal(2.3)].map((g) => kit.keep(g));
  const all = roses.flatMap((r) => r.leaves.map((leaf) => ({ r, leaf })));
  const meshes = shapes.map((shape, which) => {
    const mesh = new InstancedMesh(shape, red, all.filter((_, n) => n % 2 === which).length);
    mesh.frustumCulled = false;
    stands.add(mesh);
    return mesh;
  });
  const tint = new Color();
  all.forEach(({ r, leaf }, n) => meshes[n % 2].setColorAt(n >> 1, tint.setRGB(1, mix(0.7, 1.25, chance(n)), mix(0.8, 1.2, chance(n + 5))).multiplyScalar(r.tone * leaf.tone)));

  /** How far the buds rise. On its shelf the next board is close above it. */
  const rise = alone ? 0.03 : 0.02;

  // ------------------------------------------------------------------ falling petals
  const fallen = new Swarm(shapes[0], red, 14, true);
  const glint = kit.drawn(32, 32, (pen) => {
    const fall = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
    fall.addColorStop(0, 'rgba(255,255,255,1)');
    fall.addColorStop(0.3, 'rgba(255,255,255,0.55)');
    fall.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = fall;
    pen.fillRect(0, 0, 32, 32);
  });
  const dust = new Swarm(kit.keep(new PlaneGeometry(1, 1)), kit.keep(new MeshBasicMaterial({ map: glint, blending: AdditiveBlending, transparent: true, depthWrite: false })), 90, true);
  [fallen, dust].forEach(({ mesh }) => {
    mesh.visible = false;
    group.add(mesh);
  });

  const [q, lean, m, home, p] = [new Quaternion(), new Quaternion(), new Matrix4(), new Matrix4(), new Vector3()];
  const [turn, size] = [new Euler(), new Vector3()];
  const leaned = new Matrix4();
  let t = -1;
  let closes = CLOSES;
  let dropped = 0;
  /** Called back: everything goes faster. */
  let hurry = false;

  /** Every petal in its place. `breath` is 1 at rest: less is drawn in, more is wide open. */
  const arrange = (breath: number, sway: number) => {
    all.forEach(({ r, leaf }, n) => {
      const bud = r.comes !== undefined;
      const late = bud ? t - r.comes! : 0;
      const up = bud ? smooth(0, 1.1, late) * (1 - smooth(closes + 0.5, closes + 1.5, t)) : 1;
      if (t < 0 && bud) {
        meshes[n % 2].setMatrixAt(n >> 1, m.makeScale(0, 0, 0));
        return;
      }
      // The whole flower rocks on its stem, each a little later than the one before it.
      const swing = sway * Math.sin(t * 2.6 - r.at.x * 28 + r.size * 90);
      const nod = sway * 0.6 * Math.sin(t * 1.9 + r.at.z * 30);
      q.setFromUnitVectors(UP, p.copy(r.looks).setX(r.looks.x + swing).setZ(r.looks.z + nod).normalize());
      p.copy(r.at).multiplyScalar(bud ? 1 : mix(1, breath, 0.35));
      p.x += swing * 0.018;
      if (bud) p.addScaledVector(r.looks, mix(-0.026, rise, up));
      const big = r.size * (bud ? up : mix(1, breath, 0.4));
      p.y = Math.min(p.y, roof - big * 0.85);
      home.compose(p, q, size.setScalar(big));
      // A bud opens petal by petal, the outer ones first; the others only stretch.
      const open = bud ? smooth(0.7 + leaf.turn * 1.1, 1.7 + leaf.turn * 1.1, late) * (1 - smooth(closes + (1 - leaf.turn) * 0.45, closes + 0.75 + (1 - leaf.turn) * 0.45, t)) : 1;
      const out = bud ? mix(-0.16, leaf.leans * 0.95, open) : leaf.leans * mix(1, breath, 1.5);
      turn.set(out, leaf.round, 0, 'YXZ');
      lean.setFromEuler(turn);
      p.set(0, 0, leaf.out).applyEuler(turn.set(0, leaf.round, 0, 'YXZ'));
      leaned.compose(p, lean, size.set(leaf.size * leaf.wide * (bud ? mix(0.72, 1, open) : 1), leaf.size, leaf.size));
      home.multiply(leaned).multiply(m.makeRotationY(leaf.twist));
      meshes[n % 2].setMatrixAt(n >> 1, home);
    });
    meshes.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
  };

  /** One lets go at the edge and slips over the rim. */
  const drop = (n: number) => {
    const round = [0.5, -0.7, 0.05, -1.15, 1.2, -0.35, 0.85, -0.05, 1.5, -1.5, 0.3, -0.9][n % 12];
    const from = on(round, 1.0 + chance(n) * 0.2);
    const at = heart(from).addScaledVector(from, 0.026).multiplyScalar(s);
    const bit = fallen.add({
      at,
      go: from.clone().multiplyScalar(0.06).setY(0.05),
      turn: new Euler(1.2, round, 0, 'YZX'),
      size: (0.021 + chance(n + 1) * 0.008) * s,
      tint: tint.setRGB(1, 1, 1).multiplyScalar(0.85 + chance(n + 2) * 0.3),
      own: [chance(n + 4) * 6.28, 2.6 + chance(n + 5) * 1.2, round, 0, 0.7 + chance(n + 6) * 0.5],
    });
    if (bit) bit.size.x *= 1.1;
  };

  // On its page they lie at the foot for a moment; in the room they sail down past the shelves.
  const floor = alone ? 0.004 : -0.46;
  const fly = (bit: Bit, dt: number) => {
    if (hurry && !bit.own[3]) bit.own[3] = bit.age;
    const [phase, pace, round, landed, far] = bit.own;
    if (landed) {
      const late = bit.age - landed;
      bit.go.set(0, alone ? 0 : -0.05, 0);
      const flat = 1 - Math.exp(-dt * 12);
      bit.turn.x += (Math.PI / 2 - bit.turn.x) * flat;
      bit.turn.z -= bit.turn.z * flat;
      const wait = alone && !hurry ? 0.55 : 0;
      if (late > wait) {
        bit.size.multiplyScalar(Math.exp(-dt * 5));
        if (chance(bit.n * 7 + Math.floor(late * 30)) > 0.55) dust.add({ at: p.copy(bit.at).add(turned.set(chance(late * 91) - 0.5, 0.2, chance(late * 57) - 0.5).multiplyScalar(0.02)), go: turned.set((chance(late * 13) - 0.5) * 0.04, 0.03 + chance(late * 17) * 0.05, (chance(late * 23) - 0.5) * 0.04), life: 0.8 + chance(late * 37) * 0.7, tint: tint.setRGB(1, 0.2, 0.13) });
      }
      return late < wait + 0.8;
    }
    // Like a leaf: it slides to one side, slows down as it turns up, and slides back.
    const a = phase + bit.age * pace;
    const slide = Math.cos(a);
    const drag = 1 - Math.exp(-dt * 3.2);
    const sideways = 0.12 * slide;
    bit.go.x += (Math.cos(round) * sideways + Math.sin(round) * 0.045 * far - bit.go.x) * drag;
    bit.go.z += ((alone ? Math.cos(round) * 0.03 * far : 0.055 * far * (1 - smooth(0.6, 1.6, bit.age))) - bit.go.z) * drag;
    bit.go.y += (-0.105 - 0.05 * Math.abs(slide) * (alone ? 1 : 2.4) - bit.go.y) * drag;
    bit.turn.x += (Math.PI / 2 + 0.55 * Math.sin(a * 0.7) - bit.turn.x) * drag;
    bit.turn.y += dt * (chance(bit.n) - 0.5) * 2.4;
    bit.turn.z += (0.8 * Math.sin(a) * Math.sign(Math.cos(round)) - bit.turn.z) * drag;
    if (bit.at.y < floor && bit.go.y < 0) bit.own[3] = bit.age;
    return true;
  };
  const turned = new Vector3();

  const rest = () => {
    t = -1;
    [fallen, dust].forEach(({ mesh }) => (mesh.visible = false));
    arrange(1, 0);
  };
  rest();

  const listen = () => {
    const { sound } = kit;
    sound.puff({ low: 300, high: 900, loud: 0.05, attack: 0.7, decay: 0.5 });
    BUDS.forEach(([, , , comes], n) => {
      sound.puff({ low: 1200, high: 2600, loud: 0.018, attack: 0.3, decay: 0.7, wait: comes + 0.6 });
      sound.pluck([392, 494, 587, 740, 880][n], { loud: 0.05, decay: 2, wait: comes + 0.75 });
    });
    sound.puff({ low: 900, high: 260, loud: 0.035, attack: 0.3, decay: 1.1, wait: CLOSES + 0.3 });
  };

  return {
    group,
    size: [0.142 * s, 0.172 * s, 0.134 * s],
    play: () => {
      if (t >= 0) return;
      t = 0;
      closes = CLOSES;
      dropped = 0;
      hurry = false;
      if (kit.calm) {
        kit.sound.pluck(587, { loud: 0.05, decay: 2 });
        return;
      }
      [fallen, dust].forEach(({ mesh }) => (mesh.visible = true));
      listen();
    },
    stop: () => {
      if (t < 0) return;
      closes = Math.min(closes, t);
      dropped = 99;
      hurry = true;
    },
    step: (dt, { evening }) => {
      const through = mix(0.03, 0.012, evening);
      if (t >= 0) t += hurry ? dt * 2.6 : dt;
      if (kit.calm && t > 5) t = -1;
      if (t < 0) {
        red.uniforms.glow.value.set(through, through * 0.02, through * 0.03);
        return false;
      }
      if (kit.calm) {
        const warm = smooth(0, 1.5, t) * (1 - smooth(2.5, 5, t));
        const lit = through + 0.16 * warm;
        red.uniforms.glow.value.set(lit, lit * 0.06, lit * 0.05);
        return true;
      }
      const ends = closes + END - CLOSES;
      // In, and slowly out again.
      const breath = 1 - 0.17 * smooth(0, 0.85, t) + 0.33 * smooth(0.85, 2.7, t) - 0.16 * smooth(closes - 0.2, ends - 0.5, t);
      const lit = through + 0.05 * smooth(0.9, 2.6, t) * (1 - smooth(closes, ends, t));
      red.uniforms.glow.value.set(lit, lit * 0.02, lit * 0.03);
      arrange(breath, 0.075 * smooth(0.7, 1.9, t) * (1 - smooth(closes + 0.3, ends, t)));
      while (dropped < 12 && t > 2.5 + dropped * 0.27) drop(dropped++);
      const flying = fallen.step(dt, fly);
      const motes = dust.step(dt, (bit) => {
        bit.size.setScalar(0.0085 * s * Math.sin(Math.PI * Math.min(1, bit.age / bit.life)));
      });
      if (t > ends && !flying && !motes) rest();
      return t >= 0;
    },
  };
}
