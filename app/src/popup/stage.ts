/** The book on the table: it opens, its leaves turn, and what is between them stands up. */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene as World, ShadowMaterial, SRGBColorSpace,
  Texture, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { cut, type Ring } from './cut';
import { dice } from './draw';
import { Fall } from './falls';
import { fold, openness, type Fold } from './fold';
import { ATTRIBUTES, cornerOf, grainOf, MOST_PARTS, MOST_SHEETS, nothingYet, paper, shade, type Now } from './paper';
import type { Card, Layer, Scene } from './scene';

const HALF = 0.05; // how thick each half of the shut book is; a page is 1 wide
const BOARD = 0.022;
const OVER = 0.03; // the boards stick out
const { PI } = Math;
const [LOW, STEEP] = [0.16, 1.15]; // how far you can look at it from the side and from above
const LIES = '#241d2b'; // the dark around a book that is shut

export interface Book {
  /** Of the cover: high for each wide. */
  tall: number;
  cover?: HTMLImageElement | HTMLCanvasElement;
  cloth: string;
}
export interface Hooks {
  /** Another opening lies in front of them; 0 is the shut book. */
  at?: (n: number) => void;
  /** Somebody touched the sun or the moon. */
  sun?: (n: number) => void;
  /** A leaf turns, paper lands, something is touched. */
  sound?: (what: 'turn' | 'land' | 'touch', much: number) => void;
}

interface Standing {
  layer: Layer;
  fold: Fold;
  lag: number;
  goes: number;
  shines: { card: Card; halo: Mesh<PlaneGeometry, MeshBasicMaterial> }[];
}
interface Spread {
  scene: Scene;
  now: Now;
  sheet: Mesh;
  standing: Standing[];
  parts: string[];
  /** How fast each part moves that was touched. */
  hops: number[];
  pages: [Mesh, Mesh];
  fall?: Fall;
  all: Group;
  kept: { dispose(): void }[];
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

let halo: Texture | undefined;
/** A soft round light. */
function haloOf(): Texture {
  if (halo) return halo;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  const ring = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 0.9], [0.12, 0.55], [0.3, 0.22], [0.6, 0.06], [1, 0]]) ring.addColorStop(at, `rgba(255,255,255,${a})`);
  pen.fillStyle = ring;
  pen.fillRect(0, 0, 128, 128);
  return (halo = new CanvasTexture(canvas));
}

/** A table of old boards, as far as the lamp reaches: white where the light falls, so that the evening can give it its colour. */
let boards: Texture | undefined;
function tableOf(): Texture {
  if (boards) return boards;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  const d = dice('table');
  pen.lineCap = 'round';
  const high = size / 11;
  for (let row = 0; row < 11; row++) {
    const y = row * high;
    const v = 176 + d() * 44;
    pen.fillStyle = `rgb(${v},${v * 0.98},${v * 0.95})`;
    pen.fillRect(0, y, size, high);
    // The grain runs along, and round a knot here and there.
    const knot = [d() * size, y + high * (0.3 + d() * 0.4), 26 + d() * 40];
    for (let n = 0; n < 34; n++) {
      const at = y + 2 + d() * (high - 4);
      pen.strokeStyle = d() < 0.62 ? `rgba(40,26,24,${0.05 + d() * 0.13})` : `rgba(255,248,235,${0.05 + d() * 0.1})`;
      pen.lineWidth = 0.6 + d() * 1.5;
      pen.beginPath();
      for (let x = -10; x <= size + 10; x += 22) {
        const near = Math.exp(-(((x - knot[0]) / knot[2]) ** 2)) * 13 * Math.sign(at - knot[1]);
        const up = Math.min(y + high - 1, Math.max(y + 1, at + near + Math.sin(x * 0.008 + n) * 2.2));
        if (x < 0) pen.moveTo(x, up);
        else pen.lineTo(x, up);
      }
      pen.stroke();
    }
    pen.fillStyle = 'rgba(16,10,14,0.6)';
    pen.fillRect(0, y, size, 2.2);
    pen.fillStyle = 'rgba(255,248,235,0.16)';
    pen.fillRect(0, y + 2.2, size, 1.4);
  }
  // Only as far as the light goes.
  pen.globalCompositeOperation = 'destination-in';
  const ring = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, a] of [[0, 1], [0.18, 0.86], [0.36, 0.5], [0.6, 0.17], [0.82, 0.04], [1, 0]]) ring.addColorStop(at, `rgba(0,0,0,${a})`);
  pen.fillStyle = ring;
  pen.fillRect(0, 0, size, size);
  boards = new CanvasTexture(canvas);
  boards.colorSpace = SRGBColorSpace;
  boards.anisotropy = 8;
  return boards;
}

