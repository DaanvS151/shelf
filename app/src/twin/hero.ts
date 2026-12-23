/** The chosen book: boards, pages, its real cover in front and what it is about on the back. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  Quaternion,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import { inkOn } from '../components/Cover';
import type { Pose, Solid } from './arrange';
import { ease, paintSpine } from './books';
import { colour3, GOLD, LIGHT, nothing } from './light';
import { picture } from './picture';
import { PROBES } from './probes';
import type { RoomModel } from './room';

export interface HeroBook {
  solid: Solid;
  title: string;
  byline: string;
  about?: string;
  year?: number;
  /** Addresses of the pictures we have. A spine as it was printed stands upright, whichever way the book lies. */
  spine?: string;
  cover?: string;
}

const BOARD = 0.0024;
const INSET = 0.0028;

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld, vNormal, vLocal, vLit, vFacing;
${PROBES}
void main() {
  vUv = uv;
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vLit = lightOn(probes, w.xyz + vNormal * 0.02, vNormal);
  vFacing = lightOn(probes, w.xyz, normalize(cameraPosition - w.xyz)); // on a page that is held up to you
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform vec3 colour;
uniform vec3 key;
uniform float pages, sheen, forth, bound;
varying vec2 vUv;
varying vec3 vWorld, vNormal, vLocal, vLit, vFacing;
${LIGHT}
${GOLD}
void main() {
  vec3 base = colour * texture2D(map, vUv, crisp).rgb;
  if (pages > 0.5) {
    float leaf = vLocal.x * 3400.0;
    float sharp = clamp(1.0 - fwidth(leaf) * 0.8, 0.0, 1.0);
    base *= mix(0.6, 1.0, smoothstep(0.0, 0.16, min(vUv.x, 1.0 - vUv.x))); // the boards shade them
    base *= 0.93 + 0.14 * (fract(sin(floor(leaf) * 12.9898) * 43758.5453) - 0.5) * sharp;
  }
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vWorld);
  // Turned to where the light is, a cover is lighter; the room says from which side it comes.
  vec3 light = seenLight(vLit) * mix(1.0, 0.72 + 0.4 * max(dot(n, key), 0.0), forth);
  // In your hand its paper is white and no lighter, also in a dark room: you hold it up to read it.
  vec3 page = seenLight(vFacing);
  light *= mix(1.0, 0.78 / (max(page.r, max(page.g, page.b))), forth);
  light = mix(light, vec3(dot(light, vec3(0.3, 0.6, 0.1))), 0.6 * forth); // and its colours are its own
  vec3 seen = base * light;
  float f = 0.035 + 0.6 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  seen += mirror(vWorld, reflect(-v, n), 2.4) * f * sheen;
  if (bound > 0.5) seen = gilded(seen, base, vWorld, n, v, 1.6);
  gl_FragColor = vec4(seen, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Hero {
  readonly group = new Group();
  /** How far it is on its way out: 0 in its place, 1 in your hand. */
  progress = 0;
  leaving = false;
  /** Turned by hand, on top of how it is presented. */
  turn = 0;
  tilt = 0;
  slot: Pose;
  private spin = 0;
  private settled = 0;
  private readonly kept: { dispose: () => void }[] = [];
  private readonly forth = { value: 0 };
  private readonly key = { value: new Vector3() };
  private depth: number;
  private readonly curve: number;
  private readonly abort = new AbortController();
  private readonly slotTurn = new Quaternion();
  private readonly wideParts: { mesh: Mesh; share: 'board' | 'block' }[] = [];

  constructor(
    readonly book: HeroBook,
    slot: Pose,
    private readonly room: RoomModel,
    private readonly calm: boolean,
    /** How many times brighter it is than the photo it was cut from. */
    light: number,
    wake: () => void,
  ) {
    const { solid } = book;
    const [t, h, d] = solid.size;
    this.depth = d;
    this.curve = curveOf(t);
    const paper = [0.55, 0.49, 0.38];
    const cloth = new Color(solid.colour);
    const plain = [cloth.r, cloth.g, cloth.b].map((c) => c * light);
    const front = this.material(this.canvas(frontOf(book, d / h)), [1, 1, 1], 0.9);
    const back = this.material(this.canvas(backOf(book, d / h)), [1, 1, 1], 0.7);
    // `nothing` is mid grey, so these are twice the colour they should show
    const inside = this.material(nothing, [1.3, 1.24, 1.1], 0);
    const edge = this.material(nothing, plain.map((c) => c * 1.8), 0.4);
    const leaves = this.material(nothing, paper.map((c) => c * 2), 0, true);

    const board = this.keep(new BoxGeometry(BOARD, h, 1));
    const right = new Mesh(board, [front, inside, edge, edge, edge, edge]);
    right.position.x = t / 2 - BOARD / 2;
    const left = new Mesh(board, [inside, back, edge, edge, edge, edge]);
    left.position.x = -t / 2 + BOARD / 2;
    const block = new Mesh(this.keep(new BoxGeometry(Math.max(0.002, t - 2 * BOARD), h - 2 * INSET, 1)), leaves);
    this.wideParts.push({ mesh: right, share: 'board' }, { mesh: left, share: 'board' }, { mesh: block, share: 'block' });
    this.widen(d);

    const spineMap = book.spine && !solid.faceOut ? undefined : this.canvas(spineOf(book));
    const { art } = solid.item;
    const gilt = ['cloth', 'leather'].includes(art?.finish ?? '') ? 1 : 0;
    const spine = this.material(spineMap ?? nothing, spineMap ? [1, 1, 1] : plain.map((c) => c * 2), art?.finish === 'gloss' ? 0.9 : 0.55, false, gilt);
    this.group.add(right, left, block, new Mesh(this.keep(spineShape(t, h, Boolean(solid.item.flat && !spineMap && !art))), spine));

    const signal = this.abort.signal;
    const load = (url: string, into: ShaderMaterial, bright: number, then?: (texture: Texture) => void) =>
      picture(url, { colour: true, signal })
        .then((texture) => {
          this.keep(texture);
          into.uniforms.map.value = texture;
          into.uniforms.colour.value = colour3([bright, bright, bright]);
          then?.(texture);
          wake();
        })
        .catch(() => {}); // the drawn cover stays
    if (book.spine && !solid.faceOut) void load(book.spine, spine, art ? 1 : light);
    const face = book.cover ?? (solid.faceOut ? book.spine : undefined);
    if (face)
      void load(face, front, book.cover ? 1 : light, (texture) => {
        const { width, height } = texture.image as ImageBitmap;
        const share = width / height;
        if (share > 0.5 && share < 1.05) this.widen(h * share);
      });
    this.slot = this.belongs(slot);
  }

  /** Where it goes back to; that can change while you hold it. */
  belongs(slot: Pose): Pose {
    this.slotTurn.setFromAxisAngle(new Vector3(0, 0, 1), slot.roll).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), slot.yaw));
    return (this.slot = slot);
  }

  /** Takes over from the same book as it looked before, in the same position. */
  follow(before: Hero) {
    const { progress, turn, tilt, spin, settled, target, near } = before;
    Object.assign(this, { progress, turn, tilt, spin, settled, target, near });
  }

  /** The boards follow the real shape of the cover once we know it. */
  private widen(d: number) {
    this.depth = d;
    for (const { mesh, share } of this.wideParts) {
      const deep = (share === 'board' ? d : d - INSET) - this.curve;
      mesh.scale.z = deep;
      mesh.position.z = -this.curve - deep / 2; // the boards begin where the spine has curved back
    }
  }

  push(dx: number, dy: number) {
    this.turn += dx * 0.011;
    this.tilt = Math.max(-0.7, Math.min(0.7, this.tilt + dy * 0.006));
    this.spin = dx * 0.011;
    this.settled = 0;
  }

  /** Pulled down with a finger, back to its shelf: by this share of the height of the screen. */
  pull(share: number) {
    this.pulled = this.pulling = Math.max(0, share);
    this.settled = 0;
  }
  private pulled = 0;
  private pulling = 0;

  /** Lets go: it turns on to the nearest side. */
  release() {
    this.pulling = 0;
    const turned = this.turn + this.spin * 9;
    this.target = Math.round(turned / Math.PI) * Math.PI;
    this.settled = 0;
  }

  flip() {
    this.target = (Math.round(this.turn / Math.PI) + 1) * Math.PI;
    this.settled = 0;
  }

  /** Which side you see: true for the back. */
  get turned() {
    return Math.abs(Math.round((this.target ?? this.turn) / Math.PI)) % 2 === 1;
  }

  private target?: number = 0;
  hold() {
    this.target = undefined;
    this.spin = 0;
  }

  /** Pinched: up to where the cover fills the width of the screen. */
  closer(factor: number) {
    this.near = Math.max(1, Math.min(1.6, this.near * factor));
    this.settled = 0;
  }
  get isCloser() {
    return this.near > 1;
  }
  private near = 1;

  /** `room`: the share of the height that is free; `rise`: how far the picture is slid up (see Pose). */
  step(dt: number, camera: PerspectiveCamera, room: number, rise = 0): boolean {
    const before = this.progress;
    this.progress = Math.max(0, Math.min(1, this.progress + (this.leaving ? -dt / 0.85 : dt / 1.15)));
    if (this.target !== undefined) {
      const k = 1 - Math.exp(-dt * 6.5);
      this.turn += (this.target - this.turn) * k;
      this.tilt += (0 - this.tilt) * k;
    }
    if (!this.leaving && this.pulled !== this.pulling) this.pulled = Math.abs(this.pulled - this.pulling) < 0.002 ? this.pulling : this.pulling + (this.pulled - this.pulling) * Math.exp(-dt * 12);
    this.settled += dt;
    if (this.calm) {
      this.progress = this.leaving ? 0 : 1;
      if (this.target !== undefined) [this.turn, this.tilt] = [this.target, 0];
      this.settled = 5;
    }
    const t = this.progress;
    const [, h] = this.book.solid.size;
    // First straight out of the row, then up to you.
    const out = ease(Math.min(1, t / 0.42));
    const come = ease(Math.max(0, (t - 0.3) / 0.7));
    this.forth.value = come;
    const start = new Vector3(this.slot.x, this.slot.y, this.slot.z);
    const centre = new Vector3(0, 0, -this.depth / 2);
    const pulled = start.clone().add(centre.clone().applyQuaternion(this.slotTurn)).add(new Vector3(0, 0, out * (this.slot.yaw ? 0.12 : this.depth + 0.05)));
    const half = Math.tan((camera.fov * Math.PI) / 360);
    // as large as the free part of the screen allows
    const wide = half * camera.aspect;
    const away = Math.max((h * 0.5) / (half * room * 0.88), (this.depth * 0.5 + 0.012) / (wide * 0.6), 0.24) / this.near;
    const hand = new Vector3(0, (rise - 2 * half * this.pulled) * away, -away).applyQuaternion(camera.quaternion).add(camera.position);
    const sway = Math.max(0, 1 - this.settled / 5) * Math.sin(this.settled * 1.6) * 0.09;
    const shown = camera.quaternion
      .clone()
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.05 + this.tilt))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2 + 0.42 + this.turn + sway));
    const at = pulled.lerp(hand, come);
    at.y += Math.sin(Math.PI * come) * 0.04;
    const q = this.slotTurn.clone().slerp(shown, come);
    this.group.quaternion.copy(q);
    this.group.position.copy(at.sub(centre.applyQuaternion(q)));
    this.key.value.set(-0.42, 0.52, 0.74).applyQuaternion(camera.quaternion);
    const turning = this.target !== undefined && Math.abs(this.target - this.turn) + Math.abs(this.tilt) > 0.002;
    return before !== this.progress || turning || this.pulled !== this.pulling || this.settled < 5;
  }

  private material(map: Texture, colour: number[], sheen: number, pages = false, bound = 0): ShaderMaterial {
    return this.keep(
      new ShaderMaterial({
        uniforms: {
          ...this.room.mood,
          bound: { value: bound },
          map: { value: map },
          colour: { value: colour3(colour) },
          key: this.key,
          sheen: { value: sheen },
          pages: { value: pages ? 1 : 0 },
          forth: this.forth,
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
      }),
    );
  }

  private canvas(canvas: HTMLCanvasElement): Texture {
    const texture = this.keep(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  private keep<T extends { dispose: () => void }>(thing: T): T {
    this.kept.push(thing);
    return thing;
  }

  dispose() {
    this.abort.abort();
    this.kept.forEach((k) => k.dispose());
  }
}

const curveOf = (thickness: number) => Math.min(thickness * 0.13, 0.005);

/** The spine: a gentle curve between the boards. */
function spineShape(t: number, h: number, lying: boolean): BufferGeometry {
  const g = new BufferGeometry();
  const [position, normal, uv, index]: number[][] = [[], [], [], []];
  const steps = 12;
  const deep = curveOf(t);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = (u - 0.5) * t;
    const off = u * 2 - 1;
    for (const v of [0, 1]) {
      position.push(x, (v - 0.5) * h, 0.0004 - off * off * deep);
      const n = new Vector3(off * 0.42, 0, 1).normalize();
      normal.push(n.x, n.y, n.z);
      uv.push(...(lying ? [1 - v, u] : [u, v]));
    }
    if (i) index.push(2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i - 1);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  return g;
}

// ----------------------------------------------------------------------- set in type

const SERIF = '"Literata Variable", Georgia, serif';

function sheet(share: number): [HTMLCanvasElement, CanvasRenderingContext2D, number, number] {
  const canvas = document.createElement('canvas');
  const [w, h] = [Math.round(Math.max(0.45, Math.min(1.1, share)) * 1024), 1024];
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!, w, h];
}

function lines(draw: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && draw.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...out, line] : out;
}

