/**
 * What the thirty-two men do: a famous game and home again, or whatever is played against the board.
 *
 * A script says who leaves when, and yields the seconds to wait for the next thing. In the air a man hangs by
 * its head from a hand you don't see, so its foot trails behind. On the board it rocks a little and stands.
 */
import { Vector3, type Matrix4, Quaternion } from 'three';
import { chance, clamp, mix, smooth } from '../kit';
import { lastWords, MEN, movesOf, type Game, type Move, type Square } from './games';
import type { Match, Step } from './match';
import { FOOT, HEIGHT, type Kind } from './pieces';

export const SQUARE = 0.051;

/** Somewhere to stand, and which way to look: 0 is to the right, a quarter turn is away from us. */
export interface Place {
  at: Vector3;
  turn: number;
}

export interface Man {
  /** A pawn that gets across becomes a queen. */
  kind: Kind;
  readonly white: boolean;
  /** Where it stands when nobody plays. */
  readonly home: Place;
  /** Its foot. */
  readonly at: Vector3;
  readonly speed: Vector3;
  turn: number;
  /** To which side its top leans over, and how far, in radians. */
  readonly lean: Vector3;
  readonly swing: Vector3;
  /** How high the wood is that it stands on, or floats above. */
  floor: number;
  way?: Way;
  fall?: Fall;
}

interface Way {
  to: Place;
  /** Seconds before it leaves. */
  wait: number;
  span: number;
  height: number;
  loud: number;
  landed?: () => void;
  /** Since it was sent. */
  time: number;
  /** Filled in when it leaves. */
  from?: { at: Vector3; speed: Vector3; turn: number; by: number; floor: number };
}

interface Fall {
  time: number;
  at: Vector3;
  turn: number;
  toward: Vector3;
  roll: number;
}

export interface Stagehands {
  say: (text?: string) => void;
  /** Wood on wood: whose foot, how loud, and in how many seconds. */
  knock: (kind: Kind, loud: number, wait?: number) => void;
}

const UP = new Vector3(0, 1, 0);

/** From 0 to 1 without a jolt at either end, and how hard it speeds up or slows down on the way. */
const glide = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);
const push = (u: number) => 60 * u * (1 - u) * (1 - 2 * u);
/** The part of the time in which it goes across; before that it only rises, and after that it only comes down. */
const [OFF, OVER] = [0.1, 0.88];
/** Up, and down again with some weight. */
const arch = (s: number) => (s < 0.42 ? smooth(0, 0.42, s) : 1 - clamp((s - 0.46) / 0.54) ** 1.8);

/** How a king falls. It lies on the rim of its foot and the rim of its crown, a little past level. */
const LIE = 1.642;
const FALL = { sway: 0.34, lands: 0.8, pull: 9, bounce: 0.36 };
/** From the rim of its foot to the point it rolls round. */
const ROUND = 0.2037;

/** The two kings, and how high the one is held that somebody picked up. */
const [WHITE, BLACK] = [4, 16 + 4];
const LIFT = 0.016;

export class Men {
  readonly all: Man[];
  /** How far through: at home, on their way or playing, at the end of a game, going home; or in a game with somebody. */
  chapter: 'home' | 'game' | 'end' | 'leaving' | 'match' = 'home';
  /** The one somebody has picked up. */
  held?: number;
  private script?: Generator<number>;
  private rest = 0;
  private game?: Game;

  /**
   * @param homes for every man of a game, in its order; without one it waits on its own square
   * @param edge from the middle to the edge of the table
   */
  constructor(homes: (Place | undefined)[], private readonly edge: number, private readonly hands: Stagehands) {
    this.all = MEN.map(({ kind, white, from }, n) => {
      const home = homes[n] ?? this.square(n, from);
      return { kind, white, home, at: home.at.clone(), speed: new Vector3(), turn: home.turn, lean: new Vector3(), swing: new Vector3(), floor: home.at.y };
    });
  }

