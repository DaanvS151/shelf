/**
 * A bunch of keys. Tap it: it rises, jingles and turns in the light; the old key finds a keyhole of
 * light in the air, turns, and for a moment something golden shines through.
 */
import { Color, CustomBlending, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, SrcAlphaFactor, Vector3, type BufferGeometry } from 'three';
import { haziness, light, spot } from './fireflies/swarm';
import { chance, clamp, mix, pause, smooth, type Kit, type Ornament, type Spec } from './kit';
import { Puppet } from './owl/puppet';
import { airy, beam, doorKey, drawHole, handled, oldKey, ring, RING, smallKey } from './keys/metal';

/** Where one of them is: the ring's middle or a key's hole, and how it is turned. */
interface Stand {
  at: Vector3;
  turn: Quaternion;
}

const UP = 1.25;
const SEEK = 2.65;
const READY = 3.35;
const IN = 3.95;
const TURN = 4.2;
const OPEN = 4.6;
const BACK = 5.75;
const OUT = 6.15;
const LEFT = 6.7;
const OVER = 7.5;
const END = 8.2;
const MOTES = 26;
/** The bunch on the shelf is this much smaller than keys usually are. */
const FIT = 0.84;

const Y = new Vector3(0, 1, 0);
const hump = (a: number, b: number, c: number, d: number, t: number) => smooth(a, b, t) * (1 - smooth(c, d, t));

/** A key with its blade along `go` and the edge with the teeth towards `teeth`. */
function aimed(at: Vector3, go: Vector3, teeth: Vector3): Stand {
  const x = go.clone().normalize();
  const y = new Vector3().crossVectors(teeth, x).normalize();
  const z = new Vector3().crossVectors(x, y);
  return { at, turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)) };
}

