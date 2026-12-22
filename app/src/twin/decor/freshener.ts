/** The white air freshener. It blinks, clicks and puffs, and there is more in the mist than you would think. */
import { BufferAttribute, BufferGeometry, Group, Vector3 } from 'three';
import { casing, relief, yellowed } from './freshener/body';
import { Mist } from './freshener/mist';
import { chance, mix, pause, shaded, smooth, Swarm, type Kit, type Ornament, type Spec } from './kit';

/** Seconds after the tap. */
const PUFF = 0.66;
const BLOSSOMS = 22;

const pulse = (from: number, to: number, t: number) => smooth(from, from + 0.05, t) * (1 - smooth(to - 0.09, to, t));

export default async function freshener(spec: Spec, kit: Kit): Promise<Ornament> {
  const { alone } = kit.where;
  // The photo of its shelf was taken from below: it is slimmer than was measured.
  const h = spec.size[1];
  const w = Math.min(spec.size[0], h * 0.424);
  const d = w * 0.92;
  const parts = casing(w, h, d);
  await pause();
  const group = new Group();
  const body = new Group();
  const plastic = kit.surface({ map: yellowed(kit), relief: { map: kit.drawn(384, 912, relief(w), false), height: 0.0022 }, tinted: true, rough: 0.34 });
  const head = kit.mesh(parts.head, kit.surface({ tinted: true, rough: 0.5 }));
  const red = kit.surface({ colour: '#96202b', rough: 0.3 });
  body.add(kit.mesh(parts.shell, plastic), head, kit.mesh(parts.lens, red));

  const [y, z] = parts.mouth;
  const haze = kit.halo('#ff3326', w * 0.95);
  haze.position.set(0, y + w * 0.1, z + 0.016);
  haze.material.depthTest = false; // it lies over the edge of the window
  haze.visible = false;
  body.add(haze);

  await pause();
  const wide = alone ? h * 0.82 : h * 1.4;
  const air = new Group();
  air.position.set(0, y, z + 0.004);
  const mist = new Mist(kit, 34, wide);
  const petals = new Swarm(kit.keep(blossom()), kit.surface({ tinted: true, both: true, rough: 0.9, glow: [0.13, 0.13, 0.12] }), BLOSSOMS);
  petals.mesh.visible = false;
  air.add(mist.mesh, petals.mesh);
  group.add(kit.shadow(w * 1.15, d * 1.2), body, air);

  let t = -1;
  let clicked = false;
  let sent = 0;
  /** Falls to 0 when somebody turns to something else. */
  let there = 1;
  let leaving = false;
  const at = new Vector3();

  const light = (much: number) => {
    red.uniforms.glow.value.set(1.9, 0.16, 0.1).multiplyScalar(much);
    haze.visible = much > 0;
    haze.material.opacity = 0.85 * much;
  };
  const send = (n: number) => {
    mist.spot(n + 0.17, at).multiplyScalar(0.92);
    const [a, b, c] = [chance(n + 50), chance(n + 60), chance(n + 70)];
    petals.add({
      at,
      go: new Vector3((a - 0.5) * 0.03, 0.02 + 0.02 * b, 0.01),
      spin: new Vector3(mix(-1.6, 1.6, b), mix(-1.2, 1.2, c), mix(-1.4, 1.4, a)),
      life: mix(2.8, 4.2, c) * (alone ? 0.86 : 1),
      own: [a * 7, mix(0.0062, 0.0102, b), mix(1.6, 2.6, c)],
    });
  };
  const rest = () => {
    t = -1;
    [clicked, sent, there, leaving] = [false, 0, 1, false];
    light(0);
    body.rotation.x = head.position.y = 0;
    mist.mesh.visible = petals.mesh.visible = false;
  };

  return {
    group,
    size: [w, h, d],
    play() {
      if (t < 0) t = 0;
    },
    stop() {
      leaving = t >= 0;
    },
    step(dt) {
      if (t < 0) return false;
      t += dt;
      if (leaving) there = Math.max(0, there - dt / 0.7);
      light((pulse(0.02, 0.2, t) + pulse(0.31, 0.5, t)) * there);
      const late = t - PUFF;
      if (kit.calm) {
        // Nothing flies: a still veil with the colours in it comes and goes.
        const veil = smooth(0, 1.3, late) * (1 - smooth(2.3, 3.7, late)) * there;
        mist.draw(0.95, veil);
        mist.bow = veil;
      } else {
        if (!clicked && t > PUFF - 0.05 && !leaving) {
          clicked = true;
          kit.sound.knock(1500, { loud: 0.09 });
          kit.sound.puff({ low: 4200, high: 1300, loud: 0.1, attack: 0.03, decay: 0.6, wait: 0.05 });
        }
        head.position.y = -0.0016 * smooth(-0.06, 0, late) * (1 - smooth(0.3, 0.45, late));
        body.rotation.x = late > 0 ? -0.03 * Math.exp(-6 * late) * Math.sin(24 * late) : 0;
        mist.draw(late, there);
        mist.bow = smooth(0.45, 1.15, late) * (1 - smooth(1.7, 2.9, late));
        while (sent < BLOSSOMS && late > 0.8 + sent * 0.05 && !leaving) send(sent++);
        petals.mesh.visible = sent > 0;
        petals.step(dt, (bit) => {
          const [phase, size, sway] = bit.own;
          const slow = Math.exp(-dt * 1.8);
          bit.go.x = bit.go.x * slow + (1 - slow) * 0.05 * Math.sin(bit.age * sway + phase);
          bit.go.y = bit.go.y * slow - (1 - slow) * mix(0.045, 0.078, chance(bit.n));
          bit.go.z = bit.go.z * slow + (1 - slow) * 0.03 * Math.cos(bit.age * sway * 0.8 + phase);
          const high = alone ? y + bit.at.y : 1; // on its own page there is a floor
          bit.size.setScalar(size * smooth(0, 0.55, bit.age) * (1 - smooth(bit.life - 0.9, bit.life, bit.age)) * smooth(0.006, 0.05, high) * there);
          return high > 0.006;
        });
      }
      if (there <= 0 || (late > 3.9 && !petals.bits.length)) {
        petals.bits.forEach((b) => (b.life = 0));
        petals.step(0);
        rest();
        return false;
      }
      return true;
    },
  };
}

