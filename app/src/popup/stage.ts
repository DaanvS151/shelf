/** The book on the table: it opens, its leaves turn, and what is between them stands up. */
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, Matrix4, Mesh, 
  MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene as World, ShadowMaterial, Sprite, SpriteMaterial, SRGBColorSpace,
  Texture, TextureLoader, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { cut } from './cut';
import { dice } from './draw';
import { fold, openness, type Fold } from './fold';
import { grainOf, paper } from './paper';
import type { Card, Layer, Scene } from './scene';

const HALF = 0.05; // how thick each half of the shut book is; a page is 1 wide
const BOARD = 0.022;
const OVER = 0.03; // the boards stick out
const { PI } = Math;

export interface Book {
  /** Of the cover: high for each wide. */
  tall: number;
  cover?: string;
  cloth: string;
}

interface Piece {
  card: Card;
  sides: [Mesh | undefined, Mesh | undefined];
  shine?: Sprite;
  hop: number;
  hops: number;
}
interface Standing {
  layer: Layer;
  fold: Fold;
  pieces: Piece[];
  lag: number;
  goes: number;
}
interface Spread {
  scene: Scene;
  group: Group;
  standing: Standing[];
  left: Mesh;
  right: Mesh;
  dark: { value: number };
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

let halo: Texture | undefined;
function haloOf(): Texture {
  if (halo) return halo;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  const ring = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 0.9], [0.12, 0.55], [0.3, 0.22], [0.6, 0.06], [1, 0]]) ring.addColorStop(at, `rgba(255,255,255,${a})`);
  pen.fillStyle = ring;
  pen.fillRect(0, 0, 128, 128);
  halo = new CanvasTexture(canvas);
  return halo;
}

export class Stage {
  readonly renderer: WebGLRenderer;
  private readonly world = new World();
  private readonly camera = new PerspectiveCamera(30, 1, 0.1, 40);
  private readonly key = new DirectionalLight('#fff', 3);
  private readonly sky = new HemisphereLight('#fff', '#888', 1);
  private readonly fire = new PointLight('#ffb060', 0, 3, 1.6);
  private readonly spreads: Spread[] = [];
  private readonly leaves: Group[] = [];
  private readonly front = new Group();
  private readonly spine: Mesh;
  private readonly kept: { dispose(): void }[] = [];
  private frame = 0;
  private last = 0;
  private time = 0;
  /** 0 shut, 1 the first opening, 2 the second. */
  at = 0;
  goal = 0;
  private speed = 0;
  private held = false;
  private pitch = 0.5;
  private pitchGoal = 0.5;
  private yaw = 0;
  size = { width: 1, height: 1 };
  /** How much of the screen, from below, belongs to the words. */
  foot = 0.24;

  constructor(readonly canvas: HTMLCanvasElement, readonly book: Book, scenes: Scene[], readonly calm = false) {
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
    key.shadow.radius = 3.5;
    world.add(key, key.target, this.sky, this.fire);
    this.table();
    this.spine = this.binding(scenes.length);
    scenes.forEach((s, n) => this.spreads.push(this.spread(s, n)));
    this.pose();
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.kept.push(thing);
    return thing;
  }

  private table() {
    const shade = new Mesh(this.keep(new PlaneGeometry(9, 9)), this.keep(new ShadowMaterial({ opacity: 0.42 })));
    shade.rotation.x = -PI / 2;
    shade.position.y = -0.001;
    shade.receiveShadow = true;
    this.world.add(shade);
  }

  /** The boards, the paper between them, and the spine. */
  private binding(count: number): Mesh {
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
      const image = new TextureLoader().load(cover, () => ((face.material as MeshStandardMaterial).needsUpdate = true));
      image.colorSpace = SRGBColorSpace;
      image.anisotropy = 8;
      (face.material as MeshStandardMaterial).map = this.keep(image);
      this.front.add(face);
    }
    this.world.add(this.front);
    for (let n = 1; n < count; n++) {
      const leaf = new Group();
      leaf.position.y = HALF;
      this.leaves.push(leaf);
      this.world.add(leaf);
    }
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

