/** The works: a brass cylinder with pins, a steel comb whose teeth they lift, and a small fan that keeps the pace. */
import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { chance, clamp, lathe, mix, shaded, smooth, type Kit, type Shade } from '../kit';
import { BRASS, polished } from './cabinet';
import { LAST, NOTES, TEETH, timeOf } from './score';
import { join } from './shapes';

const R = 0.0118;
const PITCH = 0.004;
const REACH = 0.0011; // how far a pin sticks out
const TIP = R + REACH * 0.45; // where the teeth end
const HOLD = 0.36; // beats a pin needs to lift a tooth
const LIFT = 0.0017;
const TURN = (Math.PI * 2) / (LAST + 3.4); // once round is the whole tune

const across = (tooth: number) => (tooth - (TEETH.length - 1) / 2) * PITCH;
const long = (tooth: number) => mix(0.0245, 0.0135, tooth / (TEETH.length - 1));

export interface Movement {
  group: Group;
  /** How warm the light on it is, 0 to 1. */
  light: (much: number) => void;
  /** Shows it at this beat, `t` seconds after the first note. */
  show: (beat: number, t: number, dt: number, speed: number) => void;
}

/** `floor`: what it stands on; `axis`: how high the cylinder lies. */
export function movement(kit: Kit, floor: number, axis: number): Movement {
  const group = new Group();
  const brass = polished(kit, 0.26);
  const steel = polished(kit, 0.3);
  const open = (y: number) => clamp(0.3 + (y - floor) / 0.03);
  const part = (shape: BufferGeometry, tint: Shade = BRASS) => shaded(shape, (p) => [tint, open(p.y)]);
  const block = (w: number, h: number, d: number, x: number, y: number, z: number, tint?: Shade) => part(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), tint);

  const holder = (x: number) => [
    block(0.003, axis - floor, 0.015, x, floor, 0),
    part(new CylinderGeometry(0.0075, 0.0075, 0.003, 24).rotateZ(Math.PI / 2).translate(x, axis, 0)),
    part(new CylinderGeometry(0.0022, 0.0022, 0.0042, 12).rotateZ(Math.PI / 2).translate(x, axis, 0), '#d8ac68'),
  ];
  const top = axis + 0.001;
  group.add(
    kit.mesh(
      join(
        block(0.15, 0.0022, 0.082, 0, floor, 0.004),
        block(0.096, top - 0.0026 - floor, 0.011, 0, floor, 0.0445, '#7a5228'),
        ...holder(-0.0475),
        ...holder(0.0475),
        block(0.0125, axis - floor - 0.001, 0.024, 0.0645, floor, 0),
        block(0.015, 0.0016, 0.007, 0.0645, axis - 0.001, 0, '#cc9a52'),
      ),
      brass,
    ),
    kit.mesh(join(part(comb(top), '#99938b'), ...[-0.036, 0, 0.036].flatMap((x) => screw(x, top + 0.0013, 0.0452)), ...[-0.0645, 0.0645].flatMap((x) => screw(x, floor + 0.0022, -0.03)), ...screw(0.0585, axis + 0.0006, 0)), steel),
  );

  // What turns: the drum with the spring in it, the cylinder and the wheel.
  const drum = new Group();
  drum.position.y = axis;
  const turned = lathe(
    [[0, -0.0675], [0.0035, -0.0675], [0.0035, -0.0675], [0.0035, -0.0668], [0.0035, -0.0668], [0.0128, -0.0668], [0.0142, -0.0656], [0.0142, -0.0656], [0.0142, -0.0635], [0.0136, -0.063], [0.0136, -0.054], [0.0142, -0.0535], [0.0142, -0.0512], [0.0142, -0.0512], [0.0128, -0.05], [0.0128, -0.05], [0.003, -0.05], [0.003, -0.05], [0.003, -0.0456], [0.003, -0.0456], [R - 0.0008, -0.0456], [R, -0.0449], [R, -0.0449], [R, 0.0449], [R, 0.0449], [R - 0.0008, 0.0456], [R - 0.0008, 0.0456], [0.003, 0.0456], [0.003, 0.0456], [0.003, 0.056]],
    56,
  );
  turned.rotateZ(-Math.PI / 2);
  drum.add(kit.mesh(join(shaded(turned, (p) => [Math.abs(p.x) < 0.0445 ? '#b47c36' : BRASS, 1]), shaded(wheel(0.0144, 44, 0.0512, 0.0024), () => ['#c28d48', 1])), brass));

  const others = 230;
  const pins = kit.keep(new InstancedMesh(kit.keep(new CylinderGeometry(0.00026, 0.00044, REACH * 1.5, 5, 1)), polished(kit, 0.3, '#e8cd96'), NOTES.length + others));
  const [m, q, at, one, size, x] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(1, 1, 1), new Vector3(1, 1, 1), new Vector3(1, 0, 0)];
  const pin = (n: number, side: number, angle: number) => {
    // A pin stands straight on the cylinder; `angle` counts from the comb upwards.
    q.setFromAxisAngle(x, Math.PI / 2 - angle);
    m.compose(at.set(side, Math.sin(angle), Math.cos(angle)).multiply(new Vector3(1, R + REACH * 0.25, R + REACH * 0.25)), q, one);
    pins.setMatrixAt(n, m);
  };
  NOTES.forEach((note, n) => pin(n, across(note.tooth), -note.beat * TURN + 0.02));
  // The pins of other tunes pass between the teeth.
  for (let n = 0; n < others; n++) pin(NOTES.length + n, across(Math.floor(chance(n) * (TEETH.length - 1))) + PITCH / 2, Math.floor(chance(n + 0.5) * 108) * (Math.PI / 54));
  drum.add(pins);

  const teeth = kit.keep(new InstancedMesh(kit.keep(tooth()), polished(kit, 0.24, '#aaa39a'), TEETH.length));
  teeth.instanceMatrix.setUsage(DynamicDrawUsage);
  const beats = TEETH.map((_, k) => NOTES.filter((note) => note.tooth === k).map((note) => note.beat));

  const fan = new Group();
  fan.position.set(0.0672, axis + 0.0006, 0);
  const vanes = [0, 1].map((n) => new BoxGeometry(0.0058, 0.0075, 0.0004).translate(0.0045, 0.0062, 0).rotateY(n * Math.PI));
  fan.add(kit.mesh(shaded(join(new CylinderGeometry(0.0008, 0.0008, 0.0125, 8).translate(0, 0.0062, 0), ...vanes), () => ['#d09a52', 1]), brass));
  group.add(drum, teeth, fan);

  const show = (beat: number, t: number, dt: number, speed: number) => {
    drum.rotation.x = -beat * TURN;
    fan.rotation.y += dt * 21 * speed;
    beats.forEach((mine, k) => {
      const next = mine.find((b) => b > beat);
      const last = mine.findLast((b) => b <= beat);
      const up = next === undefined ? 0 : smooth(-0.35, 1, 1 - (next - beat) / HOLD) * Number(next - beat < HOLD);
      const since = last === undefined ? 9 : t - timeOf(last);
      const ring = since < 0.6 ? Math.exp(-since * 9) * Math.cos(since * 150) * 0.4 : 0;
      q.setFromAxisAngle(x, ((up - ring) * LIFT) / long(k));
      teeth.setMatrixAt(k, m.compose(at.set(across(k), top, TIP + long(k)), q, size.setZ(long(k))));
    });
    teeth.instanceMatrix.needsUpdate = true;
  };
  show(-3, -3, 0, 0);
  return {
    group,
    light: (much) => {
      brass.uniforms.glow.value.set(0.1, 0.05, 0.012).multiplyScalar(much);
      steel.uniforms.glow.value.set(0.04, 0.024, 0.012).multiplyScalar(much);
    },
    show,
  };
}

