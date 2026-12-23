/**
 * The 3D view: a camera you move with your fingers, a room, its books, and one of them in hand.
 *
 * It draws only while something moves, so a phone in your hand stays cool.
 */
import { Box3, type BufferGeometry, CustomToneMapping, type Mesh, type Object3D, PerspectiveCamera, Raycaster, Scene, type ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three';
import type { Id, Unit } from '../data/types';
import { asItIs, blocksOf, footOf, printed, solidsOf, sorted, shelfAt, spacesOf, withoutSolids, type Arrangement, type Footprint, type Order, type Plate, type Solid, type Space } from './arrange';
import { Books, type Atlas } from './books';
import { CloseUps, type Wanted } from './close';
import { maker, ornamentsOf, type Placed } from './decor';
import type { Table, Wish } from './decor/chess/levels';
import { Kit, type Angle, type Ornament, type Speech } from './decor/kit';
import { Sounds } from './decor/sound';
import { dwellersOf } from './dwellers';
import { Hero, type HeroBook } from './hero';
import type { Time } from './light';
import { plainRoom } from './plain';
import { Polished } from './polished';
import { loadRoom, NoSuchRoom, picture, type RoomModel } from './room';
import type { Library } from '../data/library';
import { fit, type Frame } from '../lib/view';

export interface Hooks {
  /** A book was tapped, or the space next to it. */
  pick: (solid: Solid | undefined) => void;
  /** The book in hand was tapped. */
  open: () => void;
  /** The person moved something: hints can go. */
  touched: () => void;
  /** An ornament has something to say, or nothing any more. */
  say: (text: string | undefined) => void;
  /** An ornament was woken; or it is no longer what somebody is looking at. */
  met: (item: Id | undefined) => void;
  /** Somebody sits down to a game, or gets up again: what there is to choose. */
  table: (table: Table | undefined) => void;
  /** One of the librarians says something, in a bubble beside their figure; or nothing any more. */
  speak: (speech: Speech | undefined) => void;
  /** We are close to a shelf, or the whole bookcase is in view again. */
  close: (close: boolean) => void;
  /** The whole bookcase stands there with everything on it, and nothing moves any more. */
  rests?: () => void;
}

export interface Shown {
  library: Library;
  unit: Unit;
  scene?: string;
  atlas?: Atlas;
  sheet?: string;
  /** The address of the full picture of one spine. */
  spine?: (solid: Solid) => string | undefined;
  /** Its picture is on the screen already: then the camera begins where that was made. */
  still?: boolean;
}

interface View {
  x: number;
  y: number;
  /** How far before the shelves the point is that we look at. */
  z: number;
  /** Distance to that point. */
  d: number;
  yaw: number;
  pitch: number;
}

/** An ornament where it stands. */
interface Thing {
  placed: Placed;
  ornament: Ornament;
  kit: Kit;
  /** Moving by itself since somebody tapped it. */
  playing: boolean;
  /** 1 in its place, 0 put away while the books are sorted. */
  there: number;
  /** One of the librarians: nowhere to be seen in a picture of the room, nor while something is looked for. */
  guest: boolean;
}

const MM = 0.001;
const NEAR = 0.42;
const SURE = 620; // pixels per metre: enough to hit the book you mean
const DRAG = 4.2; // how soon it stops gliding
const SWAY = { yaw: 0.12, pitch: 0.022, turn: 17, rise: 11 }; // how far somebody leans over to look, and in how many seconds
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Everything about a book that you see when you hold it. */
const looks = ({ solid: { size, colour, faceOut }, ...words }: HeroBook) => JSON.stringify([size, colour, faceOut, words]);

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(60, 1, 0.03, 40);
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private room?: RoomModel;
  private books?: Books;
  private closeUps?: CloseUps;
  private polished?: Polished;
  private hero?: Hero;
  private returning: Hero[] = [];
  private things: Thing[] = [];
  private readonly sounds = new Sounds();
  /** The ornament we went to look at, from its own best side. */
  private visiting?: { thing: Thing; view: Angle; back: View };
  private visited?: { id: Id; at: number };
  /** The ornament somebody asked for by name, and whether we have been there. */
  private called?: { id: Id; there: boolean };
  private shown?: Shown;
  /** Whoever is speaking, and the bubble it stands in. */
  private speaker?: Thing;
  bubble?: HTMLElement;
  private spaces: Space[] = [];
  private arrangement?: Arrangement;
  order: Order = 'real';
  private found?: Set<Id>;
  private time: Time = 'day';
  wish: Time = 'day'; // the light that was asked for last; it can still be on its way
  private dusk = 0; // where the light is on its way from day (0) to evening (1)
  private passing?: number; // the time of day an ornament asks for
  private view: View = { x: 1, y: 1.1, z: 0, d: 4, yaw: 0, pitch: 0.05 };
  private goal: View = { ...this.view };
  private orbit = { yaw: 0, pitch: 0 };
  /** Shown as a picture on another screen, laid out like this. */
  private framed?: Frame;
  /** How somebody left it before it became a picture. */
  left?: { order: Order; goal: View };
  /** Leans over to look, by itself: for how many seconds, and how many of those are over. */
  private leaning?: { long: number; since: number };
  private tires = false; // this phone can't keep up with that
  private sway = { yaw: 0, pitch: 0 };
  private fov = 60; // the angle it is going to
  private zoomed = 0; // where that is now, in `pixels`
  private speed = { x: 0, y: 0 };
  private width = 1;
  private height = 1;
  /** What the panels cover, in pixels. */
  private insets = { top: 0, bottom: 0, right: 0 };
  private rest = { top: 0, bottom: 0, right: 0 };
  private frame = 0;
  private last = 0;
  private ratio = 1;
  private fewer?: number; // the number of pixels to go on with
  /** With how many pixels this phone kept up when it last moved. */
  private easy = Infinity;
  private slow = 0;
  private before = 0; // how long the last picture took
  private close = false;
  private sharp = false;
  private gone = false;
  private complete = false; // every ornament is in its place
  private asleep = false; // off the screen, but kept for when somebody comes back
  private loading = new AbortController();
  private furnishing = new AbortController();
  private latest?: Shown; // what was asked for last; its pictures can still be on their way
  private readonly fingers = new Map<number, { x: number; y: number; x0: number; y0: number; t0: number; onBook: boolean }>();
  private many = false; // more than one finger took part, so it isn't a tap
  private lastTap = { t: 0, x: 0, y: 0 };
  private cameCloser = false; // by that tap
  private readonly plates: { el: HTMLElement; plate: Plate; wide: number }[] = [];
  private readonly off = new AbortController();

  constructor(private readonly canvas: HTMLCanvasElement, private readonly labels: HTMLElement, private hooks: Hooks) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = CustomToneMapping; // see light.ts
    this.renderer.toneMappingExposure = 1.25;
    this.listen();
    if (import.meta.env.DEV) Object.assign(window, { stage: this }); // to look at one moment of it (see advance)
  }

  /** Runs on by this many seconds at once, for looking at one moment. */
  advance(seconds: number) {
    cancelAnimationFrame(this.frame);
    for (let t = 0; t < seconds; t += 1 / 60) {
      this.last = this.clock;
      this.tick(this.clock + 1000 / 60, false);
    }
    this.last = this.clock;
    this.tick(this.clock + 1);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
  private clock = performance.now();
  /** Taps an ornament, for the same purpose. */
  tapKind(kind: string) {
    const thing = this.things.find((t) => t.placed.spec.kind === kind);
    if (thing) this.play(thing);
    return Boolean(thing);
  }

  // ----------------------------------------------------------------------------- what is shown

  /** Shows a bookcase in its room. Resolves when it is there; false when the pictures of its spines didn't arrive. */
  async show(shown: Shown): Promise<boolean> {
    this.loading.abort();
    this.furnishing.abort();
    this.loading = new AbortController();
    this.latest = shown;
    const time = this.wish;
    const { signal } = this.loading;
    const { unit, library } = shown;
    const [room, sheet] = await Promise.all([
      shown.scene ? loadRoom(shown.scene, time, signal).catch((e: unknown) => (e instanceof NoSuchRoom ? plainRoom(unit, signal) : Promise.reject(e))) : plainRoom(unit, signal),
      shown.sheet ? picture(shown.sheet, { colour: true, signal }).catch(() => undefined) : undefined,
    ]);
    if (signal.aborted || this.gone) {
      room.dispose();
      return false;
    }
    this.clear();
    this.shown = shown;
    this.room = room;
    const scale = (unit.width * MM) / room.unit.width;
    const tall = (unit.height * MM) / room.unit.height;
    room.group.scale.set(scale, tall, scale);
    for (const key of ['left', 'right', 'back', 'ceiling'] as const) room.bounds[key] *= key === 'ceiling' ? tall : scale;
    this.scene.add(room.group);
    this.spaces = spacesOf(unit);
    this.books = new Books(solidsOf(library, unit), room, { width: unit.width * MM, height: unit.height * MM }, sheet && shown.atlas, sheet, (s) => printed(library, s.item));
    this.scene.add(this.books.mesh);
    this.closeUps = new CloseUps(this.renderer, this.books, () => this.wake());
    this.time = time;
    this.dusk = time === 'evening' ? 1 : 0;
    room.mood.evening.value = this.dusk;
    this.arrange(this.order, false);
    this.left = undefined;
    this.aim();
    this.zoomed = this.pixels(this.fov);
    this.home(true);
    this.wake();
    if (this.wish !== time) void this.light(this.wish);
    void this.furnish().then(() => this.polish(room));
    return Boolean(sheet) || !shown.sheet;
  }

  /** A tiled floor gets its shine once everything it mirrors is there. */
  private polish(room: RoomModel) {
    const floor = room.group.getObjectByName('floor') as Mesh<BufferGeometry, ShaderMaterial> | undefined;
    if (floor && this.room === room) this.polished = new Polished(this.renderer, this.scene, floor, this.camera, () => this.wake());
  }

  /** Puts the ornaments in their places, one after the other so nothing stutters. */
  private async furnish() {
    this.furnishing = new AbortController();
    const { signal } = this.furnishing;
    const { room, shown } = this;
    if (!room || !shown) return;
    const { unit } = shown;
    const all = this.ornaments();
    this.furnished = JSON.stringify(all);
    this.complete = false;
    const put = async (placed: Placed, standsAlready = false) => {
      const books = {
        hop: (x: number, y: number, strength = 0.02) => (this.books?.hop(x, y, strength), this.wake()),
        sway: (x: number, y: number, strength: number, beat: number) =>
          this.books?.sway(this.spaces.find((s) => x > s.left - 0.02 && x < s.right + 0.02 && y > s.floor - 0.03 && y < s.tallest), strength, beat),
        light: (evening?: number) => {
          this.passing = evening;
          if (evening !== undefined) void Promise.all([room.ready('day'), room.ready('evening')]).then(() => this.wake());
          this.wake();
        },
      };
      const front = !placed.onShelf;
      const kit = new Kit({ mood: room.mood, spines: room.spines, unit: { width: unit.width * MM, height: unit.height * MM }, from: room.from, alone: false, front }, this.sounds, this.calm, (text) => this.hooks.say(text), books);
      kit.table = (table) => this.hooks.table(table);
      kit.wake = () => this.wake();
      let thing: Thing | undefined;
      kit.speak = (speech) => {
        if (!speech && this.speaker !== thing) return; // somebody else has the word
        this.speaker = speech && thing;
        this.hooks.speak(speech);
        this.wake();
      };
      try {
        const make = await maker(placed.spec.kind);
        if (signal.aborted || this.gone) return kit.dispose();
        const [x, y, z] = placed.at;
        const [wide, high] = placed.spec.size;
        const foot = placed.onShelf && !standsAlready ? this.standing(x - wide / 2, x + wide / 2, y) : y;
        // Its top is where it was seen. A foot that something small hid from the camera is lower than was measured.
        const over = placed.onShelf ? this.roofOver(x, y) - y - high : undefined;
        const ornament = await make({ ...placed.spec, size: [wide, high + y - foot], over }, kit);
        if (signal.aborted || this.gone) return kit.dispose();
        ornament.group.position.set(x, foot, placed.onShelf ? -ornament.size[2] / 2 - 0.014 : z);
        ornament.group.rotation.y = placed.turn;
        const there = standsAlready ? 0 : this.order === 'real' || !placed.onShelf ? 1 : 0;
        ornament.group.scale.setScalar(Math.max(there, 1e-4));
        thing = { placed, ornament, kit, playing: false, there, guest: standsAlready };
        if (this.found && !placed.of.some((id) => this.found!.has(id))) kit.back.value = 1;
        this.things.push(thing);
        this.scene.add(ornament.group);
        if (this.order === 'real' && placed.onShelf && !standsAlready) this.place(false); // the books stand back a little behind it
        this.wake();
        if (this.called && !this.called.there && placed.of.includes(this.called.id)) this.play(thing);
      } catch (error) {
        kit.dispose();
        if (!signal.aborted) console.warn(placed.spec.kind, error); // the shelf is fine without it
      }
    };
    for (const placed of all) {
      await put(placed);
      if (signal.aborted || this.gone) return;
    }
    this.complete = true;
    this.wake();
    this.other = () => void this.fetchOther(signal);
    if (!this.framed) this.other();
    // The books are in their places now, so it is known where there is room for the librarians.
    const poses = asItIs(this.books?.solids ?? [], unit, this.footprints()).poses;
    for (const placed of dwellersOf(shown.library, unit, this.spaces, (shelf) => blocksOf(this.books?.solids ?? [], poses, shelf), this.footprints())) {
      await put(placed, true);
      if (signal.aborted || this.gone) return;
    }
  }

  /** The light of the other time of day, once the room is at rest: then the first change is right at once. */
  private async fetchOther(signal: AbortSignal) {
    do await new Promise((done) => setTimeout(done, 600));
    while (this.frame && !signal.aborted);
    if (signal.aborted || this.gone) return;
    await this.room?.ready(this.wish === 'day' ? 'evening' : 'day').catch(() => {}); // it is tried again when it is asked for
    this.wake(); // drawing brings it to the graphics chip
  }

  private furnished = '';
  private other = () => {}; // fetches that light; a picture on another screen does without
  private ornaments(): Placed[] {
    const { room, shown } = this;
    if (!room || !shown) return [];
    const { unit, library } = shown;
    const all = ornamentsOf(library, unit, room.fixtures, { wide: (unit.width * MM) / room.unit.width, tall: (unit.height * MM) / room.unit.height });
    return withoutSolids(all, solidsOf(library, unit));
  }

  /** On the shelf or on the books below it, whichever carries it. */
  private standing(from: number, to: number, y: number): number {
    const space = this.spaceOf((from + to) / 2, y);
    return space && this.books && this.arrangement && this.order === 'real' ? footOf(space, blocksOf(this.books.solids, this.arrangement.poses, space.shelf), from, to, y) : y;
  }

  private spaceOf = (x: number, y: number) => this.spaces.find((s) => x > s.left - 0.02 && x < s.right + 0.02 && y > s.floor - 0.05 && y < s.tallest);
  private roofOver = (x: number, y: number) => this.spaceOf(x, y)?.tallest ?? Infinity;

  private footprints(): Footprint[] {
    return this.things.filter((t) => t.placed.onShelf && !t.guest).map(({ placed: { at }, ornament: { size } }): Footprint => [at[0] - size[0] / 2, at[1], at[0] + size[0] / 2, at[1] + size[1], size[2] + 0.012]);
  }

  /** The books changed but the bookcase didn't: the camera, the room and the book in your hand stay. Resolves like `show`. */
  async refresh(shown: Shown): Promise<boolean> {
    const { signal } = this.loading;
    this.latest = shown;
    const sheet = shown.sheet ? await picture(shown.sheet, { colour: true, signal }).catch(() => undefined) : undefined;
    if (!this.room || this.gone || signal.aborted || this.latest !== shown) return false; // or a slow picture brings back how it was before
    if (this.books) {
      this.scene.remove(this.books.mesh);
      this.books.dispose();
      this.closeUps?.dispose();
    }
    this.shown = shown;
    const { unit, library } = shown;
    this.books = new Books(solidsOf(library, unit), this.room, { width: unit.width * MM, height: unit.height * MM }, sheet && shown.atlas, sheet, (s) => printed(library, s.item));
    this.scene.add(this.books.mesh);
    this.closeUps = new CloseUps(this.renderer, this.books, () => this.wake());
    this.place(false);
    this.books.seek(this.found);
    const held = this.hero;
    const slot = held && this.books.poses.get(held.book.solid.id);
    if (slot) this.books.takeOut(held.book.solid.id), held.belongs(slot);
    else if (held) this.hooks.pick(undefined);
    if (JSON.stringify(this.ornaments()) !== this.furnished) {
      this.unfurnish();
      void this.furnish();
    }
    return Boolean(sheet) || !shown.sheet;
  }

  /** Sorts the books, or puts them back as they really stand. */
  arrange(order: Order, fly = true) {
    this.order = order;
    if (!this.books) return;
    this.release(true);
    if (order !== 'real') this.leave();
    this.place(fly);
    if (fly) this.home();
  }

  private place(fly: boolean) {
    const { books, shown, order } = this;
    if (!books || !shown) return;
    const { library, unit } = shown;
    this.arrangement = order === 'real' ? asItIs(books.solids, unit, this.footprints()) : sorted(library, books.solids, unit, order);
    books.arrange(this.arrangement.poses, performance.now(), fly && !this.calm);
    for (const hero of [...this.returning, ...(this.hero ? [this.hero] : [])]) hero.belongs(this.arrangement.poses.get(hero.book.solid.id) ?? hero.slot);
    this.label(this.arrangement.plates);
    this.wake();
  }

  /** Lights up the books that were found and brings them into view. */
  seek(found: Set<Id> | undefined, look = true) {
    this.found = found;
    this.books?.seek(found);
    if (found && look) this.frameBooks([...found]);
    this.wake();
  }

  async light(time: Time) {
    this.wish = time;
    await this.room?.ready(time).catch(() => {}); // no connection: the light we have, in the colour of that hour
    if (this.wish !== time) return; // changed again meanwhile
    this.time = time;
    this.wake();
  }

  /** Takes a book off the shelf and holds it up. */
  choose(book: HeroBook | undefined) {
    if (!book) return this.release();
    const held = this.hero;
    const same = held?.book.solid.id === book.solid.id;
    if (same && looks(held!.book) === looks(book)) return;
    if (!same) {
      this.leave();
      this.release(true);
    }
    const slot = this.books?.poses.get(book.solid.id);
    if (!slot || !this.room) return;
    this.hero = new Hero(book, slot, this.room, this.calm, this.books?.lightOf(book.solid.id) ?? 1, () => this.wake());
    this.scene.add(this.hero.group);
    if (same) {
      // It got its title or its cover while you hold it.
      this.hero.follow(held!);
      this.scene.remove(held!.group);
      held!.dispose();
      return this.wake();
    }
    this.books?.takeOut(book.solid.id);
    this.goal = this.within({ x: slot.x, y: slot.y, z: 0, d: 1.3, yaw: 0, pitch: 0.03 });
    this.orbit.yaw = this.orbit.pitch = 0;
    this.speed.x = this.speed.y = 0;
    this.wake();
  }

  flip() {
    this.hero?.flip();
    this.wake();
  }

  private release(replaced = false) {
    if (!this.hero) return;
    this.hero.leaving = true;
    this.returning.push(this.hero);
    this.hero = undefined;
    if (!replaced) this.goal = this.within({ ...this.goal, d: Math.max(this.goal.d, 1.3) });
    this.wake();
  }

  // -------------------------------------------------------------------------------- the camera

  setInsets(top: number, bottom: number, right = 0) {
    const whole = this.isHome && !this.visiting;
    this.insets = { top, bottom, right };
    this.goal = this.within({ ...this.goal, d: whole ? 99 : this.goal.d }); // panels come and go: still the whole bookcase
    this.wake();
  }

  /** Stands on another screen as a picture of the whole bookcase in its room. Without a frame: to walk around in, from there or from where you had `left` it. */
  asPicture(framed?: Frame, again = false) {
    const before = this.framed;
    this.framed = framed;
    this.resize(); // at once, so it is never empty where it has just come
    if (framed === before) return;
    this.leaning = undefined;
    if (framed) {
      if (!before && this.shown) this.left = { order: this.order, goal: this.goal };
      this.visit();
      this.release();
      this.seek(undefined);
      if (this.order !== 'real') this.arrange('real');
      this.insets = { top: framed.top, bottom: framed.bottom, right: 0 };
    } else this.other();
    this.aim();
    this.home();
    if (!framed && again && this.left) this.goal = this.within(this.left.goal);
    if (!framed) this.left = undefined;
    if (framed && before && this.shown) {
      // The phone was turned: a picture doesn't travel to its new place.
      Object.assign(this, { view: { ...this.goal }, rest: { ...this.insets }, zoomed: this.pixels(this.fov) });
      this.placeCamera();
      this.paint();
    }
  }

  /** Leans over to look from the left and from the right, for so many seconds. */
  lean(long: number) {
    if (this.calm || this.tires || this.asleep) return;
    this.leaning = { long, since: 0 };
    this.wake();
  }

  /** Draws the whole bookcase from its opening position for a picture to keep, whatever is on the screen. */
  portrait(frame: Frame): HTMLCanvasElement {
    const { view, orbit, sway, rest, zoomed, width, height, ratio } = this;
    const copy = Object.assign(document.createElement('canvas'), { width: frame.width, height: frame.height });
    [this.width, this.height] = [frame.width, frame.height];
    this.orbit = this.sway = { yaw: 0, pitch: 0 };
    this.rest = { top: frame.top, bottom: frame.bottom, right: 0 };
    this.view = this.whole(this.standoff());
    this.zoomed = this.standoff() * fit(this.shown!.unit, frame) * 1000;
    this.scaleTo(1);
    this.placeCamera();
    const paper: Object3D[] = [];
    this.scene.traverse((o) => o.visible && o.userData.paper && paper.push(o));
    for (const one of paper) one.visible = false; // who stands there changes, and the picture doesn't
    this.paint();
    for (const one of paper) one.visible = true;
    copy.getContext('2d')!.drawImage(this.canvas, 0, 0);
    Object.assign(this, { view, orbit, sway, rest, zoomed, width, height });
    this.scaleTo(ratio);
    this.placeCamera();
    this.paint();
    return copy;
  }

  private whole = (d: number): View => ({ x: (this.shown!.unit.width * MM) / 2, y: (this.shown!.unit.height * MM) / 2, z: 0, d, yaw: 0, pitch: 0.04 });
  /** How many pixels a metre takes at one metre from the camera. */
  private pixels(fov: number) {
    return this.height / 2 / Math.tan((fov * Math.PI) / 360);
  }

  /** From here a phone held upright sees the whole bookcase. Pictures are made from here on every screen. */
  private standoff() {
    const { width, height } = this.shown!.unit;
    return Math.min(Math.max(width * MM * 1.54, height * MM * 1.15), (this.room?.bounds.back ?? 4.5) - 0.12);
  }

  /** How wide the camera looks. */
  private aim() {
    const { framed, shown } = this;
    this.fov =
      framed && shown
        ? (2 * Math.atan(this.height / 2 / (this.standoff() * fit(shown.unit, framed) * 1000)) * 180) / Math.PI
        : // Wide enough for a bookcase on a narrow phone, without bending the edges.
          clamp((2 * Math.atan(Math.tan(0.325) / (this.width / this.height)) * 180) / Math.PI, 40, 70);
    if (this.calm) this.zoomed = this.pixels(this.fov);
  }

  /** The whole bookcase. */
  home(now = false) {
    if (!this.shown) return;
    this.hooks.met(undefined);
    this.leave();
    this.orbit.yaw = this.orbit.pitch = 0;
    this.goal = this.within(this.whole(99));
    if (now) {
      this.rest = { ...this.insets };
      // Come in from the left, so you arrive in the room and pass what stands there. On the right of the loft there is a beam.
      this.view = this.calm || this.shown.still ? { ...this.goal } : { ...this.goal, x: this.goal.x - 0.35, yaw: -0.3, pitch: 0.12 };
    }
    this.wake();
  }

  /** What somebody has right in front of them: the ornament they just woke up, or the shelf they came close to. */
  get facing(): { item?: Id; shelf?: Id } {
    if (this.visited && (this.visiting || performance.now() - this.visited.at < 45_000)) return { item: this.visited.id };
    if (this.isHome || this.order !== 'real' || this.goal.d > 2.1) return {};
    return { shelf: shelfAt(this.spaces, this.goal.x, this.goal.y) };
  }

  /** What belongs to the room itself, for the librarian. */
  get around() {
    const wide = this.room?.unit.width ?? 0;
    return this.room?.fixtures.map(({ kind, at: [x] }) => ({ kind, side: x < 0 ? 'to the left of the bookcase' : x > wide ? 'to the right of the bookcase' : 'in front of the bookcase' }));
  }

  get isHome() {
    return this.goal.d > this.farthest() * 0.9;
  }

  private frameBooks(ids: Id[]) {
    const things = this.order === 'real' ? this.ornaments().filter((o) => o.onShelf && o.of.some((id) => ids.includes(id))) : [];
    const poses = [...ids.flatMap((id) => this.arrangement?.poses.get(id) ?? []), ...things.map(({ at: [x, y], spec }) => ({ x, y: y + spec.size[1] / 2 }))];
    if (!poses.length) return;
    this.leave();
    const [xs, ys] = [poses.map((p) => p.x), poses.map((p) => p.y)];
    const [w, h] = [Math.max(...xs) - Math.min(...xs) + 0.35, Math.max(...ys) - Math.min(...ys) + 0.4];
    this.orbit.yaw = this.orbit.pitch = 0;
    this.goal = this.within({
      x: (Math.max(...xs) + Math.min(...xs)) / 2,
      y: (Math.max(...ys) + Math.min(...ys)) / 2,
      z: 0,
      d: Math.max(0.9, w / (2 * this.halfWide()), h / (2 * this.halfTall())),
      yaw: 0,
      pitch: 0.03,
    });
  }

  /** From here you see the whole shelf, or as much of it as still leaves the books wide enough for a finger. */
  private shelfDistance(space: Space) {
    const whole = (Math.min(space.right - space.left, 0.95) * 1.06) / (2 * this.halfWide());
    return clamp(Math.min(whole, 1 / (SURE * this.scaleAt(1))), 0.72, 2);
  }

  private frameShelf(space: Space, x: number) {
    this.visited = undefined;
    const d = this.shelfDistance(space);
    const half = this.halfWide() * d;
    const [from, to] = [space.left + half - 0.03, space.right - half + 0.03];
    this.goal = this.within({ x: from < to ? clamp(x, from, to) : (space.left + space.right) / 2, y: (space.floor + space.tallest) / 2, z: 0, d, yaw: 0, pitch: 0.03 });
    this.wake();
  }

  private halfTall = () => Math.tan((this.fov * Math.PI) / 360) * this.free();
  private halfWide = () => (Math.tan((this.fov * Math.PI) / 360) * this.width) / this.height;
  /** The share of the height that the panels leave free, or are going to. */
  private free = ({ top, bottom } = this.insets) => clamp(1 - (top + bottom) / this.height, 0.3, 1);

  private farthest() {
    if (!this.shown) return 4;
    if (this.framed) return this.standoff();
    const [w, h] = [this.shown.unit.width * MM, this.shown.unit.height * MM];
    const need = Math.max((w * 1.04) / (2 * this.halfWide()), (h * 1.1) / (2 * this.halfTall()));
    return Math.min(need, (this.room?.bounds.back ?? 4.5) - 0.12);
  }

  /** Whether one can still step back from here. */
  private closer() {
    if (this.hero) return this.hero.isCloser;
    return this.goal.d < (this.visiting ? this.visiting.view.d * 1.5 : this.farthest()) * 0.98;
  }

  private farness(d: number) {
    return smooth(1.5, Math.max(2.2, this.farthest()), d);
  }

  /** Keeps the camera where there is something to see. */
  private within(v: View): View {
    if (!this.shown) return v;
    if (this.visiting) {
      const { view } = this.visiting;
      return { x: view.x, y: view.y, z: view.z, d: clamp(v.d, view.d * 0.45, view.d * 1.5), yaw: clamp(v.yaw, view.yaw - 1.3, view.yaw + 1.3), pitch: clamp(v.pitch, 0.04, 1.4) };
    }
    const [w, h] = [this.shown.unit.width * MM, this.shown.unit.height * MM];
    const d = clamp(v.d, NEAR, this.farthest());
    const far = this.farness(d);
    const span = (size: number, half: number, slack: number) => {
      const reach = half * d;
      return reach * 2 > size ? [size / 2 - slack, size / 2 + slack] : [reach - 0.12, size - reach + 0.12];
    };
    const [x0, x1] = span(w, this.halfWide(), 0.02 + 0.2 * far);
    // Close by you stay under a sloping roof, where the shelves are.
    const x = clamp(v.x, x0, x1);
    const b = this.room?.bounds;
    const roof = b ? Math.min(h, b.ceiling - b.slope * x - 0.2) : h;
    const [y0, y1] = span(mix(roof, h, far), this.halfTall(), 0.02 + 0.1 * far);
    const turn = mix(0.05, 0.62, far);
    return { x, y: clamp(v.y, y0, y1), z: 0, d, yaw: clamp(v.yaw, -turn, turn), pitch: clamp(v.pitch, mix(-0.03, -0.16, far), mix(0.06, 0.34, far)) };
  }

  /** Metres per pixel on the front of the shelves. */
  private scaleAt(d: number) {
    return d / this.pixels(this.fov);
  }

  private placeCamera() {
    const { view, camera, orbit, sway } = this;
    const [yaw, pitch] = [view.yaw + orbit.yaw + sway.yaw, view.pitch + orbit.pitch + sway.pitch];
    camera.aspect = this.width / this.height;
    camera.fov = (2 * Math.atan(this.height / 2 / this.zoomed) * 180) / Math.PI;
    const out = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(view.d);
    const at = out.add(new Vector3(view.x, view.y, view.z));
    const b = this.room?.bounds;
    if (b) {
      at.x = clamp(at.x, b.left + 0.16, b.right - 0.16);
      at.z = Math.min(at.z, b.back - 0.1);
      at.y = clamp(at.y, 0.18, b.ceiling - b.slope * at.x - 0.16);
    }
    camera.position.copy(at);
    camera.lookAt(view.x, view.y, view.z);
    // The middle of what you see is the middle of the free part of the screen.
    const shift = (this.rest.bottom - this.rest.top) / 2;
    camera.setViewOffset(this.width, this.height, this.rest.right / 2, shift, this.width, this.height);
    camera.updateMatrixWorld();
  }

  // ----------------------------------------------------------------------------------- drawing

  private wake() {
    if (this.frame || this.gone || this.asleep) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  /** Off the screen: nothing moves and nothing is drawn, but everything stays as it is. */
  sleep() {
    this.called = this.leaning = undefined;
    this.leave();
    this.asleep = true;
    // A finger that is still down is lifted somewhere else, and we never hear of it.
    if (this.fingers.size) this.hero?.release();
    this.fingers.clear();
    this.many = false;
    this.speed.x = this.speed.y = 0;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** The browser took the drawing board away, for another page or for want of memory. */
  get lost() {
    return this.renderer.getContext().isContextLost();
  }

  /** On the screen again, for whoever listens now. */
  resume(hooks: Hooks) {
    this.hooks = hooks;
    this.asleep = false;
    hooks.close(this.close);
    this.wake();
  }

  private tick = (now: number, draw = true) => {
    this.frame = 0;
    // So slow a movement is as smooth with half the pictures.
    if (draw && this.leaning && now - this.last < 28) return void (this.frame = requestAnimationFrame((next) => this.tick(next)));
    this.clock = now;
    const raw = now - this.last;
    const dt = Math.min(0.05, Math.max(0.001, raw / 1000));
    this.last = now;
    let moving = this.move(dt);
    moving = (this.books?.step(now, dt) ?? false) || moving;
    this.placeCamera();
    moving = this.stepThings(dt) || moving;
    const room = this.free(this.rest);
    for (const hero of [...this.returning, ...(this.hero ? [this.hero] : [])]) moving = hero.step(dt, this.camera, room) || moving;
    for (const hero of this.returning.filter((h) => h.progress <= 0)) {
      this.scene.remove(hero.group);
      hero.dispose();
      this.returning.splice(this.returning.indexOf(hero), 1);
      if (!this.hero) this.books?.takeOut(undefined);
    }
    const mood = this.room?.mood;
    if (mood) {
      const aim = this.passing ?? (this.time === 'evening' ? 1 : 0);
      if (this.dusk !== aim) {
        const step = dt * (this.passing === undefined ? 0.75 : 4);
        this.dusk = this.calm || Math.abs(aim - this.dusk) < step ? aim : this.dusk + Math.sign(aim - this.dusk) * step;
        mood.evening.value = this.dusk * this.dusk * (3 - 2 * this.dusk);
        moving = true;
      }
      const held = this.hero ?? this.returning.at(-1);
      if (held) mood.shade.value.set(held.slot.x, held.slot.y - 0.02, 0.42, 0.5 * held.progress);
      mood.near.value = smooth(2.4, 1.0, this.view.d);
      // Furniture steps aside when we come to the shelves, but not when it is what we came for.
      const aside = this.visiting && !this.visiting.thing.placed.onShelf ? 0 : smooth(2.5, 1.7, this.view.d + this.view.z * 1.6);
      if (Math.abs(aside - mood.aside.value) > 0.001) moving = true;
      mood.aside.value += clamp(aside - mood.aside.value, -dt * 4, dt * 4);
    }
    if (this.close !== !this.isHome) this.hooks.close((this.close = !this.isHome));
    if (!draw) return;
    this.placeBubble();
    if (!this.fingers.size && !this.hero && Math.abs(this.goal.d - this.view.d) < 0.12) this.lookCloser();
    this.placePlates();
    if (moving && this.sharp && !this.framed && this.easy < this.ratio) this.fewer = this.easy;
    if (this.fewer) this.scaleTo(this.fewer); // this empties the canvas, so only just before drawing
    this.fewer = undefined;
    this.paint();
    // Slower than the screen: draw fewer pixels while moving, and all of them once at rest.
    if (moving) {
      // One slow picture is a hiccup; two in a row count, and very slow ones at once.
      const wait = this.leaning ? raw / 2 : raw;
      const took = Math.min(wait, this.before);
      this.before = wait;
      this.slow = mix(this.slow, took, Math.min(0.5, took / 170));
      if (this.framed) {
        // A picture stays sharp: then rather one that stands still.
        if (this.slow > 26 && this.leaning) [this.tires, this.leaning] = [true, undefined];
      } else if (this.slow > 26 && this.ratio > 1) {
        this.easy = this.fewer = Math.max(1, this.ratio * clamp(Math.sqrt(20 / this.slow), 0.55, 0.85));
        this.slow = 18;
      } else if (this.slow > 34 && this.polished) {
        // Still too much for this phone: then a dull floor.
        this.polished.dispose();
        this.polished = undefined;
      }
      this.sharp = false;
      this.goOn(now);
    } else if (!this.sharp) {
      this.sharp = true;
      this.slow = 12;
      this.before = 0;
      this.easy *= 1.08; // perhaps it was only busy with something else
      const full = Math.min(devicePixelRatio || 1, 2.5);
      if (this.ratio !== full) {
        this.scaleTo(full);
        this.paint();
      }
    }
    const plain = this.order === 'real' && !this.found && !this.hero && this.isHome && this.time === this.wish && this.passing === undefined;
    if (!moving && plain && this.complete && this.polished?.ready !== false) this.hooks.rests?.();
  };

  /** The next picture. Something may have asked for it while this one was made: one is enough, or they double each time. */
  private goOn(now: number) {
    cancelAnimationFrame(this.frame);
    this.last = now;
    this.frame = requestAnimationFrame((next) => this.tick(next));
  }

  private paint() {
    this.polished?.draw(this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  private scaleTo(ratio: number) {
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
  }

  private move(dt: number): boolean {
    const { goal, view, speed } = this;
    if (!this.fingers.size && (Math.abs(speed.x) > 0.002 || Math.abs(speed.y) > 0.002)) {
      // it glides on after you let go
      this.goal = this.within({ ...goal, x: goal.x + speed.x * dt, y: goal.y + speed.y * dt });
      const slow = Math.exp(-dt * DRAG);
      speed.x *= slow;
      speed.y *= slow;
    }
    const k = this.calm ? 1 : 1 - Math.exp(-dt * (this.fingers.size ? 26 : 5.2));
    let far = 0;
    for (const key of ['x', 'y', 'z', 'd', 'yaw', 'pitch'] as const) {
      const step = this.goal[key] - view[key];
      view[key] += step * k;
      far = Math.max(far, Math.abs(step));
    }
    for (const key of ['top', 'bottom', 'right'] as const) {
      const step = this.insets[key] - this.rest[key];
      this.rest[key] += step * (1 - Math.exp(-dt * 7));
      if (Math.abs(step) > 0.5) far = 1;
      else this.rest[key] = this.insets[key];
    }
    const zoom = this.pixels(this.fov) - this.zoomed;
    this.zoomed += zoom * k;
    if (Math.abs(zoom) > 0.3) far = 1;
    if (this.leanOver(dt)) far = 1;
    return far > 0.0006;
  }

  /** From the left to the right and back, beginning and ending so softly that nobody sees when. */
  private leanOver(dt: number): boolean {
    const { leaning, sway } = this;
    if (!leaning) {
      if (Math.abs(sway.yaw) + Math.abs(sway.pitch) < 0.0005) return false;
      for (const key of ['yaw', 'pitch'] as const) sway[key] *= Math.exp(-dt * 5);
      return true;
    }
    const t = (leaning.since += dt);
    const much = smooth(0, 6, t) * smooth(leaning.long, leaning.long - 6, t);
    sway.yaw = -SWAY.yaw * much * Math.sin((2 * Math.PI * t) / SWAY.turn);
    sway.pitch = SWAY.pitch * much * Math.sin((2 * Math.PI * t) / SWAY.rise);
    if (t >= leaning.long) this.leaning = undefined;
    return true;
  }

  /** Asks for sharp pictures of the books that are in view, or will be once the camera has arrived. */
  private lookCloser() {
    const { books, closeUps, shown, speed } = this;
    if (!books || !closeUps || !shown?.spine || this.visiting) return;
    const goal = this.within({ ...this.goal, x: this.goal.x + speed.x / DRAG, y: this.goal.y + speed.y / DRAG }); // where it glides to
    const density = Math.min(devicePixelRatio || 1, 2.5) / this.scaleAt(goal.d);
    const [wide, high] = [this.halfWide() * goal.d, this.halfTall() * goal.d];
    const seen: (Wanted & { off: number })[] = [];
    for (const s of books.solids) {
      const p = this.arrangement?.poses.get(s.id);
      if (!p || density < books.fineness(s.id)) continue;
      const [t, h, deep] = s.size;
      const lying = Math.abs(Math.sin(p.roll)) > 0.7;
      const [w2, h2] = s.faceOut ? [deep / 2, h / 2] : lying ? [h / 2, t / 2] : [t / 2, h / 2];
      const off = Math.max((Math.abs(p.x + (s.faceOut ? w2 : 0) - goal.x) - w2) / wide, (Math.abs(p.y - goal.y) - h2) / high);
      const url = off < 1.05 && shown.spine(s);
      if (url) seen.push({ id: s.id, url, size: s.faceOut ? [deep, h] : s.item.flat && !s.item.art ? [h, t] : [t, h], off });
    }
    closeUps.look(seen.sort((a, b) => a.off - b.off).slice(0, 90), density);
  }

  // ------------------------------------------------------------------------------------ labels

  // --------------------------------------------------------------------------------- ornaments

  private stepThings(dt: number): boolean {
    const seen = { camera: this.camera, evening: this.dusk };
    let moving = false;
    for (const thing of this.things) {
      const away = thing.guest && (this.framed || this.found || this.hero || (this.visiting && !this.visiting.thing.placed.onShelf));
      const aim = !away && (this.order === 'real' || !thing.placed.onShelf) ? 1 : 0;
      if (thing.there !== aim) {
        thing.there = this.calm ? aim : clamp(thing.there + Math.sign(aim - thing.there) * dt * 2.6, 0, 1);
        thing.ornament.group.scale.setScalar(Math.max(1e-4, thing.there * (1 + 0.5 * Math.sin(Math.PI * thing.there) * 0.4)));
        moving = true;
      }
      const { back } = thing.kit;
      const behind = this.found && !thing.placed.of.some((id) => this.found!.has(id)) ? 1 : 0;
      if (back.value !== behind) {
        back.value = Math.abs(behind - back.value) < 0.01 ? behind : mix(back.value, behind, Math.min(1, dt * 9));
        moving = true;
      }
      const busy = thing.ornament.step(dt, seen);
      if (thing.playing && !busy && !thing.ornament.holds) {
        thing.playing = false;
        if (this.visiting?.thing === thing) this.leave();
      }
      if (!thing.there && this.speaker === thing) this.quiet();
      moving = busy || moving;
    }
    this.follow();
    return moving;
  }

  /** An ornament may want to be seen from elsewhere while it plays: from close by, then wide for its flight. */
  private follow() {
    const was = this.visiting?.view;
    const now = this.visiting?.thing.ornament.view;
    if (!was || !now || (Object.keys(was) as (keyof Angle)[]).every((key) => was[key] === now[key])) return;
    this.visiting!.view = { ...now };
    // What a finger changed meanwhile stays.
    const { d, yaw, pitch } = this.goal;
    this.goal = this.within({ ...now, d: (d * now.d) / was.d, yaw: yaw + now.yaw - was.yaw, pitch: pitch + now.pitch - was.pitch });
    this.wake();
  }

  /** Goes to an ornament and wakes it, as a finger would; or as soon as it stands there. Without one: back again. */
  visit(id?: Id) {
    if (this.called?.id === id) return;
    const before = this.called;
    this.called = id ? { id, there: false } : undefined;
    if (!id) {
      if (before && this.visiting?.thing.placed.of.includes(before.id)) this.leave();
      return this.wake();
    }
    const thing = this.things.find((t) => t.placed.of.includes(id));
    if (thing) return this.play(thing);
    // It isn't there yet, or nobody knows how to make it: then at least its shelf.
    const item = this.shown?.library.items.get(id);
    const space = this.spaces.find((s) => s.shelf === item?.shelf);
    if (space && item) this.frameShelf(space, item.box ? ((item.box[0] + item.box[2]) / 2) * MM : (space.left + space.right) / 2);
  }

  /** A button beside the ornament we are at. */
  ask(wish: Wish) {
    this.visiting?.thing.ornament.ask?.(wish);
    this.wake();
  }

  /** Whoever was speaking is silent. */
  quiet() {
    if (!this.speaker) return;
    this.speaker = undefined;
    this.hooks.speak(undefined);
  }

  /** The bubble goes over the head of whoever speaks; or beside or under it, where there is no room above. */
  placeBubble() {
    const { bubble, speaker } = this;
    const mouth = bubble && speaker?.ornament.mouth?.();
    if (!bubble || !mouth) return;
    const at = mouth.project(this.camera);
    const [x, y] = [((at.x + 1) / 2) * this.width, ((1 - at.y) / 2) * this.height];
    const [wide, high] = [bubble.offsetWidth, bubble.offsetHeight];
    const high1 = speaker!.ornament.size[1] / this.scaleAt(this.view.d); // of the figure
    const gap = high1 * 0.14 + 12;
    const top = this.rest.top + 4;
    const beside = x < this.width / 2 ? x + 24 + wide < this.width - 8 : x - 24 - wide > 8;
    const side = y - gap - high > top ? 'above' : beside ? (x < this.width / 2 ? 'right' : 'left') : 'below';
    const level = side === 'right' || side === 'left';
    const left = side === 'right' ? x + 24 : side === 'left' ? x - 24 - wide : clamp(x - wide / 2, 8, this.width - wide - 8);
    const down = side === 'above' ? y - gap - high : side === 'below' ? y + high1 * 0.86 + 14 : clamp(y - high / 2, top, this.height - high - this.rest.bottom);
    bubble.dataset.side = side;
    bubble.style.setProperty('--tail', `${level ? clamp(y - down, 14, high - 14) : clamp(x - left, 18, wide - 18)}px`);
    bubble.style.transform = `translate(${left.toFixed(1)}px, ${down.toFixed(1)}px)`;
    bubble.style.visibility = at.z < 1 && x > -40 && x < this.width + 40 && y > -40 && y < this.height + 40 ? 'visible' : 'hidden';
  }

  /** Once more. */
  again() {
    const thing = this.things.find((t) => this.called && t.placed.of.includes(this.called.id));
    if (thing) this.play(thing);
  }

  private play(thing: Thing) {
    this.hooks.touched();
    if (this.called && thing.placed.of.includes(this.called.id)) this.called.there = true;
    else this.hooks.pick(undefined);
    this.hooks.met(thing.placed.of[0]);
    thing.playing = true;
    this.visited = { id: this.called?.there ? this.called.id : (thing.placed.of[0] ?? thing.placed.id), at: performance.now() };
    thing.ornament.play();
    const { view, size } = thing.ornament;
    if (view) {
      if (this.visiting?.thing !== thing) {
        this.leave();
        this.visiting = { thing, view: { ...view }, back: { ...this.goal } };
        this.orbit.yaw = this.orbit.pitch = 0;
        this.goal = { ...view };
      }
    } else if (thing.placed.onShelf) {
      const [x, y] = thing.placed.at;
      this.leave();
      const up = thing.ornament.mouth ? size[1] + 0.09 : size[1] * 0.75; // what they say goes above them
      this.goal = this.within({ x, y: y + up, z: 0, d: Math.min(this.goal.d, clamp(Math.max(size[0], size[1]) * 5, 0.75, 1.3)), yaw: 0, pitch: 0.03 });
    }
    this.speed.x = this.speed.y = 0;
    this.wake();
  }

  /** Back from an ornament to where we were. */
  private leave() {
    const { visiting } = this;
    if (!visiting) return;
    this.visiting = undefined;
    if (visiting.thing.playing) visiting.thing.ornament.stop?.();
    this.goal = this.within(visiting.back);
    this.wake();
  }

  /** The ornament under a finger: what it really covers, and from afar a little round it. */
  private thingAt(x: number, y: number): Thing | undefined {
    const ray = this.rayAt(x, y);
    const [box, hit] = [new Box3(), new Vector3()];
    let best: Thing | undefined;
    let nearest = Infinity;
    const aside = this.room ? this.room.mood.aside.value > 0.5 : false;
    for (const thing of this.things) {
      if (!thing.there) continue;
      const { size, group } = thing.ornament;
      if (!thing.placed.onShelf && aside) continue; // it has stepped out of the way
      box.set(new Vector3(-size[0] / 2, 0, -size[2] / 2), new Vector3(size[0] / 2, size[1], size[2] / 2)).applyMatrix4(group.matrixWorld);
      if (!ray.ray.intersectBox(box.expandByScalar(4 * this.scaleAt(this.view.d)), hit)) continue;
      const far = hit.distanceTo(this.camera.position);
      if (far < nearest) [best, nearest] = [thing, far];
    }
    return best;
  }

  private unfurnish() {
    this.furnishing.abort();
    this.visiting = this.passing = undefined;
    for (const { ornament, kit } of this.things.splice(0)) {
      this.scene.remove(ornament.group);
      kit.dispose();
    }
    this.speaker = undefined;
    this.hooks.speak(undefined);
    this.hooks.say(undefined);
    this.hooks.table(undefined);
  }

  private label(plates: Plate[]) {
    this.plates.splice(0).forEach((p) => p.el.remove());
    for (const plate of plates) {
      const el = document.createElement('span');
      el.className = 'plate';
      el.textContent = plate.text;
      const space = this.spaces.find((s) => s.shelf === plate.shelf);
      this.labels.append(el);
      this.plates.push({ el, plate, wide: space ? space.right - space.left : 0.4 });
    }
  }

  private placePlates() {
    if (!this.plates.length) return;
    const at = new Vector3();
    for (const { el, plate, wide } of this.plates) {
      at.set(plate.x + wide / 2, plate.y - 0.012, 0.004).project(this.camera);
      const x = ((at.x + 1) / 2) * this.width;
      const y = ((1 - at.y) / 2) * this.height;
      const room = (wide / this.scaleAt(this.view.d)) | 0;
      const full = plate.text.length * 6.3 + 16 <= room;
      const text = full ? plate.text : plate.text.split(' – ')[0];
      if (el.textContent !== text) el.textContent = text;
      const show = at.z < 1 && !this.hero && room > text.length * 6.3 + 12 && x > -60 && x < this.width + 60 && y > 0 && y < this.height;
      el.hidden = !show;
      if (show) {
        el.style.maxWidth = `${room - 6}px`;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      }
    }
  }

  // ----------------------------------------------------------------------------------- fingers

  private listen() {
    const { canvas } = this;
    const signal = this.off.signal;
    const on = <K extends keyof HTMLElementEventMap>(name: K, act: (e: HTMLElementEventMap[K]) => void, passive = true) => canvas.addEventListener(name, act, { signal, passive });
    on('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      const [x, y] = this.local(e);
      this.fingers.set(e.pointerId, { x, y, x0: x, y0: y, t0: e.timeStamp, onBook: this.fingers.size === 0 && this.hitsHero(x, y) });
      if (this.fingers.size > 1) this.many = true;
      canvas.toggleAttribute('data-closer', this.closer()); // whose the next pinch is (lib/pinch.ts)
      this.speed.x = this.speed.y = 0;
      this.hero?.hold();
      this.wake();
    });
    on('pointermove', (e) => this.drag(e));
    const up = (e: PointerEvent) => {
      const finger = this.fingers.get(e.pointerId);
      if (!finger) return;
      this.fingers.delete(e.pointerId);
      this.hero?.release();
      if (e.timeStamp - (this.lastMove ?? 0) > 70) this.speed.x = this.speed.y = 0; // held still before letting go
      const tapped = !this.many && Math.hypot(finger.x - finger.x0, finger.y - finger.y0) < 9 && e.timeStamp - finger.t0 < 450;
      if (!this.fingers.size) this.many = false;
      if (e.type === 'pointerup' && tapped) this.tap(finger.x, finger.y, e.timeStamp);
      this.wake();
    };
    on('pointerup', up);
    on('pointercancel', up);
    on(
      'wheel',
      (e) => {
        e.preventDefault();
        this.hooks.touched();
        const [x, y] = this.local(e);
        if (e.shiftKey) this.pan(-e.deltaY, 0);
        else this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014)), x, y);
        this.wake();
      },
      false,
    );
    on('keydown', (e) => {
      const step = this.view.d * 0.28;
      const moves: Record<string, () => void> = {
        ArrowLeft: () => (this.goal = this.within({ ...this.goal, x: this.goal.x - step })),
        ArrowRight: () => (this.goal = this.within({ ...this.goal, x: this.goal.x + step })),
        ArrowUp: () => (this.goal = this.within({ ...this.goal, y: this.goal.y + step })),
        ArrowDown: () => (this.goal = this.within({ ...this.goal, y: this.goal.y - step })),
        '+': () => this.zoom(1.35, this.width / 2, this.height / 2),
        '=': () => this.zoom(1.35, this.width / 2, this.height / 2),
        '-': () => this.zoom(1 / 1.35, this.width / 2, this.height / 2),
        '0': () => this.home(),
        Escape: () => this.hooks.pick(undefined),
        Enter: () => (this.hero ? this.hooks.open() : this.tap(this.width / 2, this.height / 2, 0)),
      };
      const move = moves[e.key];
      if (!move) return;
      e.preventDefault();
      move();
      this.wake();
    }, false);
    on('contextmenu', (e) => e.preventDefault(), false);
    on('webglcontextlost' as 'click', (e) => e.preventDefault(), false);
    on('webglcontextrestored' as 'click', () => {
      this.closeUps?.again(); // the rest is drawn from what is still in memory
      this.wake();
    });
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(canvas);
    signal.addEventListener('abort', () => observer.disconnect());
    this.resize();
  }

  private local(e: MouseEvent): [number, number] {
    const box = this.canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  }

  private drag(e: PointerEvent) {
    const finger = this.fingers.get(e.pointerId);
    if (!finger) return;
    const before = [...this.fingers.values()].map((f) => ({ ...f }));
    const [x, y] = this.local(e);
    const [dx, dy] = [x - finger.x, y - finger.y];
    finger.x = x;
    finger.y = y;
    if (Math.hypot(x - finger.x0, y - finger.y0) > 9) this.hooks.touched();
    if (this.fingers.size === 1) {
      if (this.hero && finger.onBook) this.hero.push(dx, dy);
      else if (e.buttons === 2 || e.ctrlKey) this.turn(dx, dy);
      else {
        this.pan(dx, dy);
        const m = this.scaleAt(this.goal.d);
        const span = Math.max(8, e.timeStamp - (this.lastMove ?? 0));
        this.speed.x = mix(this.speed.x, (-dx * m * 1000) / span, 0.35);
        this.speed.y = mix(this.speed.y, (dy * m * 1000) / span, 0.35);
      }
      this.lastMove = e.timeStamp;
    } else if (this.fingers.size === 2) {
      const [a, b] = before;
      const [c, d] = [...this.fingers.values()];
      const was = Math.hypot(a.x - b.x, a.y - b.y);
      const is = Math.hypot(c.x - d.x, c.y - d.y);
      if (was > 10 && is > 10) this.zoom(is / was, (c.x + d.x) / 2, (c.y + d.y) / 2);
      this.turn((c.x + d.x - a.x - b.x) / 2, (c.y + d.y - a.y - b.y) / 2);
    }
    this.wake();
  }
  private lastMove?: number;

  private pan(dx: number, dy: number) {
    if (this.visiting) {
      this.goal = this.within({ ...this.goal, yaw: this.goal.yaw - dx * 0.006, pitch: this.goal.pitch + dy * 0.005 });
      return;
    }
    const m = this.scaleAt(this.goal.d);
    const far = this.farness(this.goal.d);
    this.goal = this.within({ ...this.goal, x: this.goal.x - dx * m, y: this.goal.y + dy * m, yaw: this.goal.yaw - dx * 0.0034 * far, pitch: this.goal.pitch + dy * 0.0016 * far });
  }

  private turn(dx: number, dy: number) {
    this.orbit.yaw = clamp(this.orbit.yaw - dx * 0.005, -1.05, 1.05);
    this.orbit.pitch = clamp(this.orbit.pitch + dy * 0.004, -0.35, 0.7);
  }

  private zoom(factor: number, x: number, y: number) {
    if (this.hero) return this.hero.closer(factor);
    const [m0, d] = [this.scaleAt(this.goal.d), clamp(this.goal.d / factor, NEAR, this.farthest())];
    const m1 = this.scaleAt(d);
    const middle = this.height / 2 - (this.rest.bottom - this.rest.top) / 2;
    if (factor < 1) {
      this.orbit.yaw *= factor;
      this.orbit.pitch *= factor;
    }
    this.goal = this.within({ ...this.goal, d, x: this.goal.x + (x - this.width / 2) * (m0 - m1), y: this.goal.y - (y - middle) * (m0 - m1) });
  }

  private rayAt(x: number, y: number): Raycaster {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), this.camera);
    return ray;
  }

  /** The point on the front of the shelves under a finger. */
  private pointAt(x: number, y: number): [number, number] | undefined {
    const ray = this.rayAt(x, y);
    const { origin, direction } = ray.ray;
    if (direction.z > -0.01) return undefined;
    const t = (-0.022 - origin.z) / direction.z;
    return [origin.x + direction.x * t, origin.y + direction.y * t];
  }

  private hitsHero(x: number, y: number): boolean {
    if (!this.hero || this.hero.progress < 0.6) return false;
    const ray = this.rayAt(x, y);
    return ray.intersectObject(this.hero.group, true).length > 0;
  }

  private tap(x: number, y: number, when: number) {
    this.hooks.touched();
    if (this.hitsHero(x, y)) return this.hooks.open();
    if (this.visiting?.thing.ornament.tap?.(this.rayAt(x, y).ray)) return this.wake();
    this.hooks.met(undefined);
    if (!this.visiting) this.quiet();
    const thing = this.thingAt(x, y);
    if (thing) return this.play(thing);
    // Beside the ornament we came for: back from it, and straight on to the book under the finger.
    const from = this.visiting;
    if (from) this.leave();
    const at = this.pointAt(x, y);
    const twice = when - this.lastTap.t < 320 && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 30;
    this.lastTap = { t: when, x, y };
    if (twice && this.cameCloser) return; // a double tap only comes closer: it doesn't also take out what is there now
    this.cameCloser = false;
    if (!at) return from ? undefined : this.hooks.pick(undefined);
    // A finger on the wood between two shelves means the nearest one.
    const off = (s: Space) => Math.hypot(Math.max(s.left - at[0], 0, at[0] - s.right), Math.max(s.floor - at[1], 0, at[1] - s.tallest));
    const nearest = this.spaces.reduce<Space | undefined>((best, s) => (best && off(best) <= off(s) ? best : s), undefined);
    const space = nearest && off(nearest) < 0.07 ? nearest : undefined;
    const far = this.view.d > (space ? this.shelfDistance(space) * 1.15 : 1.5); // from here the books are too thin to hit
    if (from && (far || !space)) return this.called ? this.hooks.pick(undefined) : undefined;
    if (far && !this.hero) {
      this.cameCloser = !!space;
      return space ? this.frameShelf(space, at[0]) : this.hooks.pick(undefined);
    }
    // What you see there, also when it is the top of a pile; otherwise the nearest spine.
    const solid = (space && this.books?.under(this.rayAt(x, y).ray, space)) ?? this.books?.at(at[0], at[1], 9 * this.scaleAt(this.view.d));
    if (solid) return this.hooks.pick(solid);
    if (this.hero) return this.hooks.pick(undefined);
    if (twice) this.home();
    this.hooks.pick(undefined);
  }

  // -------------------------------------------------------------------------------------- rest

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h || (w === this.width && h === this.height)) return;
    if (this.framed && Math.abs(this.framed.width - w) + Math.abs(this.framed.height - h) > 2) return; // the phone was turned: its new frame comes in a moment
    const wasHome = this.isHome;
    // What is seen stays where it is on the screen, and goes from there to where it belongs.
    if (this.shown && !this.calm) this.rest.bottom += h - this.height;
    [this.width, this.height] = [w, h];
    this.aim();
    if (!this.shown || this.calm) this.zoomed = this.pixels(this.fov);
    this.scaleTo(Math.min(devicePixelRatio || 1, 2.5));
    if (wasHome) this.home();
    else this.goal = this.within(this.goal);
    this.sharp = false;
    if (this.room) {
      this.placeCamera();
      this.paint(); // the new canvas is empty until something is drawn
    }
    this.wake();
  }

  private clear() {
    for (const hero of [...this.returning.splice(0), ...(this.hero ? [this.hero] : [])]) {
      this.scene.remove(hero.group);
      hero.dispose();
    }
    this.hero = undefined;
    if (this.books) this.scene.remove(this.books.mesh);
    this.books?.dispose();
    this.closeUps?.dispose();
    this.closeUps = undefined;
    this.unfurnish();
    this.polished?.dispose();
    this.polished = undefined;
    if (this.room) this.scene.remove(this.room.group);
    this.room?.dispose();
    this.books = undefined;
    this.room = undefined;
    this.label([]);
  }

  dispose() {
    this.gone = true;
    this.loading.abort();
    this.off.abort();
    cancelAnimationFrame(this.frame);
    this.clear();
    this.sounds.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // otherwise it stays until the browser tidies up, and a phone has only a few
  }
}