  private spread(scene: Scene, n: number): Spread {
    const dark = { value: scene.light.dark };
    const group = new Group();
    const { tall } = this.book;
    const [l, r] = [-1, 1].map((side) => {
      const flat = this.keep(new PlaneGeometry(0.985, tall * 0.985));
      flat.rotateX(-PI / 2).translate(0.4925, 0, 0);
      const page = new Mesh(flat, this.keep(new MeshStandardMaterial({ map: this.painted(scene, side as 1 | -1, n), roughness: 0.95, side: DoubleSide })));
      page.receiveShadow = page.castShadow = true;
      return page;
    });
    const standing = scene.layers.map((layer): Standing => {
      const pieces = layer.cards.map((card): Piece => {
        const { left, right } = cut(card.shapes, card.thick);
        const material = this.keep(paper(card.tone, dark));
        const sides = [left, right].map((g) => {
          if (!g) return undefined;
          const mesh = new Mesh(this.keep(g), material);
          mesh.matrixAutoUpdate = false;
          mesh.frustumCulled = false;
          mesh.castShadow = !card.tone.glow || card.tone.glow < 1.5;
          mesh.receiveShadow = true;
          group.add(mesh);
          return mesh;
        }) as Piece['sides'];
        let shine: Sprite | undefined;
        if (card.shine) {
          shine = new Sprite(this.keep(new SpriteMaterial({ map: haloOf(), color: card.shine.colour, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })));
          shine.scale.setScalar(card.shine.wide);
          group.add(shine);
        }
        sides.forEach((m) => m && (m.userData.piece = [n, layer, card]));
        return { card, sides, shine, hop: 0, hops: 0 };
      });
      return { layer, fold: { left: new Matrix4(), right: new Matrix4() }, pieces, lag: 0, goes: 0 };
    });
    group.position.y = HALF;
    this.world.add(group);
    return { scene, group, standing, left: l, right: r, dark };
  }

  /** The page under it all: a border of plain paper, and the ground. */
  private painted(scene: Scene, side: 1 | -1, n: number): Texture {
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
    if (drawn === 'tiles' || drawn === 'stones')
      for (let y = 0, row = 0; y < h; y += 44, row++)
        for (let x = row % 2 ? -36 : 0; x < w; x += 72) {
          pen.fillStyle = `rgba(${d() < 0.5 ? '255,250,235' : '20,20,40'},${0.05 + d() * 0.1})`;
          pen.beginPath();
          pen.roundRect(x + 3, y + 3, 66, 38, drawn === 'stones' ? 14 : 2);
          pen.fill();
        }
    if (drawn === 'path') {
      pen.fillStyle = 'rgba(255,240,205,0.5)';
      pen.beginPath();
      pen.moveTo(0, h);
      pen.bezierCurveTo(150, h * 0.8, 130, h * 0.6, 60, h * 0.45);
      pen.bezierCurveTo(20, h * 0.3, 40, h * 0.15, 30, 0);
      pen.lineTo(0, 0);
      pen.fill();
    }
    pen.restore();
    const map = this.keep(new CanvasTexture(canvas));
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }

