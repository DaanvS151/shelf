/** Somebody plays against the board: with a finger, as on a phone. */
import { Color, InstancedMesh, Matrix4, PerspectiveCamera, Ray, Texture, Vector2, Vector3, CanvasTexture } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keep } from '../../../lib/keep';
import { moods, nothing } from '../../light';
import chess from '../chess';
import { Kit, type Ornament } from '../kit';
import type { Sounds } from '../sound';
import { square } from './games';
import type { Table } from './levels';
import { SQUARE } from './men';

vi.mock('./grain', () => ({ grainOf: () => new Texture() }));

class Blind extends Kit {
  override drawn(): CanvasTexture {
    return this.keep(new CanvasTexture({} as HTMLCanvasElement));
  }
}
const quiet = new Proxy({}, { get: () => () => {} }) as Sounds;

async function sat(calm = false) {
  const light = { day: { value: nothing }, evening: { value: nothing }, scale: { value: new Vector2(1, 1) }, open: { day: new Color(), evening: new Color() } };
  const said: (string | undefined)[] = [];
  const kit = new Blind({ mood: moods(), spines: light, unit: { width: 1, height: 1 }, from: { day: new Vector3(-1, 2, 2), evening: new Vector3(1, 2, 2) }, alone: false }, quiet, calm, (text) => said.push(text));
  let table: Table | undefined;
  kit.table = (now) => (table = now);
  const set: Ornament = await chess({ kind: 'chess', label: '', size: [0.57, 0.16], deepest: 1 }, kit);
  set.group.position.set(0.775, 0.54, 0.708);
  set.group.rotation.y = 0.96;
  set.group.updateMatrixWorld(true);
  const camera = new PerspectiveCamera();
  camera.position.set(1.2, 1.2, 1.1);
  /** Until nothing moves any more; the engine thinks meanwhile. */
  const rest = async () => {
    for (let n = 0; n < 4000; n++) {
      if (!set.step(1 / 30, { camera, evening: 1 })) return;
      if (n % 5 === 0) await new Promise((go) => setTimeout(go));
    }
    throw new Error('it never rests');
  };
  const tap = (name: string) => {
    const at = square(name);
    const spot = set.group.localToWorld(new Vector3(((at % 8) - 3.5) * SQUARE, 0, (3.5 - (at >> 3)) * SQUARE));
    return set.tap!(new Ray(spot.clone().add(new Vector3(0, 1, 0)), new Vector3(0, -1, 0)));
  };
  set.play();
  await rest();
  return { set, said, rest, tap, table: () => table, moves: () => (keep.get('chess') ?? '').split(' ').filter(Boolean) };
}

/** Where everybody is drawn. */
const drawn = (set: Ornament) => set.group.children.flatMap((mesh) => (mesh instanceof InstancedMesh && mesh.renderOrder === 7 ? Array.from({ length: mesh.count }, (_, k) => (mesh.getMatrixAt(k, spot), spot.elements[14].toFixed(3))) : []));
const spot = new Matrix4();

beforeEach(() => {
  keep.set('chess', undefined);
  keep.set('chess-level', undefined);
});

describe.each([false, true])('at the chess table (less movement: %s)', (calm) => {
  it('a piece and a square are a move, and Black answers', async () => {
    const { set, said, rest, tap, table, moves } = await sat(calm);
    expect(said.at(-1)).toBe('You have White. Tap a piece.');
    expect([set.holds, table()]).toEqual([true, { who: 'nell', level: 'Easy', begun: false, watching: false, score: '' }]);
    expect(tap('e2')).toBe(true);
    expect(tap('e5')).toBe(true); // it can't go there: put down again
    expect(moves()).toEqual([]);
    tap('e2');
    tap('e4');
    expect(moves()).toEqual(['e2e4']);
    await rest();
    expect(moves()).toHaveLength(2);
    expect(said.at(-1)).toMatch(/^1\. e4 \S+/);
    expect(table()!.begun).toBe(true);
    const pawns = drawn(set);
    set.ask!('back');
    await rest();
    expect(moves()).toEqual([]);
    expect(drawn(set)).not.toEqual(pawns); // the picture goes back with it
  });

  it('keeps the game when they get up, and for another day', async () => {
    const first = await sat(calm);
    first.tap('d2');
    first.tap('d4');
    await first.rest();
    const kept = first.moves();
    first.set.stop!();
    await first.rest();
    expect([first.set.holds, first.table(), first.said.at(-1)]).toEqual([false, undefined, undefined]);
    expect(first.tap('c2')).toBe(false);
    const later = await sat(calm);
    expect(later.moves()).toEqual(kept);
    expect(later.said.at(-1)).toMatch(/^Your game goes on\. 1\. d4/);
    later.tap('c2');
    later.tap('c4');
    await later.rest();
    expect(later.moves()).toHaveLength(4);
  });

  it('shows a famous game in between, and goes on', async () => {
    const { set, rest, tap, table, moves } = await sat(calm);
    tap('e2');
    tap('e4');
    await rest();
    const kept = moves();
    set.ask!('watch');
    expect(table()!.watching).toBe(true);
    await rest();
    expect([table()!.watching, moves()]).toEqual([false, kept]);
    set.ask!('watch');
    set.ask!('play');
    await rest();
    expect([table()!.watching, moves()]).toEqual([false, kept]);
  });

  it('says so when it is mate, and the next game begins', async () => {
    keep.set('chess', 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6');
    const { said, rest, tap, moves, table } = await sat(calm);
    tap('h5');
    tap('f7');
    await rest();
    expect(said.at(-1)).toBe('Checkmate. You win.');
    expect(moves()).toEqual([]);
    tap('a4');
    await rest();
    expect([said.at(-1), table()!.begun]).toEqual(['You have White. Tap a piece.', false]);
  });

  it('beside the table is not on it', async () => {
    const { set } = await sat(calm);
    expect(set.tap!(new Ray(new Vector3(0.2, 2, 1.6), new Vector3(0, -1, 0)))).toBe(false);
  });
});
