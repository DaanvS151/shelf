/**
 * The books of a genre leave their bookcase and come to the genre's own room; and then you are in it.
 *
 * All sums of the flight are in the eyes of whoever looks (flight.ts), so the old room and the new one are seen by the same
 * pair of eyes: at first the camera is where the kept picture of the bookcase was taken, in the end it is in the new room.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix4, PerspectiveCamera, Quaternion, Scene, SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer, Color } from 'three';
import { tick } from '../lib/hooks';
import { isSlow } from '../lib/parts';
import { Case } from './case';
import { bestFirst, forStands, place, type Placed, type Volume } from './choose';
import { AGAIN, carried, LONGEST, OPENS, over, pathOf, sample, nowhere, timeFor, waves, type Now, type Path } from './flight';
import { closer, edges, focal, gives, held, NEAREST, pulled, USUAL, type Gaze } from './gaze';
import { layOn, type Eye, type Home, type Lay, type Walls } from './home';
import type { Pack } from './pack';
import { Prints, type Print } from './prints';
import { values } from './shading';
import { farAt, Shell, wayTo } from './shell';
import { clamp, mix, quatOf, QUARTER, smooth, turnsOf, type Pose } from './turn';
import { Volumes } from './volumes';
import { fit, STILL, type Seen } from '../lib/view';

/** A book that takes part. */
export interface Cast extends Print, Volume {
  thick: number;
  high: number;
  deep: number;
  /** Where it stands in the bookcase that is shown: the middle of its spine. */
  stands?: { x: number; y: number; z: number; roll: number; yaw: number; thick?: number };
}

/** The bookcase that is on the screen before they leave. */
export interface From {
  picture: ImageBitmap | HTMLCanvasElement;
  seen: Seen;
  eye: Eye;
  outline: [number, number][];
  walls?: Walls;
  /** What it is made of, and where every book in it stands. */
  home: Pick<Home, 'unit' | 'outline' | 'stands'>;
  /** It is dark outside: the picture is too. */
  evening: boolean;
}

export interface Hooks {
  /** The books are in their places, or nearly: the words of the screen can come. */
  arrived(): void;
  /** This book is in your hand, or none. */
  holds(id: string | undefined): void;
  /** They stand close to something, or in the middle of the room again. */
  near(close: boolean): void;
  open(id: string): void;
  /** The browser took the drawing board away, or it can't be drawn. */
  broken(): void;
}

export type How = 'first' | 'again' | 'there';

const DEG = 180 / Math.PI;
const NEAR = 18; // books that pass close by
const TAP = 10; // pixels
const REACH = 24;
const CROWD = 3; // books under one finger
const TWICE = 260; // ms in which a second tap makes it a double one
const BURNS = 1000 / 24; // ms from one picture to the next while only flames move
const TIRED = 120_000; // ms after which they stand still, for the battery
const COMES = 0.72; // seconds for a book to your hand
const HOLD = OPENS - 0.24; // from here the stream slows down while there is no room yet
const TICKS = 70;
const FINE = 1300; // dots for a metre
const READS = 0.95; // how light it has to be on a white book, as a part of what the picture shows as white
const FALLS = 90; // pixels down or up and it goes back
const SWIPE = 56;

interface Held {
  n: number;
  half: 0 | 1;
  /** 0 in its place, 1 in your hand. */
  t: number;
  goes: boolean;
  sharp: number;
  has: boolean;
  /** When it was asked for. */
  since: number;
}

/** The screen of a phone on its side: too low for a book with its words under it. */
export const isLow = (width: number, height: number) => height < 430 && width > height;

const dots = () => Math.min(devicePixelRatio || 1, 2.5);

