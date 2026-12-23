/**
 * A small carved owl. It dozes by day and is awake in the evening, and its head always turns to
 * whoever is there. Tap it: it wakes, looks all the way round, shakes its feathers, hoots, and flies
 * a round past the shelves. On its own page it stretches its wings instead.
 */
import { AdditiveBlending, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { clamp, mix, pause, smooth, spring, type Kit, type Ornament, type Seen, type Spec } from './kit';
import { body, dishes, eye, lid, NECK, skull, socket } from './owl/body';
import { coat } from './owl/coat';
import { Flight } from './owl/flight';
import { Plumage } from './owl/plumage';
import { Puppet } from './owl/puppet';
import { plume, wing, type Hold } from './owl/wings';

/** How the owl holds itself. All zero (but the lids) is how it stands on the shelf. */
interface Pose {
  /** 0 shut, 1 wide open. */
  lids: number;
  /** The head: round, down, and aside, on top of where it looks by itself. */
  round: number;
  nod: number;
  tilt: number;
  /** The body: forward, down into its knees, and swollen. */
  lean: number;
  crouch: number;
  swell: number;
  /** When the ruffle began, in seconds ago; below 0 there is none. */
  ruffle: number;
  wing: Hold;
  /** Share of the round flown, and how far it lies forward in the air. */
  flown: number;
  lying: number;
}

const WAKE = 0;
const BLINK = 0.7;
const ROUND = 0.9;
const RUFFLE = 2.1;
const HOOT = 2.75;
const GO = 3.5;
const AIR = 2.9;
const STRETCH = 2.1;
const DOZE = 0.8;

/** What the amber of the iris is multiplied by to glow. */
const GLOW = new Vector3(0.78, 0.74, 0.5);
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const ONE = new Vector3(1, 1, 1);

/** Up between a and b, down between c and d. */
const hump = (a: number, b: number, c: number, d: number, t: number) => smooth(a, b, t) * (1 - smooth(c, d, t));
/** Shuts for a moment. */
const blink = (at: number, t: number) => 1 - hump(at, at + 0.07, at + 0.1, at + 0.24, t);

export default async function owl(spec: Spec, kit: Kit): Promise<Ornament> {
  const { alone } = kit.where;
  const flies = !alone && !kit.calm;
  const land = GO + 0.3 + AIR;
  const end = (kit.calm ? HOOT : flies ? land + 0.35 : GO + STRETCH) + DOZE;

  const group = new Group();
  const bird = new Group();
  const cover = lid();
  // One after the other, so no picture has to wait for all of it.
  const trunk = body();
  await pause();
  const head = skull();
  await pause();
  const wood = new Puppet(kit, [trunk, head, cover, cover, cover, cover], kit.surface({ tinted: true, rough: 0.64 }));
  await pause();
  const coats = coat();
  const wings = [...wing(1), ...wing(-1)];
  await pause();
  const plumage = new Plumage(kit, [...coats, ...wings]);
  await pause();
  const glass = kit.surface({ tinted: true, rough: 0.03 });
  const { shape, widen } = eye();
  const eyes = new InstancedMesh(kit.keep(shape), glass, 2);
  eyes.frustumCulled = false;
  const glare = shine(kit);
  bird.add(wood.mesh, plumage.mesh, eyes, glare);
  const shadow = kit.shadow(0.086, 0.08);
  group.add(shadow, bird);
  const cast = flies ? castShadow(kit) : undefined;
  if (cast) group.add(cast);

  const flight = new Flight();
  const sockets = dishes.map(socket);
  const [m, q, p, at, turn] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(), new Quaternion()];
  const [stand, poll] = [new Matrix4(), new Matrix4()]; // the body, and the head on it
  const upside = new Quaternion().setFromAxisAngle(Z, Math.PI);
  const gaze = { round: 0, nod: 0 };
  let t = Infinity;
  let calm = 0; // 1 once it has been told to stop and is back in its place
  let stopping = false;
  let evening = -1;
  let dressed = '';

  /** What it does at this moment. */
  function act(): Pose {
    const pose: Pose = { lids: 0, round: 0, nod: 0, tilt: 0, lean: 0, crouch: 0, swell: 0, ruffle: -1, wing: { open: 0, raise: 0, beat: 0, tip: 0 }, flown: 0, lying: 0 };
    const doze = mix(0.4, 0.86, clamp(evening));
    const awake = smooth(WAKE, WAKE + 0.3, t) * (1 - smooth(end - DOZE, end, t));
    pose.lids = mix(doze, 1, awake) * (t < end ? blink(BLINK, t) : 1);
    if (t >= end) return pose;
    if (kit.calm) return pose;
    // It wakes with a start,
    const start = hump(WAKE, 0.22, 0.45, 1, t);
    pose.swell = 0.02 * start;
    pose.crouch = -0.03 * start;
    pose.nod = -0.12 * start;
    // looks a little to one side, and then all the way round the other;
    pose.round = -0.5 * hump(ROUND - 0.1, ROUND + 0.14, ROUND + 0.14, ROUND + 0.5, t) + 2 * Math.PI * whirl((t - ROUND - 0.16) / 1.15);
    pose.tilt = 0.1 * hump(ROUND - 0.1, ROUND + 0.2, ROUND + 0.6, ROUND + 1.2, t);
    // shakes its feathers out, from the tail to the crown;
    const shake = t - RUFFLE;
    if (shake > 0 && shake < 1) {
      pose.ruffle = shake;
      const shiver = hump(0.06, 0.2, 0.4, 0.8, shake) * Math.sin(shake * 58);
      pose.round += 0.1 * shiver;
      pose.tilt += 0.07 * hump(0.06, 0.2, 0.4, 0.8, shake) * Math.cos(shake * 58);
      pose.swell += 0.035 * hump(0, 0.2, 0.4, 0.9, shake);
      pose.wing.open = 0.12 * hump(0, 0.2, 0.45, 0.8, shake);
      pose.lids *= 1 - 0.6 * hump(0, 0.12, 0.45, 0.7, shake);
    }
    // and hoots: a short note and a long one.
    const note = 0.7 * hump(HOOT - 0.02, HOOT + 0.08, HOOT + 0.12, HOOT + 0.3, t) + hump(HOOT + 0.32, HOOT + 0.46, HOOT + 0.62, HOOT + 0.95, t);
    pose.swell += 0.045 * note;
    pose.lean = 0.1 * note;
    pose.nod += 0.16 * note;
    pose.lids *= 1 - 0.3 * note;
    if (flies) fly(pose);
    else stretch(pose);
    return pose;
  }

  /** Wings wide, a shake, and in again. */
  function stretch(pose: Pose) {
    const s = t - GO;
    const wide = s < 1.1 ? spring(clamp(s / 0.75), 0.2) * smooth(0, 0.1, s) : 1 - smooth(1.25, 1.95, s);
    const flutter = hump(0.55, 0.7, 0.95, 1.25, s) * Math.sin((s - 0.55) * 46);
    // Out to the side first, and only then up.
    pose.wing = { open: wide, raise: 0.86 * smooth(0.45, 1, wide), beat: -0.2 * wide + 0.1 * flutter, tip: -0.32 * wide + 0.26 * flutter * 1.2 };
    pose.crouch += 0.05 * hump(-0.25, -0.02, 0, 0.2, s) - 0.035 * wide;
    pose.lean += 0.07 * hump(-0.25, -0.02, 0, 0.2, s) - 0.06 * wide;
    pose.nod -= 0.08 * wide;
    pose.tilt += 0.03 * flutter;
  }

  /** Down into its knees, off, and home again. */
  function fly(pose: Pose) {
    const s = t - GO;
    const duck = hump(-0.05, 0.22, 0.24, 0.36, s);
    const touch = t - land;
    const air = clamp((s - 0.3) / AIR);
    pose.crouch += 0.12 * duck + 0.1 * hump(-0.02, 0.07, 0.07, 0.36, touch);
    pose.lean += 0.3 * duck;
    pose.nod -= 0.2 * duck;
    pose.round += 0.25 * duck;
    pose.flown = whole(air);
    // It stands close to a book: its wings are only open while it is clear of the shelf.
    const wide = smooth(0.035, 0.1, flight.ahead(pose.flown));
    // Three beats to get away, two to climb, three short ones to brake; it glides in between.
    const strong = 0.85 * hump(0.2, 0.4, 0.95, 1.3, s) + 0.55 * hump(AIR - 1.05, AIR - 0.85, AIR - 0.55, AIR - 0.2, s) + 0.5 * hump(AIR - 0.5, AIR - 0.3, AIR + 0.05, AIR + 0.4, s);
    const beat = s * (s > AIR - 0.6 ? 34 : 23);
    const glide = 0.16 + 0.04 * Math.sin(s * 5);
    pose.wing = {
      open: wide * (1 - 0.16 * strong * Math.max(0, Math.sin(beat))),
      raise: wide * mix(0.05, 0.5, smooth(AIR - 0.45, AIR, s)),
      beat: wide * (glide + strong * Math.cos(beat)),
      tip: wide * (glide * 1.8 + strong * 1.25 * Math.cos(beat - 1)),
    };
    pose.wing.open += 0.14 * hump(0.02, 0.14, 0.2, 0.46, touch); // they settle
    pose.lying = 1.15 * smooth(0.02, 0.2, air) * (1 - smooth(0.76, 0.93, air)) - 0.35 * hump(0.84, 0.93, 0.95, 1, air);
    if (air > 0 && air < 1) pose.crouch -= 0.02;
  }

  /** Puts everything where the pose wants it. `there` is how much of the pose counts. */
  function show(pose: Pose, there: number) {
    const round = pose.round * there + gaze.round * (1 - smooth(0.02, 0.1, pose.flown) * (1 - smooth(0.9, 1, pose.flown)));
    const wide = 1 + pose.swell * there + pose.crouch * there * 0.4;
    stand.compose(p.set(0, 0, 0.012), q.setFromAxisAngle(X, pose.lean * there), at.set(wide, 1 - pose.crouch * there, wide)).multiply(m.makeTranslation(0, 0, -0.012));
    turn.setFromAxisAngle(Y, round).multiply(q.setFromAxisAngle(X, (pose.nod - pose.lying * 0.94 - pose.lean * 0.7) * there + gaze.nod)).multiply(q.setFromAxisAngle(Z, pose.tilt * there));
    poll.compose(p.copy(NECK), turn, ONE).premultiply(stand).multiply(m.makeTranslation(-NECK.x, -NECK.y, -NECK.z));
    wood.put(1, poll);
    glare.matrix.copy(poll);
    glare.matrixWorldNeedsUpdate = true;

    const open = mix(mix(0.4, 0.86, clamp(evening)), pose.lids, there);
    const [upper, lower] = [mix(-0.32, 0.98, open), mix(-0.36, -1.05, open)];
    sockets.forEach((s, n) => {
      eyes.setMatrixAt(n, m.compose(s, q.setFromAxisAngle(Y, (n ? 1 : -1) * 0.13), ONE).premultiply(poll));
      wood.put(2 + n * 2, m.compose(s, q.setFromAxisAngle(X, -upper), ONE).premultiply(poll));
      wood.put(3 + n * 2, m.compose(s, q.setFromAxisAngle(X, -lower).multiply(upside), ONE).premultiply(poll));
    });
    eyes.instanceMatrix.needsUpdate = true;

    const hold: Hold = { open: pose.wing.open * there, raise: pose.wing.raise * there, beat: pose.wing.beat * there, tip: pose.wing.tip * there };
    const tousled = pose.ruffle >= 0;
    // Most of the time only the head moves.
    const now = tousled ? '' : [...stand.elements, ...Object.values(hold)].join();
    const same = now !== '' && now === dressed;
    dressed = now;
    const lift = (late: number, n: number) => {
      if (!tousled) return 0;
      const s = pose.ruffle - late * 0.3;
      return there * 0.62 * hump(0, 0.12, 0.26, 0.6, s) * (0.72 + 0.28 * Math.sin(s * 52 + n * 1.7));
    };
    coats.forEach((f, n) => {
      if (f.part === 'head') plumage.put(n, f.at, f.turn, lift(f.late, n), poll);
      else if (!same) plumage.put(n, f.at, f.fan && hold.open ? turn.copy(f.turn).multiply(q.setFromAxisAngle(Z, f.fan * hold.open)) : f.turn, lift(f.late, n), stand);
    });
    if (!same) {
      wood.put(0, stand);
      wings.forEach((f, n) => {
        plume(f, hold, at, turn);
        plumage.put(coats.length + n, at, turn, lift(f.late, n), stand);
      });
    }
    plumage.done();

    flight.place(pose.flown, pose.lying);
    // It turns in the air round its own middle, not round its feet.
    bird.quaternion.identity().slerp(flight.turn, there);
    bird.position.copy(flight.at).multiplyScalar(there);
    bird.position.add(p.set(0, 0.052, 0)).sub(p.applyQuaternion(bird.quaternion));
    const high = flight.at.length() * there;
    shadow.material.opacity = 0.55 * (1 - smooth(0.004, 0.09, high));
    cast?.fall(group.position, bird.position, high, hold.open);
  }

  /** How straight its face looks at us: 1 is right at us, also in the air. */
  function facing({ camera }: Seen): number {
    group.worldToLocal(p.copy(camera.position)).sub(at.copy(NECK).applyQuaternion(bird.quaternion).add(bird.position));
    return at.set(0, 0, 1).transformDirection(poll).applyQuaternion(bird.quaternion).dot(p.normalize());
  }

  return {
    group,
    size: [spec.size[0] * 0.92, 0.11, 0.09],
    get view() {
      // Close enough to see it wake up, and just far enough for the whole round.
      const { x, y } = group.position;
      return alone ? undefined : { x: x + 0.016, y: y - 0.016, z: 0.06, d: 0.54, yaw: 0, pitch: 0.04 };
    },
    play() {
      if (t < end) return;
      t = 0;
      calm = 0;
      stopping = false;
      kit.sound.hoot(330, { wait: HOOT });
      if (kit.calm) return;
      kit.sound.puff({ low: 700, high: 1500, loud: 0.05, attack: 0.12, decay: 0.45, wait: RUFFLE + 0.05 });
      if (flies) kit.sound.puff({ low: 240, high: 620, loud: 0.06, attack: 0.1, decay: 0.5, wait: GO + 0.3 });
      else kit.sound.puff({ low: 320, high: 900, loud: 0.06, attack: 0.08, decay: 0.4, wait: GO + 0.05 });
    },
    stop() {
      if (t < end) stopping = true;
    },
    step(dt, seen) {
      const before = t;
      if (t < end) t += dt;
      if (stopping) calm = Math.min(1, calm + dt / 0.9);
      if (calm >= 1) t = end;
      if (t >= end) stopping = false;
      // It looks at whoever is there.
      group.worldToLocal(p.copy(seen.camera.position)).sub(NECK);
      const from = Math.atan2(p.x, p.z);
      const aim = { round: clamp(from, -1.25, 1.25), nod: clamp(-Math.atan2(p.y, Math.hypot(p.x, p.z)), -0.4, 0.3) };
      const near = 1 - Math.exp(-dt * 3);
      let far = 0;
      for (const key of ['round', 'nod'] as const) {
        const step = aim[key] - gaze[key];
        far = Math.max(far, Math.abs(step));
        if (Math.abs(step) >= STILL) gaze[key] += step * near;
      }
      const moving = before < end || far >= STILL;
      if (moving || evening !== seen.evening) {
        evening = seen.evening;
        const pose = act();
        const keen = t < end ? smooth(0, 0.35, t) * (1 - smooth(end - DOZE, end, t)) * (1 - calm) : 0;
        widen(mix(mix(0.52, 0.6, evening), mix(0.4, 0.46, evening), keen));
        glass.uniforms.glow.value.copy(GLOW).multiplyScalar(evening * (0.8 + 0.6 * keen));
        show(pose, 1 - smooth(0, 1, calm));
        glare.visible = evening > 0.02;
        glare.material.opacity = evening * mix(pose.lids, 1, calm) * (0.34 + 0.4 * keen) * smooth(0.6, 0.92, facing(seen)); // from the side it would hang beside the eyes
      }
      return moving;
    },
  };
}