export class Stage {
  readonly renderer: WebGLRenderer;
  private readonly world = new World();
  private readonly camera = new PerspectiveCamera(30, 1, 0.1, 40);
  private readonly key = new DirectionalLight('#fff', 3);
  private readonly sky = new HemisphereLight('#fff', '#888', 1);
  private readonly fire = new PointLight('#ffb060', 0, 3, 1.6);
  /** From behind, as if through the paper: it runs along every cut edge. */
  private readonly rim = new DirectionalLight('#fff', 1);
  private readonly spreads: Spread[] = [];
  private readonly front = new Group();
  private readonly spine: Mesh;
  private pool!: MeshBasicMaterial;
  private readonly behind = new Color(LIES);
  private readonly kept: { dispose(): void }[] = [];
  private frame = 0;
  private last = 0;
  private time = 0;
  private gone = false;
  /** 0 shut, 1 the first opening, 2 the second. */
  at = 0;
  private goal = 0;
  private told = 0;
  private speed = 0;
  private finger?: { x: number; y: number; at: number; pitch: number; way?: 'turn' | 'look'; when: number; moved: number };
  private pitch = 0.38;
  private pitchGoal = 0.38;
  private readonly tilt = { yaw: 0, pitch: 0, yawGoal: 0, pitchGoal: 0, base: undefined as [number, number] | undefined };
  private size = { width: 1, height: 1, ratio: 1 };
  private slow = 0;
  /** An opening that is folded down to be changed for the same one at another time of day. */
  private swap?: { n: number; scene: Scene; done: boolean };
  /** How much of the screen belongs to the buttons above it and to the words below it. */
  private room = { head: 0, foot: 0.24, aside: 0 };

