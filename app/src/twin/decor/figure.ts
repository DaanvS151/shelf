/** A small stage for one ornament on its own page: turn it with a finger, tap it and see. */
import { evenly, type Three } from '../probes';
import { CanvasTexture, CustomToneMapping, EquirectangularReflectionMapping, Group, PerspectiveCamera, RepeatWrapping, Scene, SRGBColorSpace, Texture, Vector3, WebGLRenderer } from 'three';
import { tune } from '../hours';
import { moods, type Time } from '../light';
import { maker } from './index';
import { Kit, clamp, type Ornament, type Spec, type Where } from './kit';
import { Sounds } from './sound';

export interface FigureHooks {
  say: (text: string | undefined) => void;
  ready: () => void;
}

export class Figure {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 0.02, 30);
  private readonly sounds = new Sounds();
  private readonly table = new Group();
  private readonly off = new AbortController();
  private readonly lit: Texture[] = [];
  private readonly mood = moods();
  private kit?: Kit;
  private ornament?: Ornament;
  private frame = 0;
  private last = 0;
  private turn = 0;
  private tilt = 0;
  private spin = 0;
  private finger?: { x: number; y: number; x0: number; y0: number; t: number };
  private busy = false;

  constructor(private readonly canvas: HTMLCanvasElement, spec: Spec, private readonly hooks: FigureHooks, time: Time) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = CustomToneMapping; // the same colours as in the room, see light.ts
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.setClearColor(0, 0);
    this.scene.add(this.table);
    tune(this.mood, time === 'evening' ? 20 : 13);
    this.listen();
    void this.fill(spec);
    if (import.meta.env.DEV) Object.assign(window, { figure: this }); // to look at one moment of it (see advance)
  }

  /** Runs on by this many seconds at once, for looking at one moment. */
  advance(seconds: number) {
    cancelAnimationFrame(this.frame);
    for (let t = 0; t < seconds; t += 1 / 60) {
      this.last = 0;
      this.tick(1000 / 60, false);
    }
    this.last = 0;
    this.tick(1);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private async fill(spec: Spec) {
    const { mood } = this;
    const evening = mood.evening.value > 0.5;
    mood.around.value = evening ? this.studio(['#6d5a4a', '#4a3b33', '#1c1a1c'], '#ffd9a0') : this.studio(['#f4f7fb', '#8fa3b5', '#2e3b46'], '#ffffff');
    // A window on the left by day, a lamp on the right in the evening, and a table that throws a little back.
    const sides: Three[] = evening
      ? [[1, 0.6, 0.32], [0.3, 0.2, 0.15], [0.9, 0.58, 0.34], [0.2, 0.12, 0.08], [0.85, 0.55, 0.32], [0.2, 0.16, 0.16]]
      : [[0.4, 0.44, 0.5], [1, 1.02, 1.05], [1, 1.03, 1.08], [0.25, 0.25, 0.26], [0.8, 0.82, 0.85], [0.3, 0.33, 0.38]];
    const light = evenly(sides);
    this.lit.push(light);
    mood.probes.value = light;
    const way = new Vector3(evening ? 1.1 : -1.4, 1.6, evening ? 1.5 : 2.2).normalize();
    const where: Where = { mood, unit: { width: 1, height: 1 }, towards: () => way, alone: true };
    const kit = new Kit(where, this.sounds, matchMedia('(prefers-reduced-motion: reduce)').matches, (text) => this.hooks.say(text));
    this.kit = kit;
    try {
      const make = await maker(spec.kind);
      if (this.off.signal.aborted) return;
      const ornament = await make(spec, kit);
      if (this.off.signal.aborted) return;
      this.ornament = ornament;
      this.table.add(ornament.group);
      this.resize();
      this.wake();
      this.hooks.ready();
    } catch (error) {
      if (!this.off.signal.aborted) console.warn(spec.kind, error);
    }
  }

  /** What shiny things mirror here: a pale ceiling, a window on the left and a dark floor. */
  private studio([top, middle, low]: string[], window: string): Texture {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [256, 128];
    const pen = canvas.getContext('2d')!;
    const sky = pen.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0, top);
    sky.addColorStop(0.5, middle);
    sky.addColorStop(1, low);
    pen.fillStyle = sky;
    pen.fillRect(0, 0, 256, 128);
    pen.filter = 'blur(5px)';
    pen.fillStyle = window;
    pen.fillRect(150, 24, 34, 40);
    pen.fillRect(60, 30, 14, 34);
    const texture = new CanvasTexture(canvas);
    texture.mapping = EquirectangularReflectionMapping;
    texture.wrapS = RepeatWrapping;
    this.lit.push(texture);
    return texture;
  }

  play() {
    if (!this.ornament) return;
    this.busy = true;
    this.ornament.play();
    this.wake();
  }

  private wake() {
    if (this.frame || this.off.signal.aborted) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  private tick = (now: number, draw = true) => {
    this.frame = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    const { ornament, camera } = this;
    if (!ornament) return;
    if (!this.finger) {
      this.turn += this.spin * dt;
      this.spin *= Math.exp(-dt * 2.6);
      if (Math.abs(this.spin) < 0.25) this.turn += (Math.round(this.turn / (Math.PI * 2)) * Math.PI * 2 - this.turn) * (1 - Math.exp(-dt * 2.4));
      this.tilt += -this.tilt * (1 - Math.exp(-dt * 3));
    }
    const { view, size } = ornament;
    const [w, h, d] = size;
    const middle = view ? 0 : h * 0.5;
    const pitch = (view?.pitch ?? 0.12) + this.tilt;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    // Room round it, for whatever it is about to do.
    const away = Math.max((h * (view ? 0.6 : 0.86)) / half, (Math.hypot(w, d) * (view ? 0.66 : 0.8)) / (half * camera.aspect)) + d / 2;
    camera.position.set(0, middle + Math.sin(pitch) * away, Math.cos(pitch) * away);
    camera.lookAt(0, middle + (view ? 0 : h * 0.12), 0);
    camera.updateMatrixWorld();
    this.table.rotation.y = this.turn + (view?.yaw ? -view.yaw : -0.32);
    this.table.updateMatrixWorld();
    const moving = ornament.step(dt, { camera, evening: this.mood.evening.value });
    if (!moving) this.busy = false;
    if (!draw) return;
    this.renderer.render(this.scene, camera);
    const settled = !this.finger && Math.abs(this.spin) < 0.02 && Math.abs(this.tilt) < 0.002 && Math.abs(Math.sin(this.turn / 2)) < 0.001;
    if (moving || this.busy || !settled) this.frame = requestAnimationFrame((next) => this.tick(next));
  };

  private listen() {
    const { canvas } = this;
    const { signal } = this.off;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.finger = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp };
      this.spin = 0;
      this.wake();
    }, { signal });
    canvas.addEventListener('pointermove', (e) => {
      const f = this.finger;
      if (!f) return;
      const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
      [f.x, f.y] = [e.clientX, e.clientY];
      this.turn += dx * 0.012;
      this.tilt = clamp(this.tilt + dy * 0.004, -0.25, 0.8);
      this.spin = this.spin * 0.6 + dx * 0.012 * 60 * 0.4;
      this.wake();
    }, { signal });
    const up = (e: PointerEvent) => {
      const f = this.finger;
      this.finger = undefined;
      if (f && e.type === 'pointerup' && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) < 9 && e.timeStamp - f.t < 450) this.play();
      this.wake();
    };
    canvas.addEventListener('pointerup', up, { signal });
    canvas.addEventListener('pointercancel', up, { signal });
    canvas.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      this.play();
    }, { signal });
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(canvas);
    signal.addEventListener('abort', () => observer.disconnect());
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2.5));
    this.renderer.setSize(w, h, false);
    this.wake();
  }

  dispose() {
    this.off.abort();
    cancelAnimationFrame(this.frame);
    this.ornament?.stop?.();
    this.kit?.dispose();
    this.sounds.dispose();
    this.lit.forEach((t) => t.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // a phone has only a few of these, and would take the one of the room
  }
}
