/**
 * The chess set. It stands ready on its table: tap it to sit down and play against it, or to watch a famous game.
 * On its own page it stands on a board of its own, and shows the famous games.
 */
import { Color, Group, InstancedMesh, Matrix4, type Ray, Vector3, type BufferGeometry, type Mesh } from 'three';
import { keep } from '../../lib/keep';
import { boardOf, EDGE } from './chess/board';
import { stood } from './chess/body';
import { GAMES, lastWords, MEN, type Game, type Square } from './chess/games';
import { grainOf } from './chess/grain';
import { LEVELS, type Level } from './chess/levels';
import { Marks } from './chess/marks';
import { Match, type End } from './chess/match';
import { Men, pose, SQUARE, type Man } from './chess/men';
import { lacquer } from './chess/mirror';
import { Opponent } from './chess/opponent';
import { FOOT, HEIGHT, piece, type Kind } from './chess/pieces';
import { Shadows } from './chess/shade';
import { chance, smooth, type Kit, type Ornament, type Seen, type Spec } from './kit';

/** From the middle to the edge of the table in the room. */
const TABLE = 0.296;
const PITCH: Record<Kind, number> = { king: 300, queen: 330, rook: 365, bishop: 400, knight: 385, pawn: 470 };

/** Every tap plays the next one, also when the ornament was made anew in between. */
let turn = 0;

/** A game goes on where it was left, also tomorrow. */
const KEPT = { match: 'chess', level: 'chess-level' };
const OVER: Record<End, string> = {
  won: 'Checkmate. You win.',
  lost: 'Checkmate. This one goes to the house.',
  stalemate: 'Stalemate. Nobody wins.',
  draw: 'A draw.',
};