  constructor(readonly canvas: HTMLCanvasElement, readonly book: Book, private readonly hooks: Hooks = {}, readonly calm = false) {
    const r = (this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = NeutralToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    const { key, world } = this;
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.5, far: 8 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.006;
    key.shadow.radius = 5;
    key.position.set(-1.5, 3, 2.1);
    key.target.position.set(0, 0.3, 0);
    world.background = this.behind;
    this.rim.position.set(1.6, 2.2, -2.4);
    world.add(key, key.target, this.sky, this.fire, this.rim);
    this.table();
    this.spine = this.binding();
    this.pose(0);
  }

  private keep<T extends { dispose(): void }>(thing: T, by = this.kept): T {
    by.push(thing);
    return thing;
  }

  /** Dark, with a pool of light where the book lies. */
  private table() {
    const flat = this.keep(new PlaneGeometry(9, 9));
    this.pool = this.keep(new MeshBasicMaterial({ map: tableOf(), transparent: true, depthWrite: false, toneMapped: false }));
    const pool = new Mesh(flat, this.pool);
    const dark = this.keep(new ShadowMaterial({ opacity: 0.4 }));
    // Some browsers refuse it with a uniform that is called the same as what three.js calls the colour of a corner.
    dark.onBeforeCompile = (shader) => void (shader.fragmentShader = shader.fragmentShader.replace('uniform vec3 color;', '').replace('vec4( color,', 'vec4( vec3( 0.0 ),'));
    const shadow = new Mesh(flat, dark);
    pool.position.y = -0.004;
    shadow.position.y = -0.001;
    shadow.receiveShadow = true;
    for (const m of [pool, shadow]) m.rotation.x = -PI / 2;
    this.world.add(pool, shadow);
  }

  /** The boards, the paper between them, and the spine. */
  private binding(): Mesh {
    const { tall, cover, cloth } = this.book;
    const cloths = this.keep(new MeshStandardMaterial({ color: cloth, roughness: 0.8, map: grainOf() }));
    const edges = this.keep(new MeshStandardMaterial({ color: '#efe6d3', roughness: 1, map: this.leafEdges() }));
    const board = this.keep(new BoxGeometry(1 + OVER, BOARD, tall + OVER * 2));
    const block = this.keep(new BoxGeometry(1, HALF - BOARD, tall));
    const half = (into: Group, down: 1 | -1) => {
      const b = new Mesh(board, cloths);
      b.position.set((1 + OVER) / 2, down * (HALF - BOARD / 2), 0);
      const p = new Mesh(block, edges);
      p.position.set(0.5, (down * (HALF - BOARD)) / 2, 0);
      for (const m of [b, p]) m.castShadow = m.receiveShadow = true;
      into.add(b, p);
    };
    const back = new Group();
    back.position.y = HALF;
    half(back, -1);
    this.world.add(back);
    this.front.position.y = HALF;
    half(this.front, 1);
    if (cover) {
      const face = new Mesh(this.keep(new PlaneGeometry(1 + OVER, tall + OVER * 2)), this.keep(new MeshStandardMaterial({ roughness: 0.6 })));
      face.rotation.x = -PI / 2;
      face.position.set((1 + OVER) / 2, HALF + 0.0015, 0);
      face.receiveShadow = true;
      const image = cover instanceof HTMLCanvasElement ? new CanvasTexture(cover) : new Texture(cover);
      image.needsUpdate = true;
      image.colorSpace = SRGBColorSpace;
      image.anisotropy = 8;
      (face.material as MeshStandardMaterial).map = this.keep(image);
      this.front.add(face);
    }
    this.world.add(this.front);
    const spine = new Mesh(this.keep(new BufferGeometry()), this.keep(new MeshStandardMaterial({ color: cloth, roughness: 0.8, side: DoubleSide })));
    spine.castShadow = true;
    spine.frustumCulled = false;
    this.world.add(spine);
    return spine;
  }

  private leafEdges(): Texture {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [4, 64];
    const pen = canvas.getContext('2d')!;
    const d = dice('edges');
    for (let y = 0; y < 64; y++) {
      const v = 200 + d() * 55;
      pen.fillStyle = `rgb(${v},${v},${v})`;
      pen.fillRect(0, y, 4, 1);
    }
    return this.keep(new CanvasTexture(canvas));
  }

  /** Puts the scenes between the covers, one a moment, so that whatever moves goes on. Gives false when the book has gone meanwhile. */
  async fill(scenes: Scene[]): Promise<boolean> {
    for (const [n, scene] of scenes.entries()) {
      await new Promise((done) => setTimeout(done, 16));
      if (this.gone) return false;
      this.spreads[n] = this.spread(scene, n);
    }
    // Ready to be drawn before it is: the first leaf would stick otherwise.
    for (const s of this.spreads) s.all.visible = true;
    await this.renderer.compileAsync(this.world, this.camera).catch(() => {});
    if (!this.gone) this.pose(0);
    return !this.gone;
  }
  get count() {
    return this.spreads.length;
  }

  private spread(scene: Scene, n: number): Spread {
    const { tall } = this.book;
    const kept: Spread['kept'] = [];
    const now = nothingYet(scene.light.dark);
    const all = new Group();
    all.position.y = HALF;
    // Each faces up when it lies open, or it would throw a shadow on itself.
    const flat = [1, -1].map((up) => this.keep(new PlaneGeometry(0.985, tall * 0.985).rotateX((-PI / 2) * up).translate(0.4925, 0, 0), kept));
    const pages = [-1, 1].map((side) => {
      const page = new Mesh(flat[side < 0 ? 1 : 0], this.keep(new MeshStandardMaterial({ map: this.painted(scene, side as 1 | -1, n, kept), roughness: 0.95, side: DoubleSide }), kept));
      page.receiveShadow = page.castShadow = true;
      all.add(page);
      return page;
    }) as Mesh[] as [Mesh, Mesh];

    // Every card of every fold goes into one shape, and each corner knows how it moves (paper.ts).
    const parts: string[] = [];
    const [places, corners]: [number[][], [number[], number][]] = [[], []];
    let count = 0;
    const standing = scene.layers.slice(0, MOST_SHEETS / 2).map((layer, k): Standing => {
      const shines: Standing['shines'] = [];
      for (const card of layer.cards) {
        const word = card.part ?? '';
        let part = parts.indexOf(word);
        if (part < 0) part = parts.length < MOST_PARTS ? parts.push(word) - 1 : 0;
        // What stands out from a fold that comes towards you opens at the crease: there both halves are a little wider.
        const gap = layer.way < 0 ? Math.max(0, card.lift ?? 0) / Math.tan(layer.wing) : 0;
        const { left, right } = cut(card.shapes, card.thick, gap);
        for (const [side, half] of [left, right].entries()) {
          if (!half.length) continue;
          places.push(half);
          corners.push([cornerOf(card, part, k * 2 + side), half.length / 6]);
          count += half.length / 6;
        }
        if (card.shine) {
          // It lies along the sheet: one that faces you would be cut by the paper that leans back.
          const { wide, colour } = card.shine;
          const glow = this.keep(new MeshBasicMaterial({ map: haloOf(), color: colour, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, side: DoubleSide }), kept);
          const halo = new Mesh(this.keep(new PlaneGeometry(wide, wide), kept), glow);
          all.add(halo);
          shines.push({ card, halo });
        }
      }
      return { layer, fold: { left: now.sheets.value[k * 2], right: now.sheets.value[k * 2 + 1] }, lag: 0, goes: 0, shines };
    });
    const [position, normal, uv] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2)];
    const more = ATTRIBUTES.map(([, size]) => new Float32Array(count * size));
    let c = 0;
    places.forEach((half, k) => {
      const [values] = corners[k];
      for (let i = 0; i < half.length; i += 6, c++) {
        for (let v = 0; v < 3; v++) {
          position[c * 3 + v] = half[i + v];
          normal[c * 3 + v] = half[i + 3 + v];
        }
        uv[c * 2] = half[i] + k * 0.37;
        uv[c * 2 + 1] = half[i + 1] + k * 0.61;
        for (let a = 0, from = 0; a < ATTRIBUTES.length; from += ATTRIBUTES[a++][1]) for (let v = 0; v < ATTRIBUTES[a][1]; v++) more[a][c * ATTRIBUTES[a][1] + v] = values[from + v];
      }
    });
    const geometry = this.keep(new BufferGeometry(), kept);
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('normal', new BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    ATTRIBUTES.forEach(([name, size], a) => geometry.setAttribute(name, new BufferAttribute(more[a], size)));
    const sheet = new Mesh(geometry, this.keep(paper(now), kept));
    sheet.customDepthMaterial = this.keep(shade(now), kept);
    sheet.frustumCulled = false;
    sheet.castShadow = sheet.receiveShadow = true;
    all.add(sheet);
    const fall = scene.falls && !this.calm ? this.keep(new Fall(scene.falls, `${n}`), kept) : undefined;
    if (fall) all.add(fall.mesh);
    all.visible = false;
    this.world.add(all);
    return { scene, now, sheet, standing, parts, hops: parts.map(() => 0), pages, fall, all, kept };
  }