  /** Puts everything where the pages say. */
  private pose(dt = 0) {
    const { at, spreads, leaves, front } = this;
    const turned = (n: number) => PI * (n > at ? 0 : clamp(at - n, 0, 1)); // leaf n
    const angle = spreads.map((_, n) => turned(n));
    angle.push(0);
    front.rotation.z = angle[0];
    leaves.forEach((leaf, n) => (leaf.rotation.z = angle[n + 1]));
    this.bend(angle[0]);
    let [dark, much, soft, total] = [0, 0, 0, 0];
    const [key, sky, floor, behind] = [new Color(0), new Color(0), new Color(0), new Color(0)];
    this.fire.intensity = 0;
    spreads.forEach((s, n) => {
      const [left, right] = [angle[n], angle[n + 1]];
      const open = openness(left, right);
      s.group.visible = s.left.visible = s.right.visible = open > 0.012;
      if (!s.group.visible) return;
      for (const [page, a, side] of [[s.left, left, -1], [s.right, right, 1]] as const) {
        page.position.set(0, HALF, 0);
        page.rotation.z = a;
        // A hair above the card it lies on, on its own side of it.
        page.position.x += Math.sin(a) * 0.002 * side;
        page.position.y += Math.cos(a) * 0.002 * side;
        if (!page.parent) this.world.add(page);
      }
      this.stand(s, left, right, open, dt);
      const w = open * open;
      const { light, fire } = s.scene;
      dark += light.dark * w;
      much += light.much * w;
      soft += light.soft * w;
      key.add(tint.set(light.key).multiplyScalar(w));
      sky.add(tint.set(light.sky).multiplyScalar(w));
      floor.add(tint.set(light.floor).multiplyScalar(w));
      behind.add(tint.set(light.behind).multiplyScalar(w));
      total += w;
      if (fire && fire.much * w > this.fire.intensity) {
        this.fire.color.set(fire.colour);
        this.fire.intensity = fire.much * w * (this.calm ? 1 : 0.92 + 0.08 * Math.sin(this.time * 9) * Math.sin(this.time * 5.3));
        this.fire.position.set(fire.at[0], HALF + fire.at[1], fire.at[2]);
      }
    });
    // Shut, it lies in the light of a lamp.
    const shut = Math.max(0, 1 - total);
    const all = total + shut;
    this.key.color.copy(key.add(tint.set('#ffe2bd').multiplyScalar(shut)).multiplyScalar(1 / all));
    this.sky.color.copy(sky.add(tint.set('#8d93b8').multiplyScalar(shut)).multiplyScalar(1 / all));
    this.sky.groundColor.copy(floor.add(tint.set('#5b4638').multiplyScalar(shut)).multiplyScalar(1 / all));
    this.key.intensity = (much + 2.6 * shut) / all;
    this.sky.intensity = (soft + 0.9 * shut) / all;
    this.behind.copy(behind.add(tint.set('#241d2b').multiplyScalar(shut)).multiplyScalar(1 / all));
    this.world.background = this.behind;
    void dark;
  }
  private readonly behind = new Color();

  private stand(s: Spread, left: number, right: number, open: number, dt: number) {
    s.standing.forEach((st, i) => {
      const { layer, pieces } = st;
      if (dt && !this.calm) {
        // Paper is late to follow, and swings a little when it has arrived.
        const pull = this.speed * (i % 2 ? 1 : -1) * 0.9;
        st.goes += (-150 * st.lag - 9 * st.goes + pull * 22) * dt;
        st.lag = clamp(st.lag + st.goes * dt, -0.25, 0.25);
      }
      fold(layer, left, right, st.lag * open + (this.calm ? 0 : Math.sin(this.time * 0.9 + i * 1.7) * 0.006 * open), st.fold);
      for (const p of pieces) {
        const { card } = p;
        if (dt) {
          p.hops += (-190 * p.hop - 7 * p.hops) * dt;
          p.hop += p.hops * dt;
        }
        own.makeTranslation(0, 0, (card.lift ?? 0) * Math.sin((open * PI) / 2));
        const move = card.move;
        const [px, py] = move?.about ?? [0, 0];
        if (move && !this.calm) {
          const wave = Math.sin(((this.time + (move.after ?? 0)) / move.takes) * PI * 2) * move.far * open;
          if (move.how === 'drift') own.multiply(step.makeTranslation(wave, 0, 0));
          else if (move.how === 'bob') own.multiply(step.makeTranslation(0, wave, 0));
          else {
            const a = move.how === 'turn' ? ((this.time + (move.after ?? 0)) / move.takes) * PI * 2 : wave;
            own.multiply(step.makeTranslation(px, py, 0));
            own.multiply(move.how === 'flap' ? step.makeScale(1, 0.62 + 0.38 * Math.cos(a * 9), 1) : step.makeRotationZ(a));
            own.multiply(step.makeTranslation(-px, -py, 0));
          }
        }
        if (p.hop) {
          own.multiply(step.makeTranslation(px, 0, 0));
          own.multiply(step.makeRotationX(p.hop));
          own.multiply(step.makeTranslation(-px, 0, 0));
        }
        p.sides.forEach((mesh, n) => {
          if (!mesh) return;
          mesh.matrix.multiplyMatrices(n ? st.fold.right : st.fold.left, own);
          mesh.matrixWorldNeedsUpdate = true;
        });
        if (p.shine && card.shine) {
          const { at: [x, y], much } = card.shine;
          p.shine.position.set(x, y, 0.03).applyMatrix4(own).applyMatrix4(x < 0 ? st.fold.left : st.fold.right);
          p.shine.material.opacity = much * open * open * mix(0.25, 1, s.dark.value);
        }
      }
    });
  }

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

