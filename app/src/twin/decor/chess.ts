/**
 * The chess set. It stands ready on its table; tap it, and it plays a famous game.
 * On its own page it stands on a board of its own.
 */
import { Color, Group, InstancedMesh, Matrix4, Vector3, type BufferGeometry, type Mesh } from 'three';
import { boardOf, EDGE } from './chess/board';
import { stood } from './chess/body';
import { GAMES, lastWords, type Game } from './chess/games';
import { grainOf } from './chess/grain';
import { lacquer } from './chess/mirror';
import { Men, pose, type Man } from './chess/men';
import { FOOT, HEIGHT, piece, type Kind } from './chess/pieces';
import { Shadows } from './chess/shade';
import { chance, smooth, type Kit, type Ornament, type Seen, type Spec } from './kit';

/** From the middle to the edge of the table in the room. */
const TABLE = 0.296;
const PITCH: Record<Kind, number> = { king: 300, queen: 330, rook: 365, bishop: 400, knight: 385, pawn: 470 };

/** Every tap plays the next one, also when the ornament was made anew in between. */
let turn = 0;

/** All men of one kind, what the table mirrors of them, and their shape from nearby and from afar. */
interface Body {
  mesh: InstancedMesh;
  below: InstancedMesh;
  near: BufferGeometry;
  far: BufferGeometry;
  those: { man: Man; n: number }[];
}

