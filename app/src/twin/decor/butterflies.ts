/** The painted tin. Its lid lifts, the painted butterflies come loose and fly a round, one sits down on the lid, and all of them go back into the paint. */
import { Color, Euler, Group, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { pictured } from './buddha/unpack';
import { BARE, PAINTING } from './butterflies/painting';
import { onBall, tin } from './butterflies/tin';
import { bodyShape, wingShape, wingSheet } from './butterflies/wings';
import { chance, clamp, mix, smooth, type Kit, type Ornament, type Shade, type Spec } from './kit';

/** How it stands: the seam leans back and a little to the left, and the ship looks at whoever stands before it. */
const STANDS = new Matrix4().makeBasis(new Vector3(0.9881, 0.1539, 0), new Vector3(-0.1458, 0.9364, -0.3192), new Vector3(-0.0491, 0.3154, 0.9477));

/** When the lid goes up, when they turn for home and when it comes down again. */
const OPENS = 0.5;
const HOME = 6.5;
const SHUTS = 7.75;
const END = 8.7;
const LIFT = 0.0145;

interface Kin {
  /** Painted on the foot, at this longitude and latitude, its head turned this far from the right; the others come out of the gap. */
  painted?: [longitude: number, latitude: number, head: number];
  /** The side of the gap it comes out of, in degrees. */
  side: number;
  span: number;
  tint: Shade;
  leaves: number;
  /** Its round: how wide, how high, how fast (radians per second) and where it starts. */
  wide: number;
  high: number;
  pace: number;
  phase: number;
}

/** The painter's other colour: the blue of the elephant. The brown wings turn into it. */
const BLUE: Shade = [0.3, 0.85, 5];

const KIN: Kin[] = [
  { painted: [-13, -9.5, 72], side: -20, span: 0.034, tint: [1, 1, 1], leaves: 0.62, wide: 0.096, high: 0.118, pace: 1.35, phase: 3.6 },
  { painted: [18, -7, 40], side: 30, span: 0.027, tint: [1.02, 0.86, 0.66], leaves: 0.68, wide: 0.1, high: 0.07, pace: -1.6, phase: 1.4 },
  { side: 24, span: 0.034, tint: BLUE, leaves: 1.02, wide: 0.09, high: 0.13, pace: 1.7, phase: 0.6 },
  { side: -48, span: 0.026, tint: [1, 0.8, 0.6], leaves: 1.16, wide: 0.104, high: 0.1, pace: -1.45, phase: 5.2 },
  { side: 62, span: 0.03, tint: BLUE, leaves: 1.3, wide: 0.112, high: 0.052, pace: 1.5, phase: 2.2 },
  { side: -8, span: 0.024, tint: [1.05, 0.92, 0.72], leaves: 1.46, wide: 0.088, high: 0.142, pace: -1.9, phase: 4.1 },
  { side: -84, span: 0.031, tint: BLUE, leaves: 1.6, wide: 0.116, high: 0.085, pace: 1.3, phase: 5.9 },
  { side: 96, span: 0.023, tint: [1.1, 0.98, 0.7], leaves: 1.78, wide: 0.1, high: 0.12, pace: -1.6, phase: 0.2 },
];
/** This one sits down for a while. */
const RESTS = { who: 2, from: 2.7, to: 6.15, at: onBall(27, 14) };

interface Flyer extends Kin {
  at: Vector3;
  was: Vector3;
  turn: Quaternion;
  beat: number;
  /** How far its wings are raised, and how far they swing. */
  raised: number;
  swing: number;
  /** Where it sits on the paint, and how it lies there. */
  spot?: { at: Vector3; turn: Quaternion; off: Vector3 };
}

const UP = new Vector3(0, 1, 0);

export default async function butterflies(spec: Spec, kit: Kit): Promise<Ornament> {
  const [painting, without] = (await Promise.all([pictured(PAINTING), pictured(BARE)])).map((t) => kit.keep(t));
  const { alone } = kit.where;
  // Its page turns everything a little; the painting has to be seen from the front.
  const stands = alone ? new Matrix4().makeRotationY(0.3).multiply(STANDS) : STANDS;
  const r = spec.size[0] / 2;
  const group = new Group();
  const { group: ball, lid, bare, gold, paint } = tin(kit, r, painting, without, stands);
  ball.position.y = r - 0.0006;
  ball.updateMatrix();
  const shade = kit.shadow(r * 1.5, r * 1.4, 0.62);
  const haze = kit.halo('#ffc878', r * 3.4);
  haze.position.copy(ball.position);
  haze.material.opacity = 0;
  haze.visible = false;
  group.add(shade, ball, haze);

  // ------------------------------------------------------------------ the butterflies
  const sheet = wingSheet(kit);
  const skin = kit.surface({ colour: [1.25, 1.25, 1.25], map: sheet, both: true, rough: 0.72 });
  const many = (mesh: InstancedMesh) => {
    mesh.frustumCulled = mesh.visible = false;
    group.add(mesh);
    return mesh;
  };
  const front = many(new InstancedMesh(kit.keep(wingShape(false)), skin, KIN.length * 2));
  const hind = many(new InstancedMesh(kit.keep(wingShape(true)), skin, KIN.length * 2));
  const bodies = many(new InstancedMesh(kit.keep(bodyShape()), kit.surface({ colour: '#4a3322', rough: 0.85, both: true }), KIN.length));
  // On the shelf you see them from further away.
  const large = alone ? 1.2 : 1.55;
  const flock: Flyer[] = KIN.map((kin) => ({ ...kin, at: new Vector3(), was: new Vector3(), turn: new Quaternion(), beat: 0, raised: 1.5, swing: 0, spot: kin.painted && spotOf(kin.painted) }));
  flock.forEach(({ tint }, n) => [front, hind].forEach((wings) => [0, 1].forEach((side) => wings.setColorAt(n * 2 + side, new Color(...(tint as [number, number, number]))))));

  /** How a painted one lies on the foot of the tin: on its side, the wings together. */
  function spotOf([longitude, latitude, head]: [number, number, number]) {
    const off = onBall(longitude, latitude);
    const [east, north] = [onBall(longitude + 90, 0), onBall(longitude, latitude + 90)];
    const a = (head * Math.PI) / 180;
    const ahead = east.clone().multiplyScalar(Math.cos(a)).addScaledVector(north, Math.sin(a));
    const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(off, ahead.clone().cross(off), ahead).premultiply(stands));
    return { at: off.clone().multiplyScalar(r + 0.0006).applyMatrix4(ball.matrix), turn, off: off.clone().transformDirection(stands) };
  }

  // Where they fly: round the tin on its own page; on the shelf before the books.
  const before = r + 0.014 + 0.052;
  const round = (f: Flyer, t: number, out: Vector3) => {
    const a = f.phase + f.pace * t;
    const [w, u] = [f.phase * 1.7, f.phase * 2.3];
    out.set(
      Math.sin(a) * f.wide * (alone ? 1 : 1.75) + 0.011 * Math.sin(t * 4.1 + w) + 0.006 * Math.sin(t * 9.3 + u),
      f.high + 0.021 * Math.sin(a * 1.31 + u) + 0.009 * Math.sin(t * 5.3 + w) + 0.004 * Math.sin(t * 11.7 + u),
      (alone ? Math.cos(a) * f.wide : before + Math.cos(a * 0.8) * 0.036) + 0.009 * Math.sin(t * 4.7 + u),
    );
    return out;
  };

  let t = -1;
  let home = HOME;
  let shuts = SHUTS;
  const [spot, gate, inside, go, side, ahead, up] = Array.from({ length: 7 }, () => new Vector3());
  const [aim, basis, m] = [new Quaternion(), new Matrix4(), new Matrix4()];
  const doll = new Object3D();
  const hinge = new Matrix4();
  const lying = new Euler();

  /** Half open and rocking: the lid. Before it opens something knocks against it from within. */
  const moveLid = () => {
    const knock = (at: number, high: number) => high * Math.max(0, 1 - ((t - at - 0.06) / 0.06) ** 2);
    const open = smooth(OPENS, OPENS + 0.75, t) * (1 - smooth(shuts, shuts + 0.42, t) ** 1.6);
    const over = 1 + 0.16 * Math.exp(-(((t - OPENS - 0.72) / 0.2) ** 2));
    const drift = open * Math.sin((t - OPENS) * 2.1);
    const bounce = 0.0008 * Math.max(0, 1 - ((t - shuts - 0.5) / 0.07) ** 2);
    lid.position.y = knock(0.05, 0.0008) + knock(0.26, 0.0012) + LIFT * open * over + 0.0007 * drift + bounce;
    lid.rotation.set(-0.085 * open + 0.012 * drift - knock(0.26, 0.008), 0, 0.02 * open * Math.sin((t - OPENS) * 1.7 + 1));
    lid.updateMatrix();
    const light = smooth(OPENS - 0.1, OPENS + 0.9, t) * (1 - smooth(shuts - 0.2, shuts + 0.4, t));
    const flicker = light * (0.92 + 0.08 * Math.sin(t * 5.1));
    gold.inside.uniforms.glow.value.set(0.5 * flicker, 0.2 * flicker, 0.04 * flicker);
    haze.material.opacity = 0.5 * flicker;
  };

  const place = (f: Flyer, n: number, dt: number) => {
    const late = t - f.leaves;
    const back = t - home - (f.spot ? 0 : 0.045 * (n - 2));
    const gone = back > (f.spot ? 1.3 : 0.95);
    if (late < 0 || gone) return false;
    const { at, was } = f;
    was.copy(at);
    // Out through the gap (or off the paint), then into its round; and the same way back.
    const a = (f.side * Math.PI) / 180;
    gate.set(Math.sin(a) * r * 1.32, lid.position.y / 2 + r * 0.02, Math.cos(a) * r * 1.32).applyMatrix4(ball.matrix);
    if (f.spot) {
      inside.copy(f.spot.at);
      gate.copy(inside).addScaledVector(f.spot.off, 0.022).addScaledVector(UP, 0.008);
    } else inside.set(Math.sin(a) * r * 0.62, lid.position.y / 2, Math.cos(a) * r * 0.62).applyMatrix4(ball.matrix);
    const wait = f.spot ? 0.34 : 0;
    round(f, t, spot);
    const settles = f.spot ? smooth(0.95, 1.25, back) : smooth(0.62, 0.95, back);
    at.copy(inside).lerp(gate, smooth(wait, wait + 0.42, late)).lerp(spot, smooth(wait + 0.18, wait + 1.25, late));
    if (back > 0) at.lerp(gate, smooth(0, 0.8, back)).lerp(inside, settles);
    let sits = f.spot ? Math.max(1 - smooth(wait - 0.1, wait + 0.3, late), smooth(0.86, 1.2, back)) : 0;
    let size = f.spot ? mix(1, large, smooth(0.2, 1.1, late) * (1 - smooth(0.2, 1, back))) : large * (Math.min(smooth(-0.05, 0.4, late), 1 - smooth(0.7, 0.95, back)) * 0.85 + 0.15);
    if (f.spot) size *= mix(0.93, 1, smooth(0, 0.3, late));

    // Which way it looks: along its flight, half upright, and we see their backs.
    go.subVectors(at, was);
    if (go.lengthSq() > 1e-10 && dt > 0) {
      ahead.copy(go).setY(go.y * 0.35).normalize();
      up.set(0, 1, 0.75).addScaledVector(ahead, -0.6);
      side.crossVectors(up, ahead).normalize();
      up.crossVectors(ahead, side);
      aim.setFromRotationMatrix(basis.makeBasis(side, up, ahead));
      f.turn.slerp(aim, 1 - Math.exp(-dt * 7));
    }
    let [raised, swing] = [0.22, 0.95];
    if (n === RESTS.who) {
      const down = smooth(RESTS.from, RESTS.from + 0.8, t) * (1 - smooth(Math.min(RESTS.to, home - 0.35), Math.min(RESTS.to, home - 0.35) + 0.6, t));
      if (down > 0) {
        up.copy(RESTS.at).transformDirection(lid.matrix).transformDirection(ball.matrix);
        spot.copy(RESTS.at).multiplyScalar(r + 0.0016).applyMatrix4(lid.matrix).applyMatrix4(ball.matrix);
        at.lerp(spot.addScaledVector(up, 0.02 * (1 - down)), down);
        ahead.copy(UP).applyAxisAngle(up, 0.5).addScaledVector(up, -ahead.dot(up)).normalize();
        side.crossVectors(up, ahead).normalize();
        ahead.crossVectors(side, up);
        aim.setFromRotationMatrix(basis.makeBasis(side, up, ahead));
        f.turn.slerp(aim, down * (1 - Math.exp(-dt * 14)));
        // It opens and closes its wings, slowly, as they do in the sun.
        const calm = smooth(0.9, 1, down);
        raised = mix(raised, 0.72 - 0.6 * Math.cos((t - RESTS.from - 0.9) * 2.7), calm);
        swing = mix(swing, 0, calm);
      }
    }
    if (f.spot && sits > 0) {
      f.turn.slerp(f.spot.turn, sits > 0.98 ? 1 : 1 - Math.exp(-dt * 16 * sits));
      // Still on the paint, it tries its wings.
      const tries = smooth(0.06, 0.34, late) * (1 - smooth(0.9, 1.25, back));
      raised = mix(raised, mix(1.52, 0.75, tries), sits);
      swing = mix(swing, 0, sits);
    }
    f.raised = raised;
    f.swing = swing;
    // A few strokes, a short glide, and on.
    const glides = smooth(0.72, 0.9, Math.sin(t * 2.3 + f.phase * 5)) * 0.8;
    f.beat += dt * Math.PI * 2 * mix(9.5 + chance(n) * 2.5, 2, glides);
    const swings = f.swing * (1 - glides * 0.75);
    at.y -= 0.0016 * swings * Math.sin(f.beat);
    doll.position.copy(at);
    doll.quaternion.copy(f.turn);
    doll.scale.setScalar(f.span * size);
    doll.updateMatrix();
    bodies.setMatrixAt(n, doll.matrix);
    at.y += 0.0016 * swings * Math.sin(f.beat);
    [front, hind].forEach((wings, which) => {
      const angle = clamp(f.raised + swings * (which ? 0.82 : 1) * Math.sin(f.beat - which * 0.55), -0.85, 1.53);
      for (const left of [0, 1]) {
        lying.set(0, 0, left ? Math.PI - angle : angle);
        hinge.makeRotationFromEuler(lying).setPosition(0, 0.012, which ? -0.01 : 0.02);
        wings.setMatrixAt(n * 2 + left, m.multiplyMatrices(doll.matrix, hinge));
      }
    });
    return true;
  };

  const none = new Matrix4().makeScale(0, 0, 0);
  const show = (on: boolean) => [front, hind, bodies, bare, haze, ...gold.meshes].forEach((mesh) => (mesh.visible = on));

  const rest = () => {
    t = -1;
    lid.position.set(0, 0, 0);
    lid.rotation.set(0, 0, 0);
    paint.uniforms.glow.value.set(0, 0, 0);
    paint.uniforms.colour.value.set(1, 1, 1);
    haze.material.opacity = 0;
    show(false);
  };

  const listen = () => {
    const { sound } = kit;
    sound.knock(1500, { loud: 0.05, wait: 0.16 });
    sound.knock(1350, { loud: 0.07, wait: 0.38 });
    sound.puff({ low: 500, high: 1500, loud: 0.03, attack: 0.25, decay: 0.5, wait: OPENS });
    // Wings: hardly more than a breath each.
    KIN.forEach(({ leaves }, n) => {
      for (let k = 0; k < 5; k++) sound.puff({ low: 1500 + n * 120, high: 2600, loud: 0.014 - k * 0.002, attack: 0.012, decay: 0.05, wait: leaves + 0.25 + k * 0.095 });
      sound.pluck([784, 988, 1175, 1319, 1568, 1760, 1976, 2349][n], { loud: 0.022, decay: 1.4, wait: leaves + 0.2 });
    });
  };
  const click = () => {
    kit.sound.knock(1150, { loud: 0.12, wait: 0.38 });
    kit.sound.knock(1400, { loud: 0.05, wait: 0.55 });
  };

  let clicked = false;
  /** Called back: everything goes faster. */
  let hurry = false;
  return {
    group,
    size: [r * 2, r * 2, r * 2],
    play: () => {
      if (t >= 0) return;
      t = 0;
      home = HOME;
      shuts = SHUTS;
      clicked = hurry = false;
      if (kit.calm) {
        kit.sound.bell(784, { loud: 0.05, decay: 2.6 });
        return;
      }
      flock.forEach((f, n) => {
        f.at.set(0, 0, 0);
        f.beat = chance(n + 20) * 6;
        if (f.spot) f.turn.copy(f.spot.turn);
        [front, hind].forEach((wings) => [0, 1].forEach((left) => wings.setMatrixAt(n * 2 + left, none)));
        bodies.setMatrixAt(n, none);
      });
      show(true);
      listen();
    },
    stop: () => {
      if (t < 0) return;
      hurry = true;
      if (t >= home) return;
      home = Math.min(home, t);
      shuts = Math.min(shuts, t + 0.9);
    },
    step: (dt) => {
      if (t < 0) return false;
      t += hurry ? dt * (kit.calm ? 4 : 2) : dt;
      if (kit.calm) {
        // The paint wakes up for a moment, and goes back to sleep.
        const warm = smooth(0, 1.4, t) * (1 - smooth(2.6, 5, t));
        paint.uniforms.colour.value.set(1 + 0.42 * warm, 1 + 0.3 * warm, 1 + 0.12 * warm);
        haze.visible = true;
        haze.material.opacity = 0.45 * warm;
        if (t > 5) rest();
        return t >= 0;
      }
      moveLid();
      bare.visible = true;
      (bare.material as typeof paint).uniforms.solid.value = smooth(0.62, 0.78, t) * (1 - smooth(home + 1.14, home + 1.3, t));
      flock.forEach((f, n) => {
        if (place(f, n, dt)) return;
        [front, hind].forEach((wings) => [0, 1].forEach((left) => wings.setMatrixAt(n * 2 + left, none)));
        bodies.setMatrixAt(n, none);
      });
      [front, hind, bodies].forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
      if (!clicked && t > shuts) {
        clicked = true;
        click();
      }
      if (t > shuts + END - SHUTS) rest();
      return t >= 0;
    },
  };
}