  resize(width: number, height: number, ratio: number) {
    this.size = { width, height };
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.look();
  }

  private look() {
    const { camera, size, book, foot } = this;
    const aspect = size.width / size.height;
    camera.aspect = aspect;
    const opened = smooth(clamp(this.at, 0, 1));
    // The whole width of it, and also the whole height of what stands on it.
    const wide = mix(1.35, 2.16, opened);
    const tan = Math.tan((camera.fov * PI) / 360);
    const usable = 1 - foot;
    const far = Math.max(wide / 2 / (tan * aspect), mix(0.85, 1.12, opened) / (tan * usable)) + mix(0, book.tall / 2, opened) * Math.cos(this.pitch);
    const eye = new Vector3(mix(0.5, 0, opened), mix(HALF, 0.42, opened), 0);
    const pitch = mix(1.02, this.pitch, opened);
    camera.position.set(eye.x + Math.sin(this.yaw) * Math.cos(pitch) * far, eye.y + Math.sin(pitch) * far, eye.z + Math.cos(this.yaw) * Math.cos(pitch) * far);
    camera.lookAt(eye);
    camera.setViewOffset(size.width, size.height, 0, (size.height * foot) / 2, size.width, size.height);
    camera.updateProjectionMatrix();
    this.key.position.set(-1.5, 3, 2.1);
    this.key.target.position.set(0, 0.3, 0);
  }

  /** One moment further. */
  step(dt: number) {
    this.time += dt;
    const before = this.at;
    if (!this.held) {
      const pull = this.goal - this.at;
      this.speed += (pull * 16 - this.speed * 7.4) * dt;
      this.at += this.speed * dt;
      if (Math.abs(pull) < 0.0004 && Math.abs(this.speed) < 0.002) [this.at, this.speed] = [this.goal, 0];
    } else if (dt) this.speed = mix(this.speed, (this.at - before) / dt, 0.4);
    this.at = clamp(this.at, 0, this.spreads.length + 0.02);
    this.pitch += (this.pitchGoal - this.pitch) * (1 - Math.exp(-dt * 6));
    this.yaw = this.calm ? 0 : Math.sin(this.time * 0.32) * 0.09;
    this.pose(dt);
    this.look();
  }

  draw() {
    this.renderer.render(this.world, this.camera);
  }

  /** What stands at this spot of the screen jumps. */
  tap(x: number, y: number): string | undefined {
    const { width, height } = this.size;
    ray.setFromCamera(new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), this.camera);
    const s = this.spreads[Math.round(this.at) - 1];
    if (!s) return undefined;
    const [hit] = ray.intersectObjects(s.standing.flatMap((st) => st.pieces.flatMap((p) => p.sides.filter((m) => m !== undefined))), false);
    if (!hit) return undefined;
    const [, layer, card] = hit.object.userData.piece as [number, Layer, Card];
    const st = s.standing.find((o) => o.layer === layer)!;
    for (const p of st.pieces) if (p.card === card || (card.part && p.card.part === card.part)) p.hops -= 4.2;
    return card.part ?? 'paper';
  }

  run() {
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      const dt = Math.min(0.04, Math.max(0.001, (now - (this.last || now - 16)) / 1000));
      this.last = now;
      for (let left = dt; left > 0; left -= 0.012) this.step(Math.min(left, 0.012));
      this.draw();
    };
    this.frame = requestAnimationFrame(tick);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.kept.forEach((k) => k.dispose());
    this.renderer.dispose();
  }
}
const tint = new Color();
const own = new Matrix4();
const step = new Matrix4();
const ray = new Raycaster();