const STILL = 0.01; // radians that nobody sees: as long as it moves, the picture isn't made sharper

/** A whole turn of the head: it starts slowly, whips round and comes to rest a little past where it should. */
const whirl = (v: number) => {
  const s = clamp(v);
  return s < 0.82 ? 1.03 * smooth(0, 0.82, s) : 1.03 - 0.03 * smooth(0.82, 1, s);
};

/** How the round is flown: away quickly, then steady, and slower towards home. */
const whole = (v: number) => mix(v, 1 - (1 - v) ** 2, 0.45) * smooth(-0.12, 0.2, v) ** 0.5;

/** The light of both eyes in the air before them. */
function shine(kit: Kit): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const map = kit.drawn(128, 64, (pen) => {
    for (const x of [42.4, 85.6]) {
      const fall = pen.createRadialGradient(x, 32, 0, x, 32, 31);
      fall.addColorStop(0.24, 'rgba(255,170,60,0)'); // the pupil stays black
      fall.addColorStop(0.42, 'rgba(255,176,70,0.62)');
      fall.addColorStop(0.62, 'rgba(255,160,60,0.24)');
      fall.addColorStop(1, 'rgba(255,140,40,0)');
      pen.fillStyle = fall;
      pen.fillRect(0, 0, 128, 64);
    }
  });
  const haze = new Mesh(kit.keep(new PlaneGeometry(0.09, 0.045).translate(0, dishes[0].middle.y, 0.037)), kit.keep(new MeshBasicMaterial({ map, transparent: true, blending: AdditiveBlending, depthWrite: false })));
  haze.matrixAutoUpdate = haze.frustumCulled = false;
  haze.renderOrder = 6;
  return haze;
}