/** One tooth, one unit long, from its root towards the cylinder; it gets thinner and ends in a point. */
function tooth(): BufferGeometry {
  const shape = new BoxGeometry(0.0031, 0.0011, 1, 1, 1, 6).translate(0, 0, -0.5);
  const at = shape.getAttribute('position');
  for (let n = 0; n < at.count; n++) {
    const far = -at.getZ(n);
    const thin = far > 0.99 ? 0.42 : mix(1, 0.82, far);
    at.setXYZ(n, at.getX(n) * thin, at.getY(n) * mix(1, 0.7, far), at.getZ(n));
  }
  shape.computeVertexNormals();
  return shape;
}

/** The plate the teeth grow from: the low notes have the longest ones. */
function comb(y: number): BufferGeometry {
  const [half, back] = [0.0465, 0.0502];
  const shape = new BoxGeometry(2 * half, 0.0026, 1);
  const at = shape.getAttribute('position');
  for (let n = 0; n < at.count; n++) at.setXYZ(n, at.getX(n), at.getY(n) + y, at.getZ(n) > 0 ? back : TIP + (at.getX(n) < 0 ? long(0) : long(TEETH.length - 1)));
  shape.computeVertexNormals();
  return shape;
}

/** Blued steel, with a slot. */
function screw(x: number, y: number, z: number): BufferGeometry[] {
  const head = new CylinderGeometry(0.0025, 0.0028, 0.001, 16).translate(x, y + 0.0005, z);
  const slot = new BoxGeometry(0.0046, 0.0001, 0.0006).rotateY(0.6 + x * 31).translate(x, y + 0.00102, z);
  return [shaded(head, () => ['#24406f', 1]), shaded(slot, () => ['#05070c', 0.2])];
}

/** A toothed wheel across the x axis. */
function wheel(r: number, count: number, x: number, thick: number): BufferGeometry {
  const position: number[] = [];
  const point = (n: number): [number, number] => {
    const turn = ((Math.floor(n / 4) + [0, 0.22, 0.5, 0.72][n % 4]) / count) * Math.PI * 2;
    const far = n % 4 === 1 || n % 4 === 2 ? r : r - 0.0014;
    return [Math.cos(turn) * far, Math.sin(turn) * far];
  };
  for (let n = 0; n < count * 4; n++) {
    const [a, b] = [point(n), point((n + 1) % (count * 4))];
    const [low, high] = [x - thick / 2, x + thick / 2];
    position.push(high, 0, 0, high, ...a, high, ...b, low, 0, 0, low, ...b, low, ...a);
    position.push(low, ...a, low, ...b, high, ...a, low, ...b, high, ...b, high, ...a);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setAttribute('uv', new BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  shape.computeVertexNormals();
  return shape;
}