  /** The next game. While one is played: straight to its end. After that: home. */
  play(game: Game) {
    if (this.chapter === 'game') this.follow(this.end(true));
    else if (this.chapter === 'end') this.follow(this.leave());
    else this.follow(this.whole((this.game = game)));
  }

  stop() {
    if (this.chapter === 'game' || this.chapter === 'end') this.follow(this.leave(true));
  }

  /** Everybody to where a game with somebody has got to. */
  stand(match: Match, atOnce = false) {
    this.script = undefined;
    this.chapter = 'match';
    this.held = undefined;
    const places: Place[] = [];
    for (const [to, n] of match.on) places[n] = this.square(n, to);
    const count = { true: 0, false: 0 };
    for (const n of match.taken) places[n] = this.beside(MEN[n].white, count[`${MEN[n].white}`]++);
    this.all.forEach((man, n) => (man.kind = match.kinds[n]));
    if (atOnce) this.all.forEach((man, n) => this.put(man, places[n]));
    else this.send((_, n) => ({ to: places[n], wait: chance(n) * 0.2, loud: 0.08 }));
    if (match.end !== 'won' && match.end !== 'lost') return;
    const king = this.all[match.end === 'won' ? BLACK : WHITE];
    this.topple(king);
    if (!atOnce) return;
    king.fall!.time = 20;
    this.fallOn(king, 0);
  }

  /** They all hop up once: who sits down can begin. */
  greet() {
    if (this.all.every((man) => !man.way)) this.gather();
  }

  /** One move in a game with somebody. */
  go(step: Step, atOnce = false) {
    this.held = undefined;
    this.make(step, 1.1);
    const man = this.all[step.man];
    const { landed } = man.way!;
    man.way!.landed = () => {
      if (step.crowned) man.kind = 'queen';
      landed?.();
      if (step.end !== 'won' && step.end !== 'lost') return;
      this.topple(this.all[man.white ? BLACK : WHITE]);
      this.clatter();
    };
    if (!atOnce) return;
    for (const one of this.all) {
      if (!one.way) continue;
      const { to, landed: then } = one.way;
      this.put(one, to);
      then?.();
      if (one.fall) one.fall.time = 20;
      one.swing.set(0, 0, 0);
    }
  }

  /** The end of a game at once, or everybody at home at once. */
  set(game?: Game) {
    this.script = undefined;
    this.all.forEach((man, n) => (man.kind = MEN[n].kind));
    this.chapter = game ? 'end' : 'home';
    const places = game && this.placesAfter(game);
    this.all.forEach((man, n) => this.put(man, places ? places[n] : man.home));
    if (!game) return;
    const king = this.beaten(game);
    this.topple(king);
    king.fall!.time = Infinity;
    this.fallOn(king, 0);
  }

  /** True as long as something moves. */
  step(dt: number): boolean {
    this.rest -= dt;
    while (this.script && this.rest <= 0) {
      const { value, done } = this.script.next();
      if (done) this.script = undefined;
      else this.rest += value;
    }
    let moving = this.script !== undefined;
    for (const man of this.all) moving = this.move(man, dt) || moving;
    return moving;
  }

  // ------------------------------------------------------------------------------- the script

  private follow(script: Generator<number>) {
    this.script = script;
    this.rest = 0;
  }

  private *whole(game: Game): Generator<number> {
    this.chapter = 'game';
    this.held = undefined;
    this.all.forEach((man, n) => (man.kind = MEN[n].kind));
    this.hands.say(game.who);
    yield this.gather();
    const moves = movesOf(game);
    const beats = moves.map((move, n) => beat(move, moves.length - n));
    const pace = clamp(21 / beats.reduce((a, b) => a + b, 0), 0.94, 1.3);
    for (const [n, move] of moves.entries()) {
      if (move.bright || n === moves.length - 1) yield 0.55; // somebody sees it
      this.hands.say(move.text);
      this.make(move, pace);
      yield beats[n] * pace;
    }
    yield* this.end();
  }