/** The shadow it throws on the books while it is in the air. */
function castShadow(kit: Kit): (Mesh<PlaneGeometry, MeshBasicMaterial> & { fall: (from: Vector3, bird: Vector3, high: number, open: number) => void }) {
  const dark = kit.shadow(1, 1, 0);
  dark.rotation.x = 0;
  dark.visible = false;
  return Object.assign(dark, {
    fall(from: Vector3, bird: Vector3, high: number, open: number) {
      dark.visible = high > 0.05;
      if (!dark.visible) return;
      // Straight on from the light, past the owl, to the front of the shelves.
      const [x, y, z] = [from.x + bird.x, from.y + bird.y + 0.05, from.z + bird.z];
      const way = kit.where.towards(new Vector3(x, y, z));
      const on = Math.min(z - 0.003, 1.2) / Math.max(way.z, 0.3);
      dark.position.set(x - way.x * on - from.x, y - way.y * on - from.y, 0.003 - from.z);
      dark.scale.set(0.07 + 0.17 * open + 0.1 * z, 0.09 + 0.08 * z, 1);
      // Beside the bookcase and above it there is nothing for it to fall on.
      const { width, height } = kit.where.unit;
      const [left, up] = [dark.position.x + from.x, dark.position.y + from.y];
      const inside = smooth(0.02, 0.17, left) * smooth(width - 0.02, width - 0.17, left) * smooth(height - 0.02, height - 0.2, up);
      dark.material.opacity = 0.62 * inside * smooth(0.05, 0.14, high) * (1 - 0.9 * clamp(z / 0.75));
    },
  });
}
