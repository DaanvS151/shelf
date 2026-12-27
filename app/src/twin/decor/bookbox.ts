/**
 * Four old books in a pile that are no books: a box. Tap it: the third one slides out as a drawer, and in it lies the
 * Persian slipper in whose toe end Sherlock Holmes keeps his tobacco. It comes up, turns round once, and goes home.
 */
import { Group, Quaternion, Vector3 } from 'three';
import { DRAWER, drawer, layer, leather, pile, type Pile } from './bookbox/shell';
import { LONG, outside, plain, thread, tobacco } from './bookbox/slipper';
import { clamp, mix, pause, smooth, spring, type Kit, type Ornament, type Spec } from './kit';

/** As Watson has it in "The Musgrave Ritual" (The Strand Magazine, May 1893). */
const WATSON = '“…his tobacco in the toe end of a Persian slipper…” Dr. Watson, in The Musgrave Ritual';

/** Seconds after the tap. */
const PULL = 0.45; // the drawer comes out
const OUT = 1.35;
const RISE = 1.05; // the slipper comes up
const UP = 2.5;
const DOWN = 7.2; // and goes back
const HOME = 8.45;
const PUSH = 8.15; // the drawer goes in again
const SHUT = 8.85;
const END = 9.2;
const SMALL = 0.56; // in the drawer it is smaller, or it wouldn't fit