export class GenreStage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera();
  private readonly seen = values();
  private readonly prints: Prints;
  private readonly books: Volumes;
  private case?: Case;
  private from?: From;
  /** How the picture of the bookcase lies on the screen. */
  private lay?: Lay;
  private shell?: Shell;
  private pack?: Pack;
  private pictures: Texture[] = [];
  /** Where each stands in the new room. */
  places: (Placed | undefined)[] = [];
  private rest: ({ p: Vector3; q: Quaternion; thick: number; high: number; deep: number } | undefined)[] = [];
  private paths: Path[] = [];
  /** Those that are put down right before you: the best known last. */
  private closing = new Map<string, number>();
  private order: number[] = []; // along the boards, for a swipe to the next one
  /** From the eyes at the beginning to the room. */
  private base = new Matrix4();
  private baseTurn = new Quaternion();
  private readonly homeAway = new Matrix4(); // from the bookcase to those eyes, as it was
  private t = 0;
  private rate = 1;
  private skips = false;
  private waited = 0;
  private round = 0; // how far the stream has gone round while it waited
  private unwinds?: { from: number; to: number; t: number };
  private done = false;
  /** The light of the room that has come; what is in the air gets it by and by. */
  private turnsTo?: Vector3;
  private told = false;
  private kept = false;
  private near = new Set<number>();
  gaze: Gaze = { lon: 0, lat: 0, zoom: 1 };
  private goal: Gaze = { lon: 0, lat: 0, zoom: 1 };
  private spin = { lon: 0, lat: 0 };
  private hand?: Held;
  private returning: Held[] = [];
  private turned = 0; // how far a finger has turned the book in your hand
  private wanders?: { stops: { n?: number; gaze?: Gaze; at: number }[]; t: number; next: number };
  private pointed?: number;
  private width = 1;
  private height = 1;
  private ratio = dots();
  private frame = 0;
  private last = 0;
  private drawn = 0;
  private touched = performance.now();
  private gone = false;
  private moving = true;
  private slow = 0;
  private reads = '';
  private lastTick = 0;
  private landed = 0;
  private readonly off = new AbortController();
  private readonly fingers = new Map<number, { x: number; y: number; x0: number; y0: number; t0: number; moved: boolean }>();
  private pinch?: { apart: number; zoom: number };
  private lastTap?: { t: number; x: number; y: number; timer?: ReturnType<typeof setTimeout> };
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Its time stands still, unless somebody moves it on (`advance`): to look at one moment of it. */
  stepped = false;
  private readonly now: Now = nowhere();
  private readonly v = new Vector3();
  private readonly q = new Quaternion();

  constructor(private readonly canvas: HTMLCanvasElement, private readonly cast: Cast[], private how: How, private readonly hooks: Hooks) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.setClearColor(new Color('#0b0806'));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.sortObjects = true;
    this.scene.matrixWorldAutoUpdate = true;
    this.camera.matrixAutoUpdate = false;
    // The best known pass closest by, and those that will stand with their cover to you.
    const shown = new Set(forStands(cast, 10).map((b) => b.id));
    const close = [...cast.filter((b) => shown.has(b.id)), ...bestFirst(cast.filter((b) => !shown.has(b.id) && b.front))].slice(0, Math.max(NEAR, shown.size));
    for (const b of close) b.close = true;
    this.near = new Set(close.slice(0, NEAR).map((b) => cast.indexOf(b)));
    this.prints = new Prints(this.renderer, cast, (n) => (this.books.pictured(n), this.wake()));
    this.books = new Volumes(
      cast.map((b) => ({
        size: [b.stands?.thick ?? b.thick, b.high, b.deep],
        colour: new Color(b.colour).toArray() as [number, number, number],
        home: b.stands && standAt(b.stands, b.deep),
      })),
      cast.map((b) => b.id),
      this.prints,
      this.seen,
    );
    this.scene.add(this.books.shades, this.books.mesh);
    this.renderer.initTexture(this.prints.spines);
    this.renderer.initTexture(this.prints.covers);
    canvas.addEventListener('webglcontextlost', (e) => (e.preventDefault(), this.gone || hooks.broken()), { signal: this.off.signal });
    document.addEventListener('visibilitychange', () => document.hidden || this.touch(), { signal: this.off.signal });
    this.listen();
    // For whoever makes a film strip of it.
    (globalThis as { genreStage?: (stage: GenreStage) => void }).genreStage?.(this);
  }

  private get span() {
    return this.pack?.room.span ?? USUAL;
  }
  /** Pixels for a slope of 1 as you come in. */
  private get lens() {
    return focal(this.width, this.height, this.span);
  }

  // --------------------------------------------------------------------------------- beginning

  /** The size of the screen in pixels of the page. */
  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    Object.assign(this, { width, height });
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height, false);
    this.seen.screen.value.set(width * this.ratio, height * this.ratio);
    if (this.pack) this.goal = held(this.goal, this.pack.room.span, width, height);
    if (this.from) this.lay = layOn(this.from.seen, width, height);
    if (this.paths.length && !this.done) this.aim();
    this.wake();
  }

  /** The books leave from here. Without a bookcase they come from the sides. */
  leave(from: From | undefined) {
    this.from = from;
    this.lay = from && layOn(from.seen, this.width, this.height);
    const { cast, books } = this;
    if (from && this.how === 'first') {
      const { eye, seen } = from;
      const still = new Texture(from.picture as HTMLCanvasElement);
      still.flipY = false;
      still.colorSpace = SRGBColorSpace;
      still.minFilter = LinearMipmapLinearFilter;
      still.needsUpdate = true;
      this.pictures.push(still);
      const [F, middle] = [fit(seen, STILL), (STILL.height + STILL.top - STILL.bottom) / 2];
      books.home.still.value = still;
      books.home.stillEye.value.set(eye.x, eye.y, eye.z, eye.yaw);
      books.home.stillLay.value.set(F / STILL.width, F / STILL.height, 0.5, (middle + (F * (seen.low + seen.high)) / 2) / STILL.height);
      books.home.homeLight.value = from.evening ? 0.75 : 1.25;
      this.case = new Case(this.renderer, from.home, from.walls, new Set(cast.flatMap((b) => (b.stands && b.item ? [b.item.id] : []))), books, this.seen);
      this.scene.add(this.case.group, this.case.flood);
      this.homeAway.copy(this.eyesAtHome(0)).invert();
    }
    this.aim();
    this.wake();
  }

  /** Where the eyes are in the old room, as they walk through the bookcase. */
  private eyesAtHome(walk: number): Matrix4 {
    const { eye, outline } = this.from!;
    const wide = Math.max(...outline.map((p) => p[0]));
    const to: [number, number, number] = [mix(this.case?.seam ?? wide / 2, wide / 2, 0.5), Math.min(eye.y, 1.5), -1.1];
    const m = new Matrix4().makeRotationY(-eye.yaw * (1 - walk));
    return m.setPosition(mix(eye.x, to[0], Math.min(1, walk * 1.15)), mix(eye.y, to[1], walk), mix(eye.z, to[2], walk));
  }

  /** Works out everybody's way, as far as it is known where they go. */
  private aim() {
    const { cast, places } = this;
    const turns = waves(cast.flatMap((b) => (b.stands && this.case ? [{ id: b.id, x: b.stands.x, y: b.stands.y }] : [])));
    const toEyes = this.base.clone().invert();
    const homeTurn = new Quaternion().setFromRotationMatrix(this.homeAway);
    const eyesTurn = this.baseTurn.clone().invert();
    const half = this.width / 2 / (this.case ? Math.sqrt(this.lens * this.lay!.f) : this.lens); // the lens changes on the way
    this.paths = cast.map((b, n) => {
      const placed = this.pack && places[n]; // before that the eyes aren't there yet
      let from: (Pose & { out: Pose['p'] }) | undefined;
      if (b.stands && this.case) {
        const at = standAt(b.stands, b.deep);
        const p = new Vector3(...at.p).applyMatrix4(this.homeAway).toArray() as Pose['p'];
        from = { p, e: turnsOf(homeTurn.clone().multiply(quatOf(at.e))), out: new Vector3(0, 0, 1).applyQuaternion(homeTurn).toArray() as Pose['p'] };
      }
      let to: Pose & { out: Pose['p'] };
      if (placed) {
        const facing = quatOf(placed.e);
        const out = placed.on === 'stand' ? new Vector3(1, 0, 0).applyQuaternion(facing) : new Vector3(0, 0, 1).applyQuaternion(facing);
        to = { p: new Vector3(...placed.p).applyMatrix4(toEyes).toArray() as Pose['p'], e: turnsOf(eyesTurn.clone().multiply(facing)), out: out.applyQuaternion(eyesTurn).toArray() as Pose['p'] };
      } else {
        // For whom there is no room: past you, and out of sight. And as long as there is no room at all, just ahead.
        const side = n % 2 ? 1 : -1;
        to = this.pack ? { p: [side * 1.6, 0.3 + (n % 5) * 0.1, 0.9], e: [-QUARTER, 0, 0], out: [0, 0, -1] } : { p: [side * 0.3, 0, -2.4], e: [0, 0, 0], out: [0, 0, 1] };
      }
      return pathOf({ id: b.id, from, to, thick: b.thick, turn: turns.get(b.id) ?? 0.2 + 0.8 * ((n * 0.618) % 1), near: this.near.has(n), fronts: placed?.on === 'stand', last: this.closing.get(b.id) }, half);
    });
    this.case?.leaves(new Map(cast.flatMap((b, n) => (b.item ? [[b.item.id, this.paths[n].at[1]]] : []))));
  }

  /** The room has come. */
  async enter(pack: Pack) {
    const { room } = pack;
    const { seen, renderer } = this;
    const [picture, glow, light] = await Promise.all([pack.picture, pack.glow, pack.light].map((blob) => createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })));
    if (this.gone) return [picture, glow, light].forEach((i) => i.close());
    const bright = brightness(light, room);
    const { places, close } = place(this.cast, room.boards, room.stands, room.eye, room.look[0]);
    this.closing = new Map(close.map((id, n) => [id, n]));
    const at = new Map(places.map((p) => [p.id, p]));
    this.places = this.cast.map((b) => at.get(b.id));
    this.shell = new Shell(pack, seen);
    // Some rooms are dim. Books that can't be told apart are no use: they get a little more than falls on them there.
    const falls = this.places.map((p) => p && bright(p.p));
    const usual = falls.flatMap((v) => v ?? []).sort((a, b) => a - b)[Math.floor(places.length / 2)] ?? 1;
    const all = clamp(READS / usual, 1, 2.2);
    this.books.lift((n) => all * clamp((0.7 * READS) / (all * (falls[n] ?? 1)), 1, 3));
    const { lon, lat } = room.span;
    seen.span.value.set(lon[0] / DEG, lat[1] / DEG, (lon[1] - lon[0]) / DEG, (lat[1] - lat[0]) / DEG);
    seen.glowMax.value = room.glowMax;
    seen.lightMax.value = room.lightMax;
    const colour = new Vector3(...(new Color(room.colour).toArray() as [number, number, number]));
    if (this.how === 'first') this.turnsTo = colour;
    else seen.colour.value.copy(colour);
    seen.depth.value = this.shell.depth;
    const fires = [...room.flames].sort((a, b) => b[2] - a[2]);
    if (fires.length) wayTo(fires[0][0], fires[0][1], farAt(pack, fires[0][0], fires[0][1]) * 0.96, seen.lamp.value).add(new Vector3(...room.eye));
    else seen.lamp.value.set(room.eye[0], room.eye[1] + 0.8, room.eye[2] - 1.2);
    const soft = (image: ImageBitmap) => {
      const t = new Texture(image as unknown as HTMLCanvasElement);
      t.flipY = false;
      t.minFilter = LinearFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      this.pictures.push(t);
      renderer.initTexture(t);
      image.close();
      return t;
    };
    await this.breath();
    if (this.gone) return;
    seen.glow.value = soft(glow);
    seen.light.value = soft(light);
    // The large one in strips: in one go it would hold up the stream.
    const whole = new DataTexture(null, picture.width, picture.height);
    whole.colorSpace = SRGBColorSpace;
    whole.magFilter = LinearFilter;
    whole.minFilter = LinearMipmapLinearFilter;
    whole.generateMipmaps = true;
    whole.mipmapsAutoUpdate = false;
    whole.needsUpdate = true;
    this.pictures.push(whole);
    renderer.initTexture(whole);
    const strips = this.how === 'there' ? 1 : 6;
    const high = Math.ceil(picture.height / strips);
    for (let y = 0; y < picture.height; y += high) {
      const part = strips === 1 ? picture : await createImageBitmap(picture, 0, y, picture.width, Math.min(high, picture.height - y));
      await this.breath();
      if (this.gone) return picture.close();
      const image = new Texture(part as unknown as HTMLCanvasElement);
      image.flipY = false;
      renderer.copyTextureToTexture(image, whole, null, new Vector2(0, y));
      image.dispose();
      if (part !== picture) part.close();
    }
    picture.close();
    this.mipmaps(whole);
    seen.picture.value = whole;
    this.shell.group.visible = true;
    this.scene.add(this.shell.group);
    this.books.stand(this.places, (p) => {
      if (p.on !== 'stand') return true;
      const [x, y, z] = p.p.map((v, i) => v - room.eye[i]);
      return farAt(pack, Math.atan2(x, -z) * DEG, Math.atan2(y, Math.hypot(x, z)) * DEG) < Math.hypot(x, y, z) + 0.3;
    });
    // While the stream goes on, the graphics chip learns how the room is drawn.
    await Promise.race([renderer.compileAsync(this.scene, this.camera).catch(() => undefined), new Promise((r) => setTimeout(r, 1200))]);
    if (this.gone) return;
    if (this.case) {
      // The first time it draws something takes longest: now, in one corner, and not when the doors open.
      const { flood } = this.case;
      const was = flood.visible;
      flood.visible = true;
      renderer.setScissor(0, 0, 1, 1);
      renderer.setScissorTest(true);
      this.draw();
      renderer.setScissorTest(false);
      flood.visible = was;
      this.draw();
    }

    // From here on the eyes of the flight look into this room. All of it in one go: a camera that is there before the
    // bookcase and the books sees nothing for as long as the rest takes.
    this.pack = pack;
    seen.eye.value.set(...room.eye);
    const [a, b] = room.look;
    const look = held({ lon: a, lat: b, zoom: 1 }, room.span, this.width, this.height);
    this.gaze = this.kept ? held(this.gaze, room.span, this.width, this.height) : { ...look };
    this.goal = { ...this.gaze };
    this.baseTurn.copy(turnOf(look));
    this.base.makeRotationFromQuaternion(this.baseTurn).setPosition(...room.eye);
    this.rest = this.places.map((p, n) => p && { p: new Vector3(...p.p), q: quatOf(p.e), thick: this.cast[n].thick * p.scale, high: this.cast[n].high * p.scale, deep: p.deep });
    this.order = this.places
      .flatMap((p, n) => (p ? [n] : []))
      .sort((x, y) => {
        const [p, q] = [this.places[x]!, this.places[y]!];
        const row = (o: Placed) => (o.on === 'stand' ? 100 : o.on);
        return row(p) - row(q) || p.p[0] - q.p[0] || q.p[1] - p.p[1];
      });
    this.aim();
    if (this.how === 'there') this.settle();
    else if (this.round) {
      // The stream that went round comes to where it was, onwards and never back.
      const turn = 2 * Math.PI;
      const to = Math.ceil((this.round + 0.8) / turn) * turn;
      this.unwinds = { from: this.round, to, t: 0 };
    } else if (this.how === 'again') this.t = Math.max(this.t, AGAIN);
    this.wake();
  }

  private breath = () => (this.stepped || document.hidden ? Promise.resolve() : new Promise<unknown>((r) => requestAnimationFrame(r)));

  private mipmaps(texture: Texture) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const { __webglTexture: on } = this.renderer.properties.get(texture) as { __webglTexture?: WebGLTexture };
    if (!on) return;
    this.renderer.state.activeTexture(gl.TEXTURE0);
    this.renderer.state.bindTexture(gl.TEXTURE_2D, on);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.renderer.state.unbindTexture();
  }

  /** The bookcase could still be on its way when the room was there, and nobody waits for it: everything in its place. */
  private settle() {
    if (this.turnsTo) this.seen.colour.value.copy(this.turnsTo);
    this.t = LONGEST + 1;
    this.done = true;
    this.seen.up.value = 1;
    this.rest.forEach((r, n) => (r ? this.books.set(n, r.p, r.q, 1, 1) : this.books.set(n, this.v.set(0, -50, 0), this.q.identity(), 1, 0)));
    this.books.flush();
    this.letGoOfHome();
    this.arrive();
  }

  private letGoOfHome() {
    if (!this.case) return;
    this.scene.remove(this.case.group, this.case.flood);
    this.case.dispose();
    this.case = undefined;
    const still = this.books.home.still.value;
    this.pictures = this.pictures.filter((p) => p !== still);
    still.dispose();
  }

  private arrive() {
    if (this.told) return;
    this.told = true;
    this.hooks.arrived();
  }

  /** Somebody has seen enough of the flight. */
  hurry() {
    if (!this.done) this.skips = true;
    this.wake();
  }
  /** Before anybody sees it: what is there of their pictures is on the books, and `ms` is how long that may take. */
  async printed(all: boolean, ms: number) {
    let late = false;
    const wait = new Promise<void>((done) => setTimeout(() => ((late = true), done()), ms));
    const pictures = Promise.all(all ? [this.prints.fronts, this.prints.whole] : [this.prints.fronts]).then(() => void (late = true));
    // Nothing is drawn yet: so there is time to put them on the sheets.
    while (!late && !this.gone) {
      this.prints.step(12);
      await Promise.race([wait, pictures, new Promise((r) => setTimeout(r, 4))]);
    }
    if (!this.gone) this.books.now();
  }
  /** Where somebody was the last time. */
  lookFrom(gaze: Gaze) {
    this.gaze = { ...gaze };
    this.goal = { ...gaze };
    this.kept = true;
  }
  get flies() {
    return !this.done;
  }

  // ------------------------------------------------------------------------------ frame by frame

  wake() {
    if (this.gone || this.stepped) return;
    if (!this.frame) this.frame = requestAnimationFrame(this.run);
  }

  private touch() {
    this.touched = performance.now();
    this.wake();
  }

  private readonly run = (now: number) => {
    this.frame = 0;
    if (this.gone || document.hidden) return;
    const since = now - this.last;
    // Only flames: not in every picture.
    if (!this.moving && now - this.drawn < BURNS - 4) return void (this.frame = requestAnimationFrame(this.run));
    this.last = now;
    const dt = Math.min(0.05, (since || 16) / 1000);
    this.keepUp(since);
    if (this.advance(dt)) this.wake();
  };

  /** A phone that can't keep up draws fewer dots while something moves, and all of them at rest. */
  private keepUp(ms: number) {
    if (!this.moving || ms > 200) return;
    this.slow = this.slow * 0.9 + ms * 0.1;
    if (this.slow > 24 && this.ratio > 1.3) this.dots(Math.max(1.25, this.ratio * 0.78));
  }
  private dots(ratio: number) {
    this.ratio = ratio;
    this.slow = 14;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.seen.screen.value.set(this.width * ratio, this.height * ratio);
  }

  /** So many seconds on, and draws it. Whether there is more to come. */
  advance(dt: number): boolean {
    const { seen, books } = this;
    this.moving = false;
    const lives = Boolean(this.shell?.lives) && !this.calm;
    const tired = clamp((performance.now() - this.touched - TIRED) / 4000, 0, 1);
    seen.flicker.value = lives ? 1 - tired : 0;
    seen.time.value += lives || !this.done ? dt * (1 - 0.999 * tired) : 0;
    if (this.prints.step(this.done ? 6 : 3)) this.moving = true;
    if (!this.done) this.fly(dt);
    if (books.step(dt)) this.moving = true;
    this.look(dt);
    this.hands(dt);
    this.draw();
    const now = performance.now();
    this.drawn = now;
    if (!this.moving && this.ratio < dots() && this.done) this.dots(dots()), this.draw();
    if (this.prints.busy) this.moving = true;
    if (!this.moving && this.done) this.readable();
    return this.moving || !this.done || (lives && tired < 1);
  }

  /** Somebody stands close by and looks: the spines there get their sharp pictures. */
  private readable() {
    const { zoom, lon, lat } = this.gaze;
    const spot = this.hand ? '' : `${lon.toFixed(0)},${lat.toFixed(0)},${zoom.toFixed(1)}`;
    if (spot === this.reads) return;
    this.reads = spot;
    if (!spot || isSlow()) return;
    const off = this.rest.map((_, n) => {
      const way = this.places[n]?.on === 'stand' ? undefined : this.wayOf(n);
      // Only where the picture that is there already gets coarse.
      return way && (this.lens * zoom * this.ratio) / this.rest[n]!.p.distanceTo(this.seen.eye.value) > FINE ? Math.hypot(way.lon - lon, (way.lat - lat) * 0.55) : Infinity;
    });
    const half = Math.atan(this.width / 2 / this.lens / zoom) * DEG + 2;
    const near = off.map((_, n) => n).filter((n) => off[n] < half).sort((a, b) => off[a] - off[b]);
    this.prints.comeClose(near, (sheet) => this.books.sharpen(sheet));
    this.wake();
  }

  private fly(dt: number) {
    const { books, seen, now } = this;
    this.moving = true;
    let rate = this.how === 'again' ? (over(this.paths) - AGAIN) / 2 : this.skips ? 4 : 1;
    if (!this.pack) {
      if (this.how === 'again' || !this.paths.length) return; // the picture stays until there is a room, or until it is known where they leave from
      rate = Math.min(rate, clamp((OPENS - this.t) / (OPENS - HOLD), 0, 1));
      this.waited += dt * (1 - rate);
      this.round += dt * 1.8 * smooth(0, 0.7, this.waited);
    }
    this.rate = mix(this.rate, rate, Math.min(1, dt * 14));
    this.t += dt * (this.pack ? this.rate : rate);
    const { t } = this;
    if (this.turnsTo) seen.colour.value.lerp(this.turnsTo, 1 - Math.exp(-dt * 5));
    if (this.unwinds) {
      const u = this.unwinds;
      u.t = Math.min(1, u.t + dt / 1.15);
      this.round = mix(u.from, u.to, u.t * u.t * (3 - 2 * u.t));
      if (u.t >= 1) (this.round = 0), (this.unwinds = undefined);
    }

    // The old room: its lights go down, light comes through where books left, and the doors open.
    let shift: Matrix4 | undefined;
    // Behind you, it isn't drawn any more. It is cleared away when nothing moves: that takes a moment.
    const past = t > OPENS + 1.5;
    if (this.case && past) this.case.group.visible = this.case.flood.visible = false;
    if (this.case && !past) {
      const down = smooth(0.02, 0.5, t);
      books.home.homeDim.value = mix(1, this.from!.evening ? 0.5 : 0.3, down);
      const wait = this.pack ? 0 : 0.12 * Math.sin(this.round * 2.2);
      const leak = smooth(OPENS - 0.6, OPENS + 0.1, t) + wait * smooth(HOLD, OPENS, t);
      const s = clamp((t - OPENS) / 1.15, 0, 1);
      const open = 1.66 * s * s * (3 - 2 * s);
      const walk = smooth(OPENS + 0.12, OPENS + 1.5, t) ** 1.15;
      const eyes = this.eyesAtHome(walk);
      shift = eyes.clone().invert();
      this.case.group.matrix.multiplyMatrices(this.base, shift);
      this.case.group.updateMatrixWorld(true);
      this.case.set(t, leak, open, smooth(OPENS + 0.95, OPENS + 1.4, t), smooth(0.06, 0.42, t));
      if (this.shell) this.shell.group.visible = t > OPENS;
      books.shades.visible = t > OPENS && Boolean(this.pack);
      const flood = this.case.flood.material.uniforms;
      flood.much.value = 0.05 * leak + 0.3 * smooth(OPENS - 0.05, OPENS + 0.5, t) * (1 - smooth(OPENS + 0.55, OPENS + 1.5, t));
      flood.rays.value = 0.22;
      const wide = Math.max(...this.from!.outline.map((p) => p[0]));
      const tall = Math.max(...this.from!.outline.map((p) => p[1]));
      const o = Math.min(1, open);
      const a = this.v.set(this.case.seam, tall / 2, 0).applyMatrix4(this.case.group.matrix).applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix).clone();
      const b = this.v.set(this.case.seam + (wide / 2) * o, tall * 0.92, 0).applyMatrix4(this.case.group.matrix).applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix);
      flood.middle.value.set(clamp(a.x, -2, 2), clamp(a.y, -2, 2));
      flood.spread.value.set(Math.min(1.5, Math.abs(b.x - a.x)), Math.min(1.5, Math.abs(b.y - a.y)));
      this.case.flood.visible = flood.much.value > 0.003;
    } else {
      books.home.homeDim.value = 1;
      books.shades.visible = Boolean(this.pack);
    }
    seen.up.value = Math.max(0.35 * smooth(0.6, 1.4, t), smooth(OPENS - 0.1, OPENS + 0.6, t));

    let ends = 0;
    this.paths.forEach((path, n) => {
      const own = timeFor(path, this.t, this.waited, !this.pack);
      const t = this.how === 'again' ? Math.max(own, path.at[4]) : own; // nobody saw them leave
      sample(path, t, now);
      carried(now, this.round);
      const { stands } = this.cast[n];
      if (shift && stands && now.out < 1) {
        // One that is late goes with its bookcase as that comes nearer.
        const at = this.v.set(stands.x, stands.y, stands.z);
        const was = at.clone().applyMatrix4(this.homeAway);
        at.applyMatrix4(shift).sub(was).multiplyScalar(1 - now.out * now.out);
        for (let i = 0; i < 3; i++) now.p[i] += at.getComponent(i);
      }
      const p = this.v.set(...now.p).applyMatrix4(this.base);
      books.set(n, p, this.q.copy(now.q).premultiply(this.baseTurn), path.side && !now.out ? 1 : now.out, now.there, smooth(path.at[7], path.at[8], t), 1, now.open, now.bend);
      // Its lamp: on before it goes, off in the stream.
      books.light(n, stands && this.case ? smooth(0.03, 0.22, t - 0.25 * (path.at[0] - 0.36)) * (1 - smooth(path.at[1], path.at[2], t)) : 0);
      if (t >= path.land) ends++;
    });
    books.flush();
    if (ends > this.landed && this.pack) {
      const ms = performance.now();
      if (ms - this.lastTick > TICKS && ends / this.paths.length > 0.05) (this.lastTick = ms), tick(ends > this.paths.length * 0.97 ? 14 : 4);
      this.landed = ends;
    }
    const end = over(this.paths);
    if (t > end - 1.3) this.arrive();
    if (t >= end) {
      this.done = true;
      this.seen.up.value = 1;
      this.settle();
    }
  }

  /** The eyes: where they look, with what is left of a swing. */
  private look(dt: number) {
    const { goal, gaze, spin } = this;
    const { pack } = this;
    if (pack) {
      const { span } = pack.room;
      const drags = this.fingers.size > 0 && !this.hand;
      if (!drags && (Math.abs(spin.lon) > 0.5 || Math.abs(spin.lat) > 0.5)) {
        goal.lon += spin.lon * dt;
        goal.lat += spin.lat * dt;
        const slows = Math.exp(-dt * 4.2);
        spin.lon *= slows;
        spin.lat *= slows;
        const e = edges(span, this.width, this.height, goal.zoom, goal.lat);
        if (goal.lon < e.lon[0] - 2 || goal.lon > e.lon[1] + 2) spin.lon *= Math.exp(-dt * 20);
        this.moving = true;
      }
      if (!drags) {
        const back = held(goal, span, this.width, this.height);
        const k = 1 - Math.exp(-dt * 9);
        goal.lon += (back.lon - goal.lon) * k;
        goal.lat += (back.lat - goal.lat) * k;
        goal.zoom = back.zoom;
      }
    }
    const quick = this.calm ? 1 : 1 - Math.exp(-dt * (this.wanders ? 4.2 : this.fingers.size ? 30 : 11));
    let far = 0;
    for (const k of ['lon', 'lat', 'zoom'] as const) {
      const step = goal[k] - gaze[k];
      far = Math.max(far, Math.abs(step) * (k === 'zoom' ? 20 : 1));
      gaze[k] = Math.abs(step) < 0.002 ? goal[k] : gaze[k] + step * quick;
    }
    if (far > 0.004) this.moving = true;
    if (goal.zoom > 1.2 !== this.close) this.hooks.near((this.close = !this.close));

    // What the old room was seen with goes over into what the new one is seen with.
    const { width: w, height: h } = this;
    const full = this.lens * gaze.zoom;
    let [f, cx, cy] = [full, w / 2, h / 2];
    const { lay } = this;
    if (lay && !this.done && this.how === 'first' && this.t < LONGEST) {
      const k = smooth(OPENS + 0.05, OPENS + 1.35, this.t);
      [f, cx, cy] = [lay.f * (full / lay.f) ** k, mix(lay.cx, cx, k), mix(lay.cy, cy, k)];
    }
    const { camera } = this;
    const [n, z] = [0.03, 60];
    camera.projectionMatrix.set((2 * f) / w, 0, 1 - (2 * cx) / w, 0, 0, (2 * f) / h, (2 * cy) / h - 1, 0, 0, 0, -(z + n) / (z - n), (-2 * z * n) / (z - n), 0, 0, -1, 0);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const turn = turnOf(gaze);
    const eye = this.seen.eye.value;
    // Whoever turns their head moves their eyes a little too.
    const from = pack ? this.v.set(Math.sin((gaze.lon - pack.room.look[0]) / DEG) * 0.05, Math.sin((gaze.lat - pack.room.look[1]) / DEG) * 0.04, -0.12 * (1 - 1 / gaze.zoom)).applyQuaternion(this.q.setFromAxisAngle(UP, -gaze.lon / DEG)) : this.v.set(0, 0, 0);
    if (!this.done) from.multiplyScalar(this.t > OPENS + 1.5 ? 1 : 0);
    camera.matrix.makeRotationFromQuaternion(turn).setPosition(from.add(eye));
    camera.matrixWorld.copy(camera.matrix);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this.seen.ahead.value.set(0, 0, -1).applyQuaternion(turn);
    if (this.shell) this.shell.dots.value = f * this.ratio;
  }

  private draw() {
    this.renderer.render(this.scene, this.camera);
  }

  // --------------------------------------------------------------------------- a book to your hand

  /** Where a book in your hand is, and how much larger than it is: always as far from your eye, or it would look bent from close by. */
  private handAt(high: number, wide: number): { at: Vector3; grow: number } {
    const f = this.lens * this.gaze.zoom;
    // On a phone on its side the words stand beside it.
    const low = isLow(this.width, this.height);
    const [top, bottom] = low ? [8, 26] : [66, 178];
    const free = Math.max(180, this.height - top - bottom);
    const tall = Math.min(free * 0.94, (this.width * (low ? 0.3 : 0.66) * high) / wide, 460);
    const far = 0.6;
    return { at: new Vector3(low ? (-0.08 * this.width * far) / f : 0, (((bottom - top) / 2) * far) / f, -far), grow: (tall * far) / (high * f) };
  }

  bring(id: string) {
    const n = this.cast.findIndex((b) => b.id === id);
    if (n < 0 || !this.rest[n] || !this.done || this.hand?.n === n) return;
    this.touched = performance.now();
    const half = this.hand ? ((1 - this.hand.half) as 0 | 1) : 0;
    if (this.hand) this.putBack(true);
    for (const one of this.returning.filter((r) => r.half === half)) this.books.hold(one.n, 0), (one.has = false); // its half is for this one now
    const before = this.returning.find((r) => r.n === n);
    this.returning = this.returning.filter((r) => r.n !== n);
    this.hand = { n, half, t: before?.t ?? 0, goes: false, sharp: 0, has: false, since: performance.now() };
    this.turned = 0;
    this.point(undefined);
    this.books.home.handHas.value.setComponent(half, 0);
    this.books.hold(n, (half + 1) as 1 | 2);
    const mine = this.hand;
    void this.prints.toHand(n, half).then((at) => {
      if (at && (this.hand === mine || this.returning.includes(mine))) mine.has = true;
      this.wake();
    });
    tick(8);
    this.hooks.holds(id);
    this.wake();
  }

  putBack(next = false) {
    const { hand } = this;
    if (!hand) return;
    hand.goes = true;
    this.returning.push(hand);
    this.hand = undefined;
    if (!next) {
      tick(6);
      this.hooks.holds(undefined);
    }
    this.wake();
  }

  /** The one that stands beside it. */
  step(by: 1 | -1) {
    if (!this.hand) return;
    const at = this.order.indexOf(this.hand.n);
    this.bring(this.cast[this.order[(at + by + this.order.length) % this.order.length]].id);
  }

  private hands(dt: number) {
    const all = [...this.returning, ...(this.hand ? [this.hand] : [])];
    const dusk = this.seen.dusk;
    const goal = this.hand ? 1 : 0;
    if (Math.abs(dusk.value - goal) > 0.003) {
      dusk.value += (goal - dusk.value) * (1 - Math.exp(-dt * 6));
      this.moving = true;
    } else dusk.value = goal;
    if (!all.length) return;
    const pull = this.hand && this.fingers.size === 1 ? 0 : -this.turned * (1 - Math.exp(-dt * 10));
    if (Math.abs(pull) > 0.0005) (this.turned += pull), (this.moving = true);
    for (const h of all) {
      const was = h.t;
      h.t = clamp(h.t + (this.calm ? 1 : dt / COMES) * (h.goes ? -1.15 : 1), 0, 1);
      if (h.t !== was) this.moving = true;
      if (h.has && h.sharp < 1) {
        h.sharp = Math.min(1, h.sharp + dt * 5);
        this.books.home.handHas.value.setComponent(h.half, h.sharp);
        this.moving = true;
      }
      const rest = this.rest[h.n]!;
      const { high, thick, deep } = rest;
      const { at: before, grow } = this.handAt(high, deep);
      // First out of its row, then in an arc to your hand; it turns only when it is free.
      const s = h.t;
      const e = 1 - (1 - s) ** 3;
      const come = smooth(0.0, 1, s) * 0.35 + e * 0.65;
      const shown = this.places[h.n]!.on === 'stand';
      const out = new Vector3(shown ? 1 : 0, 0, shown ? 0 : 1).applyQuaternion(rest.q);
      const drawn = rest.p.clone().addScaledVector(out, Math.min(deep + 0.05, 0.24));
      drawn.y += 0.03;
      const at = before.setZ(before.z - (thick * grow) / 2).applyMatrix4(this.camera.matrixWorld);
      const [a, b, c] = [(1 - come) ** 2, 2 * come * (1 - come), come * come];
      const p = rest.p.clone().multiplyScalar(a).addScaledVector(drawn, b).addScaledVector(at, c);
      const facing = turnOf(this.gaze).multiply(quatOf([-QUARTER + 0.24 + this.turned, 0.02, 0]));
      const turn = smooth(0.12, 0.92, s);
      const q = rest.q.clone().slerp(facing, turn);
      this.books.set(h.n, p, q, 1, 1 - smooth(0.1, 0.6, s), 1 - smooth(0.05, 0.3, s), 1 + (grow - 1) * come);
      if (h.goes && h.t <= 0) {
        this.books.set(h.n, rest.p, rest.q, 1, 1);
        this.books.hold(h.n, 0);
        this.returning = this.returning.filter((r) => r !== h);
        tick(4);
      }
    }
    this.books.flush();
  }

  /** One is lit, for whoever goes along them with a keyboard, or is about to get it. */
  point(id: string | undefined, look = false) {
    const n = id === undefined ? undefined : this.cast.findIndex((b) => b.id === id);
    if (this.pointed !== undefined) this.books.light(this.pointed, 0);
    this.pointed = n === -1 ? undefined : n;
    if (this.pointed !== undefined) {
      this.books.light(this.pointed, 1);
      if (look) this.lookAt(this.pointed, Math.max(this.goal.zoom, this.closeTo(this.pointed)));
    }
    this.touch();
  }

  /** Where that book is, seen from the eye. */
  private wayOf(n: number): Gaze | undefined {
    const rest = this.rest[n];
    if (!rest) return undefined;
    const d = rest.p.clone().sub(this.seen.eye.value);
    return { lon: Math.atan2(d.x, -d.z) * DEG, lat: Math.atan2(d.y, Math.hypot(d.x, d.z)) * DEG, zoom: this.goal.zoom };
  }
  /** How near you go to look at that one. What stands right before you needs hardly any of that. */
  private closeTo(n: number) {
    const far = this.rest[n]!.p.distanceTo(this.seen.eye.value);
    return far < 2 && this.places[n]!.on === 'stand' ? 1.25 : closer(this.width, this.height, this.span, far);
  }
  private lookAt(n: number, zoom: number) {
    const way = this.wayOf(n);
    if (way && this.pack) this.goal = held({ ...way, zoom }, this.pack.room.span, this.width, this.height);
  }

  /** The eye wanders over the books, and one of them comes. */
  pick(id: string, by: string[]) {
    if (!this.done) return;
    this.putBack(true);
    this.hooks.holds(undefined);
    if (this.calm) return this.bring(id);
    const index = (one: string) => this.cast.findIndex((b) => b.id === one);
    const w = (this.wanders = { t: 0, next: 0, stops: [...by.map((one, i) => ({ n: index(one), at: i * 0.42 })), { n: index(id), at: by.length * 0.42 + 0.06 }, { at: by.length * 0.42 + 0.85 }] } as NonNullable<typeof this.wanders>);
    const run = () => {
      if (this.wanders !== w || this.gone) return;
      const stop = w.stops[w.next];
      const wait = w.stops[w.next + 1] ? (w.stops[w.next + 1].at - stop.at) * 1000 : 0;
      if (stop.n === undefined) {
        this.wanders = undefined;
        return this.bring(id);
      }
      this.point(this.cast[stop.n]?.id);
      this.lookAt(stop.n, this.closeTo(stop.n) * 0.85);
      tick(w.next === w.stops.length - 2 ? 14 : 5);
      w.next++;
      setTimeout(run, wait);
    };
    run();
  }

  // ----------------------------------------------------------------------------------- fingers

  private listen() {
    const { canvas } = this;
    const on = <K extends keyof HTMLElementEventMap>(what: K, then: (e: HTMLElementEventMap[K]) => void, passive = true) => canvas.addEventListener(what, then, { signal: this.off.signal, passive });
    on('pointerdown', (e) => {
      if (e.button) return;
      this.touch();
      canvas.toggleAttribute('data-closer', !this.hand && this.goal.zoom > 1); // whose a pinch is: lib/pinch.ts
      canvas.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY, x0: e.offsetX, y0: e.offsetY, t0: e.timeStamp, moved: false });
      this.spin = { lon: 0, lat: 0 };
      this.wanders = undefined;
      clearTimeout(this.lastTap?.timer); // it could be the second of two
      if (this.pack && !this.hand) {
        const e2 = edges(this.pack.room.span, this.width, this.height, this.goal.zoom, this.goal.lat);
        this.goal = { zoom: this.goal.zoom, lon: gives(pulled(this.gaze.lon, e2.lon), e2.lon), lat: gives(pulled(this.gaze.lat, e2.lat), e2.lat) };
      }
      if (this.fingers.size === 2) this.pinch = { apart: this.apart(), zoom: this.goal.zoom };
    });
    on('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      const [dx, dy] = [e.offsetX - f.x, e.offsetY - f.y];
      Object.assign(f, { x: e.offsetX, y: e.offsetY });
      if (!f.moved && Math.hypot(f.x - f.x0, f.y - f.y0) > TAP) f.moved = true;
      if (!f.moved || !this.pack || this.flies) return;
      this.touch();
      if (this.hand) return void (this.turned = clamp((f.x - f.x0) * 0.006, -0.9, 0.9));
      const { span } = this.pack.room;
      const scale = this.lens * this.goal.zoom;
      if (this.fingers.size === 2 && this.pinch) {
        const zoom = clamp(this.pinch.zoom * (this.apart() / this.pinch.apart), 0.92, NEAREST * 1.06);
        // What lies between the fingers stays there.
        const [mx, my] = this.between();
        const k = 1 / scale - 1 / (this.lens * zoom);
        this.goal = { zoom, lon: this.goal.lon + ((mx - this.width / 2) * k - dx / 2 / scale) * DEG, lat: this.goal.lat - ((my - this.height / 2) * k - dy / 2 / scale) * DEG };
        return;
      }
      const e2 = edges(span, this.width, this.height, this.goal.zoom, this.goal.lat);
      const by = DEG / scale;
      this.goal.lon = gives(pulled(this.goal.lon, e2.lon) - dx * by, e2.lon);
      this.goal.lat = gives(pulled(this.goal.lat, e2.lat) + dy * by, e2.lat);
      const ms = Math.max(8, e.timeStamp - (this.moves ?? e.timeStamp - 16));
      this.moves = e.timeStamp;
      const k = Math.min(1, ms / 40);
      this.spin = { lon: mix(this.spin.lon, (-dx * by * 1000) / ms, k), lat: mix(this.spin.lat, (dy * by * 1000) / ms, k) };
    });
    const up = (e: PointerEvent, taps: boolean) => {
      const f = this.fingers.get(e.pointerId);
      this.fingers.delete(e.pointerId);
      if (this.pinch) {
        if (!this.fingers.size) this.pinch = undefined;
        this.spin = { lon: 0, lat: 0 };
        return this.wake();
      }
      if (!f || !taps) return;
      this.touch();
      if (this.calm || (this.moves && e.timeStamp - this.moves > 70)) this.spin = { lon: 0, lat: 0 };
      this.moves = undefined;
      if (this.flies) return this.hurry();
      if (this.hand && f.moved) {
        const [dx, dy] = [f.x - f.x0, f.y - f.y0];
        if (Math.abs(dy) > FALLS && Math.abs(dy) > Math.abs(dx)) this.putBack();
        else if (Math.abs(dx) > SWIPE) this.step(dx < 0 ? 1 : -1);
        return;
      }
      if (!f.moved) this.tap(f.x, f.y, f.t0, e.timeStamp);
    };
    on('pointerup', (e) => up(e, true));
    on('pointercancel', (e) => up(e, false));
    on('wheel', (e) => {
      if (!this.pack || this.flies || this.hand) return;
      e.preventDefault();
      this.touch();
      this.nearer(Math.exp(-e.deltaY * 0.0022), e.offsetX, e.offsetY);
    }, false);
    on('keydown', (e) => {
      const step = 12 / this.goal.zoom;
      const does: Record<string, () => void> = {
        ArrowLeft: () => (this.hand ? this.step(-1) : (this.goal.lon -= step)),
        ArrowRight: () => (this.hand ? this.step(1) : (this.goal.lon += step)),
        ArrowUp: () => (this.goal.lat += step),
        ArrowDown: () => (this.hand ? this.putBack() : (this.goal.lat -= step)),
        '+': () => this.nearer(1.4),
        '=': () => this.nearer(1.4),
        '-': () => this.nearer(1 / 1.4),
        Escape: () => this.putBack(),
      };
      if (!does[e.key] || !this.pack || this.flies) return;
      e.preventDefault();
      does[e.key]();
      this.touch();
    }, false);
  }
  private moves?: number;
  private glided = 0;
  private stood?: Gaze;
  private close = false;

  private apart() {
    const [a, b] = [...this.fingers.values()];
    return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
  }
  private between(): [number, number] {
    const [a, b] = [...this.fingers.values()];
    return [(a.x + b.x) / 2, (a.y + b.y) / 2];
  }

  /** Comes nearer to a place on the screen, which stays where it is. */
  nearer(by: number, x = this.width / 2, y = this.height / 2, middle = false) {
    const f = this.lens;
    const zoom = clamp(this.goal.zoom * by, 1, NEAREST);
    if (this.goal.zoom < 1.05) this.stood = { ...this.goal };
    // Or it comes to the middle, for the most part.
    const k = 1 / (f * this.goal.zoom) - (middle ? 0.12 : 1) / (f * zoom);
    this.goal = held({ zoom, lon: this.goal.lon + (x - this.width / 2) * k * DEG, lat: this.goal.lat - (y - this.height / 2) * k * DEG }, this.pack!.room.span, this.width, this.height);
    this.wake();
  }

  private tap(x: number, y: number, began: number, at: number) {
    const before = this.lastTap;
    clearTimeout(before?.timer);
    this.lastTap = undefined;
    if (this.hand) {
      if (began - this.hand.since < COMES * 1000) return; // it is still on its way: somebody tapped once more
      const r = this.outlineOf(this.hand.n);
      return r && inside(x, y, r) ? this.hooks.open(this.cast[this.hand.n].id) : this.putBack();
    }
    if (before && began - before.t < TWICE && Math.hypot(x - before.x, y - before.y) < 30) {
      this.point(undefined);
      this.wake();
      return this.nearer(this.goal.zoom > 1.6 ? 1 / this.goal.zoom : 2.3, x, y);
    }
    if (this.glided > began - TWICE) return; // the second half of a double tap
    const { near: n, many } = this.under(x, y);
    // From far away nobody can point at one of so many: first you go there.
    if (n !== undefined && many > CROWD && this.goal.zoom < 1.5) {
      this.glided = at;
      this.goal = { ...this.goal, zoom: 1 };
      tick(5);
      return this.nearer(this.closeTo(n), x, y, true);
    }
    // Beside the books: back to the middle of the room.
    if (n === undefined) {
      this.lastTap = { t: at, x, y, timer: setTimeout(() => this.gone || this.hand || this.back(), TWICE) };
      return;
    }
    // It lights up at once; whether it was the first of two taps shows a moment later.
    this.point(this.cast[n].id);
    this.lastTap = { t: at, x, y, timer: setTimeout(() => this.gone || this.hand || this.bring(this.cast[n].id), TWICE) };
  }

  /** Away from what you stand close to. */
  back() {
    this.wanders = undefined;
    this.point(undefined);
    // To where you stood before, unless you have looked round since.
    const { stood, goal } = this;
    this.goal = held({ ...(stood && Math.abs(stood.lon - goal.lon) < 30 ? stood : goal), zoom: 1 }, this.span, this.width, this.height);
    this.wake();
  }

  /** The four corners on the screen of the side of a book that you see: its spine, or its cover. */
  private outlineOf(n: number): [number, number][] | undefined {
    const rest = this.rest[n];
    if (!rest) return undefined;
    const inHand = this.hand?.n === n;
    const cover = inHand || this.places[n]!.on === 'stand';
    let { p, q } = rest;
    let size = 1;
    if (inHand) {
      const { at, grow } = this.handAt(rest.high, rest.deep);
      size = grow;
      p = at.applyMatrix4(this.camera.matrixWorld);
      q = turnOf(this.gaze).multiply(quatOf([-QUARTER, 0, 0]));
    }
    const [t, h, d] = [rest.thick / 2, rest.high / 2, rest.deep / 2];
    const corners: [number, number, number][] = cover ? [[t, -h, d], [t, -h, -d], [t, h, -d], [t, h, d]] : [[-t, -h, d], [t, -h, d], [t, h, d], [-t, h, d]];
    const out: [number, number][] = [];
    for (const c of corners) {
      const v = new Vector3(...c).multiplyScalar(size).applyQuaternion(q).add(p).applyMatrix4(this.camera.matrixWorldInverse);
      if (v.z > -0.05) return undefined;
      v.applyMatrix4(this.camera.projectionMatrix);
      out.push([((v.x + 1) / 2) * this.width, ((1 - v.y) / 2) * this.height]);
    }
    return out;
  }

  /** The book under a finger, or the one nearest to it. */
  under(x: number, y: number): { near?: number; many: number } {
    let many = 0;
    let best: number | undefined;
    let least = REACH;
    let far = Infinity;
    this.rest.forEach((r, n) => {
      if (!r) return;
      const shape = this.outlineOf(n);
      if (!shape) return;
      const off = away(x, y, shape);
      if (off < REACH * 0.7) many += this.places[n]!.on === 'stand' ? CROWD * -1 : 1;
      const deep = r.p.distanceTo(this.seen.eye.value);
      if (off < least || (off === 0 && least === 0 && deep < far)) [best, least, far] = [n, off, deep];
    });
    return { near: best, many };
  }

  // ------------------------------------------------------------------------------------ leaving

  /** What is on the screen now, to show at once when somebody comes back. */
  snapshot(): HTMLCanvasElement | undefined {
    if (!this.done || this.gone || !this.pack || this.renderer.getContext().isContextLost()) return undefined;
    // Without the book in your hand: that is on its way to its own page.
    for (const { n } of [...this.returning, ...(this.hand ? [this.hand] : [])]) {
      const r = this.rest[n]!;
      this.books.set(n, r.p, r.q, 1, 1);
      this.books.hold(n, 0);
    }
    this.books.flush();
    this.seen.dusk.value = 0;
    this.draw();
    const copy = document.createElement('canvas');
    copy.width = this.canvas.width;
    copy.height = this.canvas.height;
    copy.getContext('2d')!.drawImage(this.canvas, 0, 0);
    return copy;
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.lastTap?.timer);
    this.off.abort();
    this.letGoOfHome();
    this.prints.dispose();
    this.books.dispose();
    this.shell?.dispose();
    this.pictures.forEach((p) => p.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** How much light falls on a white book there, by the picture of that. */
function brightness(light: ImageBitmap, { eye, span: { lon, lat }, lightMax }: Pack['room']): (p: Pose['p']) => number {
  const [w, h] = [200, 128];
  const draw = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })!;
  draw.drawImage(light, 0, 0, w, h);
  const { data } = draw.getImageData(0, 0, w, h);
  return ([x, y, z]) => {
    const [a, b] = [Math.atan2(x - eye[0], eye[2] - z) * DEG, Math.atan2(y - eye[1], Math.hypot(x - eye[0], z - eye[2])) * DEG];
    const at = (Math.round(clamp((lat[1] - b) / (lat[1] - lat[0]), 0, 1) * (h - 1)) * w + Math.round(clamp((a - lon[0]) / (lon[1] - lon[0]), 0, 1) * (w - 1))) * 4;
    const [r, g, l] = [0, 1, 2].map((k) => (data[at + k] / 255) ** 2.2 * lightMax);
    return Math.max(0.02, 0.3 * r + 0.6 * g + 0.1 * l);
  };
}

const UP = new Vector3(0, 1, 0);
const turnOf = ({ lon, lat }: Pick<Gaze, 'lon' | 'lat'>) => quatOf([-lon / DEG, lat / DEG, 0]);

/** From how a book stands on its shelf (the middle of its spine) to the middle of the book. */
export function standAt({ x, y, z, roll, yaw }: NonNullable<Cast['stands']>, deep: number): Pose {
  const q = quatOf([0, 0, roll]).multiply(new Quaternion().setFromAxisAngle(UP, yaw));
  const back = new Vector3(0, 0, -deep / 2).applyQuaternion(q);
  return { p: [x + back.x, y + back.y, z + back.z], e: turnsOf(q) };
}

const inside = (x: number, y: number, shape: [number, number][]) => away(x, y, shape) === 0;
/** How far a point is from a shape with straight sides; 0 when it is in it. */
export function away(x: number, y: number, shape: [number, number][]): number {
  let within = false;
  let least = Infinity;
  shape.forEach(([ax, ay], n) => {
    const [bx, by] = shape[(n + 1) % shape.length];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) within = !within;
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1), 0, 1);
    least = Math.min(least, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  });
  return within ? 0 : least;
}