/** All men of one kind, what the table mirrors of them, and their shape from nearby and from afar. */
interface Body {
  kind: Kind;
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
    const most = MEN.filter((man) => man.kind === kind).length + (kind === 'queen' ? 16 : 0); // every pawn may become one
    const mesh = kit.keep(new InstancedMesh(near, wood, most));
    for (let k = 0; k < most; k++) mesh.setColorAt(k, tone(men.all[0], 0));
    const below = kit.keep(new InstancedMesh(far, mirror, most));
    [below.instanceMatrix, below.instanceColor] = [mesh.instanceMatrix, mesh.instanceColor];
    [below.renderOrder, mesh.renderOrder] = [5.5, 7];
    below.frustumCulled = mesh.frustumCulled = false;
    group.add(below, mesh);
    sets.push({ kind, mesh, below, near, far, those: [] });
  }
  /** Who is drawn by which mesh: again when a pawn has become a queen. */
  let sorted = '';
  const sort = () => {
    const now = men.all.map((man) => man.kind[1]).join('');
    if (now === sorted) return;
    sorted = now;
    for (const set of sets) {
      set.those = men.all.map((man, n) => ({ man, n })).filter(({ man }) => man.kind === set.kind);
      set.mesh.count = set.below.count = set.those.length;
      set.those.forEach(({ man, n }, k) => set.mesh.setColorAt(k, tone(man, n)));
      set.mesh.instanceColor!.needsUpdate = true;
    }
  };
  const shadows = new Shadows(kit, men.all.length, edge);
  shadows.mesh.renderOrder = 6;
  group.add(shadows.mesh);

  const [matrix, inverse, light, foot, head] = [new Matrix4(), new Matrix4(), new Vector3(), new Vector3(), new Vector3()];
  const place = (seen: Seen) => {
    sort();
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

  // At rest and from afar they are one mesh, made again when they stand elsewhere.
  let still: Mesh | undefined;
  let moved = true;
  const settle = () => {
    moved = false;
    if (still) {
      group.remove(still);
      still.geometry.dispose();
    }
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

  // ------------------------------------------------------------------- a game with somebody

  const marks = alone ? undefined : new Marks(kit, edge);
  if (marks) group.add(marks.group);
  const opponent = new Opponent();
  kit.keep({ dispose: () => opponent.leave() });
  let match = new Match(alone ? '' : keep.get(KEPT.match));
  let level: Level = LEVELS.find((one) => one === keep.get(KEPT.level)) ?? 'Easy';
  /** Somebody sits at the board and plays, or watches; or nobody does. */
  let mode: 'rest' | 'match' | 'watch' = 'rest';
  let picked: Square | undefined;
  // What the engine is asked, and what it said. An answer to an earlier question comes too late.
  let [asked, answer, pause]: [number, [Square, Square] | undefined, number] = [0, undefined, 0];
  let thinks = false;
  let lamp = 0; // the light over the board comes on when somebody sits down
  if (match.begun) men.stand(match, true);

  /** Everybody to where the game stands. Who goes there at once doesn't move, and is drawn again all the same. */
  const setUp = () => {
    men.stand(match, kit.calm);
    [was, moved] = [-1, true];
  };
  const report = () => kit.table(mode === 'rest' ? undefined : { level, begun: match.begun, watching: mode === 'watch' });
  const pick = (from?: Square) => {
    picked = from;
    men.held = from === undefined ? undefined : match.on.get(from);
    marks?.show(match, from);
  };
  const forget = () => {
    asked++;
    [answer, thinks] = [undefined, false];
  };
  const think = () => {
    forget();
    if (match.end || match.white) return;
    const mine = asked;
    [thinks, pause] = [true, 0.45];
    opponent.answer({ fen: match.fen, level }).then(
      (found) => mine === asked && (answer = found),
      () => mine === asked && (forget(), kit.say('No answer from the other side. Take your move back and try again.')),
    );
  };
  const go = (from: Square, to: Square) => {
    const step = match.go(from, to);
    pick();
    marks?.show(match);
    men.go(step, kit.calm);
    keep.set(KEPT.match, step.end ? undefined : `${match}`);
    kit.say(step.end ? OVER[step.end] : step.check ? `${step.text.replace(/\+$/, '')}, check` : step.text);
    report();
    think();
  };
  /** Somebody sits down: a new game, or the one that was going on. */
  const sit = () => {
    mode = 'match';
    const over = match.end;
    if (over) match = new Match();
    if (over || men.chapter !== 'match') setUp();
    if (!match.begun && !kit.calm) men.greet();
    kit.say(match.begun ? `Your game goes on. ${match.told()}` : 'You have White. Tap a piece.');
    pick();
    report();
    think();
  };
  const watch = () => {
    mode = 'watch';
    forget();
    pick();
    marks?.show();
    men.held = undefined;
    turn++;
    if (kit.calm) quiet = show(GAMES[(turn - 1) % GAMES.length]);
    else men.play(GAMES[(turn - 1) % GAMES.length]);
    report();
  };

  /** Which square is meant: the piece under the finger, or the wood. */
  const meant = (ray: Ray): { wood?: Square; piece?: Square; table: boolean } => {
    inverse.copy(group.matrixWorld).invert();
    const { origin, direction } = ray.clone().applyMatrix4(inverse);
    const t = -origin.y / direction.y;
    const [x, z] = [origin.x + t * direction.x, origin.z + t * direction.z];
    const [file, rank] = [Math.floor(x / SQUARE + 4), Math.floor(4 - z / SQUARE)];
    const wood = t > 0 && file >= 0 && file < 8 && rank >= 0 && rank < 8 ? file + 8 * rank : undefined;
    let [piece, near]: [Square | undefined, number] = [undefined, Infinity];
    for (const [square, n] of match.on) {
      const { at, kind } = men.all[n];
      // A cone, as good as: where the ray passes its axis, and how wide it is there.
      for (let k = 0; k <= 4; k++) {
        const high = (HEIGHT[kind] * k) / 4;
        const s = (at.y + high - origin.y) / direction.y;
        const off = Math.hypot(origin.x + s * direction.x - at.x, origin.z + s * direction.z - at.z);
        if (off < FOOT[kind] * (1.15 - 0.12 * k) && s < near) [piece, near] = [square, s];
      }
    }
    return { wood, piece, table: t > 0 && Math.max(Math.abs(x), Math.abs(z)) < edge + 0.02 };
  };

  const stands = new Matrix4();
  return {
    group,
    // On the page the height is what the board takes up of the picture, seen from above.
    size: alone ? [0.36, 0.4, 0.36] : [TABLE * 2, 0.1, TABLE * 2],
    get holds() {
      return mode !== 'rest';
    },
    play() {
      if (!alone) return mode === 'rest' ? sit() : undefined;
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
      const watched = mode === 'watch';
      if (!alone) {
        mode = 'rest';
        forget();
        pick();
        marks?.show();
        kit.say(undefined);
        report();
        if (!watched) return; // the men stay as they stand: the game waits
      }
      if (!kit.calm) men.stop();
      else if (quiet) quiet = back();
    },
    tap(ray) {
      if (mode === 'rest') return false;
      const { wood, piece, table } = meant(ray);
      if (!table && piece === undefined) return false;
      if (mode === 'watch') {
        if (!kit.calm) men.play(GAMES[(turn - 1) % GAMES.length]); // straight to its end, and then home
        else if (waiting) quiet = back();
        return true;
      }
      if (match.end) return sit(), true;
      if (!match.white || thinks) return true;
      const mine = (square?: Square) => square !== undefined && match.on.has(square) && MEN[match.on.get(square)!].white;
      if (picked !== undefined) {
        const can = match.from(picked);
        const to = [piece, wood].find((square) => square !== undefined && can.includes(square));
        if (to !== undefined) return go(picked, to), true;
      }
      const from = mine(piece) ? piece : mine(wood) ? wood : undefined;
      if (from === undefined || from === picked) return pick(), true;
      pick(from);
      if (!match.from(from).length) kit.say(match.check ? 'You are in check' : 'That one can’t move yet');
      else kit.say(match.check ? 'You are in check' : match.told() || 'Your move');
      return true;
    },
    ask(wish) {
      if (mode === 'rest') return;
      if (wish === 'watch') return watch();
      if (wish === 'Easy' || wish === 'Medium' || wish === 'Hard') {
        level = wish;
        keep.set(KEPT.level, wish);
        return report();
      }
      if (wish === 'new') match = new Match();
      else if (wish === 'back') match.back();
      keep.set(KEPT.match, match.begun ? `${match}` : undefined);
      mode = 'match';
      [quiet, waiting, solid] = [undefined, false, 1];
      for (const { uniforms } of [wood, mirror, shadows.material]) uniforms.solid.value = 1;
      setUp();
      pick();
      kit.say(match.begun ? match.told() : 'You have White. Tap a piece.');
      report();
      think();
    },
    step(dt, seen) {
      passed = dt;
      if (quiet?.next().done) quiet = undefined;
      let moving = men.step(dt) || quiet !== undefined;
      // After a famous game they go back to the game that was going on, if there is one.
      if (!alone && mode !== 'match' && !moving && men.chapter === 'home' && match.begun) {
        setUp();
        moving = true;
      }
      if (mode === 'watch' && !moving) sit();
      const to = mode === 'rest' ? 0 : 1;
      if (marks && lamp !== to) {
        lamp = kit.calm || Math.abs(to - lamp) < 0.01 ? to : lamp + (to - lamp) * (1 - Math.exp(-dt * 5));
        marks.shine(lamp);
        wood.uniforms.colour.value.setScalar(1 + 0.6 * lamp);
        moving = true;
      }
      if (thinks) {
        if (!moving) pause -= dt;
        if (answer && !moving && pause <= 0) {
          const [from, to] = answer;
          forget();
          go(from, to);
        }
        moving = true;
      }
      if (moving || seen.evening !== was || !stands.equals(group.matrixWorld)) place(seen);
      moved ||= moving;
      was = moving ? -1 : seen.evening;
      stands.copy(group.matrixWorld);

      const close = alone || seen.camera.position.distanceTo(group.position) < 1.9;
      const one = !moving && !close;
      if (one && (!still || moved)) settle();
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
      return alone ? { x: 0, y: 0, z: 0, d: 1, yaw: 0.22, pitch: 0.74 } : { x, y, z, d: mode === 'match' ? 0.76 : 0.99, yaw: group.rotation.y, pitch: mode === 'match' ? 1.1 : 0.72 };
    },
  };
}

/** Boxwood and ebony, and no two quite the same. */
function tone({ white }: Man, n: number): Color {
  const v = 0.9 + 0.2 * chance(n + 0.3);
  return white ? new Color(0.95 * v, 0.8 * v, 0.56 * v) : new Color(0.034 * v, 0.03 * v, 0.031 * v);
}

/** The way to the light. */
const lit = ({ at }: Man, light: Vector3) => way.subVectors(light, at).normalize();
const way = new Vector3();

/** How dark its shadow is: nothing below one that is high in the air. */
const shade = ({ at, floor }: Man) => 1 - smooth(0.02, 0.2, at.y - floor);
