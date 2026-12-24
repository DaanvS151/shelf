/**
 * The chess set. It stands ready on its table: tap it to sit down and play against it, or to watch a famous game.
 * On its own page it stands on a board of its own, and shows the famous games.
 */
import { Color, Group, InstancedMesh, Matrix4, type Ray, Vector3, type BufferGeometry, type Mesh } from 'three';
import { keep } from '../../lib/keep';
import { persona, PERSONAS, personaOf } from '../../lib/persona';
import { boardOf, EDGE } from './chess/board';
import { stood } from './chess/body';
import { GAMES, lastWords, MEN, type Game, type Square } from './chess/games';
import { Chatter, occasionOf, type Lines, type Occasion } from './chess/chatter';
import { grainOf } from './chess/grain';
import { LEVELS, PLAYS, type Level } from './chess/levels';
import { Marks } from './chess/marks';
import { Match, type End, type Step } from './chess/match';
import { Men, pose, SQUARE, type Man } from './chess/men';
import { lacquer } from './chess/mirror';
import { Opponent } from './chess/opponent';
import { FOOT, HEIGHT, piece, type Kind } from './chess/pieces';
import { Shadows } from './chess/shade';
import { Paper } from './paper';
import { chance, smooth, type Kit, type Ornament, type Spec } from './kit';

const PITCH: Record<Kind, number> = { king: 300, queen: 330, rook: 365, bishop: 400, knight: 385, pawn: 470 };

/** Every tap plays the next one, also when the ornament was made anew in between. */
let turn = 0;