  private clatter() {
    for (const [n, loud] of [0.34, 0.16, 0.07].entries()) this.hands.knock('king', loud, FALL.lands + (n > 0 ? bounce(1) : 0) + (n > 1 ? bounce(2) : 0));
  }

  /** Mate. From the middle of the game everybody goes to where the game ends first. */
  private *end(hurry = false): Generator<number> {
    this.chapter = 'end';
    const game = this.game!;
    if (hurry) {
      this.hands.say(game.who);
      const places = this.placesAfter(game);
      yield this.send((_, n) => ({ to: places[n], wait: chance(n) * 0.22, span: 0.62, loud: 0.07 })) + 0.1;
    } else yield 0.3;
    this.topple(this.beaten(game));
    this.clatter();
    yield FALL.lands;
    this.hands.say(lastWords(game));
    yield 3.4;
    yield* this.leave();
  }

  private *leave(hurry = false): Generator<number> {
    this.chapter = 'leaving';
    if (hurry) this.hands.say(undefined);
    const order = this.all.filter((man) => man.at.distanceTo(man.home.at) > 0.002).reverse();
    yield this.send((man, n) => (hurry ? { to: man.home, wait: 0.14 * chance(n), span: 0.6, loud: 0.05 } : { to: man.home, wait: order.indexOf(man) * 0.048, loud: 0.09 }));
    this.hands.say(undefined);
    this.chapter = 'home';
  }

  /** Everybody to the first square of the game. Whoever stands there already hops up once. */
  private gather(): number {
    return (
      this.send((man, n) => {
        const to = this.square(n, MEN[n].from);
        if (man.at.distanceTo(to.at) > 0.002) return { to, wait: 0.05 + n * 0.05, loud: 0.1 };
        const middle = Math.hypot(to.at.x, to.at.z) / SQUARE;
        return { to, wait: 0.05 + middle * 0.13, span: 0.4, height: 0.011, loud: 0.07 };
      }) + 0.65
    );
  }

  /** Several at once. Those in the air already don't wait. Returns the seconds until the last one stands. */
  private send(how: (man: Man, n: number) => Partial<Way> & { to: Place }): number {
    let last = 0;
    this.all.forEach((man, n) => {
      const plan = how(man, n);
      const far = man.at.distanceTo(plan.to.at);
      if (far < 0.002 && !man.way && plan.height === undefined) return;
      const way = { span: 0.62 + 0.4 * Math.min(far, 1.2), height: 0.05 + 0.1 * Math.min(far, 1), wait: 0, loud: 0.1, ...plan, time: 0 };
      if (man.way && man.way.time > man.way.wait) way.wait = 0;
      man.way = way;
      last = Math.max(last, way.wait + way.span);
    });
    return last;
  }

  private make({ man, to, taken, rook, check, bright }: Move, pace: number) {
    const mover = this.all[man];
    const place = this.square(man, to);
    const far = mover.at.distanceTo(place.at);
    const span = (0.36 + 0.4 * far) * pace * (bright ? 1.3 : 1);
    if (taken !== undefined) this.dismiss(taken, HEIGHT[mover.kind] + 0.03);
    const leap = mover.kind === 'knight' ? 0.052 : 0.014 + 0.05 * far;
    const landed = () => {
      if (check) this.shiver(mover.white ? BLACK : WHITE, mover.at);
    };
    mover.way = { to: place, wait: taken === undefined ? 0 : 0.13, span, height: Math.max(leap, this.over(mover, place.at, taken)), loud: check ? 0.3 : 0.2, landed, time: 0 };
    if (!rook) return;
    const tower = this.all[rook.man];
    const beside = this.square(rook.man, rook.to);
    tower.way = { to: beside, wait: span * 0.7, span: 0.46 * pace, height: HEIGHT.king + 0.012, loud: 0.2, time: 0 };
  }