  /** The page under it all: a border of plain paper, and the ground. */
  private painted(scene: Scene, side: 1 | -1, n: number, kept: Spread['kept']): Texture {
    const { tall } = this.book;
    const [w, h] = [512, Math.round(512 * tall)];
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [w, h];
    const pen = canvas.getContext('2d')!;
    const { colour, far, drawn } = scene.ground;
    pen.fillStyle = '#f3ead8';
    pen.fillRect(0, 0, w, h);
    const d = dice(`${n}${colour}${side}`);
    pen.save();
    // x from the spine outwards, on either page.
    const edge = 26;
    pen.beginPath();
    pen.moveTo(0, edge);
    pen.lineTo(w - edge, edge);
    pen.lineTo(w - edge, h - edge);
    pen.lineTo(0, h - edge);
    pen.closePath();
    pen.clip();
    const wash = pen.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, far);
    wash.addColorStop(0.75, colour);
    pen.fillStyle = wash;
    pen.fillRect(0, 0, w, h);
    pen.lineCap = 'round';
    const stroke = (light: boolean, a: number) => (pen.strokeStyle = light ? `rgba(255,250,235,${a})` : `rgba(20,20,40,${a})`);
    if (drawn === 'waves' || drawn === 'sand' || drawn === 'snow')
      for (let y = 40; y < h; y += drawn === 'waves' ? 26 : 38) {
        stroke(drawn !== 'snow', drawn === 'waves' ? 0.28 : 0.16);
        pen.lineWidth = drawn === 'waves' ? 3 : 5;
        pen.beginPath();
        const p = d() * 7;
        for (let x = 0; x <= w; x += 8) pen.lineTo(x, y + Math.sin(x / (drawn === 'waves' ? 22 : 70) + p) * (drawn === 'waves' ? 5 : 8));
        pen.stroke();
      }
    if (drawn === 'grass')
      for (let k = 0; k < 260; k++) {
        const [x, y] = [d() * w, d() * h];
        stroke(d() < 0.5, 0.14);
        pen.lineWidth = 3;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x + (d() - 0.5) * 10, y - 8 - d() * 12);
        pen.stroke();
      }
    if (drawn === 'boards')
      for (let x = 0; x < w; x += 58) {
        stroke(false, 0.3);
        pen.lineWidth = 3;
        pen.beginPath();
        pen.moveTo(x, 0);
        pen.lineTo(x, h);
        const y = d() * h;
        pen.moveTo(x, y);
        pen.lineTo(x + 58, y);
        pen.stroke();
      }
    if (drawn === 'tiles')
      for (let y = 0, row = 0; y < h; y += 72, row++)
        for (let x = 0, col = 0; x < w; x += 72, col++) {
          pen.fillStyle = (row + col) % 2 ? 'rgba(255,250,235,0.13)' : 'rgba(20,20,40,0.1)';
          pen.fillRect(x + 1, y + 1, 70, 70);
        }
    if (drawn === 'stones')
      for (let y = -10; y < h; y += 46)
        for (let x = -d() * 60; x < w; ) {
          const wide = 44 + d() * 62;
          pen.fillStyle = `rgba(${d() < 0.5 ? '255,250,235' : '20,20,40'},${0.05 + d() * 0.1})`;
          pen.beginPath();
          pen.roundRect(x + 3, y + 3 + d() * 4, wide - 6, 38 - d() * 5, 13);
          pen.fill();
          x += wide;
        }
    if (drawn === 'path') {
      // From the front it winds over both pages to where the land begins, narrower and narrower.
      const steps = Array.from({ length: 41 }, (_, k) => {
        const t = k / 40;
        return { x: side * w * (0.42 * (1 - t) ** 1.2 * Math.cos(t * 5.2) + 0.03), y: h * (1 - t), half: 74 - 52 * t };
      });
      pen.fillStyle = 'rgba(255,240,205,0.5)';
      pen.beginPath();
      steps.forEach((s) => pen.lineTo(s.x - s.half, s.y));
      steps.reverse().forEach((s) => pen.lineTo(s.x + s.half, s.y));
      pen.fill();
    }
    for (const flat of scene.ground.flat ?? []) {
      pen.fillStyle = flat.colour;
      for (const { ring, holes = [] } of flat.shapes) {
        pen.beginPath();
        for (const one of [ring, ...holes]) {
          one.forEach(([x, z], k) => (k ? pen.lineTo(side * x * w, h * (0.5 + z / tall)) : pen.moveTo(side * x * w, h * (0.5 + z / tall))));
          pen.closePath();
        }
        pen.fill('evenodd');
      }
    }
    const { rug } = scene.ground;
    if (rug) {
      // Half of it on either page, a rim round it and threads along it.
      const [long, half, mid] = [w * rug.wide, h * 0.5 * rug.deep, h * (rug.at ?? 0.6)];
      const outline = (less: number) => {
        pen.beginPath();
        if (rug.round) pen.ellipse(0, mid, long - less, half - less, 0, 0, 7);
        else pen.rect(-long + less, mid - half + less, 2 * (long - less), 2 * (half - less));
        pen.fill();
      };
      for (const [colour, less] of [[rug.edge, 0], [rug.colour, 12], [rug.edge, 26], [rug.colour, 31]] as const) {
        pen.fillStyle = colour;
        outline(less);
      }
      pen.clip();
      for (let y = mid - half; y < mid + half; y += 7) {
        stroke(d() < 0.5, 0.07);
        pen.lineWidth = 2;
        pen.beginPath();
        pen.moveTo(0, y);
        pen.lineTo(long, y);
        pen.stroke();
      }
    }
    pen.restore();
    const map = this.keep(new CanvasTexture(canvas), kept);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    map.flipY = side > 0; // the left page was turned over
    return map;
  }

  /** Puts everything where the pages say. */
  private pose(dt: number) {
    const { at, spreads, front, swap } = this;
    // Leaf n lies on the right until the book is further than n. The cover is leaf 0.
    const angle = spreads.map((_, n) => PI * clamp(at - n, 0, 1));
    if (!angle.length) angle.push(PI * clamp(at, 0, 1));
    angle.push(0);
    front.rotation.z = angle[0];
    this.bend(angle[0]);
    let [much, soft, total, glow] = [0, 0, 0, 0];
    const lights = [new Color(0), new Color(0), new Color(0), new Color(0)];
    const pour = (from: (keyof Scene['light'])[] | string[], w: number) => lights.forEach((c, k) => c.add(tint.set(from[k] as string).multiplyScalar(w)));
    this.fire.intensity = 0;
    spreads.forEach((s, n) => {
      const [left, right] = [angle[n], angle[n + 1]];
      // An opening that is being changed lies down for a moment while its pages stay where they are.
      const flat = openness(left, right);
      const open = flat * (swap?.n === n ? this.sinks : 1);
      s.all.visible = flat > 0.012;
      if (!s.all.visible) return;
      for (const [k, a] of [left, right].entries()) {
        const side = k ? 1 : -1;
        s.pages[k].rotation.z = a;
        s.pages[k].position.set(Math.sin(a) * -0.002 * side, Math.cos(a) * 0.002 * side, 0); // a hair above the card it lies on
      }
      this.stand(s, left, right, open, dt);
      const w = flat * flat;
      const { light, fire } = s.scene;
      pour([light.key, light.sky, light.floor, light.behind], w);
      much += light.much * w;
      soft += light.soft * w;
      glow += light.dark * w;
      total += w;
      if (fire && fire.much * w > this.fire.intensity) {
        this.fire.color.set(fire.colour);
        this.fire.intensity = fire.much * w * open * (this.calm ? 1 : 0.92 + 0.08 * Math.sin(this.time * 9) * Math.sin(this.time * 5.3));
        this.fire.position.set(fire.at[0], HALF + fire.at[1], fire.at[2]);
      }
    });
    // Shut, it lies in the light of a lamp.
    const shut = Math.max(0, 1 - total);
    pour(['#ffe2bd', '#8d93b8', '#5b4638', LIES], shut);
    const all = total + shut;
    const [key, sky, floor, behind] = lights.map((c) => c.multiplyScalar(1 / all));
    this.key.color.copy(key);
    this.key.intensity = (much + 2.6 * shut) / all;
    this.sky.color.copy(sky);
    this.sky.groundColor.copy(floor);
    this.sky.intensity = (soft + 0.9 * shut) / all;
    this.rim.color.copy(key);
    this.rim.intensity = 1.6 + 1.2 * (glow / all);
    this.behind.copy(behind);
    this.pool.color.copy(behind).lerp(key, 0.4);
    this.pool.opacity = 0.95 - 0.2 * (glow / all);
  }
  /** 1: it stands; 0: it lies down to be changed. */
  private sinks = 1;

  private stand(s: Spread, left: number, right: number, open: number, dt: number) {
    const { now, standing, fall } = s;
    now.open.value = open;
    now.time.value = this.calm ? 0 : this.time;
    const middle = (left + right) / 2;
    const half = (PI / 2) * open;
    standing.forEach((st, i) => {
      if (dt && !this.calm) {
        // Paper is late to follow, and swings a little when it has arrived.
        st.goes += (-150 * st.lag - 9 * st.goes + (this.speed + this.stir) * (i % 2 ? 20 : -20)) * dt;
        st.lag = clamp(st.lag + st.goes * dt, -0.25, 0.25);
      }
      const breath = this.calm ? 0 : Math.sin(this.time * 0.9 + i * 1.7) * 0.006;
      fold(st.layer, middle + half, middle - half, (st.lag + breath) * open, st.fold);
      for (const { card, halo } of st.shines) {
        const { at: [x, y], much } = card.shine!;
        const half = x < 0 ? st.fold.left : st.fold.right;
        halo.position.set(x, y, (card.lift ?? 0) + 0.03).applyMatrix4(half);
        halo.quaternion.setFromRotationMatrix(half);
        halo.material.opacity = much * open * open * mix(0.25, 1, now.dark.value);
      }
    });
    const hops = now.hops.value;
    s.hops.forEach((v, n) => {
      if (!v && !hops[n]) return;
      const next = v + (-190 * hops[n] - 7 * v) * dt;
      hops[n] += next * dt;
      s.hops[n] = next;
      if (Math.abs(next) < 0.01 && Math.abs(hops[n]) < 0.001) s.hops[n] = hops[n] = 0;
    });
    fall?.step(this.time, open);
  }
  private stir = 0;

  /** The spine goes from the edge of one board to that of the other, as a strip that bends. */
  private bend(angle: number) {
    const { tall } = this.book;
    const [N, high] = [10, tall / 2 + OVER];
    const [ax, ay] = [0, 0];
    const [bx, by] = [-Math.sin(angle) * HALF, HALF + Math.cos(angle) * HALF];
    const [mx, my] = [(ax + bx) / 2 - 0.035 * Math.cos(angle / 2), (ay + by) / 2 - 0.02 * Math.sin(angle / 2)];
    const position: number[] = [];
    const index: number[] = [];
    for (let n = 0; n <= N; n++) {
      const t = n / N;
      const [x, y] = [(1 - t) ** 2 * ax + 2 * t * (1 - t) * mx + t * t * bx, Math.max(0.001, (1 - t) ** 2 * ay + 2 * t * (1 - t) * my + t * t * by)];
      position.push(x, y, -high, x, y, high);
      if (n) index.push(n * 2 - 2, n * 2 - 1, n * 2, n * 2, n * 2 - 1, n * 2 + 1);
    }
    const g = this.spine.geometry;
    g.setAttribute('position', new Float32BufferAttribute(position, 3));
    g.setIndex(index);
    g.computeVertexNormals();
  }

  /** All in pixels of the page; `ratio` is how many of the screen go in one. */
  /** `head`, `foot` and `aside`: how much of it something else covers, above, below and on the right. */
  resize(width: number, height: number, ratio: number, head = 0, foot = height * 0.24, aside = 0) {
    this.size = { width, height, ratio };
    this.room = { head: head / height, foot: foot / height, aside: aside / width };
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.look();
  }

  private look() {
    const { camera, size, book, room: { head, foot, aside }, tilt } = this;
    const aspect = size.width / size.height;
    camera.aspect = aspect;
    const opened = smooth(clamp(this.at, 0, 1));
    // The whole width of it, and also the whole height of what stands on it.
    const tan = Math.tan((camera.fov * PI) / 360);
    const usable = 1 - foot - head;
    const pitch = mix(1.02, clamp(this.pitch + tilt.pitch, LOW, STEEP), opened);
    const yaw = this.yaw + tilt.yaw * opened;
    const far = Math.max(mix(1.5, 2.05, opened) / 2 / (tan * aspect * (1 - aside)), mix(0.95, 1.1, opened) / (tan * usable)) + mix(0, book.tall / 2, opened) * Math.cos(pitch);
    const [x, y] = [mix(0.5, 0, opened), mix(HALF, 0.42, opened)];
    camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * far, y + Math.sin(pitch) * far, Math.cos(yaw) * Math.cos(pitch) * far);
    camera.lookAt(x, y, 0);
    camera.setViewOffset(size.width, size.height, (size.width * aside) / 2, (size.height * (foot - head)) / 2, size.width, size.height);
  }
  private get yaw() {
    return this.calm ? 0 : Math.sin(this.time * 0.32) * 0.09;
  }

  /** One moment further. */
  step(dt: number) {
    this.time += dt;
    const before = this.at;
    if (this.finger?.way !== 'turn') {
      const pull = this.goal - this.at;
      if (this.calm) [this.at, this.speed] = [this.goal, 0];
      else {
        this.speed += (pull * 15 - this.speed * 7.2) * dt;
        this.at += this.speed * dt;
        if (Math.abs(pull) < 0.0004 && Math.abs(this.speed) < 0.002) [this.at, this.speed] = [this.goal, 0];
      }
    } else if (dt) this.speed = mix(this.speed, (this.at - this.was) / dt, 0.3);
    this.at = clamp(this.at, 0, Math.max(0, this.count));
    this.was = this.at;
    // Paper that lies down lands with a tap.
    for (const s of [Math.ceil(before), Math.ceil(this.at)]) if (before < s - 0.02 && this.at >= s - 0.02 && Math.abs(this.speed) > 0.1) this.hooks.sound?.('land', Math.min(1, Math.abs(this.speed)));
    this.change(dt);
    const { tilt } = this;
    const near = 1 - Math.exp(-dt * 6);
    this.pitch += (this.pitchGoal - this.pitch) * near;
    tilt.yaw += (tilt.yawGoal - tilt.yaw) * near;
    tilt.pitch += (tilt.pitchGoal - tilt.pitch) * near;
    const n = Math.round(this.at);
    if (n !== this.told) this.hooks.at?.((this.told = n));
    this.pose(dt);
    this.look();
  }
  private was = 0;

  draw() {
    this.renderer.render(this.world, this.camera);
  }

  // ------------------------------------------------------------------------------ what they do

  /** Turns to this opening. */
  turn(to: number) {
    const goal = clamp(Math.round(to), 0, this.count);
    if (goal !== this.goal) this.hooks.sound?.('turn', 1);
    this.goal = goal;
  }

  down(x: number, y: number) {
    this.finger = { x, y, at: this.at, pitch: this.pitchGoal, when: performance.now(), moved: 0 };
  }
  /** Sideways it turns the leaf that lies there, up and down you look at it from higher or lower. */
  move(x: number, y: number) {
    const f = this.finger;
    if (!f) return;
    const [dx, dy] = [x - f.x, y - f.y];
    f.moved = Math.max(f.moved, Math.hypot(dx, dy));
    if (!f.way && f.moved > 8) {
      f.way = Math.abs(dx) > Math.abs(dy) ? 'turn' : 'look';
      [f.x, f.y, f.at] = [x, y, this.at];
      if (f.way === 'turn' && this.count) this.hooks.sound?.('turn', 0.6);
      return;
    }
    // No further than one leaf at a time.
    if (f.way === 'turn') this.at = clamp(f.at - dx / (this.size.width * 0.72), Math.max(0, Math.ceil(f.at - 1)), Math.min(this.count, Math.floor(f.at + 1)));
    if (f.way === 'look') this.pitchGoal = clamp(f.pitch + dy * 0.0042, LOW, STEEP);
  }
  up() {
    const f = this.finger;
    this.finger = undefined;
    if (!f) return;
    if (f.way === 'turn') {
      const from = Math.round(f.at);
      const thrown = Math.abs(this.speed) > 0.7 ? Math.sign(this.speed) : 0;
      const gone = this.at - f.at;
      this.goal = clamp(thrown ? (thrown > 0 ? Math.ceil(this.at) : Math.floor(this.at)) : Math.abs(gone) > 0.3 ? from + Math.sign(gone) : from, 0, this.count);
    } else if (!f.way && performance.now() - f.when < 600) this.tap(f.x, f.y);
  }

  /** The phone itself is tilted: you look round the paper a little. */
  lean(beta: number, gamma: number) {
    const { tilt } = this;
    tilt.base ??= [beta, gamma];
    // However somebody holds it for a while is straight.
    tilt.base = [mix(tilt.base[0], beta, 0.01), mix(tilt.base[1], gamma, 0.01)];
    tilt.yawGoal = clamp((gamma - tilt.base[1]) * 0.014, -0.3, 0.3);
    tilt.pitchGoal = clamp((beta - tilt.base[0]) * -0.01, -0.2, 0.2);
  }

  /** What stands at this spot of the screen jumps. On an edge of the screen, or with the book shut, a tap turns. */
  private tap(x: number, y: number) {
    const n = Math.round(this.at);
    const s = this.spreads[n - 1];
    if (!s) return void (this.count && this.turn(1));
    const { width, height } = this.size;
    ray.setFromCamera(point.set((x / width) * 2 - 1, 1 - (y / height) * 2), this.camera);
    let near = Infinity;
    let hit: Card | undefined;
    for (const { layer, fold: f } of s.standing)
      for (const [side, m] of [f.left, f.right].entries()) {
        own.copy(m).premultiply(lifted).invert();
        const from = eye.copy(ray.ray.origin).applyMatrix4(own);
        const way = towards.copy(ray.ray.direction).transformDirection(own);
        for (const card of layer.cards) {
          const t = ((card.lift ?? 0) - from.z) / way.z;
          const [u, v] = [from.x + way.x * t, from.y + way.y * t];
          if (t <= 0 || t >= near || u < 0 !== !side || !card.shapes.some(({ ring }) => within(ring, u, v))) continue;
          [near, hit] = [t, card];
        }
      }
    if (!hit) return void (x > width * 0.8 ? this.turn(n + 1) : x < width * 0.2 && this.turn(n - 1));
    if (hit.part === 'sun') this.hooks.sun?.(n - 1);
    const part = s.parts.indexOf(hit.part ?? '');
    if (part > 0 || hit.part) s.hops[part] -= 4.2;
    else this.stir += 0.5;
    this.hooks.sound?.('touch', 1);
  }

  /** The same opening in another light: its paper lies down, and what gets up is new. */
  replace(n: number, scene: Scene) {
    this.swap = { n, scene, done: false };
  }
  private change(dt: number) {
    this.stir *= Math.exp(-dt * 9);
    const { swap } = this;
    if (!swap) return;
    this.sinks = clamp(this.sinks + (swap.done ? dt * 1.9 : -dt * 3.2), 0.02, 1);
    if (this.calm) this.sinks = swap.done ? 1 : 0.02;
    if (!swap.done && this.sinks <= 0.02) {
      const old = this.spreads[swap.n];
      this.world.remove(old.all);
      old.kept.forEach((k) => k.dispose());
      this.spreads[swap.n] = this.spread(swap.scene, swap.n);
      swap.done = true;
    } else if (swap.done && this.sinks >= 1) this.swap = undefined;
  }

  // ------------------------------------------------------------------------------ and time

  run() {
    if (this.frame || this.gone) return;
    this.last = 0;
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      const ms = this.last ? now - this.last : 16;
      const dt = Math.min(0.05, Math.max(0.001, ms / 1000));
      this.last = now;
      for (let left = dt; left > 0; left -= 0.012) this.step(Math.min(left, 0.012));
      this.draw();
      this.spare(ms);
    };
    this.frame = requestAnimationFrame(tick);
  }
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** A phone that can't keep up gets fewer pixels, and then coarser shadows. */
  private spare(ms: number) {
    if (ms > 250) return; // it was away
    this.slow = mix(this.slow, ms, 0.04);
    if (this.slow < 24 || this.time < 1.5) return;
    const { width, height, ratio } = this.size;
    if (ratio > 1.15) {
      const { head, foot, aside } = this.room;
      this.resize(width, height, Math.max(1.1, ratio * 0.82), head * height, foot * height, aside * width);
    }
    else if (this.key.shadow.mapSize.x > 1024) {
      this.key.shadow.mapSize.set(1024, 1024);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    this.slow = 14;
  }

  dispose() {
    this.gone = true;
    this.stop();
    this.spreads.forEach((s) => s.kept.forEach((k) => k.dispose()));
    this.kept.forEach((k) => k.dispose());
    this.key.shadow.map?.dispose();
    this.renderer.dispose();
  }
}

/** Is this spot inside the outline? */
function within(ring: Ring, x: number, y: number): boolean {
  let inside = false;
  for (let n = 0, o = ring.length - 1; n < ring.length; o = n++) {
    const [[ax, ay], [bx, by]] = [ring[n], ring[o]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

const tint = new Color();
const own = new Matrix4();
const lifted = new Matrix4().makeTranslation(0, HALF, 0);
const [eye, towards] = [new Vector3(), new Vector3()];
const point = new Vector2();
const ray = new Raycaster();
