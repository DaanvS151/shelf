import { Color, PerspectiveCamera, Texture, Vector2, Vector3, type BufferGeometry, type InstancedMesh, type Mesh, type MeshBasicMaterial, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { moods, nothing } from '../../light';
import fireflies from '../fireflies';
import keys from '../keys';
import { Kit, type Maker, type Ornament, type Spec } from '../kit';
import pen from '../pen';
import { Sounds } from '../sound';
import owl from '../owl';

const spec = (kind: string, size: [number, number]): Spec => ({ kind, label: '', size, deepest: 0.24 });
const MAKERS: Record<string, [Maker, Spec]> = {
  owl: [owl, spec('owl', [0.102, 0.106])],
  fireflies: [fireflies, spec('fireflies', [0.122, 0.257])],
  keys: [keys, spec('keys', [0.063, 0.013])],
  pen: [pen, spec('pen', [0.139, 0.011])],
};

/** There is no canvas here, so nothing is drawn: only where everything is. */
class Bare extends Kit {
  override drawn = () => this.keep(new Texture()) as never;
}

async function made(kind: string, { calm = false, alone = false, evening = 0 } = {}) {
  const spines = { day: { value: nothing }, evening: { value: nothing }, scale: { value: new Vector2(1, 1) }, open: { day: new Color(), evening: new Color() } };
  const mute = Object.assign(new Sounds(), { voice: () => {}, noise: () => {} });
  const kit = new Bare({ mood: moods(), spines, unit: { width: 2.4, height: 2.2 }, from: { day: new Vector3(0, 1.8, 2), evening: new Vector3(1, 1.8, 2) }, alone }, mute, calm, () => {});
  const [make, what] = MAKERS[kind];
  const thing = await make(what, kit);
  // As the phone sees it once it has come close.
  const camera = new PerspectiveCamera(60, 412 / 860, 0.02, 30);
  const { x, y, z, d, pitch } = thing.view ?? { x: 0, y: 0, z: 0, d: 1, pitch: 0 };
  camera.position.set(x, y + Math.sin(pitch) * d, z + Math.cos(pitch) * d);
  camera.lookAt(x, y, z);
  camera.updateMatrixWorld();
  const run = (seconds: number, each: () => void = () => {}) => {
    let moving = true;
    for (let t = 0; t < seconds && moving; t += 1 / 60) {
      thing.group.updateMatrixWorld(true);
      moving = thing.step(1 / 60, { camera, evening });
      each();
    }
    return moving;
  };
  run(8); // the owl first looks at whoever is there
  return { thing, camera, run };
}

/** Everything one can see of it, in numbers. */
function look({ group }: Ornament): string {
  const out: string[] = [];
  group.updateMatrixWorld(true);
  group.traverseVisible((o: Object3D) => {
    const numbers = [...o.matrixWorld.elements];
    const mesh = o as Mesh & Partial<InstancedMesh>;
    if (mesh.instanceMatrix) numbers.push(...mesh.instanceMatrix.array);
    else if (mesh.geometry) numbers.push(...mesh.geometry.getAttribute('position').array);
    out.push(numbers.map((n) => (Math.abs(n) < 1e-6 ? 0 : n).toFixed(5)).join());
  });
  return out.join('\n');
}

describe('an ornament stands again as it stood', () => {
  for (const kind of Object.keys(MAKERS)) {
    for (const how of [{}, { alone: true }, { calm: true }]) {
      it(`${kind} ${Object.keys(how).join()}`, async () => {
        const { thing, run } = await made(kind, how);
        const before = look(thing);

        thing.play();
        run(1);
        expect(look(thing)).not.toBe(before);
        thing.play(); // again while it plays
        expect(run(12)).toBe(false);
        expect(look(thing)).toBe(before);

        thing.play();
        run(2.5);
        thing.stop?.();
        expect(run(1.2)).toBe(false);
        expect(look(thing)).toBe(before);
      });
    }
  }
});

describe('the owl', () => {
  it('stays in the picture on its round, and comes close', async () => {
    const { thing, camera, run } = await made('owl');
    const bird = thing.group.children[1];
    let [widest, nearest] = [0, Infinity];
    thing.play();
    run(12, () => {
      const middle = bird.localToWorld(new Vector3(0, 0.05, 0));
      nearest = Math.min(nearest, middle.distanceTo(camera.position));
      const { x, y } = middle.project(camera);
      widest = Math.max(widest, Math.abs(x), Math.abs(y));
    });
    expect(widest).toBeLessThan(0.75);
    expect(nearest).toBeLessThan(0.42);
  });

  it('has no light hanging beside its eyes when it flies past', async () => {
    const { thing, camera, run } = await made('owl', { evening: 1 });
    const bird = thing.group.children[1];
    const glare = bird.children.at(-1) as Mesh<BufferGeometry, MeshBasicMaterial>;
    thing.play();
    run(12, () => {
      thing.group.updateMatrixWorld(true);
      const face = new Vector3(0, 0, 1).transformDirection(glare.matrixWorld);
      const us = camera.position.clone().sub(new Vector3(0, 0.08, 0).applyMatrix4(glare.matrixWorld)).normalize();
      if (face.dot(us) < 0.5) expect(glare.material.opacity).toBeLessThan(0.02);
    });
  });
});