/** A game goes on where it was left, also tomorrow. */
const KEPT = { match: 'chess', level: 'chess-level', against: 'chess-with' };
const OVER: Record<End, string> = {
  won: 'Checkmate. You win.',
  lost: 'Checkmate. {who} wins.',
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

export default async function chess({ size }: Spec, kit: Kit): Promise<Ornament> {
  const { alone, towards } = kit.where;
  const edge = alone ? EDGE : size[0] / 2; // of the table it stands on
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
  const place = () => {
    sort();
    inverse.copy(group.matrixWorld).invert();
    light.copy(towards(group.position)).multiplyScalar(2).add(group.position).applyMatrix4(inverse);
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
  const report = () => kit.table(mode === 'rest' ? undefined : { who: against, level, begun: match.begun, watching: mode === 'watch', score: match.written });

  // ----------------------------------------------------------------- who sits across, and who looks on

  let against = PERSONAS.find((p) => p.key === keep.get(KEPT.against))?.key ?? persona.alone.key;
  const rival = alone ? undefined : new Paper(kit, 0.215, 0.5, false, kit.wake);
  const guest = alone ? undefined : new Paper(kit, 0.185, 0.5, true, kit.wake);
  rival?.group.position.set(-0.19, 0, -0.258);
  guest?.group.position.set(0.14, 0, -0.262);
  if (rival && guest) group.add(rival.group, guest.group);
  let chatter: Chatter | undefined;
  let speaker: Paper | undefined;
  /** Whoever looks on: somebody of the book club, or else a caller who changes from day to day. */
  const onlooker = () => {
    const { room } = persona;
    const others = (room.length > 1 ? room : PERSONAS.filter((p) => p.key !== 'plain')).filter((p) => p.key !== against);
    return others[Math.floor(chance(new Date().getDate() + against.length * 7) * others.length)].key;
  };
  const later = new Set<ReturnType<typeof setTimeout>>();
  const wait = (ms: number, then: () => void) => {
    const mine = setTimeout(() => (later.delete(mine), then()), ms);
    later.add(mine);
  };
  const hush = () => (later.forEach(clearTimeout), later.clear());
  kit.keep({ dispose: hush });
  const say = (from: Paper | undefined, text?: string, pose: 'show' | 'rest' | 'read' = 'rest') => {
    if (!from?.who || !text) return;
    speaker = from;
    from.show(from.who, pose);
    if (!kit.calm) kit.sound.puff();
    kit.speak({ who: from.who, text });
  };
  const chirp = (is: Occasion) => say(rival, chatter?.say(against, is));
  /** They take their places, and the first word is theirs. */
  const seat = async (is: Occasion) => {
    if (!rival || !guest) return;
    rival.show(against);
    rival.stand(true);
    guest.show(onlooker(), 'read');
    guest.stand(true);
    for (const one of [rival, guest]) one.light(1.5);
    chatter ??= new Chatter(await linesOf());
    if (mode !== 'match') return;
    chatter.begin();
    wait(kit.calm ? 0 : 700, () => chirp(is));
    ponder();
  };
  /** Nobody waits for ever without a word: after a while they take out a book. */
  const ponder = () => {
    if (match.white && !match.end) wait(50_000, () => mode === 'match' && (rival?.show(against, 'read'), say(rival, chatter?.say(against, 'slow'), 'read')));
  };
  let owed: Occasion | undefined;
  const remark = (step: Step) => {
    hush();
    const theirs = MEN[step.man].white;
    const { is } = occasionOf(step, match);
    say(rival, chatter?.after(against, step, match), is === 'takes' || is === 'takesBig' || is === 'checks' || is === 'won' ? 'show' : 'rest');
    if (rival?.pose === 'read') rival.show(against);
    // Whoever looks on lets the others speak first, and waits until both have moved.
    const aside: Occasion | undefined = step.end ? 'asideEnd' : step.taken !== undefined ? (theirs ? 'asideGood' : 'asideBad') : theirs ? undefined : owed;
    if (theirs && !step.end) owed = aside;
    else {
      owed = undefined;
      if (aside && guest?.who) wait(4200, () => mode === 'match' && say(guest, chatter?.say(guest.who!, aside), 'show'));
    }
    ponder();
  };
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
      () => mine === asked && (forget(), kit.say('Your opponent didn’t answer. Take your move back and try again.')),
    );
  };
  const go = (from: Square, to: Square) => {
    const step = match.go(from, to);
    pick();
    marks?.show(match);
    men.go(step, kit.calm);
    keep.set(KEPT.match, step.end ? undefined : `${match}`);
    kit.say(step.end ? OVER[step.end].replace('{who}', personaOf(against).name) : step.check ? `${step.text.replace(/\+$/, '')}, check` : step.text);
    report();
    remark(step);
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
    void seat(match.begun ? 'resume' : 'hello');
  };
  const watch = () => {
    mode = 'watch';
    hush();
    kit.speak();
    rival?.stand(false);
    guest?.stand(false);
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
  // The board, what was taken beside it, and whoever sits across: none of it under a panel. Worked out again only when the table has moved.
  let whole: { shows: [number, number, number][]; from: Matrix4 } | undefined;
  const shows = () => {
    group.updateMatrix();
    if (!whole?.from.equals(group.matrix)) {
      const corners = [[-0.25, 0, 0.22], [0.25, 0, 0.22], [-0.27, 0.22, -0.26], [0.23, 0.2, -0.26]];
      whole = { shows: corners.map(([x, y, z]) => new Vector3(x, y, z).applyMatrix4(group.matrix).toArray()), from: group.matrix.clone() };
    }
    return whole.shows;
  };
  return {
    group,
    // On the page the height is what the board takes up of the picture, seen from above.
    size: alone ? [0.36, 0.4, 0.36] : [edge * 2, 0.1, edge * 2],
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
        hush();
        const goes = () => {
          kit.speak();
          rival?.stand(false);
          guest?.stand(false);
        };
        if (!watched && match.begun && !match.end && chatter) {
          chirp('leave');
          wait(2600, goes);
        } else goes();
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
      if (typeof wish === 'object') {
        if (wish.against === against && mode === 'match') return;
        against = wish.against;
        level = PLAYS[against] ?? level;
        keep.set(KEPT.against, against);
        keep.set(KEPT.level, level);
        kit.speak();
      }
      if (wish === 'new' || match.end) match = new Match();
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
      hush();
      void seat(wish === 'back' ? 'back' : match.begun ? 'resume' : 'hello');
    },
    mouth: () => speaker?.mouth(),
    step(dt, seen) {
      passed = dt;
      if (quiet?.next().done) quiet = undefined;
      let moving = men.step(dt) || quiet !== undefined;
      for (const one of [rival, guest]) if (one?.step(dt)) moving = true;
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
      if (moving || seen.evening !== was || !stands.equals(group.matrixWorld)) place();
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
      if (alone) return { x: 0, y: 0, z: 0, d: 1, yaw: 0.22, pitch: 0.74 };
      const yaw = group.rotation.y;
      if (mode !== 'match') return { x, y, z, d: 0.99, yaw, pitch: 0.72 };
      const beyond = 0.085; // whoever sits across is in the picture from head to foot
      return { x: x - Math.sin(yaw) * beyond, y, z: z - Math.cos(yaw) * beyond, d: 0.79, yaw, pitch: 1.06, shows: shows() };
    },
  };
}

const linesOf = (): Promise<Lines> =>
  (import('./chirps.json') as Promise<{ default: Lines }>).then(
    (found) => found.default,
    () => ({}), // no connection: a quiet game
  );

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
