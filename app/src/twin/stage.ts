/**
 * The 3D view: a camera you move with your fingers, a room, its books, and one of them in hand.
 *
 * It draws only while something moves, so a phone in your hand stays cool.
 */
import { Box3, type BufferGeometry, CustomToneMapping, Mesh, type Object3D, PerspectiveCamera, Raycaster, Scene, type ShaderMaterial, Sprite, SRGBColorSpace, type Texture, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';
import type { Id, Unit } from '../data/types';
import { asItIs, blocksOf, footOf, printed, solidsOf, sorted, shelfAt, spacesOf, withoutSolids, type Arrangement, type Footprint, type Order, type Plate, type Solid, type Space } from './arrange';
import { Books, type Atlas } from './books';
import { CloseUps, type Wanted } from './close';
import { canMake, maker, ornamentsOf, type Fixture, type Placed } from './decor';
import type { Table, Wish } from './decor/chess/levels';
import { Kit, type Angle, type Ornament, type Speech } from './decor/kit';
import { Sounds } from './decor/sound';
import { dwellersOf, type Spot } from './dwellers';
import { Hero, type HeroBook } from './hero';
import { hourNow, MOODS, type MoodName } from './hours';
import { shot, type Time } from './light';
import { occupying, type Occupied } from './occupied';
import { picture } from './picture';
import { plainRoom } from './plain';
import { Polished } from './polished';
import { Pace } from './pace';
import { Pool } from './pool';
import { Body, leaned, type Whole } from './body';
import { along, between, clamp, framedView, heightOf, middle, mix, onCase, reach, seenFrom, sightAt, smooth, SPINES, type Pose, type Sight, type Three } from './place';
import { mind } from './plainer';
import { broke, missed, note } from '../lib/diary';
import { patient } from '../lib/patient';
import { placeFrom } from './plan';
import { footOf as bottomOf, loadRoom, NoSuchRoom, placeOf, type RoomModel, type ThingAt } from './room';
import { Settle } from './settle';
import { Air, Shadows } from './sun';
import { Things } from './things';
import { Unseen } from './unseen';
import { warm } from './warm';
import type { Library } from '../data/library';
import { nowIs, STILL, type Frame, type Seen } from '../lib/view';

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
  /** A lamp was tapped. */
  light: () => void;
  /** One of the two views of the whole bookcase is there, or we have gone away from it. */
  at: (where: Whole | 'away') => void;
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
const SURE = 620; // pixels per metre: enough to hit the book you mean
const TAP = 10; // pixels: a finger that moves less doesn't drag
const LONG = 700; // ms
const PULLED = 80; // pixels down, and the book in your hand goes back
const EDGE = 24; // pixels: a palm that rests here is no second finger
const SWAY = { side: 0.25, up: 0.04, turn: 17, rise: 11 }; // how far somebody leans over to look, and in how many seconds
const FADES = 220; // ms, where nothing may move
const PASSES = 3.4; // seconds in which one time of day becomes another
const SETTLES = 14; // seconds that the dust goes on after somebody moved, slower and slower
const SOON = 0.05; // hours that the light may lag behind the clock
const FURNISHED = 2500; // milliseconds that a room waits for its things before it is seen
const PATIENT = 3; // seconds that the sharp picture waits for sharper spines
const MOST = 90; // spines to have sharp at a time
const OPEN = 1.25; // how far the eye is open
const DUSK = [0.75, 0.95]; // and while something that was found is lit: by day, and when it is dark already
const SWELLS = 1.7; // seconds in which that light swells and is calm again
const SHELVES = 240; // milliseconds from one reckoning of the shade between the books to the next
const SLICE = 3; // milliseconds of that reckoning in one picture, while something moves
const LOOKS = 100; // milliseconds from one look at which spines should be sharp to the next, while something moves
const port = new Vector4();
const dots = () => Math.min(devicePixelRatio || 1, 2.5); // for each pixel of the page

/** A room and what stands in it, `things` once all of that is there. */
interface Made {
  room: RoomModel;
  furniture: Things;
  things: Promise<void>;
}
const away = ({ room, furniture }: Made) => (furniture.dispose(), room.dispose());

/** What lives in a room and on the shelves of its bookcase. */
function ornamentsIn(room: RoomModel, library: Library, unit: Unit): Placed[] {
  const fixtures = room.things.filter((t) => canMake(t.kind)).map((t): Fixture => {
    const place = placeOf(t, room.things);
    const [x, , z] = place.elements;
    const at = new Vector3().setFromMatrixPosition(place);
    return { kind: t.kind, at: [at.x, at.y, at.z], turn: Math.atan2(-z, x), size: t.size ?? [0.3, 0.3, 0.3], front: t.front, on: bottomOf(t, room.things) };
  });
  return withoutSolids(ornamentsOf(library, unit, fixtures, room.plan.without), solidsOf(library, unit));
}

/** Everything about a book that you see when you hold it. */
const looks = ({ solid: { size, colour, faceOut }, ...words }: HeroBook) => JSON.stringify([size, colour, faceOut, words]);

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(60, 1, 0.03, 40);
  private readonly settle: Settle;
  private readonly mend: (part: Object3D) => void;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private room?: RoomModel;
  private books?: Books;
  private closeUps?: CloseUps;
  private polished?: Polished;
  private hero?: Hero;
  private returning: Hero[] = [];
  private things: Thing[] = [];
  private furniture?: Things;
  private readonly sounds = new Sounds();
  /** The ornament we went to look at, from its own best side. */
  private visiting?: { thing: Thing; view: Angle };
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
  private pool?: Pool;
  private swells?: number; // the light on what was found has yet to swell once: how far that is
  private awaited = false; // what was found isn't in its place yet: we go there when it is
  /** Who looks: where they are, and where they are going. */
  readonly body = new Body();
  /** The time of day somebody chose; otherwise it is as late as the clock says. */
  chosen?: MoodName;
  private hour = 12; // of the light that is on the screen
  private passes?: { from: number; long: number; t: number };
  private passing?: number; // the hour an ornament asks for
  private shadows?: Shadows;
  private air?: Air;
  private drift = 0; // seconds that the dust still moves
  private stirs = false; // something that casts a shadow moves
  private restocked = true; // what stands on the shelves is not what it was
  private stirred = true; // and has done so since the shadows were drawn
  /** Shown as a picture on another screen, laid out like this. */
  private framed?: Frame;
  /** How somebody left it before it became a picture. */
  left?: { order: Order; goal: Pose; stands?: Whole };
  /** Leans over to look, by itself: for how many seconds, and how many of those are over. */
  private leaning?: { long: number; since: number };
  private tires = false; // this phone can't keep up with that
  private sway = { side: 0, up: 0 };
  private width = 1;
  private height = 1;
  /** What the panels cover, in pixels. */
  private insets = { top: 0, bottom: 0, right: 0 };
  private rest = { top: 0, bottom: 0, right: 0 };
  private frame = 0;
  private last = 0;
  private rested = 0; // seconds that nothing has moved
  private painted = false; // the last picture was one of the whole scene
  private slow = 0; // how long pictures take while it leans over as a picture on another screen, more or less
  private before = 0; // how long the last one took
  /** What this phone can keep up with. */
  private readonly keeps = new Pace((part) => (part === 'air' ? Boolean(this.air?.group.visible) : Boolean(this.polished?.seen)));
  private pace = { pictures: 0, ms: 0, longest: 0 }; // while something moved, since somebody asked
  private at: Whole | 'away' = 'first';
  private moves = false;
  private fades = false; // the shine of the floor or the sunbeam comes or goes
  private fresh = true; // something else may be seen, though nothing moves
  private open = false; // the room is on the screen; until it is, nothing is drawn
  private unveils = false; // but its first picture, in which all is as it will stay
  private gone = false;
  private complete = false; // every ornament is in its place
  private asleep = false; // off the screen, but kept for when somebody comes back
  private loading = new AbortController();
  private furnishing = new AbortController();
  private latest?: Shown; // what was asked for last; its pictures can still be on their way
  private readonly fingers = new Map<number, { x: number; y: number; x0: number; y0: number; t0: number; onBook: boolean; drags: boolean; pulls?: boolean }>();
  private readonly palms = new Map<number, [x: number, y: number]>(); // what rests at the edge of the screen
  private many = false; // more than one finger took part, so it isn't a tap
  private lastTap = { t: 0, x: 0, y: 0 };
  private cameCloser = false; // by that tap
  private readonly plates: { el: HTMLElement; plate: Plate; wide: number }[] = [];
  private readonly off = new AbortController();

  constructor(private readonly canvas: HTMLCanvasElement, private readonly labels: HTMLElement, private hooks: Hooks) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = CustomToneMapping; // see light.ts
    this.renderer.toneMappingExposure = OPEN;
    this.scene.matrixWorldAutoUpdate = this.scene.matrixAutoUpdate = false; // see prepare
    this.settle = new Settle(this.renderer, this.camera, shot);
    this.mend = mind(this.renderer, this.scene, () => this.wake());
    this.body.calm = this.calm;
    this.body.cut = () => this.dissolve();
    this.listen();
    // The sun moves on, also when nobody touches anything.
    const minutes = setInterval(() => this.wake(), 60_000);
    this.off.signal.addEventListener('abort', () => clearInterval(minutes));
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

  /** A bookcase that is wanted in a moment: its room comes while the pictures of its spines are still on their way. */
  expect({ library, unit, scene }: Pick<Shown, 'library' | 'unit' | 'scene'>) {
    this.giveUp();
    const loading = new AbortController();
    this.coming = { unit, loading, made: this.make({ library, unit, scene }, loading.signal) };
    this.coming.made.catch(() => {}); // whoever shows it hears of that
  }
  private coming?: { unit: Unit; loading: AbortController; made: Promise<Made> };

  private giveUp() {
    this.coming?.loading.abort();
    void this.coming?.made.then(away, () => {});
    this.coming = undefined;
  }

  /** The room of a bookcase with what stands in it, out of sight. */
  private async make({ library, unit, scene }: Pick<Shown, 'library' | 'unit' | 'scene'>, signal: AbortSignal): Promise<Made> {
    const plain = () => plainRoom(unit, this.aimed, signal);
    const room = await (scene ? loadRoom(scene, unit, this.aimed, signal).catch((e: unknown) => (e instanceof NoSuchRoom ? plain() : Promise.reject(e))) : plain());
    const furniture = new Things(room, signal, () => this.stocked());
    for (const { spec } of ornamentsIn(room, library, unit)) maker(spec.kind).catch(() => {}); // it is asked for again when it is made
    const early = !this.room; // two rooms at once are much for a phone
    const things = furniture.furnish(canMake).then(() => (early ? this.ready(furniture.group, signal) : undefined));
    if (early) await this.ready(room.group, signal);
    return { room, furniture, things };
  }

  /** Brings what it takes to draw this to the graphics chip, while nobody waits for a picture. */
  private async ready(part: Object3D, signal: AbortSignal) {
    await this.renderer.compileAsync(part, this.camera, this.scene);
    await warm(this.renderer, part, { signal, pause: this.open ? undefined : 0 }); // under what lies over the room nothing has to move
    this.mend(part);
  }

  /** All of it in one picture, before what lies over the room goes away. */
  private unveil() {
    this.shelved = -Infinity;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.unveils = this.fresh = true;
    if (!this.asleep) this.tick(performance.now());
    this.unveils = false;
    this.open = this.fresh = true;
    this.wake();
  }

  /** Something stands in the room that wasn't there. */
  private stocked() {
    this.stirred = this.restocked = true;
    this.outOfSight = undefined;
    this.wake();
  }

  /** Shows a bookcase in its room. Resolves when it is there; false when the pictures of its spines didn't arrive. */
  async show(shown: Shown): Promise<boolean> {
    this.loading.abort();
    this.furnishing.abort();
    this.latest = shown;
    const { unit, library } = shown;
    if (this.coming?.unit !== unit) this.expect(shown);
    const { loading, made } = this.coming!;
    this.coming = undefined;
    this.loading = loading;
    const { signal } = loading;
    const [{ room, furniture, things }, sheet] = await Promise.all([made, shown.sheet ? picture(shown.sheet, { colour: true, signal }).catch(missed('the pictures of the spines')) : undefined]);
    if (signal.aborted || this.gone) {
      void made.then(away);
      return false;
    }
    this.clear();
    this.shown = shown;
    this.room = room;
    this.layOut(room, unit);
    this.scene.add(room.group);
    this.spaces = spacesOf(unit);
    this.books = new Books(solidsOf(library, unit), room, sheet && shown.atlas, sheet, (s) => printed(library, s.item));
    this.scene.add(this.books.mesh);
    this.pool = new Pool(room.mood, room.unit);
    this.scene.add(this.pool.mesh);
    void this.renderer.compileAsync(this.pool.mesh, this.camera, this.scene);
    this.closeUps = new CloseUps(this.renderer, this.books, () => this.wake());
    if (room.window) {
      this.shadows = new Shadows(this.renderer, this.scene, room.mood);
      this.air = new Air(room.mood, room.bounds);
      this.air.tires = this.keeps.out.has('air');
      this.scene.add(this.air.group);
    }
    this.passes = undefined;
    this.hour = this.aimed;
    room.light.set(this.hour);
    this.furniture = furniture;
    this.scene.add(furniture.group);
    this.drift = SETTLES;
    this.arrange(this.order, false);
    this.left = undefined;
    this.body.stands = 'first';
    this.home('first', true);
    const begun = this.ready(this.scene, signal);
    const all = things.then(() => (this.stocked(), this.ready(furniture.group, signal)));
    const ornaments = this.furnish();
    void ornaments.then(() => this.guests).then(() => this.polish(room));
    await Promise.race([Promise.all([begun, all, ornaments]), new Promise((go) => setTimeout(go, FURNISHED))]);
    if (signal.aborted || this.gone) return false;
    if (this.body.stands && !this.visiting) this.home(this.body.stands, true); // the panels may be there only now
    this.unveil();
    return Boolean(sheet) || !shown.sheet;
  }

  /** Somebody moved something in the room, took it away or brought it in: only the description of the room changes. */
  async rearrange(things: ThingAt[]) {
    const { room, furniture } = this;
    if (!room || !furniture) return;
    room.things = things;
    await furniture.furnish(canMake);
    if (this.room !== room) return;
    this.outOfSight = undefined;
    this.layOut(room, this.shown!.unit);
    if (JSON.stringify(this.ornaments()) !== this.furnished) {
      this.unfurnish();
      await this.furnish();
    }
    this.stirred = true;
    this.wake();
  }

  /** A tiled floor gets its shine once everything it mirrors is there. */
  private polish(room: RoomModel) {
    const floor = room.group.getObjectByName('floor') as Mesh<BufferGeometry, ShaderMaterial> | undefined;
    if (floor && this.room === room) {
      this.polished = new Polished(this.renderer, this.scene, floor, this.camera, () => this.wake());
      this.spare();
    }
  }

  /** Makes the ornaments and puts them in their places, all at once; the librarians come after them. */
  private async furnish() {
    this.furnishing = new AbortController();
    const { signal } = this.furnishing;
    const { room, shown } = this;
    if (!room || !shown) return;
    const { unit } = shown;
    const all = this.ornaments();
    this.furnished = JSON.stringify(all);
    this.complete = false;
    const made: Thing[] = [];
    const make = async (placed: Placed, standsAlready = false) => {
      const books = {
        hop: (x: number, y: number, strength = 0.02) => (this.books?.hop(x, y, strength), this.wake()),
        sway: (x: number, y: number, strength: number, beat: number) =>
          this.books?.sway(this.spaces.find((s) => x > s.left - 0.02 && x < s.right + 0.02 && y > s.floor - 0.03 && y < s.tallest), strength, beat),
        light: (hour?: number) => {
          const go = () => {
            this.passing = hour;
            this.wake();
          };
          if (hour === undefined) go();
          else void room.light.ready(hour).then(go);
        },
      };
      const kit = new Kit({ mood: placed.with ? { ...room.mood, aside: room.aside(placed.with) } : room.mood, unit: room.unit, towards: room.light.towards, alone: false, front: placed.front }, this.sounds, this.calm, (text) => this.hooks.say(text), books);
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
        const makes = await patient(() => maker(placed.spec.kind), signal, [700, 2500]);
        if (signal.aborted || this.gone) return kit.dispose();
        const [x, y, z] = placed.at;
        const [wide, high] = placed.spec.size;
        const foot = placed.onShelf && !standsAlready ? this.standing(x - wide / 2, x + wide / 2, y) : y;
        // Its top is where it was seen. A foot that something small hid from the camera is lower than was measured.
        const over = placed.onShelf ? this.roofOver(x, y) - y - high : undefined;
        const ornament = await makes({ ...placed.spec, size: [wide, high + y - foot], over }, kit);
        if (signal.aborted || this.gone) return kit.dispose();
        ornament.group.position.set(x, foot, placed.onShelf ? -ornament.size[2] / 2 - 0.014 : z);
        ornament.group.rotation.y = placed.turn;
        const there = standsAlready ? 0 : this.order === 'real' || !placed.onShelf ? 1 : 0;
        ornament.group.scale.setScalar(Math.max(there, 1e-4));
        thing = { placed, ornament, kit, playing: false, there, guest: standsAlready };
        kit.back.value = this.behind(placed);
        ornament.step(0, this.eyed()); // each part in its place before it is drawn: the first picture is what the room is blended from
        await this.ready(ornament.group, signal);
        if (signal.aborted || this.gone) return kit.dispose();
        made.push(thing);
      } catch (error) {
        kit.dispose();
        if (signal.aborted) return;
        console.warn(placed.spec.kind, error); // the shelf is fine without it
        broke(error, `an ornament, ${placed.spec.kind}`);
      }
    };
    const put = () => {
      const now = made.splice(0);
      this.things.push(...now);
      now.forEach(({ ornament }) => this.scene.add(ornament.group));
      this.stirred = this.restocked = true;
      if (this.order === 'real' && now.some(({ placed, guest }) => placed.onShelf && !guest)) this.place(false); // the books stand back a little behind them
      this.wake();
      const called = now.find(({ placed }) => this.called && !this.called.there && placed.of.includes(this.called.id));
      if (called) this.play(called);
      else if (this.awaited && this.found) this.frameFound([...this.found]);
    };
    for (const placed of all) await make(placed);
    for (let n = 0; n < 60 && this.open && this.moves && !signal.aborted; n++) await new Promise((go) => setTimeout(go, 50));
    if (signal.aborted || this.gone) return made.forEach(({ kit }) => kit.dispose());
    this.change(put);
    this.complete = true;
    this.other = () => void this.fetchOther(signal);
    if (!this.framed) this.other();
    // The books are in their places now, so it is known where there is room for the librarians.
    const poses = asItIs(this.books?.solids ?? [], unit, this.footprints()).poses;
    // Nobody hides behind a curtain, whether you come in or stand before the shelves.
    const place = this.body.place;
    const eyes = place ? [place.first?.eye ?? [place.width / 2, 1.5, 3], [place.width / 2, 1.4, 3]] as const : [];
    const inSight = ({ x, foot, high }: Spot) => eyes.every((eye) => !between(place!, [...eye], [x, foot + high * 0.6, 0.02], 0.02).size);
    const guests = dwellersOf(shown.library, unit, this.spaces, (shelf) => blocksOf(this.books?.solids ?? [], poses, shelf), this.footprints(), inSight);
    this.guests = (async () => {
      for (const placed of guests) await make(placed, true);
      if (signal.aborted || this.gone) return made.forEach(({ kit }) => kit.dispose());
      put(); // they grow from nothing
    })();
  }
  private guests?: Promise<void>;

  /** The light of the other hours, once the room is at rest: then the first change is right at once. */
  private async fetchOther(signal: AbortSignal) {
    do await new Promise((done) => setTimeout(done, 600));
    while (this.frame && !this.idle && !signal.aborted);
    if (signal.aborted || this.gone) return;
    await this.room?.light.rest();
  }

  /** Tells whoever walks about here what stands where. */
  private layOut(room: RoomModel, unit: Unit) {
    const place = placeFrom({ ...room.plan, things: room.things }, (kind) => room.boxes[kind], unit);
    this.body.place = place;
    this.stands = [...new Set(place.blocks.map((b) => b.group))];
  }

  private stands: string[] = []; // what can step aside
  private furnished = '';
  private other = () => {}; // fetches that light; a picture on another screen does without
  private ornaments(): Placed[] {
    const { room, shown } = this;
    if (!room || !shown) return [];
    return ornamentsIn(room, shown.library, shown.unit);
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
    this.change(() => this.restock(shown, sheet));
    return Boolean(sheet) || !shown.sheet;
  }

  private restock(shown: Shown, sheet: Texture | undefined) {
    if (this.books) {
      this.scene.remove(this.books.mesh);
      this.books.dispose();
      this.closeUps?.dispose();
    }
    this.shown = shown;
    const { unit, library } = shown;
    this.books = new Books(solidsOf(library, unit), this.room!, sheet && shown.atlas, sheet, (s) => printed(library, s.item));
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
  }

  /** Sorts the books, or puts them back as they really stand. */
  arrange(order: Order, fly = true) {
    if (order !== 'real' && this.order === 'real') this.stood = this.body.last;
    this.order = order;
    if (!this.books) return;
    this.release(true);
    if (order !== 'real') this.leave();
    this.place(fly);
    if (fly) this.home(order === 'real' ? this.stood : 'square');
  }
  private stood?: Whole; // the whole view you had before the books were sorted

  private place(fly: boolean) {
    const { books, shown, order } = this;
    if (!books || !shown) return;
    const { library, unit } = shown;
    this.stirred = this.restocked = true;
    this.arrangement = order === 'real' ? asItIs(books.solids, unit, this.footprints()) : sorted(library, books.solids, unit, order);
    books.arrange(this.arrangement.poses, performance.now(), fly && !this.calm);
    for (const hero of [...this.returning, ...(this.hero ? [this.hero] : [])]) hero.belongs(this.arrangement.poses.get(hero.book.solid.id) ?? hero.slot);
    this.label(this.arrangement.plates);
    this.layPools();
    this.wake();
  }

  /** Lights up the books that were found and brings them into view. */
  seek(found: Set<Id> | undefined, look = true) {
    if (!found?.size) found = undefined; // nothing here: then the room is as it always is
    this.found = found;
    this.awaited = false;
    this.swells = found && !this.calm ? 0 : undefined;
    this.books?.seek(found);
    this.layPools();
    if (found && look) this.frameFound([...found]);
    this.wake();
  }

  private isFound = ({ of }: Placed) => of.some((id) => this.found?.has(id));
  /** Whether an ornament steps back (1), or is what was found (-1). */
  private behind = (placed: Placed) => (this.found ? (this.isFound(placed) ? -1 : 1) : 0);

  /** Light on the shelves round what was found there. */
  private layPools() {
    const { pool, found, books, arrangement } = this;
    if (!pool || !found || !books || !arrangement) return;
    const lying = books.solids.flatMap((s) => {
      const p = found.has(s.id) && arrangement.poses.get(s.id);
      if (!p) return [];
      const [t, h, deep] = s.size;
      const [c, n] = [Math.abs(Math.cos(p.roll)), Math.abs(Math.sin(p.roll))];
      return s.faceOut ? [{ x: p.x + deep / 2, y: p.y, wide: deep, high: h }] : [{ x: p.x, y: p.y, wide: c * t + n * h, high: c * h + n * t }];
    });
    const things = this.order === 'real' ? this.ornaments().filter((o) => o.onShelf && this.isFound(o)) : [];
    pool.lay([...lying, ...things.map(({ at: [x, y], spec: { size: [wide, high] } }) => ({ x, y: y + high / 2, wide, high }))]);
  }

  /** The room goes darker for the light on what was found; once we are there that swells a little, once. */
  private stepDusk(dt: number): boolean {
    const mood = this.room?.mood;
    if (!mood) return false;
    const { dusk, swell } = mood;
    const aim = this.found ? 1 : 0;
    const fades = dusk.value !== aim;
    if (fades) dusk.value = Math.abs(aim - dusk.value) < 0.005 ? aim : mix(dusk.value, aim, 1 - Math.exp(-dt * 6));
    this.renderer.toneMappingExposure = mix(OPEN, mix(DUSK[0], DUSK[1], mood.evening.value), dusk.value);
    if (this.swells !== undefined && !fades && !this.body.moves) this.swells += dt / SWELLS;
    if (this.swells! >= 1) this.swells = undefined;
    const was = swell.value;
    // Somebody types on: what is left of it dies away.
    swell.value = this.swells ? Math.sin(Math.PI * this.swells) ** 2 : was < 0.01 ? 0 : was * Math.exp(-dt * 9);
    return [this.pool?.step(dt, dusk.value), fades, this.swells !== undefined, swell.value !== was].some(Boolean);
  }

  /** The hour that the light should be of. */
  private get aimed() {
    return this.chosen ? MOODS[this.chosen] : hourNow();
  }

  /** Whether the pictures of the room by day or in the evening are nearest to that. */
  get time(): Time {
    return nowIs(this.aimed);
  }

  /** The light of another time of day; without one it follows the clock. */
  async light(chosen?: MoodName) {
    if (this.chosen === chosen) return;
    this.chosen = chosen;
    await this.room?.light.ready(this.aimed);
    if (this.chosen === chosen) this.wake();
  }

  /** Brings the light to where it should be; the hours go by on the way. */
  private passTime(dt: number): boolean {
    const { room } = this;
    if (!room) return false;
    const before = this.hour;
    const aim = this.passing ?? this.aimed;
    const ahead = (((aim - this.hour) % 24) + 24) % 24;
    const off = Math.min(ahead, 24 - ahead);
    if (this.passing === undefined && !this.passes && (off < SOON || (off < 0.2 && this.moves))) return false; // it waits until nobody moves
    // A little later while nothing moves: that comes in softly (see tick).
    if (this.passing !== undefined || this.calm || (off < 0.2 && !this.passes && !this.moves)) [this.hour, this.passes] = [aim, undefined];
    else {
      const { from, long, t } = (this.passes ??= { from: this.hour, long: ahead, t: 0 });
      this.passes.t = Math.min(1, t + dt / PASSES);
      this.hour = from + long * smooth(0, 1, this.passes.t);
      if (this.passes.t === 1) this.passes = undefined;
    }
    if (before === this.hour) return false;
    room.light.set(this.hour);
    return Boolean(this.passes) || this.passing !== undefined;
  }

  /** Takes a book off the shelf and holds it up. */
  choose(book: HeroBook | undefined) {
    if (!book) return this.release();
    const held = this.hero;
    const same = held?.book.solid.id === book.solid.id;
    if (same && looks(held!.book) === looks(book)) return;
    this.stirred = this.restocked = true;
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
    this.body.toShelf(slot.x, slot.y, 1.3);
    this.wake();
  }

  flip() {
    this.hero?.flip();
    this.wake();
  }

  private release(replaced = false) {
    if (!this.hero) return;
    this.stirred = this.restocked = true;
    this.hero.leaving = true;
    this.returning.push(this.hero);
    this.hero = undefined;
    const { goal, state } = this.body;
    if (!replaced && state === 'shelf' && goal.z < 1.2) this.body.toShelf(goal.x, heightOf(goal), 1.3);
    this.wake();
  }

  // -------------------------------------------------------------------------------- the camera

  setInsets(top: number, bottom: number, right = 0) {
    this.insets = { top, bottom, right };
    this.lenses();
    this.body.refit(); // panels come and go: still the whole bookcase
    this.wake();
  }

  /** Stands on another screen as a picture of the whole bookcase in its room. Without a frame: to walk around in, from there or from where you had `left` it. */
  asPicture(framed?: Frame, again = false) {
    const { framed: before, body } = this;
    this.framed = framed;
    this.resize(); // at once, so it is never empty where it has just come
    if (framed === before) return;
    this.leaning = undefined;
    if (framed) {
      if (!before && this.shown) this.left = { order: this.order, goal: body.goal, stands: body.stands };
      this.visit();
      this.release();
      this.seek(undefined);
      if (this.order !== 'real') this.arrange('real');
      this.insets = { top: framed.top, bottom: framed.bottom, right: 0 };
    } else this.other();
    this.lenses();
    this.anew();
    this.home('first');
    if (!framed && again && this.left) body.put(this.left.goal, this.left.stands);
    if (!framed) this.left = undefined;
    if (framed && before && this.shown) {
      // The phone was turned: a picture doesn't travel to its new place.
      this.rest = { ...this.insets };
      this.home('first', true);
      this.placeCamera();
      this.paint();
      this.wake();
    }
  }

  /** Leans over to look from the left and from the right, for so many seconds. */
  lean(long: number) {
    if (this.calm || this.tires || this.asleep) return;
    this.drift = long;
    this.leaning = { long, since: 0 };
    this.wake();
  }

  /** Draws the room as you come in, for a picture to keep, whatever is on the screen. */
  portrait(frame: Frame): HTMLCanvasElement {
    const { width, height } = this;
    [this.width, this.height] = [frame.width, frame.height];
    this.placeCamera(framedView(this.body.place!, frame), { ...frame, right: 0, aim: 1 });
    const paper: Object3D[] = [];
    this.scene.traverse((o) => o.visible && o.userData.paper && paper.push(o));
    for (const one of paper) one.visible = false; // who stands there changes, and the picture doesn't
    this.prepare();
    const copy = this.settle.portrait(frame.width, frame.height, () => this.paint(true));
    for (const one of paper) one.visible = true;
    Object.assign(this, { width, height });
    this.placeCamera();
    this.reflect(); // the floor again for what is on the screen
    return copy;
  }

  /** How the bookcase is seen in that picture. */
  get seen(): Seen {
    return seenFrom(this.body.place!, framedView(this.body.place!, STILL));
  }

  /** How shelves are looked at: wide enough for a bookcase on a narrow phone, without bending the edges. */
  private get aim() {
    const fov = clamp((2 * Math.atan(Math.tan(0.325) / (this.width / this.height)) * 180) / Math.PI, 40, 70);
    return this.height / 2 / Math.tan((fov * Math.PI) / 360);
  }

  /** Tells the body what picture is made of what it sees. */
  private lenses() {
    const { width, height, aim, body } = this;
    body.now = { width, height, aim, ...this.rest };
    body.then = { width, height, aim, ...this.insets };
  }

  /** The whole bookcase: as you come in, or straight before it; without a word the one you had last. */
  home(which?: Whole, now = false) {
    if (!this.shown) return;
    this.hooks.met(undefined);
    this.leave();
    if (now) {
      this.rest = { ...this.insets };
      this.anew();
    }
    this.lenses();
    if (this.framed) this.body.put(framedView(this.body.place!, this.framed), 'first');
    else this.body.home(which);
    if (now) this.body.arrive();
    this.wake();
  }

  /** Looks aside once, to show that you can. */
  nod() {
    this.body.nod();
    this.wake();
  }

  /** The windows, doorways and pictures you can go to, for who can't see them. */
  get sights(): Sight[] {
    return this.body.place?.sights.filter((s) => s.yaw !== undefined) ?? [];
  }

  goTo(sight: Sight) {
    this.hooks.pick(undefined);
    this.body.toSight(sight);
    this.wake();
  }

  /** Where nothing may move, one view dissolves into the next. */
  private dissolve() {
    if (!this.open || this.framed || this.asleep || !this.canvas.parentElement) return;
    this.settle.again(() => this.paint());
    this.anew();
    const was = document.createElement('canvas');
    Object.assign(was, { width: this.canvas.width, height: this.canvas.height, className: 'twin__was' });
    was.getContext('2d')!.drawImage(this.canvas, 0, 0);
    this.canvas.after(was);
    void was.animate({ opacity: [1, 0] }, { duration: FADES, easing: 'ease-in-out', fill: 'forwards' }).finished.finally(() => was.remove());
  }

  /** What somebody has right in front of them: the ornament they just woke up, or the shelf they came close to. */
  get facing(): { item?: Id; shelf?: Id } {
    if (this.visited && (this.visiting || performance.now() - this.visited.at < 45_000)) return { item: this.visited.id };
    const { goal, state } = this.body;
    if (state !== 'shelf' || this.order !== 'real') return {};
    return { shelf: shelfAt(this.spaces, goal.x, heightOf(goal)) };
  }

  /** What belongs to the room itself, for the librarian. */
  get around() {
    const wide = this.room?.unit.width ?? 0;
    return this.room?.things.filter((t) => canMake(t.kind)).map(({ kind, at: [x] }) => ({ kind, side: x < 0 ? 'to the left of the bookcase' : x > wide ? 'to the right of the bookcase' : 'in front of the bookcase' }));
  }

  private frameFound(ids: Id[]) {
    const things = this.order === 'real' ? this.ornaments().filter((o) => o.onShelf && o.of.some((id) => ids.includes(id))) : [];
    const poses = [...ids.flatMap((id) => this.arrangement?.poses.get(id) ?? []), ...things.map(({ at: [x, y], spec }) => ({ x, y: y + spec.size[1] / 2 }))];
    if (!poses.length) return this.frameThing();
    this.leave();
    const { halfWide, halfTall } = this;
    const [xs, ys] = [poses.map((p) => p.x), poses.map((p) => p.y)];
    const [w, h] = [Math.max(...xs) - Math.min(...xs) + 0.35, Math.max(...ys) - Math.min(...ys) + 0.4];
    this.body.toShelf((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, Math.max(0.9, w / (2 * halfWide), h / (2 * halfTall)));
  }

  /** It stands in the room and not on a shelf: we go and look, but leave it asleep. */
  private frameThing() {
    const thing = this.things.find(({ placed }) => !placed.onShelf && this.isFound(placed));
    this.awaited = !thing;
    const view = thing?.ornament.view;
    if (!thing || !view || this.visiting?.thing === thing) return;
    this.leave();
    if (this.body.visit(view)) this.visiting = { thing, view: { ...view } };
  }

  /** From here you see the whole shelf, or as much of it as still leaves the books wide enough for a finger. */
  private shelfDistance(space: Space) {
    const whole = (Math.min(space.right - space.left, 0.95) * 1.06) / (2 * this.halfWide);
    return clamp(Math.min(whole, this.aim / SURE), 0.72, 2) * 0.99; // you look at it a little from below or above
  }

  private frameShelf(space: Space, x: number) {
    this.visited = undefined;
    const z = this.shelfDistance(space);
    const half = this.halfWide * z;
    const [from, to] = [space.left + half - 0.03, space.right - half + 0.03];
    this.body.toShelf(from < to ? clamp(x, from, to) : (space.left + space.right) / 2, (space.floor + space.tallest) / 2, z);
    this.wake();
  }

  /** Whether one can still step back from here. */
  private closer = () => (this.hero ? this.hero.isCloser : this.at !== 'first');

  /** Half of what is seen of the shelves, at one metre. */
  private get halfWide() {
    return this.width / 2 / this.aim;
  }
  private get halfTall() {
    return (this.height * this.free()) / 2 / this.aim;
  }
  /** The share of the height that the panels leave free, or are going to. */
  private free = ({ top, bottom } = this.insets) => clamp(1 - (top + bottom) / this.height, 0.3, 1);

  /** Metres per pixel on what you look at. */
  private get fine() {
    const { far, f } = this.body.view;
    return far / f;
  }

  private placeCamera(pose = this.eye, lens = this.body.now) {
    const { camera } = this;
    camera.aspect = this.width / this.height;
    camera.fov = (2 * Math.atan(this.height / 2 / pose.f) * 180) / Math.PI;
    camera.position.set(pose.x, pose.y, pose.z);
    camera.rotation.set(pose.pitch, -pose.yaw, 0, 'YXZ');
    // What you look at is in the middle of the free part of the screen. The picture slides there, so what is upright stays upright.
    camera.setViewOffset(this.width, this.height, lens.right / 2, (lens.bottom - lens.top) / 2 - pose.rise * pose.f, this.width, this.height);
    camera.updateMatrixWorld();
  }

  private get eye(): Pose {
    return leaned(this.body.eye, this.sway.side, this.sway.up);
  }

  // ----------------------------------------------------------------------------------- drawing

  private wake() {
    if (this.frame || this.gone || this.asleep) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  /** Something new comes in sight: softly, when somebody is looking. */
  private change(now: () => void, long?: number) {
    if (this.open && !this.asleep && !this.moves) {
      this.settle.hold(() => this.paint(true));
      this.settle.change(() => (this.prepare(), this.paint(true)), now, long);
    } else {
      now();
      this.fresh = true;
    }
    this.wake();
  }

  /** Nothing of what was on the screen counts any more. */
  private anew() {
    this.settle.forget();
    this.fresh = true;
  }

  /** Off the screen: nothing moves and nothing is drawn, but everything stays as it is. */
  sleep() {
    this.called = this.leaning = undefined;
    this.leave();
    this.asleep = true;
    // A finger that is still down is lifted somewhere else, and we never hear of it.
    if (this.fingers.size) this.hero?.release();
    this.fingers.clear();
    this.palms.clear();
    this.many = false;
    this.body.drop(0, true);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** How it went since the last time somebody asked: how fast, and how sharp this phone can draw it. */
  told() {
    const { pictures, ms, longest } = this.pace;
    const { settle, keeps, renderer } = this;
    this.pace = { pictures: 0, ms: 0, longest: 0 };
    const without = [!settle.able && 'no sharper at rest', keeps.out.has('floor') && 'floor by halves', keeps.out.has('shine') && 'dull floor', keeps.out.has('air') && 'clear air', this.tires && 'stands still'].filter(Boolean);
    return {
      pictures,
      fps: pictures ? (pictures / ms) * 1000 : undefined,
      longest,
      share: keeps.share,
      dots: renderer.getPixelRatio(),
      quality: without.join(', ') || 'all of it',
    };
  }

  /** The browser took the drawing board away, for another page or for want of memory. */
  get lost() {
    return this.renderer.getContext().isContextLost();
  }

  /** On the screen again, for whoever listens now. */
  resume(hooks: Hooks) {
    this.hooks = hooks;
    this.asleep = false;
    this.fresh = true;
    hooks.at(this.at);
    this.wake();
  }

  private tick = (now: number, draw = true) => {
    this.frame = 0;
    // So slow a movement is as smooth with half the pictures.
    if (draw && (this.leaning || this.idle) && now - this.last < 28) return void (this.frame = requestAnimationFrame((next) => this.tick(next)));
    this.clock = now;
    const raw = now - this.last;
    const dt = Math.min(0.05, Math.max(0.001, raw / 1000));
    this.last = now;
    let moving = this.move(dt);
    const flies = this.books?.step(now, dt) ?? false;
    this.placeCamera();
    const stirs = this.stepThings(dt) || flies;
    this.restocked ||= flies;
    this.stirred ||= stirs || this.stirs;
    this.stirs = stirs;
    moving = [this.passTime(dt), this.room?.light.step(dt), this.stepDusk(dt), stirs, moving].some(Boolean);
    const room = this.free(this.rest);
    for (const hero of [...this.returning, ...(this.hero ? [this.hero] : [])]) moving = hero.step(dt, this.camera, room, this.body.view.rise) || moving;
    for (const hero of this.returning.filter((h) => h.progress <= 0)) {
      this.scene.remove(hero.group);
      hero.dispose();
      this.returning.splice(this.returning.indexOf(hero), 1);
      if (!this.hero) this.books?.takeOut(undefined);
    }
    const mood = this.room?.mood;
    if (mood) {
      const held = this.hero ?? this.returning.at(-1);
      if (held) mood.shade.value.set(held.slot.x, held.slot.y - 0.02, 0.42, 0.5 * held.progress);
      const { view, away } = this.body;
      mood.near.value = smooth(2.4, 1.0, view.far);
      // What stands in the way steps aside.
      for (const thing of this.stands) {
        const much = this.room!.aside(thing);
        const aim = away.has(thing) ? 1 : 0;
        if (much.value === aim) continue;
        much.value = this.calm ? aim : clamp(much.value + Math.sign(aim - much.value) * dt * 4, 0, 1);
        moving = true;
      }
    }
    const [clears, drifts] = this.stirAir(dt);
    moving ||= clears;
    if (this.at !== this.body.at) this.hooks.at((this.at = this.body.at));
    this.rested = moving ? 0 : this.rested + dt;
    let works = this.closeUps?.step(dt, moving || !this.settle.able);
    // Sharper spines come up while things move, or else with the sharp picture.
    if (works === 'ready' && (moving || !this.settle.began)) [works] = [this.settle.able ? 'waits' : 'moves', this.closeUps!.turn(false)];
    const shines = this.polished?.step(dt) ?? false;
    moving ||= shines || works === 'moves';
    if (!draw) return;
    this.placeBubble();
    if (!this.hero && !(this.fingers.size && this.closeUps?.busy) && (!moving || now - this.looked > LOOKS)) {
      this.looked = now;
      this.lookCloser();
    }
    this.placePlates();
    if (this.painted) this.clocked(raw);
    this.fresh ||= this.moves && !moving; // the last step to where it stands
    this.moves = moving;
    this.fades = clears || shines;
    this.painted = this.idle = false;
    this.settle.far = this.body.view.far;
    // What cast a shadow or gave light has changed, while nothing moves.
    const waits = this.restocked && this.books && this.clock - this.shelved < SHELVES;
    const due = this.stirred || this.room?.light.due || ((this.restocked || this.shelving) && this.books && !waits);
    if (!this.open && !this.unveils) return void (moving && this.goOn(now));
    if (moving || this.fresh || (due && !this.settle.began)) {
      this.fresh = false;
      this.settle.move(dt, () => this.paint());
      return this.goOn(now);
    }
    this.room?.light.settle();
    if (waits) return this.goOn(now);
    if (this.closeUps?.busy && !this.settle.began && this.settle.able && this.rested < PATIENT) return this.goOn(now);
    if ((works === 'ready' || due) && this.settle.hold(() => this.paint(true))) return this.goOn(now);
    if (works === 'ready') this.change(() => this.closeUps!.turn(true));
    else if (due) this.change(() => {}, PASSES);
    if (works === 'works' || works === 'ready' || this.settle.rest(dt, () => this.paint(true))) return this.goOn(now);
    if (works === 'waits') {
      this.unseen(() => this.closeUps!.finish());
      return this.goOn(now);
    }
    if (this.keepUp()) return this.goOn(now);
    const plain = this.order === 'real' && !this.fingers.size && !this.found && !this.hero && this.at !== 'away' && !this.passes && this.passing === undefined;
    if (plain && this.complete && this.polished?.ready !== false) this.hooks.rests?.();
    if (!drifts) return;
    // Nothing moves but the dust.
    this.idle = true;
    this.settle.again(() => this.paint());
    this.goOn(now);
  };
  private idle = false;
  private looked = 0; // when sharper spines were last asked for

  /** How long the pictures take. */
  private clocked(raw: number) {
    if (this.moves && raw < 2000) {
      this.pace.pictures++;
      this.pace.ms += raw;
      this.pace.longest = Math.max(this.pace.longest, raw);
    }
    const wait = this.leaning ? raw / 2 : raw;
    // A picture to look at stays sharp: then rather one that stands still.
    if (this.framed) {
      const took = Math.min(wait, this.before);
      this.before = wait;
      this.slow = mix(this.slow || 12, took, Math.min(0.5, took / 170));
      if (this.slow > 26 && this.leaning) [this.tires, this.leaning] = [true, undefined];
    } else if (!this.moves || this.fades || !this.complete) this.keeps.stop(); // what is still fading isn't left out yet, and while a room is being furnished it is busy with that
    else if (this.keeps.took(wait, this.least)) this.settle.share = this.keeps.share; // while everything passes by nobody counts the pixels
  }

  /** The smallest share of the pixels: one for each pixel of the page. */
  private get least() {
    return 1 / this.renderer.getPixelRatio();
  }

  /**
   * At rest, with the sharp picture on the screen: from the next movement on it draws what this phone can keep up with
   * (see pace.ts). Nobody sees that. True when there is something to draw for it.
   */
  private keepUp(): boolean {
    const { settle, keeps } = this;
    this.slow = this.before = 0;
    if (this.framed) return false;
    const other = keeps.weigh(this.least);
    this.spare();
    if (keeps.share !== settle.share) this.unseen(() => (settle.share = keeps.share));
    else if (!other) return false;
    return true;
  }

  private spare() {
    const { settle, polished, air, keeps: { out, spent } } = this;
    settle.able = !spent;
    if (polished) [polished.spares, polished.tires] = [out.has('floor'), out.has('shine')];
    if (air) air.tires = out.has('air');
  }

  /** Something is different from the next movement on, and not on the screen now. */
  private unseen(now: () => void) {
    this.settle.goOn(() => this.paint(true), now);
    this.painted = false; // that picture says nothing about how fast this phone is
  }

  /** The shaft of light and the dust in it: seen from the room, not before a shelf or with a book in your hand. Whether the light still comes or goes there, and whether the dust moves. */
  private stirAir(dt: number): [clears: boolean, drifts: boolean] {
    const { air } = this;
    if (!air) return [false, false];
    const strength = smooth(1.1, 2.3, this.body.view.far) * (1 - (this.hero ?? this.returning.at(-1) ?? { progress: 0 }).progress);
    if (this.fingers.size) this.drift = SETTLES;
    this.drift = Math.max(0, this.drift - dt);
    const clears = air.step(dt, smooth(0, 5, this.drift), strength);
    this.settle.over = air.group.visible ? this.dust : undefined;
    return [clears, air.group.visible && this.drift > 0 && !this.calm && this.settle.able && this.settle.share === 1];
  }

  private dust = (depth: Texture | null) => this.air?.drawOver(this.renderer, this.camera, this.reach(), depth);

  /** Pixels per metre, at one metre from the camera, in what is being drawn. */
  private reach() {
    return (this.renderer.getCurrentViewport(port).w * this.camera.projectionMatrix.elements[5]) / 2;
  }

  private clearAir() {
    if (this.air) this.scene.remove(this.air.group);
    this.air?.dispose();
    this.air = this.settle.over = undefined;
  }

  /** The next picture. Something may have asked for it while this one was made: one is enough, or they double each time. */
  private goOn(now: number) {
    cancelAnimationFrame(this.frame);
    this.last = now;
    this.frame = requestAnimationFrame((next) => this.tick(next));
  }

  /** `still`: nothing has moved since the last time, and the dust comes later. */
  private paint(still = false) {
    this.painted = true;
    if (still) this.scene.updateMatrixWorld();
    else this.prepare(this.moves);
    if (this.room) this.room.mood.pixel.value = 2 / this.renderer.getCurrentViewport(port).w;
    this.air?.stir(!still, this.reach());
    this.without(this.camera, () => this.renderer.render(this.scene, this.camera));
  }

  /** Draws, but without what can't be seen from there. */
  private without(camera: PerspectiveCamera, draw: () => void, below = false) {
    if (!this.room || !this.furniture) return draw();
    if (!this.outOfSight) {
      this.outOfSight = new Unseen(this.room.plan.solids);
      this.outOfSight.know([this.room.group, this.furniture.group]);
    }
    this.outOfSight.without(camera, this.things, draw, below);
  }
  private outOfSight?: Unseen; // until something is placed

  /** The light, the shadows and what the floor mirrors, as far as they have changed. */
  private prepare(passing = false) {
    this.scene.updateMatrixWorld(); // once for all that is drawn of it
    this.shelve(passing && this.open);
    this.room?.light.draw(this.renderer, passing && this.open);
    if (this.books && this.shadows) this.shadows.draw(this.books.mesh, this.books.caster, this.stirred);
    this.stirred = false;
    this.reflect(passing);
  }

  private reflect(passing = false) {
    const air = this.air?.group.visible;
    if (air) this.air!.group.visible = false; // the floor doesn't show it
    this.polished?.draw(this.camera, passing, (below, draw) => this.without(below, draw, true));
    if (air) this.air!.group.visible = true;
  }

  /** Tells the light what stands on the shelves; while the books fly, a few times a second. `passing`: a few shelves in every picture, so that none waits for all of them. */
  private shelve(passing = false) {
    const { books, room, spaces, things } = this;
    if (!books || !room) return;
    if (!this.shelving) {
      if (!this.restocked || this.clock - this.shelved < SHELVES) return;
      this.restocked = false;
      this.shelved = this.clock;
      const small = things.filter((t) => t.placed.onShelf && t.there > 0.5).map(({ placed: { at }, ornament: { size, group: { position } } }) => ({ x: at[0], y: position.y + size[1] / 2, wide: size[0] * 0.8, high: size[1], roll: 0, front: Math.max(0, -position.z - size[2] / 2), back: -position.z + size[2] / 2 }));
      this.shelving = occupying(room.unit, spaces, [...books.taken, ...small]);
    }
    for (const began = performance.now(); !passing || performance.now() - began < SLICE; ) {
      const { done, value } = this.shelving.next();
      if (!done) continue;
      this.shelving = undefined;
      return room.light.shelve(value);
    }
  }
  private shelving?: Generator<void, Occupied>; // halfway
  private shelved = -Infinity;

  private move(dt: number): boolean {
    let moves = false;
    for (const key of ['top', 'bottom', 'right'] as const) {
      const step = this.insets[key] - this.rest[key];
      this.rest[key] += step * (1 - Math.exp(-dt * 7));
      if (Math.abs(step) > 0.5) moves = true;
      else this.rest[key] = this.insets[key];
    }
    this.lenses();
    moves = this.body.step(dt) || moves;
    return this.leanOver(dt) || moves;
  }

  /** From the left to the right and back, beginning and ending so softly that nobody sees when. */
  private leanOver(dt: number): boolean {
    const { leaning, sway } = this;
    if (!leaning) {
      const still = Math.abs(sway.side) + Math.abs(sway.up) < 0.0005;
      for (const key of ['side', 'up'] as const) sway[key] = still ? 0 : sway[key] * Math.exp(-dt * 5);
      return !still;
    }
    const t = (leaning.since += dt);
    const much = smooth(0, 6, t) * smooth(leaning.long, leaning.long - 6, t);
    sway.side = -SWAY.side * much * Math.sin((2 * Math.PI * t) / SWAY.turn);
    sway.up = SWAY.up * much * Math.sin((2 * Math.PI * t) / SWAY.rise);
    if (t >= leaning.long) this.leaning = undefined;
    return true;
  }

  /** Asks for sharp pictures of the books that are in view, or will be once the camera has arrived. */
  private lookCloser() {
    const { books, closeUps, shown, body } = this;
    const { goal } = body; // where it glides to
    if (!books || !closeUps || !shown?.spine || this.visiting || Math.abs(goal.yaw) > 0.03) return; // from aside the one large sheet is fine enough
    const density = (dots() * goal.f) / goal.z;
    const [wide, high, y] = [this.halfWide * goal.z, this.halfTall * goal.z, heightOf(goal)];
    const seen: (Wanted & { off: number })[] = [];
    for (const s of books.solids) {
      const p = this.arrangement?.poses.get(s.id);
      if (!p || density < books.fineness(s.id)) continue;
      const [t, h, deep] = s.size;
      const lying = Math.abs(Math.sin(p.roll)) > 0.7;
      const [w2, h2] = s.faceOut ? [deep / 2, h / 2] : lying ? [h / 2, t / 2] : [t / 2, h / 2];
      const off = Math.max((Math.abs(p.x + (s.faceOut ? w2 : 0) - goal.x) - w2) / wide, (Math.abs(p.y - y) - h2) / high);
      const url = off < 1.6 && shown.spine(s);
      if (url) seen.push({ id: s.id, url, size: s.faceOut ? [deep, h] : s.item.flat && !s.item.art ? [h, t] : [t, h], off });
    }
    seen.sort((a, b) => a.off - b.off);
    closeUps.look(seen.filter((s) => s.off < 1.05).slice(0, MOST), seen.slice(0, MOST), density);
  }

  // ------------------------------------------------------------------------------------ labels

  // --------------------------------------------------------------------------------- ornaments

  private readonly eyed = () => ({ camera: this.camera, evening: this.room?.mood.evening.value ?? 0 });

  private stepThings(dt: number): boolean {
    const seen = this.eyed();
    let moving = false;
    for (const thing of this.things) {
      const away = thing.guest && (this.framed || this.found || this.hero || (this.visiting && !this.visiting.thing.placed.onShelf));
      const aim = !away && (this.order === 'real' || !thing.placed.onShelf) ? 1 : 0;
      if (thing.there !== aim) {
        thing.there = this.calm ? aim : clamp(thing.there + Math.sign(aim - thing.there) * dt * 2.6, 0, 1);
        thing.ornament.group.scale.setScalar(Math.max(1e-4, thing.there * (1 + 0.5 * Math.sin(Math.PI * thing.there) * 0.4)));
        moving = this.restocked = true;
      }
      const { back } = thing.kit;
      const behind = this.behind(thing.placed);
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
    this.body.follow(now);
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
    const high1 = speaker!.ornament.size[1] / this.fine; // of the figure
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
    if (view && this.visiting?.thing === thing) return this.wake();
    this.leave();
    if (view && this.body.visit(view)) this.visiting = { thing, view: { ...view } };
    else if (view && !thing.placed.onShelf) this.goTo(this.asSight(thing));
    else if (view && view.d > 2) this.body.home(); // it wants the whole floor
    else if (thing.placed.onShelf) {
      const [x, y] = thing.placed.at;
      const { state, goal } = this.body;
      const up = thing.ornament.mouth ? size[1] + 0.09 : size[1] * 0.75; // what they say goes above them
      this.body.toShelf(x, y + up, Math.min(state === 'shelf' ? goal.z : 2, clamp(Math.max(size[0], size[1]) * 5, 0.75, 1.3)));
    }
    this.wake();
  }

  /** Something on a wall, to stand before like a picture. */
  private asSight({ placed: { id, at: [x, y, z], turn = 0 }, ornament: { size } }: Thing): Sight {
    return { id, name: 'picture', at: [x, y + size[1] / 2, z], wide: size[0], high: size[1], yaw: -turn };
  }

  /** Back from an ornament to where we were. */
  private leave() {
    const { visiting } = this;
    if (!visiting) return;
    this.visiting = undefined;
    if (visiting.thing.playing) visiting.thing.ornament.stop?.();
    this.body.leave();
    this.wake();
  }

  /** The ornament under a finger: what it really covers, and from afar a little round it. */
  private thingAt(x: number, y: number): Thing | undefined {
    const ray = this.rayAt(x, y);
    const [box, hit] = [new Box3(), new Vector3()];
    let best: Thing | undefined;
    let nearest = Infinity;
    for (const thing of this.things) {
      if (!thing.there) continue;
      const { size, group } = thing.ornament;
      if (thing.placed.with && this.room!.aside(thing.placed.with).value > 0.5) continue; // it has stepped out of the way
      // In its own directions: round something that stands askew a straight box is far too large.
      box.set(new Vector3(-size[0] / 2, 0, -size[2] / 2), new Vector3(size[0] / 2, size[1], size[2] / 2));
      const own = ray.ray.clone().applyMatrix4(group.matrixWorld.clone().invert());
      if (!own.intersectBox(box.expandByScalar(4 * this.fine), hit)) continue;
      const far = hit.applyMatrix4(group.matrixWorld).distanceTo(this.camera.position);
      // The corners of the box round something large and round are not that thing.
      if ((Math.min(size[0], size[1]) > 40 * this.fine || Math.max(size[0], size[2]) > 80 * this.fine) && !this.touches(x, y, group)) continue;
      if (far < nearest) [best, nearest] = [thing, far];
    }
    return best;
  }

  /** Whether a finger is on it, or from afar a few pixels beside it. */
  private touches(x: number, y: number, group: Object3D) {
    const by = this.body.state === 'shelf' ? 0 : 4;
    return [[0, 0], [-by, 0], [by, 0], [0, -by], [0, by]].some(([dx, dy]) => this.rayAt(x + dx, y + dy).intersectObject(group, true).length);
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
      const room = (wide / this.fine) | 0;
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
      if (e.button > 0) return; // only the main button of a mouse
      canvas.setPointerCapture(e.pointerId);
      const [x, y] = this.local(e);
      const { fingers, body, palms } = this;
      const atEdge = Math.min(x, this.width - x) < EDGE;
      // A palm or a thumb that rests at the edge takes no part, until it moves.
      for (const [id, f] of fingers) if (!f.drags && Math.min(f.x0, this.width - f.x0) < EDGE) fingers.delete(id), palms.set(id, [f.x, f.y]);
      if (fingers.size && atEdge) return void palms.set(e.pointerId, [x, y]);
      fingers.set(e.pointerId, { x, y, x0: x, y0: y, t0: e.timeStamp, onBook: !fingers.size && this.hitsHero(x, y), drags: false });
      if (fingers.size > 1) this.many = true;
      canvas.toggleAttribute('data-closer', this.closer()); // whose this pinch is (lib/pinch.ts); asked before the fingers stop a room on its way back
      body.touch();
      if (fingers.size === 2 && !this.hero) body.spread(...this.pair());
      this.hero?.hold();
      this.wake();
    });
    on('pointermove', (e) => this.drag(e));
    const up = (e: PointerEvent) => {
      const { fingers, body } = this;
      const finger = fingers.get(e.pointerId);
      this.palms.delete(e.pointerId);
      if (!finger) return;
      if (fingers.size === 2) body.release();
      fingers.delete(e.pointerId);
      if (fingers.size === 2 && !this.hero) body.spread(...this.pair());
      for (const f of fingers.values()) Object.assign(f, { x0: f.x, y0: f.y, drags: false }); // the other one begins anew
      this.hero?.release();
      if (finger.pulls && e.type === 'pointerup' && finger.y - finger.y0 > PULLED) this.hooks.pick(undefined);
      const tapped = e.type === 'pointerup' && !this.many && !finger.drags && e.timeStamp - finger.t0 < LONG;
      if (!fingers.size) {
        this.many = false;
        body.drop(e.timeStamp, e.type !== 'pointerup');
      }
      if (tapped) this.tap(finger.x, finger.y, e.timeStamp);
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
        const aside = e.shiftKey ? e.deltaY : Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
        if (aside && !this.hero) this.body.slide(aside, x, y);
        else this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014)), x, y);
        this.wake();
      },
      false,
    );
    on('keydown', (e) => {
      const [x, y] = middle(this.body.then);
      const moves: Record<string, () => void> = {
        ArrowLeft: () => this.body.shift(-1, 0),
        ArrowRight: () => this.body.shift(1, 0),
        ArrowUp: () => this.body.shift(0, 1),
        ArrowDown: () => this.body.shift(0, -1),
        '+': () => this.zoom(1.35, x, y),
        '=': () => this.zoom(1.35, x, y),
        '-': () => this.zoom(1 / 1.35, x, y),
        '0': () => this.home('first'),
        Escape: () => this.back(),
        Enter: () => (this.hero ? this.hooks.open() : this.tap(x, y, performance.now(), 80)),
      };
      const move = moves[e.key];
      if (!move) return;
      e.preventDefault();
      move();
      this.wake();
    }, false);
    on('contextmenu', (e) => e.preventDefault(), false);
    on('webglcontextlost' as 'click', (e) => (note('lost', { asleep: this.asleep ? 'yes' : 'no' }), e.preventDefault()), false);
    on('webglcontextrestored' as 'click', () => {
      this.closeUps?.again(); // the rest is drawn from what is still in memory
      this.room?.light.stirred();
      this.stirred = true;
      this.anew();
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

  /** The point between two fingers, and how far apart they are. */
  private pair(): [x: number, y: number, apart: number] {
    const [a, b] = [...this.fingers.values()];
    return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))];
  }

  private drag(e: PointerEvent) {
    const { fingers, body, hero } = this;
    const finger = fingers.get(e.pointerId) ?? this.wakes(e);
    if (!finger) return;
    const before = fingers.size === 2 ? this.pair()[2] : 0;
    const [x, y] = this.local(e);
    const [dx, dy] = [x - finger.x, y - finger.y];
    [finger.x, finger.y] = [x, y];
    const held = hero && finger.onBook;
    if (fingers.size === 2) {
      this.hooks.touched();
      if (hero) hero.closer(this.pair()[2] / before);
      else body.squeeze(...this.pair());
    } else if (fingers.size === 1) {
      if (!finger.drags) {
        // Until it is clear that it drags nothing moves.
        if (Math.hypot(x - finger.x0, y - finger.y0) < TAP) return;
        finger.drags = true;
        this.hooks.touched();
        if (!held) body.grab(finger.x0, finger.y0, finger.t0, x, y, e.timeStamp);
        // Down is back to its shelf; any other way turns it.
        finger.pulls = Boolean(held) && y - finger.y0 > 1.5 * Math.abs(x - finger.x0);
      } else if (held && finger.pulls) hero.pull((y - finger.y0) / this.height);
      else if (held) hero.push(dx, dy);
      else body.drag(x, y, e.timeStamp);
    }
    this.wake();
  }

  /** What rested at the edge moves: then it was the second finger of a pinch after all. */
  private wakes(e: PointerEvent) {
    const rested = this.palms.get(e.pointerId);
    const [x, y] = this.local(e);
    if (!rested || this.fingers.size !== 1 || Math.hypot(x - rested[0], y - rested[1]) < TAP) return undefined;
    this.palms.delete(e.pointerId);
    const finger = { x, y, x0: x, y0: y, t0: e.timeStamp, onBook: false, drags: false, pulls: false };
    this.fingers.set(e.pointerId, finger);
    this.many = true;
    if (!this.hero) this.body.spread(...this.pair());
    return finger;
  }

  private zoom(factor: number, x: number, y: number) {
    if (this.hero) this.hero.closer(factor);
    else this.body.nearer(factor, x, y);
  }

  /** One step back: the book, the ornament, the whole bookcase. */
  private back() {
    if (this.hero) this.hooks.pick(undefined);
    else if (this.visiting) this.leave();
    else if (this.at === 'away') this.home();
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
    const t = (-SPINES - origin.z) / direction.z;
    return [origin.x + direction.x * t, origin.y + direction.y * t];
  }

  private hitsHero(x: number, y: number): boolean {
    if (!this.hero || this.hero.progress < 0.6) return false;
    const ray = this.rayAt(x, y);
    return ray.intersectObject(this.hero.group, true).length > 0;
  }

  /** `slack`: how many pixels beside a book still mean it. */
  private tap(x: number, y: number, when: number, slack = 9) {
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
    // A finger on the wood between two shelves means the nearest one.
    const off = (s: Space) => (at ? Math.hypot(Math.max(s.left - at[0], 0, at[0] - s.right), Math.max(s.floor - at[1], 0, at[1] - s.tallest)) : Infinity);
    const nearest = this.spaces.reduce<Space | undefined>((best, s) => (best && off(best) <= off(s) ? best : s), undefined);
    const space = at && nearest && (off(nearest) < 0.07 || onCase(this.body.place!, at)) ? nearest : undefined;
    const { view, state } = this.body;
    // A book that lights up is what you were looking for: you take it, from however far.
    const lit = at && this.found && !this.hero ? this.books?.at(at[0], at[1], 14 * this.fine, this.found) : undefined;
    if (lit) return this.hooks.pick(lit);
    const far = state !== 'shelf' || view.z > (space ? this.shelfDistance(space) * 1.15 : 1.5); // from here the books are too thin to hit
    if (from && (far || !space)) return this.called ? this.hooks.pick(undefined) : undefined;
    if (far && !this.hero) {
      this.cameCloser = !!space;
      if (space) return this.frameShelf(space, at![0]);
      this.hooks.pick(undefined);
      return state === 'shelf' ? undefined : this.goWhere(x, y);
    }
    if (!at) return this.hooks.pick(undefined);
    // What you see there, also when it is the top of a pile; otherwise the nearest spine.
    const solid = (space && this.books?.under(this.rayAt(x, y).ray, space)) ?? this.books?.at(at[0], at[1], slack * this.fine);
    if (solid) return this.hooks.pick(solid);
    if (this.hero) return this.hooks.pick(undefined);
    if (twice) this.home();
    this.hooks.pick(undefined);
  }

  /** A lamp that burns goes out by itself, and on again. At an hour when it isn't lit, all of them go on. */
  private press(lamp: RoomModel['lamps'][number]) {
    if (!lamp.out && !lamp.gives.lengthSq()) return this.hooks.light();
    lamp.out = !lamp.out;
    this.wake();
  }

  /** A tap on the room itself: to the window, to a spot on the floor, or at least you look at it. */
  private goWhere(x: number, y: number) {
    const { body, room } = this;
    const place = body.place!;
    const { ray } = this.rayAt(x, y);
    const d = ray.direction.toArray() as Three;
    const from = { x: ray.origin.x, y: ray.origin.y, z: ray.origin.z };
    const steps = (o: Object3D) => o instanceof Mesh && o.name.endsWith('@front') && ((o.material as ShaderMaterial).uniforms.aside?.value ?? 0) > 0.5;
    const eyes = new Raycaster(ray.origin, ray.direction);
    eyes.camera = this.camera;
    const seen = eyes.intersectObject(room!.group, true).find((h) => !steps(h.object) && !(h.object instanceof Sprite));
    const wall = reach(place, from, d);
    const near = Math.min(seen?.distance ?? Infinity, wall);
    const lamp = room!.lamps.find((l) => {
      const to = l.at.clone().sub(ray.origin);
      const t = to.dot(ray.direction);
      return t > 0 && t < near + 0.3 && to.addScaledVector(ray.direction, -t).length() < 0.2;
    });
    // A thing that belongs to a corner: you go there. Once you are there a lamp goes on or off.
    const met = between(place, ray.origin.toArray() as Three, along(from, d, near + 0.03));
    if (lamp) met.add(lamp.id);
    const corner = place.corners.find((c) => c.shows.some((id) => met.has(id)));
    if (corner && !(lamp && body.standsBefore(corner.id)) && body.toCorner(corner)) return;
    if (lamp) return this.press(lamp);
    const sight = sightAt(place, from, d, near);
    if (sight) return body.toSight(sight);
    const at = along(from, d, near);
    if (at[1] < 0.03) body.toFloor(at[0], at[2]);
    else body.look(at);
  }

  // -------------------------------------------------------------------------------------- rest

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h || (w === this.width && h === this.height)) return;
    if (this.framed && Math.abs(this.framed.width - w) + Math.abs(this.framed.height - h) > 2) return; // the phone was turned: its new frame comes in a moment
    // What is seen stays where it is on the screen, and goes from there to where it belongs.
    if (this.shown && !this.calm) this.rest.bottom += h - this.height;
    [this.width, this.height] = [w, h];
    this.lenses();
    this.renderer.setPixelRatio(dots());
    this.renderer.setSize(w, h, false);
    this.anew();
    if (this.shown) this.framed ? this.home() : this.body.refit();
    if (this.room) {
      this.placeCamera();
      this.paint(); // the new canvas is empty until something is drawn
    }
    this.wake();
  }

  private clear() {
    this.open = false;
    this.anew();
    for (const hero of [...this.returning.splice(0), ...(this.hero ? [this.hero] : [])]) {
      this.scene.remove(hero.group);
      hero.dispose();
    }
    this.hero = undefined;
    if (this.books) this.scene.remove(this.books.mesh);
    this.books?.dispose();
    this.closeUps?.dispose();
    this.closeUps = undefined;
    if (this.pool) this.scene.remove(this.pool.mesh);
    this.pool?.dispose();
    this.pool = undefined;
    this.unfurnish();
    if (this.furniture) this.scene.remove(this.furniture.group);
    this.furniture?.dispose();
    this.furniture = this.outOfSight = undefined;
    this.polished?.dispose();
    this.polished = undefined;
    this.shadows?.dispose();
    this.shadows = undefined;
    this.clearAir();
    if (this.room) this.scene.remove(this.room.group);
    this.room?.dispose();
    this.books = this.shelving = undefined;
    this.room = undefined;
    this.label([]);
  }

  dispose() {
    this.gone = true;
    this.giveUp();
    this.loading.abort();
    this.off.abort();
    cancelAnimationFrame(this.frame);
    this.clear();
    this.sounds.dispose();
    this.settle.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // otherwise it stays until the browser tidies up, and a phone has only a few
  }
}
