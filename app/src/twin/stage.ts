/**
 * The 3D view: a camera you move with your fingers, a room, its books, and one of them in hand.
 *
 * It draws only while something moves, so a phone in your hand stays cool.
 */
import { NeutralToneMapping, PerspectiveCamera, Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three';
import type { Id, Unit } from '../data/types';
import { asItIs, solidsOf, sorted, spacesOf, type Arrangement, type Order, type Plate, type Solid, type Space } from './arrange';
import { Books, type Atlas } from './books';
import { Hero, type HeroBook } from './hero';
import type { Time } from './light';
import { plainRoom } from './plain';
import { loadRoom, picture, type RoomModel } from './room';
import type { Library } from '../data/library';

export interface Hooks {
  /** A book was tapped, or the space next to it. */
  pick: (solid: Solid | undefined) => void;
  /** The book in hand was tapped. */
  open: () => void;
  /** The person moved something: hints can go. */
  touched: () => void;
}

export interface Shown {
  library: Library;
  unit: Unit;
  scene?: string;
  atlas?: Atlas;
  sheet?: string;
}

interface View {
  x: number;
  y: number;
  /** Distance to the front of the shelves. */
  d: number;
  yaw: number;
  pitch: number;
}

const MM = 0.001;
const NEAR = 0.42;
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(60, 1, 0.03, 40);
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private room?: RoomModel;
  private books?: Books;
  private hero?: Hero;
  private returning: Hero[] = [];
  private shown?: Shown;
  private spaces: Space[] = [];
  private arrangement?: Arrangement;
  private order: Order = 'real';
  private time: Time = 'day';
  private dusk = 0; // where the light is on its way from day (0) to evening (1)
  private view: View = { x: 1, y: 1.1, d: 4, yaw: 0, pitch: 0.05 };
  private goal: View = { ...this.view };
  private orbit = { yaw: 0, pitch: 0 };
  private speed = { x: 0, y: 0 };
  private width = 1;
  private height = 1;
  /** What the panels cover, in pixels. */
  private insets = { top: 0, bottom: 0 };
  private rest = { top: 0, bottom: 0 };
  private frame = 0;
  private last = 0;
  private ratio = 1;
  private slow = 0;
  private sharp = false;
  private gone = false;
  private loading = new AbortController();
  private readonly fingers = new Map<number, { x: number; y: number; x0: number; y0: number; t0: number; onBook: boolean }>();
  private lastTap = { t: 0, x: 0, y: 0 };
  private readonly plates: { el: HTMLElement; plate: Plate; wide: number }[] = [];
  private readonly off = new AbortController();

  constructor(private readonly canvas: HTMLCanvasElement, private readonly labels: HTMLElement, private readonly hooks: Hooks) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.listen();
  }

  // ----------------------------------------------------------------------------- what is shown

  /** Shows a bookcase in its room. Resolves when everything is there. */
  async show(shown: Shown, time: Time): Promise<void> {
    this.loading.abort();
    this.loading = new AbortController();
    const { signal } = this.loading;
    const { unit, library } = shown;
    const [room, sheet] = await Promise.all([
      shown.scene ? loadRoom(shown.scene, time, signal).catch((e: unknown) => (signal.aborted ? Promise.reject(e) : plainRoom(unit, signal))) : plainRoom(unit, signal),
      shown.sheet ? picture(shown.sheet, { colour: true, signal }).catch(() => undefined) : undefined,
    ]);
    if (signal.aborted || this.gone) return room.dispose();
    this.clear();
    this.shown = shown;
    this.room = room;
    const scale = (unit.width * MM) / room.unit.width;
    const tall = (unit.height * MM) / room.unit.height;
    room.group.scale.set(scale, tall, scale);
    for (const key of ['left', 'right', 'back', 'ceiling'] as const) room.bounds[key] *= key === 'ceiling' ? tall : scale;
    this.scene.add(room.group);
    this.spaces = spacesOf(unit);
    this.books = new Books(solidsOf(library, unit), room, { width: unit.width * MM, height: unit.height * MM }, sheet && shown.atlas, sheet, (s) => library.titleOf(s.item));
    this.scene.add(this.books.mesh);
    this.time = time;
    this.dusk = time === 'evening' ? 1 : 0;
    room.mood.evening.value = this.dusk;
    this.arrange(this.order, false);
    this.home(true);
    this.wake();
  }

  /** The books changed but the bookcase didn't: keep the camera and the room. */
  async refresh(shown: Shown) {
    const sheet = shown.sheet ? await picture(shown.sheet, { colour: true }).catch(() => undefined) : undefined;
    if (!this.room || this.gone) return;
    if (this.books) {
      this.scene.remove(this.books.mesh);
      this.books.dispose();
    }
    this.shown = shown;
    const { unit, library } = shown;
    this.books = new Books(solidsOf(library, unit), this.room, { width: unit.width * MM, height: unit.height * MM }, sheet && shown.atlas, sheet, (s) => library.titleOf(s.item));
    this.scene.add(this.books.mesh);
    this.arrange(this.order, false);
  }

  /** Sorts the books, or puts them back as they really stand. */
  arrange(order: Order, fly = true) {
    this.order = order;
    const { books, shown } = this;
    if (!books || !shown) return;
    this.release(true);
    const { library, unit } = shown;
    this.arrangement = order === 'real' ? asItIs(books.solids, unit) : sorted(library, books.solids, unit, order);
    books.arrange(this.arrangement.poses, performance.now(), fly && !this.calm);
    this.label(this.arrangement.plates);
    if (fly) this.home();
    this.wake();
  }

  /** Lights up the books that were found and brings them into view. */
  seek(found: Set<Id> | undefined, look = true) {
    this.books?.seek(found);
    if (found && look) this.frameBooks([...found]);
    this.wake();
  }

  async light(time: Time) {
    this.time = time;
    await this.room?.ready(time);
    this.wake();
  }

  /** Takes a book off the shelf and holds it up. */
  choose(book: HeroBook | undefined) {
    if (!book) return this.release();
    if (this.hero?.book.solid.id === book.solid.id) return;
    this.release(true);
    const slot = this.books?.poses.get(book.solid.id);
    if (!slot || !this.room) return;
    this.hero = new Hero(book, slot, this.room, () => this.wake());
    this.scene.add(this.hero.group);
    this.books?.takeOut(book.solid.id);
    this.goal = this.within({ x: slot.x, y: slot.y, d: 1.3, yaw: 0, pitch: 0.03 });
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

  setInsets(top: number, bottom: number) {
    this.insets = { top, bottom };
    this.goal = this.within(this.goal);
    this.wake();
  }

  /** The whole bookcase. */
  home(now = false) {
    if (!this.shown) return;
    const { width, height } = this.shown.unit;
    this.orbit.yaw = this.orbit.pitch = 0;
    this.goal = this.within({ x: (width * MM) / 2, y: (height * MM) / 2, d: 99, yaw: 0, pitch: 0.04 });
    if (now) {
      this.rest = { ...this.insets };
      // Come in from a little further, so you arrive in the room.
      this.view = this.calm ? { ...this.goal } : { ...this.goal, x: this.goal.x + 0.35, yaw: 0.3, pitch: 0.12 };
    }
    this.wake();
  }

  get isHome() {
    return this.goal.d > this.farthest() * 0.9;
  }

  private frameBooks(ids: Id[]) {
    const poses = ids.flatMap((id) => this.arrangement?.poses.get(id) ?? []);
    if (!poses.length) return;
    const [xs, ys] = [poses.map((p) => p.x), poses.map((p) => p.y)];
    const [w, h] = [Math.max(...xs) - Math.min(...xs) + 0.35, Math.max(...ys) - Math.min(...ys) + 0.4];
    this.orbit.yaw = this.orbit.pitch = 0;
    this.goal = this.within({
      x: (Math.max(...xs) + Math.min(...xs)) / 2,
      y: (Math.max(...ys) + Math.min(...ys)) / 2,
      d: Math.max(0.9, w / (2 * this.halfWide()), h / (2 * this.halfTall())),
      yaw: 0,
      pitch: 0.03,
    });
  }

  private frameShelf(space: Space, x: number) {
    const wide = space.right - space.left;
    const d = clamp((Math.min(wide, 0.95) * 1.06) / (2 * this.halfWide()), 0.95, 2);
    const middle = wide < 1 ? (space.left + space.right) / 2 : x;
    this.goal = this.within({ x: middle, y: (space.floor + space.tallest) / 2, d, yaw: 0, pitch: 0.03 });
    this.wake();
  }

  private halfTall = () => Math.tan((this.camera.fov * Math.PI) / 360) * this.free();
  private halfWide = () => Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
  /** The share of the height that the panels leave free. */
  private free = () => clamp(1 - (this.rest.top + this.rest.bottom) / this.height, 0.3, 1);

  private farthest() {
    if (!this.shown) return 4;
    const [w, h] = [this.shown.unit.width * MM, this.shown.unit.height * MM];
    const need = Math.max((w * 1.04) / (2 * this.halfWide()), (h * 1.1) / (2 * this.halfTall()));
    return Math.min(need, (this.room?.bounds.back ?? 4.5) - 0.12);
  }

  private farness(d: number) {
    return smooth(1.5, Math.max(2.2, this.farthest()), d);
  }

  /** Keeps the camera where there is something to see. */
  private within(v: View): View {
    if (!this.shown) return v;
    const [w, h] = [this.shown.unit.width * MM, this.shown.unit.height * MM];
    const d = clamp(v.d, NEAR, this.farthest());
    const far = this.farness(d);
    const span = (size: number, half: number, slack: number) => {
      const reach = half * d;
      return reach * 2 > size ? [size / 2 - slack, size / 2 + slack] : [reach - 0.12, size - reach + 0.12];
    };
    const [x0, x1] = span(w, this.halfWide(), 0.02 + 0.2 * far);
    const [y0, y1] = span(h, this.halfTall(), 0.02 + 0.1 * far);
    const turn = mix(0.05, 0.62, far);
    return { x: clamp(v.x, x0, x1), y: clamp(v.y, y0, y1), d, yaw: clamp(v.yaw, -turn, turn), pitch: clamp(v.pitch, mix(-0.03, -0.16, far), mix(0.06, 0.34, far)) };
  }

  /** Metres per pixel on the front of the shelves. */
  private scaleAt(d: number) {
    return (2 * d * Math.tan((this.camera.fov * Math.PI) / 360)) / this.height;
  }

  private placeCamera() {
    const { view, camera, orbit } = this;
    const [yaw, pitch] = [view.yaw + orbit.yaw, view.pitch + orbit.pitch];
    const out = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(view.d);
    const at = out.add(new Vector3(view.x, view.y, 0));
    const b = this.room?.bounds;
    if (b) {
      at.x = clamp(at.x, b.left + 0.16, b.right - 0.16);
      at.z = Math.min(at.z, b.back - 0.1);
      at.y = clamp(at.y, 0.18, b.ceiling - b.slope * at.x - 0.16);
    }
    camera.position.copy(at);
    camera.lookAt(view.x, view.y, 0);
    // The middle of what you see is the middle of the free part of the screen.
    const shift = (this.rest.bottom - this.rest.top) / 2;
    camera.setViewOffset(this.width, this.height, 0, shift, this.width, this.height);
    camera.updateMatrixWorld();
  }

  // ----------------------------------------------------------------------------------- drawing

  private wake() {
    if (this.frame || this.gone) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.frame = 0;
    const raw = now - this.last;
    const dt = Math.min(0.05, Math.max(0.001, raw / 1000));
    this.last = now;
    let moving = this.move(dt);
    moving = (this.books?.step(now, dt) ?? false) || moving;
    this.placeCamera();
    const room = this.free();
    for (const hero of [...this.returning, ...(this.hero ? [this.hero] : [])]) moving = hero.step(dt, this.camera, room) || moving;
    for (const hero of this.returning.filter((h) => h.progress <= 0)) {
      this.scene.remove(hero.group);
      hero.dispose();
      this.returning.splice(this.returning.indexOf(hero), 1);
      if (!this.hero) this.books?.takeOut(undefined);
    }
    const mood = this.room?.mood;
    if (mood) {
      const aim = this.time === 'evening' ? 1 : 0;
      if (this.dusk !== aim) {
        this.dusk = this.calm ? aim : clamp(this.dusk + Math.sign(aim - this.dusk) * dt * 0.75, 0, 1);
        mood.evening.value = this.dusk * this.dusk * (3 - 2 * this.dusk);
        moving = true;
      }
      const held = this.hero ?? this.returning.at(-1);
      if (held) mood.shade.value.set(held.slot.x, held.slot.y - 0.02, 0.42, 0.5 * held.progress);
      mood.aside.value = smooth(2.5, 1.7, this.view.d);
    }
    this.placePlates();
    this.renderer.render(this.scene, this.camera);
    // Slower than the screen: draw fewer pixels while moving, and all of them once at rest.
    if (moving) {
      this.slow = mix(this.slow, raw, 0.1);
      if (this.slow > 26 && this.ratio > 1) this.scaleTo(Math.max(1, this.ratio * 0.85));
      this.sharp = false;
      this.frame = requestAnimationFrame(this.tick);
    } else if (!this.sharp) {
      this.sharp = true;
      this.slow = 12;
      const full = Math.min(devicePixelRatio || 1, 2.5);
      if (this.ratio !== full) {
        this.scaleTo(full);
        this.renderer.render(this.scene, this.camera);
      }
    }
  };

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
      const slow = Math.exp(-dt * 4.2);
      speed.x *= slow;
      speed.y *= slow;
    }
    const k = this.calm ? 1 : 1 - Math.exp(-dt * (this.fingers.size ? 26 : 5.2));
    let far = 0;
    for (const key of ['x', 'y', 'd', 'yaw', 'pitch'] as const) {
      const step = this.goal[key] - view[key];
      view[key] += step * k;
      far = Math.max(far, Math.abs(step));
    }
    for (const key of ['top', 'bottom'] as const) {
      const step = this.insets[key] - this.rest[key];
      this.rest[key] += step * (1 - Math.exp(-dt * 7));
      if (Math.abs(step) > 0.5) far = 1;
      else this.rest[key] = this.insets[key];
    }
    return far > 0.0006;
  }

  // ------------------------------------------------------------------------------------ labels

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
      const still = Math.hypot(finger.x - finger.x0, finger.y - finger.y0) < 9;
      if (e.type === 'pointerup' && still && e.timeStamp - finger.t0 < 450 && !this.fingers.size) this.tap(finger.x, finger.y, e.timeStamp);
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
    on('webglcontextrestored' as 'click', () => this.wake());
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
    const m = this.scaleAt(this.goal.d);
    const far = this.farness(this.goal.d);
    this.goal = this.within({ ...this.goal, x: this.goal.x - dx * m, y: this.goal.y + dy * m, yaw: this.goal.yaw - dx * 0.0034 * far, pitch: this.goal.pitch + dy * 0.0016 * far });
  }

  private turn(dx: number, dy: number) {
    this.orbit.yaw = clamp(this.orbit.yaw - dx * 0.005, -1.05, 1.05);
    this.orbit.pitch = clamp(this.orbit.pitch + dy * 0.004, -0.35, 0.7);
  }

  private zoom(factor: number, x: number, y: number) {
    if (this.hero) return;
    const [m0, d] = [this.scaleAt(this.goal.d), clamp(this.goal.d / factor, NEAR, this.farthest())];
    const m1 = this.scaleAt(d);
    const middle = this.height / 2 - (this.rest.bottom - this.rest.top) / 2;
    if (factor < 1) {
      this.orbit.yaw *= factor;
      this.orbit.pitch *= factor;
    }
    this.goal = this.within({ ...this.goal, d, x: this.goal.x + (x - this.width / 2) * (m0 - m1), y: this.goal.y - (y - middle) * (m0 - m1) });
  }

  /** The point on the front of the shelves under a finger. */
  private pointAt(x: number, y: number): [number, number] | undefined {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), this.camera);
    const { origin, direction } = ray.ray;
    if (direction.z > -0.01) return undefined;
    const t = (-0.022 - origin.z) / direction.z;
    return [origin.x + direction.x * t, origin.y + direction.y * t];
  }

  private hitsHero(x: number, y: number): boolean {
    if (!this.hero || this.hero.progress < 0.6) return false;
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), this.camera);
    return ray.intersectObject(this.hero.group, true).length > 0;
  }

  private tap(x: number, y: number, when: number) {
    this.hooks.touched();
    if (this.hitsHero(x, y)) return this.hooks.open();
    const at = this.pointAt(x, y);
    const twice = when - this.lastTap.t < 320 && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 30;
    this.lastTap = { t: when, x, y };
    if (!at) return this.hooks.pick(undefined);
    const small = 1 / this.scaleAt(this.view.d) < 520; // pixels per metre: books too thin to hit
    if (small && !this.hero) {
      const space = this.spaces.find((s) => at[0] > s.left - 0.02 && at[0] < s.right + 0.02 && at[1] > s.floor - 0.02 && at[1] < s.tallest + 0.02);
      if (space) return this.frameShelf(space, at[0]);
      return this.hooks.pick(undefined);
    }
    const solid = this.books?.at(at[0], at[1], 9 * this.scaleAt(this.view.d));
    if (solid) return this.hooks.pick(solid);
    if (this.hero) return this.hooks.pick(undefined);
    if (twice) this.home();
    this.hooks.pick(undefined);
  }

  // -------------------------------------------------------------------------------------- rest

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h || (w === this.width && h === this.height)) return;
    const wasHome = this.isHome;
    [this.width, this.height] = [w, h];
    this.camera.aspect = w / h;
    // Wide enough for a bookcase on a narrow phone, without bending the edges.
    this.camera.fov = clamp((2 * Math.atan(Math.tan(0.325) / this.camera.aspect) * 180) / Math.PI, 40, 70);
    this.camera.updateProjectionMatrix();
    this.scaleTo(Math.min(devicePixelRatio || 1, 2.5));
    if (wasHome) this.home();
    else this.goal = this.within(this.goal);
    this.sharp = false;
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
    this.renderer.dispose();
  }
}
