/** Plays ornaments without a screen: whatever happens to them, they end exactly as they stood. */
import { Box3, CanvasTexture, Color, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, ShaderMaterial, Texture, Vector2, Vector3, type Object3D } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { moods, nothing } from '../light';
import ball from './ball';
import butterflies from './butterflies';
import clock from './clock';
import flowers from './flowers';
import freshener from './freshener';
import { Kit, type Maker, type Ornament, type Spec } from './kit';
import musicbox from './musicbox';
import type { Sounds } from './sound';

vi.mock('./buddha/unpack', () => ({ pictured: async () => new Texture() }));

/** Takes everything that is drawn, and counts the corners of what it draws. */
function pen(count = { corners: 0 }) {
  const gradient = { addColorStop: () => {} };
  const known: Record<string, unknown> = {
    canvas: { width: 64, height: 64 },
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    measureText: () => ({ width: 100 }),
    lineTo: () => count.corners++,
  };
  return new Proxy(known, { get: (all, name: string) => all[name] ?? (() => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
}

class Blind extends Kit {
  override drawn(_w: number, _h: number, draw: (on: CanvasRenderingContext2D) => void): CanvasTexture {
    draw(pen());
    return this.keep(new CanvasTexture({ getContext: () => pen() } as unknown as HTMLCanvasElement));
  }
}

const quiet = new Proxy({}, { get: () => () => {} }) as Sounds;

async function made(make: Maker, spec: Partial<Spec>, { alone, calm = false }: { alone: boolean; calm?: boolean }): Promise<Ornament> {
  const light = { day: { value: nothing }, evening: { value: nothing }, scale: { value: new Vector2(1, 1) }, open: { day: new Color(), evening: new Color() } };
  const where = { mood: moods(), spines: light, unit: { width: 1, height: 1 }, from: { day: new Vector3(-1, 2, 2), evening: new Vector3(1, 2, 2) }, alone };
  return make({ kind: '', label: '', size: [0.1, 0.1], deepest: 0.2, ...spec }, new Blind(where, quiet, calm, () => {}));
}

const seen = { camera: new PerspectiveCamera(), evening: 0 };
/** Runs on for so many seconds, or until it is still. */
function run(thing: Ornament, seconds: number): boolean {
  let moving = true;
  for (let t = 0; t < seconds && moving; t += 1 / 60) moving = thing.step(1 / 60, seen);
  return moving;
}

/** Everything that can be seen of it, as text. */
function looks(thing: Ornament): string {
  thing.group.updateMatrixWorld(true);
  const out: unknown[] = [];
  const tell = (o: Object3D) => {
    if (!o.visible) return;
    const material = (o as Mesh).material as ShaderMaterial | undefined;
    out.push(o.matrixWorld.elements, material?.opacity);
    if (o instanceof InstancedMesh) out.push([...o.instanceMatrix.array]);
    for (const name of ['glow', 'solid', 'colour', 'hands']) out.push(material?.uniforms?.[name]?.value);
    o.children.forEach(tell);
  };
  tell(thing.group);
  return JSON.stringify(out, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) || 0 : v));
}

const ALL: [name: string, make: Maker, spec: Partial<Spec>][] = [
  ['ball', ball, {}],
  ['butterflies', butterflies, { size: [0.115, 0.105] }],
  ['clock', clock, { size: [0.62, 0.93] }],
  ['flowers', flowers, { size: [0.143, 0.172] }],
  ['freshener', freshener, { size: [0.09, 0.176] }],
  ['musicbox', musicbox, { size: [0.197, 0.117] }],
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T11:00:00') });
  return () => vi.useRealTimers();
});

describe.each(ALL)('%s', (_name, make, spec) => {
  describe.each([{ alone: true }, { alone: false }, { alone: false, calm: true }])('%o', (how) => {
    it('ends as it began', async () => {
      const thing = await made(make, spec, how);
      thing.step(1 / 60, seen);
      const before = looks(thing);
      thing.play();
      expect(run(thing, 1.5)).toBe(true);
      if (!('calm' in how && make === clock)) expect(looks(thing)).not.toBe(before); // then only the light in the room changes
      thing.play(); // a second tap changes nothing
      expect(run(thing, 25)).toBe(false);
      expect(looks(thing)).toBe(before);
      // And once more, called back half-way: that is over sooner.
      thing.play();
      run(thing, 2);
      thing.stop?.();
      expect(run(thing, 6)).toBe(false);
      expect(looks(thing)).toBe(before);
    });
  });
});

it('no petal hangs through the wall of the pot', async () => {
  const { group } = await made(flowers, { size: [0.143, 0.172] }, { alone: true });
  const [at, m] = [new Vector3(), new Matrix4()];
  group.traverse((mesh) => {
    if (!(mesh instanceof InstancedMesh) || !mesh.visible) return;
    const corners = mesh.geometry.getAttribute('position');
    for (let n = 0; n < mesh.count; n++) {
      mesh.getMatrixAt(n, m);
      for (let k = 0; k < corners.count; k++) {
        at.fromBufferAttribute(corners, k).applyMatrix4(m);
        if (Math.hypot(at.x, at.z) > 0.0635 && at.z > 0) expect(at.y).toBeGreaterThan(0.118);
      }
    }
  });
});

it('the music box stands on its board', async () => {
  const { group } = await made(musicbox, { size: [0.197, 0.117] }, { alone: false });
  let foot = Infinity;
  group.updateMatrixWorld(true);
  group.traverseVisible((o) => {
    if (o instanceof Mesh) foot = Math.min(foot, new Box3().setFromObject(o).min.y);
  });
  expect(foot).toBeCloseTo(0, 3);
});

it('the pictures of the clock are drawn in short steps', async () => {
  const { printed } = await import('./clock/face');
  const { flaking } = await import('./clock/frame');
  for (const draw of [printed(0.5, 0.8), flaking]) {
    const count = { corners: 0 };
    let most = 0;
    for (const _ of draw(pen(count))) {
      most = Math.max(most, count.corners);
      count.corners = 0;
    }
    expect(Math.max(most, count.corners)).toBeLessThan(3000);
  }
});