/** Five petals round a yellow heart, one unit from the middle to the tip. */
function blossom(): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const rows = [[0.1, 0.07, 0.04], [0.42, 0.27, 0.07], [0.76, 0.36, 0.17], [1, 0.17, 0.3]] as const;
  for (let petal = 0; petal < 5; petal++) {
    const turn = (petal / 5) * Math.PI * 2;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const from = position.length / 3;
    rows.forEach(([far, half, up], n) => {
      for (const side of [-1, 0, 1]) {
        const r = far - (n === 3 && !side ? 0.09 : 0); // a small notch at the tip
        position.push(c * r - s * half * side, s * r + c * half * side, up + (side ? 0.07 : 0));
      }
      if (n) for (const k of [0, 1]) index.push(from + n * 3 + k - 3, from + n * 3 + k, from + n * 3 + k - 2, from + n * 3 + k - 2, from + n * 3 + k, from + n * 3 + k + 1);
    });
  }
  const heart = position.length / 3;
  position.push(0, 0, 0.17);
  for (let n = 0; n < 6; n++) {
    position.push(Math.cos((n / 6) * Math.PI * 2) * 0.13, Math.sin((n / 6) * Math.PI * 2) * 0.13, 0.08);
    index.push(heart, heart + 1 + n, heart + 1 + ((n + 1) % 6));
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shaded(shape, (at) => {
    const far = Math.hypot(at.x, at.y);
    if (far < 0.14 && at.z > 0.075) return ['#f2c84b', 0.9];
    const pale = smooth(0.1, 0.55, far);
    return [[mix(0.9, 1, pale), mix(0.77, 1, pale), mix(0.82, 1, pale)], mix(0.72, 1, pale)];
  });
}
