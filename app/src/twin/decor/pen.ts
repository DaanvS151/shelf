/**
 * The fountain pen. Tap it: it rises, its cap comes off, it writes "Ex libris" in the air in one
 * flowing hand, and lies down again while the ink dries to nothing.
 */
import { Group, Matrix4, Quaternion, Vector3 } from 'three';
import { pause, smooth, type Kit, type Ornament, type Spec } from './kit';
import { Puppet } from './owl/puppet';
import { barrel, cap, fittings, flutes, pearl, TIP, trimmings } from './pen/body';
import { Ink } from './pen/ink';
import { LENGTH } from './pen/words';

const LIFT = 0.95;
const WRITE = 1.55;
const SPEED = 15.5;
const X = new Vector3(1, 0, 0);

export default async function pen(spec: Spec, kit: Kit): Promise<Ornament> {
  const { alone } = kit.where;
  const group = new Group();
  const lacquer = kit.surface({ tinted: true, map: kit.drawn(256, 512, pearl), rough: 0.14 });
  await pause(); // in short jobs, so no picture has to wait for all of it
  const gold = kit.surface({ tinted: true, relief: { map: kit.drawn(512, 4, flutes, false), height: 0.00016 }, rough: 0.16, metal: 0.9, both: true });
  const dark = new Puppet(kit, [barrel(), cap()], lacquer);
  const bright = new Puppet(kit, [fittings(), trimmings()], gold);
  const shadow = kit.shadow(spec.size[0] * 0.98, 0.018, 0.6);
  await pause();
  const ink = new Ink(kit, WRITE, SPEED);
  group.add(shadow, dark.mesh, bright.mesh, ink.mesh);

  const wrote = WRITE + ink.long;
  const [away, dry, end] = [wrote + 1.25, wrote + 1.5, wrote + 3.4];
  // The paper: where the first letter begins, and how large it writes.
  const size = (alone ? 0.158 : 0.2) / LENGTH;
  ink.mesh.scale.setScalar(size);
  ink.mesh.position.set(alone ? -0.092 : -0.108, (alone ? -0.014 : 0.02) + (kit.calm && alone ? 0.034 : 0), alone ? 0.03 : 0.085);
  const [m, at, tip, q, upright] = [new Matrix4(), new Vector3(), new Vector3(), new Quaternion(), new Vector3()];
  const [lying, bend] = [new Quaternion(), new Quaternion()];
  /** Turned so that the nib points this way, with its gold side up. */
  const pointing = (x: number, y: number, z: number) => {
    const ahead = new Vector3(x, y, z).normalize();
    const side = new Vector3().crossVectors(ahead, new Vector3(0, 0.3, 1)).normalize();
    return new Quaternion().setFromRotationMatrix(m.makeBasis(ahead, new Vector3().crossVectors(side, ahead), side));
  };
  const writing = alone ? pointing(-0.36, -0.6, -0.76) : pointing(-0.5, -0.74, -0.52);
  // On its way up its end comes towards us instead of over the top, where it would leave the picture.
  const halfway = alone ? pointing(0.5, -0.42, -0.76) : pointing(0.62, -0.6, -0.5);
  const place = { pen: new Matrix4(), cap: new Matrix4() };
  let t = Infinity;
  let calling = 0;
  let stopping = false;

  /** The pen with its nib at `tip`, `up` from lying (0) to writing (1). */
  function hold(up: number, there: number) {
    const share = up * there;
    q.slerpQuaternions(lying, halfway, share).slerp(bend.slerpQuaternions(halfway, writing, share), share);
    at.set(TIP, 0, 0).applyQuaternion(q);
    upright.copy(tip).sub(at);
    place.pen.compose(upright, q, at.setScalar(1));
  }

  function show() {
    const there = 1 - smooth(0, 1, calling);
    const lift = smooth(0.02, LIFT, t) * (1 - smooth(end - 0.95, end - 0.05, t)) * there;
    const pull = smooth(0.5, 0.62, t) * 0.12 + 0.88 * smooth(0.6, 1.15, t);
    const off = pull * (1 - smooth(end - 1.45, end - 1, t)) * there;
    const ready = smooth(0.85, WRITE, t) * (1 - smooth(away, end - 1.15, t));
    // Lying down it hovers over its place; then the nib goes to the paper and follows the line.
    ink.nib(t, tip).multiplyScalar(size).add(ink.mesh.position);
    tip.z += 0.0009;
    const [bob, near] = [0.0012 * Math.sin(t * 2.1) * lift, alone ? 0.022 : 0.07];
    at.set(TIP, 0.0056 + lift * 0.021 + bob, near * lift);
    tip.lerp(at, 1 - ready * there);
    // While it swings upright it dips, so that its end stays in the picture.
    if (alone) tip.y -= 0.2 * ready * (1 - ready) * there;
    hold(ready, there);
    // A hand is never quite still.
    if (ready > 0 && t < wrote) place.pen.multiply(m.makeRotationAxis(X, 0.03 * Math.sin(t * 5.3) * ready));
    // The cap waits beside it, turning a little.
    q.setFromAxisAngle(X, off * Math.PI * 2);
    at.set(off * 0.021 + smooth(0.5, 1, off) * (alone ? -0.012 : 0.012), 0.0056 + lift * 0.021 - bob * off - smooth(0.4, 1, off) * (alone ? 0.058 : 0.036), near * lift);
    place.cap.compose(at, q, upright.setScalar(1));
    dark.put(0, place.pen);
    bright.put(0, place.pen);
    dark.put(1, place.cap);
    bright.put(1, place.cap);
    shadow.material.opacity = 0.6 * (1 - 0.85 * smooth(0, 0.6, lift));
    ink.show(t, Math.max(calling, smooth(dry, end - 0.5, t)));
  }

  /** For whoever wants no movement: the words are simply there for a while, and light runs along them. */
  function glow() {
    const there = smooth(0, 0.8, t) * (1 - calling);
    ink.show(wrote + t, 1 - there * (1 - smooth(2.6, 4, t)));
  }

  const rest = () => {
    const now = t;
    [t, calling] = [0, 0];
    show();
    ink.mesh.visible = false;
    t = now;
  };
  rest();
  const last = kit.calm ? 4 : end;

  return {
    group,
    size: [0.139, 0.0135, 0.0112],
    get view() {
      const { x, y } = group.position;
      return alone ? undefined : { x: x + 0.02, y: y + 0.034, z: 0.05, d: 0.5, yaw: 0, pitch: 0.03 };
    },
    play() {
      if (t < last) return;
      t = calling = 0;
      stopping = false;
      if (kit.calm) return;
      const { sound } = kit;
      sound.knock(1300, { loud: 0.05, wait: 0.6 });
      // The nib whispers over the paper, stroke by stroke.
      for (let n = 0; n * 0.21 < ink.long - 0.1; n++) sound.puff({ low: 3400 + (n % 3) * 500, high: 5200 - (n % 2) * 900, loud: 0.012 + 0.006 * (n % 2), attack: 0.05, decay: 0.14, wait: WRITE + n * 0.21 });
      sound.pluck(1568, { loud: 0.03, decay: 1.6, wait: wrote + 0.05 });
      sound.knock(1500, { loud: 0.07, wait: end - 1.03 });
      sound.knock(700, { loud: 0.04, wait: end - 0.1 });
    },
    stop() {
      if (t < last) stopping = true;
    },
    step(dt) {
      if (t >= last) return false;
      t += dt;
      if (stopping) calling = Math.min(1, calling + dt / 0.85);
      if (t >= last || calling >= 1) {
        t = Infinity;
        rest();
        return false;
      }
      if (kit.calm) glow();
      else show();
      return true;
    },
  };
}