/** Covers in cloth, ready for the ink: a fine weave, and the groove where the board bends. */
function bind(draw: CanvasRenderingContext2D, w: number, h: number, cloth: string, groove: number) {
  draw.fillStyle = cloth;
  draw.fillRect(0, 0, w, h);
  for (const [n, long] of [h, w].entries()) {
    for (let at = 0; at < long; at += 3) {
      draw.fillStyle = `rgb(${Math.random() < 0.5 ? '0 0 0' : '255 255 255'} / ${0.02 + 0.05 * Math.random()})`;
      if (n) draw.fillRect(at, 0, 1.5, h);
      else draw.fillRect(0, at, w, 1.5);
    }
  }
  const fold = draw.createLinearGradient((groove - 0.022) * w, 0, (groove + 0.022) * w, 0);
  for (const [at, ink] of [[0, '0 0 0 / 0'], [0.4, '0 0 0 / 0.34'], [0.72, '255 255 255 / 0.13'], [1, '255 255 255 / 0']] as const) fold.addColorStop(at, `rgb(${ink})`);
  draw.fillStyle = fold;
  draw.fillRect(0, 0, w, h);
  draw.fillStyle = inkOn(cloth);
}

function frontOf(book: HeroBook, share: number): HTMLCanvasElement {
  const [canvas, draw, w, h] = sheet(share);
  bind(draw, w, h, book.solid.colour, 0.055);
  const side = w * 0.13;
  let size = w * 0.13;
  let set: string[];
  do {
    draw.font = `650 ${size}px ${SERIF}`;
    set = lines(draw, book.title, w - 2 * side);
    size *= 0.92;
  } while (size > w * 0.05 && (set.length > 6 || set.some((l) => draw.measureText(l).width > w - 2 * side)));
  const high = (size / 0.92) * 1.16;
  draw.textBaseline = 'alphabetic';
  set.forEach((l, n) => draw.fillText(l, side, h * 0.13 + high * (n + 0.8)));
  if (book.byline) {
    draw.font = `italic 420 ${w * 0.062}px ${SERIF}`;
    lines(draw, book.byline, w - 2 * side)
      .slice(0, 3)
      .forEach((l, n, all) => draw.fillText(l, side, h * 0.91 - (all.length - 1 - n) * w * 0.075));
  }
  return canvas;
}