export default async function chess(_: Spec, kit: Kit): Promise<Ornament> {
  const { alone, from } = kit.where;
  const edge = alone ? EDGE : TABLE;
  const group = new Group();
  const grain = grainOf(kit);
  if (alone) {
    const under = kit.shadow(0.54, 0.54, 0.6);
    under.position.y = -0.0225;
    group.add(boardOf(kit, grain), under);
  }

  let heard = 0;
  const men = new Men([], edge, {
    say: kit.say,
    knock: (kind, loud, wait) => kit.sound.knock(PITCH[kind] * (0.95 + 0.1 * chance(turn + (heard += 0.37))), { loud, wait }),
  });

  // One after the other: the table, what it mirrors, the shadows on it, and the men themselves.
  const wood = kit.surface({ map: grain, tinted: true, rough: 0.34, solid: 1 });
  const mirror = lacquer(kit, grain, edge);
  const sets: Body[] = [];
  for (const kind of Object.keys(HEIGHT) as Kind[]) {
    await new Promise((go) => setTimeout(go)); // six short jobs, so no picture has to wait for all of them
    const { near, far } = piece(kind);
    kit.keep(near);
    kit.keep(far);
    const those = men.all.map((man, n) => ({ man, n })).filter(({ man }) => man.kind === kind);
    const mesh = kit.keep(new InstancedMesh(near, wood, those.length));
    those.forEach(({ man, n }, k) => mesh.setColorAt(k, tone(man, n)));
    const below = kit.keep(new InstancedMesh(far, mirror, those.length));
    [below.instanceMatrix, below.instanceColor] = [mesh.instanceMatrix, mesh.instanceColor];
    [below.renderOrder, mesh.renderOrder] = [5.5, 7];
    below.frustumCulled = mesh.frustumCulled = false;
    group.add(below, mesh);
    sets.push({ mesh, below, near, far, those });
  }
  const shadows = new Shadows(kit, men.all.length, edge);
  shadows.mesh.renderOrder = 6;
  group.add(shadows.mesh);

  const [matrix, inverse, light, foot, head] = [new Matrix4(), new Matrix4(), new Vector3(), new Vector3(), new Vector3()];
  const place = (seen: Seen) => {
    inverse.copy(group.matrixWorld).invert();
    light.lerpVectors(from.day, from.evening, seen.evening).applyMatrix4(inverse);
    for (const { mesh, those } of sets) {
      those.forEach(({ man, n }, k) => {
        mesh.setMatrixAt(k, pose(man, matrix));
        foot.setFromMatrixPosition(matrix);
        head.set(0, HEIGHT[man.kind] * 0.9, 0).applyMatrix4(matrix);
        shadows.set(n, foot, head, man.floor, FOOT[man.kind], lit(man, light), shade(man));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    shadows.done();
  };

  // At rest and from afar they are one mesh.
  let still: Mesh | undefined;
  const settle = () => {
    still = kit.mesh(stood(sets.flatMap(({ far, those }) => those.map(({ man, n }) => ({ shape: far, at: pose(man, matrix).clone(), colour: tone(man, n) })))), wood);
    still.renderOrder = 7;
    group.add(still);
  };

  // For who wants no movement: they fade away here and appear there.
  let [quiet, passed, waiting, solid]: [Generator<void> | undefined, number, boolean, number] = [undefined, 0, false, 1];
  function* fade(to: number) {
    while (solid !== to) {
      solid = to ? Math.min(1, solid + passed * 2.4) : Math.max(0, solid - passed * 2.4);
      for (const { uniforms } of [wood, mirror, shadows.material]) uniforms.solid.value = smooth(0, 1, solid);
      yield;
    }
  }
  function* appear(game?: Game) {
    yield* fade(0);
    men.set(game);
    yield* fade(1);
  }
  function* back() {
    waiting = false;
    yield* appear();
    kit.say(undefined);
  }
  function* show(game: Game) {
    kit.say(game.who);
    yield* appear(game);
    waiting = true;
    for (let t = 0; t < 1.2; t += passed) yield;
    kit.say(lastWords(game));
    for (let t = 0; t < 4; t += passed) yield;
    yield* back();
  }

  let was = -1;
  const stands = new Matrix4();
  return {
    group,
    // On the page the height is what the board takes up of the picture, seen from above.
    size: alone ? [0.36, 0.4, 0.36] : [TABLE * 2, 0.1, TABLE * 2],
    play() {
      if (kit.calm && quiet) {
        if (waiting) quiet = back();
        return;
      }
      if (men.chapter === 'home' || men.chapter === 'leaving') turn++;
      const game = GAMES[(turn - 1) % GAMES.length];
      if (kit.calm) quiet = show(game);
      else men.play(game);
    },
    stop() {
      if (!kit.calm) men.stop();
      else if (quiet) quiet = back();
    },
    step(dt, seen) {
      passed = dt;
      if (quiet?.next().done) quiet = undefined;
      const moving = men.step(dt) || quiet !== undefined;
      if (moving || seen.evening !== was || !stands.equals(group.matrixWorld)) place(seen);
      was = moving ? -1 : seen.evening;
      stands.copy(group.matrixWorld);

      const close = alone || seen.camera.position.distanceTo(group.position) < 1.9;
      const one = !moving && !close;
      if (one && !still) settle();
      if (still) still.visible = one;
      for (const { mesh, below, near, far } of sets) {
        mesh.visible = !one;
        mesh.geometry = close ? near : far;
        below.visible = !one;
      }
      return moving;
    },
    // In the room: as whoever has White sees it.
    get view() {
      const { x, y, z } = group.position;
      return alone ? { x: 0, y: 0, z: 0, d: 1, yaw: 0.22, pitch: 0.74 } : { x, y, z, d: 0.99, yaw: group.rotation.y, pitch: 0.72 };
    },
  };
}

/** Light wood and ebony, and no two quite the same. */
function tone({ white }: Man, n: number): Color {
  const v = 0.9 + 0.2 * chance(n + 0.3);
  return white ? new Color(0.35 * v, 0.146 * v, 0.057 * v) : new Color(0.024 * v, 0.019 * v, 0.017 * v);
}

/** The way to the light. */
const lit = ({ at }: Man, light: Vector3) => way.subVectors(light, at).normalize();
const way = new Vector3();

/** How dark its shadow is: nothing below one that is high in the air. */
const shade = ({ at, floor }: Man) => 1 - smooth(0.02, 0.2, at.y - floor);