  /** Whoever is taken hops off just in time, over the one who comes, and stands in line beside the board. */
  private dismiss(n: number, height: number) {
    const man = this.all[n];
    const to = this.beside(man.white, this.all.filter((other) => other !== man && other.white === man.white && Math.abs((other.way?.to ?? other).at.x) > 4.3 * SQUARE).length);
    man.way = { to, wait: 0, span: 0.62, height: Math.max(height, this.over(man, to.at)), loud: 0.11, time: 0 };
  }

  /** How high it has to go to pass over whatever stands in its way. */
  private over(man: Man, to: Vector3, taken?: number): number {
    let high = 0;
    this.all.forEach((other, n) => {
      if (other === man || n === taken || other.way || other.at.y > 0.01) return;
      if (between(other.at, man.at, to) < FOOT[other.kind] + FOOT[man.kind]) high = Math.max(high, HEIGHT[other.kind] + 0.01);
    });
    return high;
  }

  /** The king feels it. */
  private shiver(n: number, from: Vector3) {
    const king = this.all[n];
    king.swing.addScaledVector(from.clone().sub(king.at).setY(0).normalize(), -2.6);
  }

  // -------------------------------------------------------------------------------- the places

  /** Nobody puts a man exactly in the middle of a square. */
  private square(n: number, to: Square): Place {
    const { kind, white } = MEN[n];
    const [file, rank] = [to % 8, to >> 3];
    const [a, b, c] = [1, 2, 3].map((k) => chance(n * 7.3 + to * 1.7 + k) - 0.5);
    const at = new Vector3((file - 3.5) * SQUARE + a * 0.0024, 0, (3.5 - rank) * SQUARE + b * 0.0024);
    if (kind !== 'knight') return { at, turn: c * 6 };
    // Horses look at the other side, and a little to the middle.
    const inwards = file < 4 ? -0.62 : 0.62;
    return { at, turn: (white ? 1 : -1) * (Math.PI / 2) + (white ? inwards : -inwards) + c * 0.3 };
  }

  /** The men that were taken, two by two askew: black ones on the right from here to there, white ones on the left and back. */
  private beside(white: boolean, count: number): Place {
    const side = white ? -1 : 1;
    const n = white ? count : count + 32;
    // Beside a game with somebody they stand in one line, so all of them stay in the picture.
    if (this.chapter === 'match') return { at: new Vector3(side * (count % 2 ? 0.2315 : 0.2215), 0, side * (0.197 - count * 0.0263)), turn: (chance(n) - 0.5) * 2 + (white ? 0 : Math.PI) };
    return { at: new Vector3(side * (count % 2 ? Math.min(this.edge - 0.017, 0.26) : 0.222), 0, side * (0.186 - count * 0.04)), turn: (chance(n) - 0.5) * 2 + (white ? 0 : Math.PI) };
  }

  /** Where everybody is at the end of a game. */
  private placesAfter(game: Game): Place[] {
    const places = MEN.map(({ from }, n) => this.square(n, from));
    const count = { true: 0, false: 0 };
    for (const { man, to, taken, rook } of movesOf(game)) {
      if (taken !== undefined) places[taken] = this.beside(MEN[taken].white, count[`${MEN[taken].white}`]++);
      places[man] = this.square(man, to);
      if (rook) places[rook.man] = this.square(rook.man, rook.to);
    }
    return places;
  }

  /** The king of whoever did not make the last move. */
  private beaten(game: Game): Man {
    return this.all[movesOf(game).length % 2 ? BLACK : WHITE];
  }

  // -------------------------------------------------------------------------------- moving them

  private put(man: Man, { at, turn }: Place) {
    man.at.copy(at);
    man.turn = turn;
    man.floor = at.y;
    man.speed.set(0, 0, 0);
    man.lean.set(0, 0, 0);
    man.swing.set(0, 0, 0);
    man.way = man.fall = undefined;
  }