export default async function bookbox(spec: Spec, kit: Kit): Promise<Ornament> {
  const { alone } = kit.where;
  const size: Pile = { w: spec.size[0], h: spec.size[1], d: Math.min(0.155, spec.deepest) };
  const { w, h, d } = size;
  const group = new Group();
  const box = new Group();
  const map = kit.drawn(1024, 760, (pen) => leather(pen, false));
  await pause(); // in short jobs, so no picture has to wait for all of it
  const relief = kit.drawn(1024, 760, (pen) => leather(pen, true), false);
  await pause();
  const hide = kit.surface({ map, relief: { map: relief, height: 0.0007 }, tinted: true, rough: 0.36, glint: 0.45 });
  const inner = kit.surface({ tinted: true, rough: 0.75 });
  const slide = drawer(size);
  const chest = new Group().add(kit.mesh(slide.front, hide));
  const tray = kit.mesh(slide.tray, inner);
  chest.add(tray);
  const shadow = kit.shadow(w * 1.03, d * 1.05);
  box.add(shadow, kit.mesh(pile(size), hide), chest);
  group.add(box);
  await pause();

  const slipper = new Group(); // turns round the middle of its sole
  const cloth = kit.surface({ map: kit.drawn(512, 768, (pen) => thread(pen, false)), relief: { map: kit.drawn(512, 768, (pen) => thread(pen, true), false), height: 0.0004 }, tinted: true, rough: 0.7 });
  await pause();
  const soft = kit.surface({ tinted: true, rough: 0.62, both: true });
  slipper.add(kit.mesh(outside(), cloth), kit.mesh(plain(), soft));
  await pause();
  slipper.add(kit.mesh(tobacco(), kit.surface({ tinted: true, rough: 0.85, both: true })));
  const glow = kit.halo('#ffb765', w * 1.5);
  box.add(slipper, glow);

  const { foot, high } = layer(size, DRAWER);
  const reach = Math.min(slide.d * 0.78, 0.115);
  // In the drawer it lies along it, its toe to the right; before the box it hangs a little aslant.
  const [inside, above] = [new Vector3(), new Vector3()];
  const fits = Math.min(SMALL, (slide.w * 0.84) / LONG);
  above.set(-0.004, foot + high + (alone ? 0.052 : 0.034), d / 2 + (alone ? 0.052 : 0.07));
  const [lying, hanging, spun] = [new Quaternion(), new Quaternion(), new Quaternion()];
  const [Y, X] = [new Vector3(0, 1, 0), new Vector3(1, 0, 0)];
  hanging.setFromAxisAngle(X, 0.42);

  const view = { x: 0, y: 0, z: 0, d: 0.62, yaw: alone ? 0.3 : 0.14, pitch: alone ? 0.26 : 0.2 };
  const at = new Vector3();
  let t = Infinity;
  let calling = 0; // runs to 1 when it has to be over soon
  let stopping = false;
  let said = false;

  function show() {
    const there = 1 - smooth(0, 1, calling);
    const still = kit.calm;
    const open = still ? 1 : (t < OUT ? spring(clamp((t - PULL) / (OUT - PULL)), 0.1) : 1 - smooth(PUSH, SHUT, t)) * there;
    // Somebody tries it: all four move as one, and so they give themselves away.
    const nudge = still ? 0 : Math.sin(t * 34) * smooth(0, 0.08, t) * (1 - smooth(0.28, 0.44, t)) * there;
    box.rotation.y = 0.012 * nudge;
    chest.position.z = open * reach;
    box.position.y = alone ? -h / 2 - 0.034 * open : 0;
    const up = still ? 1 : smooth(RISE, UP, t) * (1 - smooth(DOWN, HOME, t)) * there;
    slipper.visible = tray.visible = open > 0.001;
    inside.set(-0.004, slide.floor + 0.005 * fits, slide.d / 2 - 0.05 - (0.155 - d) / 2 + chest.position.z);
    // Straight up out of the drawer first, and only then to where it is seen best.
    const lift = 1 - (1 - up) ** 2;
    slipper.position.set(mix(inside.x, above.x, up), mix(inside.y, above.y, lift) + 0.0022 * Math.sin(t * 1.9) * up * (still ? 0 : 1), mix(inside.z, above.z, up));
    slipper.scale.setScalar(mix(fits, alone ? 1 : 1.12, up));
    // Once round, so that the heel and the open side are seen too.
    const round = still ? 0 : smooth(UP - 0.5, DOWN - 0.9, t) * Math.PI * 2;
    spun.setFromAxisAngle(Y, (0.32 + round) * up);
    slipper.quaternion.slerpQuaternions(lying, hanging, up).multiply(spun);
    glow.visible = up > 0.001;
    glow.position.copy(slipper.position).setZ(slipper.position.z - 0.05);
    glow.material.opacity = 0.16 * up;
  }

  function rest() {
    t = Infinity;
    calling = 0;
    stopping = false;
    if (said) kit.say(undefined);
    said = false;
    box.rotation.y = 0;
    chest.position.set(0, 0, 0);
    box.position.y = alone ? -h / 2 : 0;
    slipper.visible = tray.visible = glow.visible = false;
    slipper.position.set(0, 0, 0);
    slipper.scale.setScalar(1);
    slipper.quaternion.identity();
    glow.position.set(0, 0, 0);
  }
  rest();
  const end = kit.calm ? 6 : END;

  return {
    group,
    size: [w, h, d],
    view,
    play() {
      if (t < end) return;
      t = calling = 0;
      stopping = false;
      group.getWorldPosition(at);
      if (!alone) [view.x, view.y, view.z] = [at.x, at.y + h * 0.75, at.z + 0.03];
      if (kit.calm) return;
      const { sound } = kit;
      for (const wait of [0.02, 0.14, 0.25]) sound.knock(360 + wait * 300, { loud: 0.09, wait });
      sound.puff({ low: 500, high: 1300, loud: 0.05, attack: 0.3, decay: 0.5, wait: PULL });
      sound.knock(240, { loud: 0.12, wait: OUT - 0.12 });
      sound.pluck(587, { loud: 0.05, decay: 1.8, wait: UP - 0.75 });
      sound.pluck(880, { loud: 0.04, decay: 2.2, wait: UP - 0.5 });
    },
    stop() {
      if (t < end) stopping = true;
    },
    step(dt) {
      if (t >= end) return false;
      const before = t;
      t += dt;
      if (stopping) calling = Math.min(1, calling + dt / 0.8);
      if (t >= end || calling >= 1) {
        rest();
        return false;
      }
      if (!said && !stopping && t > (kit.calm ? 0.1 : UP - 0.4)) {
        said = true;
        kit.say(WATSON);
      }
      // The drawer shuts with a knock at the moment it is in.
      if (!kit.calm && before < SHUT - 0.05 && t >= SHUT - 0.05) kit.sound.knock(300, { loud: 0.16 });
      show();
      return true;
    },
  };
}