export default async function keys(_spec: Spec, kit: Kit): Promise<Ornament> {
  const { alone } = kit.where;
  const group = new Group();
  const all = new Group();
  all.scale.setScalar(FIT);
  all.position.x = 0.0055; // its middle over its foot
  group.add(all);
  // One after the other, so no picture has to wait for all of them.
  const parts: BufferGeometry[] = [];
  for (const make of [ring, oldKey, doorKey, smallKey]) {
    parts.push(make());
    await pause();
  }
  const map = kit.drawn(768, 813, (pen) => handled(pen, false));
  await pause();
  const relief = kit.drawn(768, 813, (pen) => handled(pen, true), false);
  await pause();
  const metal = kit.surface({ tinted: true, map, relief: { map: relief, height: 0.00012 }, rough: 0.24, metal: 0.94 });
  const bunch = new Puppet(kit, parts, metal);
  const shadow = kit.shadow(0.062, 0.05, 0.5);
  all.add(shadow, bunch.mesh);

  // Fanned out flat: the ring to the right, the keys to the left, one on top of the other.
  const flat = (x: number, y: number, z: number, round: number, tilt: number) => aimed(new Vector3(x, y, z), new Vector3(Math.cos(round), tilt, -Math.sin(round)), new Vector3(Math.sin(round), 0, Math.cos(round)));
  const middle = new Vector3(0.0162, 0.0034, 0.002);
  const hangs = (round: number, y: number) => [middle.x + Math.cos(round) * RING, y, middle.z - Math.sin(round) * RING] as const;
  const fan: Stand[] = [
    { at: middle, turn: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.03) },
    flat(...hangs(2.45, 0.0062), 2.62, -0.075),
    flat(...hangs(3.05, 0.0024), 3.3, -0.022),
    flat(...hangs(4.05, 0.0052), 3.95, -0.12),
  ];

  // On the shelf they were put down as keys are: the ring leans back against the old key, the others slid off to the front.
  const back = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.95);
  const leans = new Vector3(0.0162, RING * Math.sin(0.95) + 0.0012, -0.004);
  const on = (round: number, off = 0) => new Vector3(Math.cos(round) * RING, off, -Math.sin(round) * RING).applyQuaternion(back).add(leans);
  const rest: Stand[] = [
    { at: leans, turn: back },
    aimed(on(2.5, 0.0012), new Vector3(-0.95, -0.21, -0.12), new Vector3(-0.1, -0.62, 0.78)),
    aimed(on(3.45, 0.0002), new Vector3(-0.96, -0.02, 0.2), new Vector3(-0.1, 0.5, -0.86)),
    aimed(on(4.5, 0.0004), new Vector3(-0.6, -0.03, 0.74), new Vector3(-0.7, 0.2, -0.68)),
  ];

  // In the air the fan stands upright, a little further forward.
  const centre = new Vector3(0, alone ? 0.012 : 0.036, alone ? 0.004 : 0.115);
  const lift = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 - 0.12);
  const air: Stand[] = fan.map(({ at, turn }) => ({ at: at.clone().applyQuaternion(lift).add(centre), turn: lift.clone().multiply(turn) }));

  // The keyhole looks at us from the side, so that one sees the key go in.
  const aside = alone ? 0.62 : 0.9;
  const facing = new Vector3(-Math.sin(aside), 0, Math.cos(aside));
  const go = facing.clone().negate();
  const door = centre.clone().add(new Vector3(alone ? 0.026 : 0.034, 0.004, -0.012));
  const down = new Vector3(0, -1, 0);
  const locked = (deep: number, teeth: Vector3) => {
    const at = door.clone().addScaledVector(go, deep - 0.0535);
    const middle = at.clone().add(new Vector3(-RING * 0.86, -RING * 0.5, 0.002));
    const under = (x: number, y: number) => new Vector3(middle.x + x * RING, middle.y + y * RING, middle.z + 0.002);
    return [
      { at: middle, turn: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 - 0.35) },
      aimed(at, go, teeth.clone().negate()), // its bit is on the far edge
      aimed(under(-0.62, -0.78), new Vector3(-0.42, -0.9, 0.1), new Vector3(0.9, -0.4, 0)),
      aimed(under(0.05, -1), new Vector3(0.12, -1, 0.12), new Vector3(1, 0.1, 0)),
    ] satisfies Stand[];
  };
  const across = new Vector3().crossVectors(go, down); // where the bit points when it has turned
  const outside = locked(0, down);
  const inside = locked(0.0155, down);
  const turned = locked(0.0155, down.clone().multiplyScalar(-0.1).add(across));

  const marks: [when: number, stand: Stand[]][] = [[0, rest], [UP, air], [SEEK, air], [READY, outside], [READY + 0.18, outside], [IN, inside], [TURN, inside], [OPEN, turned], [BACK - 0.35, turned], [BACK, inside], [OUT, outside], [LEFT, air], [OVER - 0.05, air], [END, rest]];

  // The light. In the room it is seen from further off, so there is more of it.
  const large = alone ? 1 : 1.3;
  const hole = new Mesh(kit.keep(new PlaneGeometry(0.052, 0.052)), kit.keep(new MeshBasicMaterial({ map: kit.drawn(192, 192, drawHole), transparent: true, depthWrite: false, side: DoubleSide })));
  // What is through the keyhole cannot be seen from here: this hides it and shows nothing itself.
  const beyond = new Mesh(kit.keep(new PlaneGeometry(0.04, 0.034)), kit.keep(new MeshBasicMaterial({ colorWrite: false, side: DoubleSide })));
  beyond.position.z = -0.0004;
  beyond.renderOrder = 1.5;
  bunch.mesh.renderOrder = 2;
  const rays = new Mesh(kit.keep(beam(3.6)), kit.keep(airy()));
  rays.scale.setScalar(0.0215);
  const lock = new Group().add(beyond, hole, rays);
  lock.position.copy(door);
  lock.rotation.y = -aside;
  // It colours the air behind the keys instead of only adding to it: on a blue wall amber light alone turns grey.
  // Not `transparent`, so that it is drawn before the keys and before what hides the end of the old one.
  const haze = new Mesh(kit.keep(new PlaneGeometry(0.15 * large, 0.15 * large)), kit.keep(new MeshBasicMaterial({ map: haziness(kit), color: '#ffa53c', depthWrite: false, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor })));
  haze.position.copy(door).addScaledVector(facing, -0.012);
  const dust = new InstancedMesh(kit.keep(new PlaneGeometry(1, 1)), light(kit, spot(kit, 0.12)), MOTES);
  dust.frustumCulled = false;
  for (let n = 0; n < MOTES; n++) dust.setColorAt(n, new Color('#ffd58a').multiplyScalar(0.4 + 0.6 * chance(n)));
  haze.renderOrder = 1;
  hole.renderOrder = rays.renderOrder = 3;
  dust.renderOrder = 6;
  const lights = [lock, haze, dust];
  all.add(...lights);

  const [m, spin, q, p, one] = [new Matrix4(), new Matrix4(), new Quaternion(), new Vector3(), new Vector3(1, 1, 1)];
  const [here, look] = [new Quaternion(), new Quaternion()];
  let t = Infinity;
  let calling = 0;
  let stopping = false;

  function show() {
    const there = 1 - smooth(0, 1, calling);
    let n = 0;
    while (n < marks.length - 2 && marks[n + 1][0] <= t) n++;
    const [[from, a], [to, b]] = [marks[n], marks[n + 1]];
    const share = smooth(from, to, t);
    // The bunch turns round once in the air, and once back.
    const round = Math.PI * 2 * (smooth(0.35, SEEK, t) - smooth(LEFT - 0.35, END - 0.1, t)) * there;
    const risen = hump(0, UP, OVER, END, t);
    spin.makeRotationY(round);
    spin.setPosition(p.set(centre.x, 0, centre.z).sub(p.clone().applyAxisAngle(Y, round)).multiplyScalar(risen * there));
    const jolt = hump(OPEN - 0.12, OPEN, OPEN, OPEN + 0.7, t);
    for (let k = 0; k < 4; k++) {
      p.lerpVectors(a[k].at, b[k].at, share);
      q.slerpQuaternions(a[k].turn, b[k].turn, share);
      // Keys that hang swing after whatever moves the ring.
      const swing = k === 1 ? 0.02 : 0.1 + 0.03 * k;
      const free = risen * (0.35 + 0.65 * (1 - smooth(1.6, 2.6, t)) + 0.9 * jolt + 0.7 * hump(IN - 0.3, IN, IN, IN + 0.5, t));
      q.multiply(look.setFromAxisAngle(Y, swing * free * Math.sin(t * (7.4 + k * 1.1) + k * 2)));
      p.y += 0.0011 * risen * Math.sin(t * 2.2) * (1 - hump(READY, READY + 0.1, OUT - 0.1, OUT, t));
      p.lerp(rest[k].at, 1 - there);
      q.slerp(rest[k].turn, 1 - there);
      bunch.put(k, m.compose(p, q, one).premultiply(spin));
    }
    shadow.material.opacity = 0.5 * (1 - 0.8 * risen * there);
  }

  function shine(evening: number) {
    const there = 1 - smooth(0, 1, calling);
    const calm = kit.calm;
    const seen = (calm ? hump(0, 0.9, 2.7, 3.9, t) : hump(SEEK - 0.1, READY - 0.05, OUT, LEFT - 0.05, t)) * there;
    const pour = (calm ? 0.7 * seen : hump(OPEN - 0.18, OPEN + 0.12, BACK - 0.45, BACK, t)) * there;
    for (const l of lights) l.visible = seen > 0.001;
    lock.scale.setScalar(large * mix(0.2, 1, smooth(0, 0.8, seen)));
    beyond.visible = t > READY && t < OUT && !calm;
    hole.material.opacity = seen * mix(0.8, 1, pour);
    rays.visible = pour > 0.001;
    rays.material.uniforms.bright.value = pour * (alone ? mix(0.62, 0.7, evening) : 0.85) * (1 + 0.06 * Math.sin(t * 7));
    haze.material.opacity = (0.16 * seen + (alone ? 0.4 : 0.55) * pour) * mix(0.8, 1, evening);
    metal.uniforms.glow.value.set(0.42, 0.26, 0.08).multiplyScalar(pour * 0.55);
    for (let n = 0; n < MOTES; n++) {
      const own = (chance(n + 3) + t * (0.12 + 0.12 * chance(n + 5))) % 1;
      p.set((chance(n) - 0.5) * 0.02 * (1 + own * 1.4) + 0.002 * Math.sin(t * 2 + n), (chance(n + 1) - 0.45) * 0.024 * (1 + own * 1.4), own * 0.075).applyAxisAngle(Y, -aside).add(door);
      dust.setMatrixAt(n, m.compose(p, look, one.setScalar(pour * Math.sin(own * Math.PI) * (0.0022 + 0.0034 * chance(n + 7)) * large)));
    }
    one.setScalar(1);
    dust.instanceMatrix.needsUpdate = true;
  }

  function still() {
    [t, calling] = [0, 0];
    show();
    shine(0);
    metal.uniforms.glow.value.set(0, 0, 0);
    t = Infinity;
  }
  still();
  const last = kit.calm ? 4 : END;

  return {
    group,
    size: [0.063, 0.021, 0.05],
    get view() {
      const { x, y, z } = group.position;
      return alone ? { x: 0, y: 0, z: 0, d: 0.3, yaw: 0, pitch: 0.62 } : { x: x + 0.016, y: y + 0.03, z: z + 0.08, d: 0.26, yaw: 0, pitch: 0.2 };
    },
    play() {
      if (t < last) return;
      t = calling = 0;
      stopping = false;
      const { sound } = kit;
      if (kit.calm) return;
      sound.jingle({ count: 6, loud: 0.035, wait: 0.05 });
      sound.jingle({ count: 9, loud: 0.028, wait: 0.75 });
      sound.jingle({ count: 4, loud: 0.02, wait: SEEK + 0.15 });
      sound.knock(1700, { loud: 0.04, wait: IN - 0.1 });
      sound.knock(980, { loud: 0.1, wait: OPEN - 0.06 });
      sound.knock(1500, { loud: 0.05, wait: OPEN + 0.02 });
      [523, 784, 1047, 1319].forEach((pitch, n) => sound.bell(pitch, { loud: 0.03, decay: 2, wait: OPEN + 0.08 + n * 0.05 }));
      sound.knock(1200, { loud: 0.05, wait: BACK - 0.05 });
      sound.jingle({ count: 7, loud: 0.03, wait: END - 0.3 });
    },
    stop() {
      if (t < last) stopping = true;
    },
    step(dt, seen) {
      if (t >= last) return false;
      t += dt;
      if (stopping) calling = Math.min(1, calling + dt / 0.85);
      if (t >= last || calling >= 1) {
        still();
        return false;
      }
      if (!kit.calm) show();
      group.getWorldQuaternion(here).invert();
      look.copy(here).multiply(seen.camera.quaternion);
      haze.quaternion.copy(look);
      shine(clamp(seen.evening));
      return true;
    },
  };
}