  private move(man: Man, dt: number): boolean {
    const { way, at, lean, swing } = man;
    const time = way ? (way.time += dt) - way.wait : 0;
    if (man.fall && time <= 0) return this.fallOn(man, dt) || way !== undefined;
    const pull = hanging.set(0, 0, 0);
    const up = !way && !man.fall ? (this.all[this.held ?? -1] === man ? LIFT : 0) - (at.y - man.floor) : 0;
    if (Math.abs(up) > 1e-4) at.y += up * (1 - Math.exp(-dt * 16));
    else if (up) at.y += up;
    if (way && time > 0) {
      const from = (way.from ??= this.leaves(man, way));
      const { to, span, height } = way;
      const s = Math.min(1, time / span);
      const u = clamp((s - OFF) / (OVER - OFF));
      before.copy(at);
      at.lerpVectors(from.at, to.at, glide(u)).addScaledVector(from.speed, time * (1 - s) ** 3);
      at.y += height * arch(s);
      man.turn = from.turn + from.by * glide(u);
      man.floor = s < 0.5 ? from.floor : to.at.y;
      man.speed.subVectors(at, before).divideScalar(dt);
      pull.subVectors(to.at, from.at).setY(0).multiplyScalar((0.034 * push(u)) / (span * (OVER - OFF)) ** 2);
      if (s === 1) this.land(man, way);
    }
    // A pendulum in the air, and something heavy that rocks on its foot once it stands.
    const free = man.way?.from !== undefined;
    if (!free && lean.lengthSq() < 1e-6 && swing.lengthSq() < 2e-3) {
      lean.set(0, 0, 0);
      swing.set(0, 0, 0);
      return way !== undefined || Math.abs(up) > 1e-4;
    }
    const [stiff, slack] = free ? [17, 0.55] : [48, 0.2];
    for (let left = dt; left > 1e-6; left -= 0.004) {
      const h = Math.min(left, 0.004);
      swing.addScaledVector(pull, stiff * stiff * h).addScaledVector(lean, -stiff * stiff * h).multiplyScalar(Math.exp(-2 * slack * stiff * h));
      lean.addScaledVector(swing, h);
    }
    return true;
  }

  private leaves(man: Man, { to }: Way): Way['from'] & object {
    man.fall = undefined;
    const by = to.turn - man.turn;
    return { at: man.at.clone(), speed: man.speed.clone(), turn: man.turn, by: by - Math.round(by / (2 * Math.PI)) * 2 * Math.PI, floor: man.floor };
  }

  private land(man: Man, way: Way) {
    man.at.copy(way.to.at);
    man.turn = way.to.turn;
    man.floor = way.to.at.y;
    man.speed.set(0, 0, 0);
    man.way = undefined;
    this.hands.knock(man.kind, way.loud);
    way.landed?.();
  }

  // ----------------------------------------------------------------------------------- the king

  /** Over he goes, to where there is most room for him. */
  private topple(king: Man) {
    let [best, toward] = [-Infinity, new Vector3()];
    for (let n = 0; n < 32; n++) {
      const way = new Vector3(Math.cos((n * Math.PI) / 16), 0, Math.sin((n * Math.PI) / 16));
      const tip = king.at.clone().addScaledVector(way, FOOT.king + HEIGHT.king);
      const free = Math.min(...this.all.map((other) => (other === king ? 1 : between(other.at, king.at, tip) - FOOT[other.kind])), this.edge - 0.004 - Math.abs(tip.x), this.edge - 0.004 - Math.abs(tip.z));
      const well = Math.min(free, 0.034) + 0.004 * Math.abs(way.x); // across is seen better than away
      if (well > best) [best, toward] = [well, way];
    }
    const aside = new Vector3().crossVectors(UP, toward);
    const near = (side: number) => Math.min(...this.all.map((other) => (other === king ? 1 : other.at.distanceTo(king.at.clone().addScaledVector(toward, 0.06).addScaledVector(aside, side * 0.02)))));
    king.fall = { time: 0, at: king.at.clone(), turn: king.turn, toward, roll: near(1) > near(-1) ? -0.05 : 0.05 };
  }

