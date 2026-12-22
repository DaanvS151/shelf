/**
 * The green tin. Tap it: something inside stirs, the lid opens like a book, and out come fireflies.
 * They swirl before the shelves, blink together for a moment, and go home one by one. The last is only just in time.
 */
import { Group, Mesh, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { Swarm, haziness, light, type Air, type Times } from './fireflies/swarm';
import { box, front, inside, lid, LID, seam, underLid, type Tin } from './fireflies/tin';
import { clamp, mix, pause, smooth, spring, type Kit, type Ornament, type Spec } from './kit';

const POP = 0.72;
const OPEN = 0.98;
const CLOSE = 7.35;
const SHUT = 8.05;
const END = 8.6;
const TIMES: Times = { first: 1.2, out: 2.75, back: 5.2, home: 7.72 };
const CALM: Times = { ...TIMES, home: 5.4 };
const WIDE = 1.84; // how far it opens, in radians

/** Up between a and b, down between c and d. */
const hump = (a: number, b: number, c: number, d: number, t: number) => smooth(a, b, t) * (1 - smooth(c, d, t));

/** How far the lid is open: a crack first, then wide, and shut again faster and faster. */
function ajar(t: number): number {
  const crack = 0.13 * spring(clamp((t - POP) / 0.3), 0.6);
  const swing = (WIDE - 0.13) * spring(clamp((t - OPEN) / 1.5), 0.12) * smooth(OPEN, OPEN + 0.3, t);
  if (t < CLOSE) return crack + swing;
  const shut = clamp((t - CLOSE) / (SHUT - CLOSE));
  const bounce = 0.05 * Math.sin(Math.PI * clamp((t - SHUT) / 0.16));
  return WIDE * (1 - shut ** 2 * (1.6 - 0.6 * shut)) + bounce;
}

export default async function fireflies(spec: Spec, kit: Kit): Promise<Ornament> {
  const { alone } = kit.where;
  const tin: Tin = { width: spec.size[0], height: spec.size[1], depth: 0.042 };
  const group = new Group();
  const body = new Group();
  // One after the other, so no picture has to wait for all of it.
  const map = kit.drawn(256, 544, (pen) => front(pen, false));
  await pause();
  const relief = kit.drawn(256, 544, (pen) => front(pen, true), false);
  await pause();
  const enamel = kit.surface({ colour: [0.82, 0.74, 0.72], map, relief: { map: relief, height: 0.0011 }, tinted: true, rough: 0.42 });
  const brass = kit.surface({ tinted: true, rough: 0.36, metal: 0.9 });
  const lacquer = kit.surface({ colour: '#8a6a34', tinted: true, rough: 0.4, metal: 0.4 });
  await pause();
  const cover = new Group();
  const hinge = tin.depth / 2 - LID;
  const under = kit.mesh(underLid(tin), lacquer);
  const depths = kit.mesh(inside(tin), lacquer);
  // The lid turns round its left edge.
  const hung = new Group().add(kit.mesh(lid(tin), enamel), under);
  hung.position.set(tin.width / 2, 0, -hinge);
  cover.position.set(-tin.width / 2, 0, hinge);
  cover.add(hung);
  const shadow = kit.shadow(tin.width * 1.05, tin.depth * 1.5, 0.6);
  body.add(kit.mesh(box(tin), brass), depths, cover);
  group.add(shadow, body);

  await pause();

  // What the light does outside the tin.
  const leak = new Mesh(kit.keep(seam(tin)), light(kit, null, true));
  const soft = haziness(kit);
  const haze = new Mesh(kit.keep(new PlaneGeometry(0.62, 0.62)), light(kit, soft));
  haze.position.set(0.012, tin.height * 0.46, tin.depth / 2 + 0.03);
  const pool = new Mesh(kit.keep(new PlaneGeometry(0.95, 0.8)), light(kit, soft));
  pool.position.set(0.12, tin.height * 0.45, tin.depth / 2 + 0.017); // on the fronts of the books
  leak.renderOrder = pool.renderOrder = 3;
  haze.renderOrder = 4;
  haze.material.color.set('#ffa040');
  haze.material.depthTest = false; // the open lid would cut it in two
  pool.material.color.set('#ff8f30');
  body.add(leak);
  group.add(haze);
  if (!alone) group.add(pool);

  const air: Air = alone
    ? { middle: new Vector3(0.015, 0.145, 0.125), reach: new Vector3(0.145, 0.155, 0.08), size: 1.1 }
    : { middle: new Vector3(0.15, 0.14, 0.19), reach: new Vector3(0.19, 0.2, 0.13), size: 1.75 };
  const times = kit.calm ? CALM : TIMES;
  const swarm = new Swarm(kit, air, times, tin);
  group.add(...swarm.parts);

  const end = kit.calm ? CALM.home + 0.2 : END;
  const facing = new Quaternion();
  const home = new Quaternion();
  let t = Infinity;
  let calling = 0; // runs to 1 when they have to be home soon
  let stopping = false;

  /** Shuts everything away that only exists while it plays. */
  function rest() {
    swarm.show(false);
    for (const thing of [under, depths, leak, haze, pool]) thing.visible = false;
    cover.rotation.y = 0;
    body.rotation.z = body.position.x = body.position.z = shadow.position.z = 0;
    lacquer.uniforms.glow.value.set(0, 0, 0);
    enamel.uniforms.glow.value.set(0, 0, 0);
  }

  function show(evening: number) {
    const there = 1 - smooth(0, 1, calling);
    const open = kit.calm ? 0 : ajar(t) * there;
    cover.rotation.y = -open;
    under.visible = depths.visible = open > 0.001;
    // Something in there moves.
    const stir = kit.calm ? 0 : (hump(0.02, 0.08, 0.12, 0.26, t) + 1.3 * hump(0.36, 0.42, 0.48, 0.66, t)) * there;
    body.rotation.z = 0.011 * stir * Math.sin(t * 62);
    // On the shelf it first comes forward, so that the lid clears the side of the bookcase.
    if (!alone && !kit.calm) body.position.z = shadow.position.z = 0.028 * hump(0.3, POP, SHUT, END - 0.05, t) * there;
    body.position.x = 0.0006 * stir * Math.sin(t * 47);

    const lit = kit.calm ? hump(0, 0.9, CALM.home - 1.3, CALM.home, t) * there : Math.max(0.35 * stir, smooth(POP - 0.1, OPEN + 0.5, t) * (1 - smooth(SHUT - 0.1, SHUT + 0.4, t))) * there;
    swarm.show(kit.calm ? t > 0.1 : open > 0.001);
    if (swarm.parts[0].visible) swarm.place(t, { there: kit.calm ? 1 : there, evening, still: kit.calm, facing });
    // Their light goes out with them, and comes home with them.
    const warm = lit * mix(0.38, 1, swarm.inside) * mix(0.85, 0.62, evening) * (1 + 0.05 * Math.sin(t * 9) + 0.03 * Math.sin(t * 23));
    lacquer.uniforms.glow.value.set(1.15, 0.8, 0.42).multiplyScalar(warm);
    const wide = smooth(0.05, 1.2, open);
    leak.visible = lit > 0.001;
    leak.material.opacity = lit * mix(kit.calm ? 0.42 : 0.9, 0.25, wide) * mix(0.75, 1, evening);
    haze.visible = pool.visible = leak.visible;
    haze.material.opacity = (kit.calm ? 0.4 : wide) * warm * mix(0.3, 0.36, evening);
    pool.material.opacity = (kit.calm ? 0.4 : wide) * lit * mix(0.16, 0.34, evening);
  }

  rest();
  return {
    group,
    size: [tin.width, tin.height, tin.depth],
    get view() {
      const { x, y } = group.position;
      return alone ? undefined : { x: x + 0.13, y: y + 0.135, z: 0.05, d: 0.9, yaw: 0.1, pitch: 0.04 };
    },
    play() {
      if (t < end) return;
      t = calling = 0;
      stopping = false;
      if (kit.calm) return;
      const { sound } = kit;
      [0.06, 0.13, 0.4, 0.46, 0.53].forEach((wait, n) => sound.knock(1150 + n * 90, { loud: 0.035, wait }));
      sound.knock(1900, { loud: 0.07, wait: POP });
      sound.puff({ low: 500, high: 1500, loud: 0.03, attack: 0.3, decay: 0.7, wait: OPEN });
      // They sing as they come out, and once together.
      [784, 988, 1175, 1319, 1568].forEach((pitch, n) => sound.pluck(pitch, { loud: 0.022, decay: 1.4, wait: TIMES.first + 0.2 + n * 0.27 }));
      [0, 0.72].forEach((late) => sound.bell(1175, { loud: 0.018, decay: 1.3, wait: TIMES.back - 1.5 + late }));
      sound.knock(1500, { loud: 0.11, wait: SHUT });
      sound.knock(2300, { loud: 0.03, wait: SHUT + 0.14 });
    },
    stop() {
      if (t < end) stopping = true;
    },
    step(dt, seen) {
      if (t >= end) return false;
      t += dt;
      if (stopping) calling = Math.min(1, calling + dt / 0.85);
      if (t >= end || calling >= 1) {
        t = Infinity;
        rest();
        return false;
      }
      group.getWorldQuaternion(home).invert();
      facing.copy(home).multiply(seen.camera.quaternion);
      haze.quaternion.copy(facing);
      show(clamp(seen.evening));
      return true;
    },
  };
}