function backOf(book: HeroBook, share: number): HTMLCanvasElement {
  const [canvas, draw, w, h] = sheet(share);
  bind(draw, w, h, book.solid.colour, 0.945);
  const side = w * 0.1;
  if (book.about) {
    let size = w * 0.058;
    let set: string[];
    do {
      draw.font = `440 ${size}px ${SERIF}`;
      set = lines(draw, book.about, w - 2 * side);
      size *= 0.95;
    } while (size > w * 0.044 && set.length * size * 1.5 > h * 0.74);
    const high = (size / 0.95) * 1.42;
    const fit = Math.floor((h * 0.78) / high);
    if (set.length > fit) set = [...set.slice(0, fit - 1), `${set[fit - 1].replace(/[\s,;:.]*\S*$/, '')} …`];
    set.forEach((l, n) => draw.fillText(l, side, h * 0.09 + high * (n + 0.8)));
  }
  draw.font = `italic 420 ${w * 0.046}px ${SERIF}`;
  draw.globalAlpha = 0.8;
  draw.fillText([book.byline, book.year].filter(Boolean).join(', '), side, h * 0.94, w - 2 * side);
  return canvas;
}

function spineOf(book: HeroBook): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [128, 1024];
  paintSpine(canvas.getContext('2d')!, 0, 0, 128, 1024, book.solid.colour, book.title);
  return canvas;
}