  private fallOn(king: Man, dt: number): boolean {
    const fall = king.fall!;
    const was = fall.time;
    fall.time += dt;
    const time = Math.min(fall.time, 20);
    // It sways back, goes past the point of no return, and lands on its crown.
    let over = 4 * Math.atan(Math.tan(LIE / 4) * Math.exp(FALL.pull * Math.min(0, time - FALL.lands))) - 0.05 * Math.sin(Math.PI * clamp(time / FALL.sway));
    let since = time - FALL.lands;
    const rolled = since > 0 ? 1 - Math.exp(-3.4 * since) * (1 + 1.2 * since) : 0;
    for (let n = 1; n < 4 && since > 0; n++) {
      if (since < bounce(n)) over = LIE - (since * (bounce(n) - since) * FALL.pull ** 2) / 2;
      since -= bounce(n);
    }
    const by = fall.roll * rolled;
    king.at.copy(fall.at);
    king.lean.copy(fall.toward).multiplyScalar(over);
    king.turn = fall.turn;
    if (by) {
      // On its side it is a cone, and a cone rolls round its own tip.
      const tip = fall.at.clone().addScaledVector(fall.toward, FOOT.king + ROUND);
      king.at.sub(tip).applyAxisAngle(UP, by).add(tip);
      king.lean.applyAxisAngle(UP, by);
      king.turn += by - by / Math.sin(LIE - Math.PI / 2);
    }
    return was < FALL.lands + 2.4;
  }
}
const [hanging, before] = [new Vector3(), new Vector3()];

/** How long the n-th bounce of a fallen king takes. */
const bounce = (n: number) => (2 * FALL.bounce ** n * 4 * Math.tan(LIE / 4)) / (1 + Math.tan(LIE / 4) ** 2) / FALL.pull;

/** The time a move takes, and the look at it afterwards. */
const beat = (move: Move, left: number) => 0.56 + (move.taken === undefined ? 0 : 0.14) + (move.check ? 0.12 : 0) + (move.rook ? 0.3 : 0) + (move.bright ? 0.3 : 0) + (left < 6 ? 0.1 : 0);

/** How far a point is from the line between two others, seen from above. */
function between(p: Vector3, a: Vector3, b: Vector3): number {
  const [x, z] = [b.x - a.x, b.z - a.z];
  const t = clamp(((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1));
  return Math.hypot(p.x - a.x - x * t, p.z - a.z - z * t);
}

/** How a man stands, hangs or lies, for whoever draws it. */
export function pose({ kind, at, lean, turn, floor }: Man, into: Matrix4): Matrix4 {
  const over = lean.length();
  const [s, c] = [Math.sin(over), Math.cos(over)];
  const side = over ? away.copy(lean).divideScalar(over) : away.set(1, 0, 0);
  // Held by its head it swings below the hand; on the ground it turns over the rim of its foot.
  const held = smooth(0, 0.02, at.y - floor);
  const [grip, rim] = [HEIGHT[kind] * 0.75, FOOT[kind]];
  spot.copy(at).addScaledVector(side, mix(rim * (1 - c), -grip * s, held));
  spot.y += mix(rim * s, grip * (1 - c), held);
  tilt.setFromAxisAngle(axis.crossVectors(UP, side), over).multiply(round.setFromAxisAngle(UP, turn));
  return into.compose(spot, tilt, one);
}
const [away, spot, axis, one] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(1, 1, 1)];
const [tilt, round] = [new Quaternion(), new Quaternion()];
