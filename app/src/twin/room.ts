/** The room round a bookcase: an empty shell, made in Blender from the room's description (see /twin), and its light. */
import { BufferAttribute, BufferGeometry, DoubleSide, FrontSide, Group, Matrix4, Mesh, type Object3D, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
import type { Point, Unit } from '../data/types';
import { patient } from '../lib/patient';
import { carcassOf, sameShelves } from './carcass';
import { gathered } from './gather';
import { openUp, type Opening } from './hours';
import { colour3, LIGHT, moods, nothing, type Mirrored, type Moods } from './light';
import { FORMAT, Lighting, type BakeFile, type Lamp } from './lighting';
import { picture } from './picture';
import type { Plan } from './plan';
import { PROBES, type Three } from './probes';

/** Where you can stand. */
export interface Bounds {
  left: number;
  right: number;
  back: number;
  /** Height of the ceiling at the left wall, and how much it drops per metre to the right. */
  ceiling: number;
  slope: number;
}

/** Something that a person can pick up or push, and where it stands. */
export interface ThingAt {
  id: string;
  /** A living ornament (see decor), or a shape from `rooms/things`. */
  kind: string;
  /** Its foot in the room, or on the thing that it stands on. */
  at: Three;
  on?: string;
  /** Round its own height, in degrees. */
  turn?: number;
  scale?: number;
  size?: Three;
  /** It stands before the bookcase, and steps aside when you come close. */
  front?: boolean;
  /** A lamp: where its light is, and what it gives. `late`: it stays on at night, `day`: how far it is on by day, `evening`: how far it is on then. `bulb`: a ball of glass this large; otherwise a bowl. `face`: a round in the mouth of a shade, that looks along `aim`. */
  light?: { at: Three; radius: number; bulb?: number; face?: number; aim?: Three; colour: Three; watts: number; late?: boolean; day?: number; evening?: number; haze?: number };
}

/** The description of a room: made by hand, and all that has to change when something is moved. */
export interface RoomFile extends Plan {
  format: number;
  /** Boxes that are roughly the shape of each kind of thing in it (publish.py). */
  boxes?: Record<string, number[][]>;
  box: Bounds;
  window?: Opening;
  /** How the eye gets used to it when it is dark outside, if not as in hours.json: a small room with one lamp shows its own dark corners. */
  dark?: Three;
  things: ThingAt[];
}

interface Steps {
  from: number[];
  step: number[];
}
interface Piece {
  group: 'case' | 'room' | 'outside' | 'thing';
  material: string;
  vertices: number;
  indices: number;
  position: number;
  normal: number;
  tile: number;
  light?: number;
  /** How open each corner lies between the folds and leaves of its own thing. */
  shade?: number;
  index: number;
  /** Places and texture as whole numbers: where they begin, and how large a step is. Without it they are what they say. */
  steps?: Record<'position' | 'tile', Steps>;
  /** The thing it belongs to, when it steps aside (`@front`): what stands on one another goes together. */
  of?: string;
}

/** Shapes from Blender, by material. */
export interface ShapeFile {
  pieces: Piece[];
  /** What its materials look like. */
  looks: Record<string, Look>;
}

/** A material: a colour or a picture, and perhaps what you see of it from close by. */
export interface Look {
  colour?: number[];
  image?: string;
  rough: number;
  metal?: number;
  /** Velvet: the light that its pile catches where you look along it. */
  sheen?: Three;
  /** Light shines through it, as through a curtain or the shade of a lamp. */
  thin?: boolean;
  /** A picture with slopes in red and green, as a part of the steepest (`slope`), and in blue how light it is (`tone`: least, and how much more). */
  fine?: string;
  slope?: number;
  tone?: [number, number];
  /** So many times that picture goes into the other one, across and up. */
  often?: [number, number];
  /** Its picture says where it is and where you see through it: a fringe. */
  sheer?: boolean;
  /** What you see through an opening, but indoors: another room, equally light at every hour. */
  own?: boolean;
  /** Thick glass: so bright does the light on and in it get, at most. */
  dims?: number;
  /** It is a wire, as thick as this from its middle, in metres: it never gets thinner on the screen than you can see. */
  wire?: number;
}
interface ShellFile extends ShapeFile {
  unit: { width: number; height: number; depth: number };
  /** The openings of the bookcase that was baked. */
  shelves?: Point[][];
}

export interface RoomModel {
  group: Group;
  mood: Moods;
  bounds: Bounds;
  /** The bookcase, in metres. */
  unit: { width: number; height: number };
  window?: Opening;
  /** What its description says about where you can stand and what is worth seeing. */
  plan: Plan;
  boxes: Record<string, number[][]>;
  /** How far each of the things in it has stepped aside, with all that stands on it. */
  aside: (thing: string) => { value: number };
  things: ThingAt[];
  lamps: Lamp[];
  light: Lighting;
  dispose: () => void;
}

const MM = 0.001;
/** What comes through a shade of every watt inside it, at a metre: a tenth of what falls on it. */
const THROUGH = 0.1 / (4 * Math.PI ** 2);

const VERTEX = /* glsl */ `
attribute vec2 tile;
#ifndef THING
attribute vec2 glow;
#endif
varying vec2 vTile, vGlow;
varying vec3 vWorld, vNormal, vLit;
#ifdef SHADED
attribute float inFold; // never the name of a uniform: some phones then draw nothing at all
#endif
#ifdef WIRE
uniform float pixel, wire;
#endif
#ifdef GATHERED
attribute vec4 paint, grain;
attribute vec3 finish;
varying vec4 vPaint, vGrain;
varying vec3 vFinish;
#endif
${PROBES}
#ifdef FLAT
uniform vec3 roomLow, roomHigh;
#endif
void main() {
  #ifdef GATHERED
  vPaint = paint;
  vGrain = grain;
  vFinish = finish;
  #endif
  vTile = tile;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  #ifndef THING
  vGlow = glow;
  #elif defined(FLAT)
  vGlow = vec2((w.x - roomLow.x) / (roomHigh.x - roomLow.x), 1.0 - w.z / roomHigh.z);
  #else
  vLit = lightOn(probes, w.xyz + vNormal * 0.03, vNormal);
  #ifdef CLOTH
  // The light on the side you see, and a little of what falls on the other one.
  vec3 other = lightOn(probes, w.xyz - vNormal * 0.03, -vNormal);
  float seen = smoothstep(-0.3, 0.3, dot(vNormal, normalize(cameraPosition - w.xyz)));
  vLit = mix(other + 0.2 * vLit, vLit + 0.2 * other, seen);
  #endif
  #ifdef SHEEN
  // Velvet drinks the light that falls along its pile: what is turned away from the lamp is nearly black.
  const vec3 grey = vec3(0.333);
  float turned = dot(vLit, grey) / (dot(vLit + lightOn(probes, w.xyz - vNormal * 0.03, -vNormal), grey) + 1e-5);
  vLit *= mix(0.25, 1.35, smoothstep(0.2, 0.75, turned));
  #endif
  #ifdef SHADED
  vLit *= mix(0.2, 1.0, inFold);
  #endif
  #endif
  #ifdef WIRE
  w.xyz += vNormal * max(0.55 * pixel * -(viewMatrix * w).z / projectionMatrix[1][1] - wire, 0.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */ `
${LIGHT}
${PROBES}
// The pictures of its own come last: those that all have in common then keep their place on the chip from one thing to the next.
uniform vec3 outside;
#ifdef GATHERED
// Several pieces in one (gather.ts): each corner says what it is made of.
varying vec4 vPaint, vGrain;
varying vec3 vFinish;
#define colour vPaint.rgb
#define gloss vPaint.a
#define relief vGrain.xyz
#define metal vGrain.w
#define often vFinish.xy
#define blur vFinish.z
#else
uniform vec3 colour, relief; // how steep; how light at least, and how much more
uniform vec2 often;
uniform float gloss, metal, blur;
#endif
uniform sampler2D lit;
#ifdef HAS_MAP
uniform sampler2D map;
#endif
#ifdef FINE
uniform sampler2D fine;
#endif
uniform float dims;
#ifdef SHEEN
uniform vec3 sheen;
#endif
uniform vec3 gives, bulb, glows; // the lamp that this belongs to
#ifdef STEPS_ASIDE
uniform float aside;
#endif
#ifdef MIRRORED
uniform sampler2D mirrored;
uniform mat4 toMirror;
uniform float mirrors;
#endif
varying vec2 vTile, vGlow;
varying vec3 vWorld, vNormal, vLit;
void main() {
  vec3 base = colour;
  #ifdef HAS_MAP
  vec4 pictured = texture2D(map, vTile, crisp);
  base *= pictured.rgb;
  #endif
  #ifdef MIRRORED
  float tone = dot(base, vec3(0.333));
  #endif
  float solid = 1.0;
  #ifdef STEPS_ASIDE
  solid = 1.0 - aside;
  if (solid < 0.01) discard;
  #endif
  #ifdef SHEER
  solid *= pictured.a;
  #endif
  #ifdef OUTSIDE
  gl_FragColor = vec4(base * outside, 1.0);
  #else
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  #ifdef FINE
  vec3 near = texture2D(fine, vTile * often, crisp).rgb;
  base *= relief.y + relief.z * near.b;
  // Which way the picture lies on the surface follows from how both change from pixel to pixel.
  vec3 px = dFdx(vWorld), py = dFdy(vWorld);
  vec2 tx = dFdx(vTile), ty = dFdy(vTile);
  vec3 u = cross(py, n) * tx.x + cross(n, px) * ty.x, v2 = cross(py, n) * tx.y + cross(n, px) * ty.y;
  vec2 slope = (near.rg * 2.0 - 1.0) * relief.x;
  vec3 smoothly = n;
  n = normalize(n + (u * slope.x + v2 * slope.y) * inversesqrt(max(max(dot(u, u), dot(v2, v2)), 1e-12)));
  #endif
  #if defined(THING) && !defined(FLAT)
  vec3 light = vLit;
  #else
  #ifdef DRAWN_LIGHT
  vec3 light = lightOn(probes, vWorld + n * 0.05, n) * vGlow.x;
  #else
  vec4 here = texture2D(lit, vGlow); // all light on this spot, and how open it lies
  vec3 light = here.rgb;
  if (guessing > 0.5) light += lightOn(guess, vWorld + n * 0.05, n) * here.a;
  #endif
  #endif
  light = seenLight(light) * shadeAt(vWorld);
  #ifdef FINE
  light *= max(1.0 + dot(n - smoothly, vec3(0.3, 0.8, 0.5)), 0.6); // most light in a room comes from above and from the middle
  #endif
  float facing = dot(n, sunWay);
  #ifdef CLOTH
  facing = max(facing, -0.55 * facing); // it shines through
  // The bulb inside it: brightest on the cloth that is nearest.
  vec3 to = bulb - vWorld;
  light += gives * glows * abs(dot(normalize(to), n)) / dot(to, to);
  #ifdef DIMS
  // Thick glass spreads it: never a white hole, and darker towards its rim.
  float rim = max(dot(n, normalize(cameraPosition - vWorld)), 0.0);
  light *= min(1.0, dims / max(light.r, max(light.g, light.b))) * mix(0.45, 1.0, rim);
  #endif
  #endif
  vec3 sunny = facing > 0.0 ? sunAt(vWorld, n) * facing : vec3(0.0);
  light += sunny;
  vec3 seen = base * light * (1.0 - metal);
  #ifdef VELVET
  // Its pile catches the light where you look along it, and swallows it where you look into it.
  float along = 1.0 - max(dot(normalize(vNormal), normalize(cameraPosition - vWorld)), 0.0);
  seen *= 0.8 + 2.4 * along * along * along;
  #endif
  #ifdef SHEEN
  seen += sheen * light * pow(1.0 - max(dot(n, normalize(cameraPosition - vWorld)), 0.0), 3.0);
  #endif
  #ifdef SHINY
  vec3 v = normalize(cameraPosition - vWorld);
  float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  float edge = mix(0.04, f, exp2(-blur)); // only what is smooth is a mirror when seen along it
  // In the dark of a shelf there is nothing to mirror.
  float open = smoothstep(0.0, 0.22, dot(light, vec3(0.333)));
  #ifdef INDOORS
  open *= mix(0.1, 1.0, max(n.z, 0.0)); // the inside of a shelf faces the shelf, not the room
  #endif
  #ifdef MIRRORED
  // Tiles: the joints are dull, and the glaze is never quite flat.
  if (mirrors > 0.0) {
  float glaze = smoothstep(0.2, 0.42, tone) * mirrors * mirrors * (3.0 - 2.0 * mirrors);
  vec4 at = toMirror * vec4(vWorld, 1.0);
  vec2 spot = at.xy / at.w + clamp(slope, -0.12, 0.12) * vec2(0.05, 0.1) + stray * 0.004;
  // What is further from the floor is seen less sharply; it is also further up in the mirror.
  vec3 other = textureLod(mirrored, spot, 1.5).rgb * 0.6 + textureLod(mirrored, spot, 3.4).rgb * 0.4;
  seen = mix(seen, seen * 0.8 + other * (0.2 + 1.6 * f), glaze);
  open *= 1.0 - glaze;
  }
  #endif
  seen += sunny * gloss * (0.05 + pow(max(dot(reflect(-v, n), sunWay), 0.0), 60.0)); // paint shines a little in every direction
  seen += mirror(vWorld, reflect(-v, n), blur) * mix(vec3(edge * gloss * open), base * 1.25, metal) + base * light * metal * 0.12;
  #endif
  gl_FragColor = vec4(seen, solid);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Finish {
  map?: Texture;
  look: Look;
  fine?: Texture;
  /** The picture of the light on it; without one it is a thing, lit by the probes. */
  lit?: Texture;
  /** The brightness is in its corners, for a room that nobody has unwrapped. */
  drawn?: boolean;
  /** Its corners say how open they lie. */
  shaded?: boolean;
  /** It lies on the floor, and has the light of the floor. */
  flat?: boolean;
  outside?: boolean;
  indoors?: boolean;
  /** What it mirrors, if it stands round a corner. */
  mirrors?: Partial<Mirrored>;
  /** The lamp that this is a part of. */
  lamp?: Lamp;
  /** How far it has stepped aside. */
  aside?: { value: number };
}

/** What a surface is made of. */
export function surface(mood: Moods, name: string, options: Finish): ShaderMaterial {
  const [plain, where] = name.split('@');
  const { look } = options;
  const metal = look.metal ?? 0;
  const defines: Record<string, string> = {};
  if (options.map) defines.HAS_MAP = '';
  if (options.fine) defines.FINE = '';
  if (look.rough < 0.5 || metal) defines.SHINY = '';
  if (look.sheen) defines.SHEEN = defines.VELVET = '';
  if (look.sheer) defines.SHEER = '';
  if (where === 'front') defines.STEPS_ASIDE = '';
  if (options.outside) defines.OUTSIDE = '';
  if (options.drawn) defines.DRAWN_LIGHT = '';
  else if (options.flat || !options.lit) defines.THING = '';
  if (options.flat) defines.FLAT = '';
  if (options.shaded) defines.SHADED = '';
  if (look.wire) defines.WIRE = '';
  if (options.indoors) defines.INDOORS = '';
  if (plain === 'floor') defines.MIRRORED = '';
  if (look.thin) defines.CLOTH = '';
  if (look.dims) defines.DIMS = '';
  return new ShaderMaterial({
    name,
    defines,
    uniforms: {
      ...mood,
      ...options.mirrors,
      ...(options.aside && { aside: options.aside }),
      colour: { value: colour3(look.colour ?? [1, 1, 1]) },
      map: { value: options.map ?? nothing },
      fine: { value: options.fine ?? nothing },
      often: { value: new Vector2(...(look.often ?? [1, 1])) },
      wire: { value: look.wire ?? 0 },
      relief: { value: new Vector3(look.slope ?? 0, ...(look.tone ?? [1, 0])) },
      lit: { value: options.lit ?? nothing },
      gives: { value: options.lamp?.gives ?? new Vector3() },
      glows: { value: options.lamp ? new Vector3(...options.lamp.colour).multiplyScalar(THROUGH * options.lamp.watts) : new Vector3() },
      bulb: { value: options.lamp?.at ?? new Vector3(0, -9, 0) },
      gloss: { value: 1.4 * (1 - look.rough) },
      blur: { value: 1 + look.rough * 4 },
      metal: { value: metal },
      dims: { value: look.dims ?? 0 },
      ...(look.own && { outside: { value: new Vector3(0.5, 0.5, 0.5) } }),
      ...(look.sheen && { sheen: { value: look.sheen } }),
      mirrored: { value: nothing },
      toMirror: { value: new Matrix4() },
      mirrors: { value: 0 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: look.thin || metal ? DoubleSide : FrontSide,
    transparent: where === 'front' || Boolean(look.sheer),
    depthWrite: !look.sheer,
  });
}

/** Nobody has made this; a connection that dropped is something else. */
export class NoSuchRoom extends Error {}

export async function fetched(url: string, signal?: AbortSignal) {
  const response = await patient(() => fetch(url, { signal }), signal, [700]);
  // The server answers an address it doesn't know with the app itself.
  if (response.status === 404 || response.headers.get('content-type')?.startsWith('text/html')) throw new NoSuchRoom(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

/** Numbers from a file from Blender, `size` for every corner. */
function numbers(blob: ArrayBuffer, at: number, count: number, size: number, steps?: Steps): Float32Array {
  if (!steps) return new Float32Array(blob, at, count * size);
  return Float32Array.from(new Uint16Array(blob, at, count * size), (v, n) => steps.from[n % size] + v * steps.step[n % size]);
}

/** The shapes in a file from Blender. */
export function shapes({ pieces }: ShapeFile, blob: ArrayBuffer): { piece: Piece; geometry: BufferGeometry }[] {
  return pieces.map((p) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(numbers(blob, p.position, p.vertices, 3, p.steps?.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Int8Array(blob, p.normal, p.vertices * 3), 3, true));
    geometry.setAttribute('tile', new BufferAttribute(numbers(blob, p.tile, p.vertices, 2, p.steps?.tile), 2));
    if (p.light !== undefined) geometry.setAttribute('glow', new BufferAttribute(new Uint16Array(blob, p.light, p.vertices * 2), 2, true));
    if (p.shade !== undefined) geometry.setAttribute('inFold', new BufferAttribute(Float32Array.from(new Uint8Array(blob, p.shade, p.vertices), (v) => v / 255), 1));
    geometry.setIndex(new BufferAttribute(p.vertices > 65535 ? new Uint32Array(blob, p.index, p.indices) : new Uint16Array(blob, p.index, p.indices), 1));
    return { piece: p, geometry };
  });
}

const kinds = new Map<string, Promise<Texture>>();

/** A picture of a material; one for the whole app, whoever asks first. `data`: not a colour. */
export function kindOf(name: string, data = false): Promise<Texture> {
  const known = kinds.get(name) ?? picture(`${import.meta.env.BASE_URL}rooms/${name}.webp`, { colour: !data, repeat: true });
  kinds.set(name, known);
  known.catch(() => kinds.delete(name));
  return known;
}

/** How every material of such a file looks. */
export const finishes = async ({ looks }: ShapeFile): Promise<Record<string, Finish>> =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(looks).map(async ([name, look]) => {
        const [map, fine] = await Promise.all([look.image && kindOf(look.image), look.fine && kindOf(look.fine, true)]);
        return [name, { look, ...(map && { map }), ...(fine && { fine }) }] as const;
      }),
    ),
  );

/** What a thing stands on at the very bottom: those go together. */
export const footOf = (thing: ThingAt, all: ThingAt[]): string => {
  const under = all.find((t) => t.id === thing.on);
  return under ? footOf(under, all) : thing.id;
};

/** Where a thing stands, in the room. */
export function placeOf(thing: ThingAt, all: ThingAt[]): Matrix4 {
  const own = new Matrix4().makeRotationY(((thing.turn ?? 0) * Math.PI) / 180).scale(new Vector3().setScalar(thing.scale ?? 1)).setPosition(...thing.at);
  const under = all.find((t) => t.id === thing.on);
  return under ? placeOf(under, all).multiply(own) : own;
}

export const lampsOf = (things: ThingAt[]): Lamp[] =>
  things.flatMap((t) => (t.light ? [{ ...t.light, id: t.id, at: new Vector3(...t.light.at).applyMatrix4(placeOf(t, things)), there: true, on: 1, gives: new Vector3() }] : []));

/** The room in its true measure: the bookcase was measured again after the room was made. */
export function fitted(file: RoomFile, wide: number, tall: number): RoomFile {
  const fit = ([x, y, z]: Three): Three => [x * wide, y * tall, z * wide];
  const { box, window, views, things, openings, solids } = file;
  const by = ([a, b]: [number, number], k: number): [number, number] => [a * k, b * k];
  return {
    ...file,
    box: { left: box.left * wide, right: box.right * wide, back: box.back * wide, ceiling: box.ceiling * tall, slope: (box.slope * tall) / wide },
    window: window && { ...window, at: fit(window.at), across: fit(window.across), up: fit(window.up) },
    views: views && Object.fromEntries(Object.entries(views).map(([name, v]) => [name, { ...v, eye: fit(v.eye), look: fit(v.look) }])),
    openings: openings?.map((o) => ({ ...o, along: by(o.along, wide), up: by(o.up, o.in === 'ceiling' ? wide : tall) })),
    solids: solids?.map((s) => ({ ...s, x: by(s.x, wide), y: by(s.y, tall), z: by(s.z, wide) })),
    things: things.map((t) => (t.on ? t : { ...t, at: fit(t.at) })),
    ...(file.unseen && { unseen: { ...file.unseen, past: by(file.unseen.past, wide), gaps: file.unseen.gaps?.map((g) => ({ from: by(g.from, wide), post: by(g.post, wide) })) } }),
  };
}

function sized(bake: BakeFile, { x, y }: Vector3): BakeFile {
  const { low, high, deep: [first, step, grows] } = bake.probes;
  return {
    ...bake,
    lamps: Object.fromEntries(Object.entries(bake.lamps).map(([id, at]) => [id, [at[0] * x, at[1] * y, at[2] * x]])),
    probes: { ...bake.probes, low: [low[0] * x, low[1] * y], high: [high[0] * x, high[1] * y], deep: [first * x, step * x, grows] },
  };
}

/** Nothing of it moves by itself: its place isn't worked out again for every picture. */
export function still(all: Object3D) {
  all.traverse((o) => {
    if (o !== all && Object.hasOwn(o, 'onBeforeRender')) return;
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
}

const folder = (scene: string) => `${import.meta.env.BASE_URL}rooms/${scene}/`;

function filesOf(scene: string, signal?: AbortSignal) {
  const json = <T>(name: string) => fetched(folder(scene) + name, signal).then((r) => r.json() as Promise<T>);
  return Promise.all([
    json<RoomFile>('room.json'),
    json<ShellFile>('shell.json'),
    fetched(`${folder(scene)}shell.bin`, signal).then((r) => r.arrayBuffer()),
    // A bake is a finish: with one that is missing, or made for another version of the app, there is plainer light.
    json<BakeFile>('bake.json').then((b) => (b.format === FORMAT ? b : undefined), () => undefined),
  ]);
}

/** What was asked for before the room itself. */
const coming = new Map<string, ReturnType<typeof filesOf>>();
/** A room that is wanted in a moment: its files and materials come now, together with the spines. */
export function expect(scene: string) {
  if (coming.has(scene)) return;
  const files = filesOf(scene);
  coming.set(scene, files);
  files.then(([, shell]) => finishes(shell)).catch(() => void coming.delete(scene)); // the room asks for it again
}

export async function loadRoom(scene: string, unit: Unit, hour: number, signal: AbortSignal): Promise<RoomModel> {
  const at = folder(scene);
  const early = coming.get(scene);
  coming.delete(scene);
  const [made, shell, blob, bake] = await (early?.catch(() => filesOf(scene, signal)) ?? filesOf(scene, signal));
  const now = { width: unit.width * MM, height: unit.height * MM };
  const size = new Vector3(now.width / shell.unit.width, now.height / shell.unit.height, now.width / shell.unit.width);
  const file = fitted(made, size.x, size.y);
  const mood = moods();
  const looks = await finishes(shell);
  // A board that has moved since: the bookcase is drawn from its measurements, until somebody bakes it again.
  const old = shell.shelves && !sameShelves(unit, shell.shelves);
  const all = shapes(shell, blob).filter(({ piece }) => !(old && piece.group === 'case'));
  const lamps = lampsOf(file.things);
  const of = (group: string) => all.filter(({ piece }) => piece.group === group).map(({ geometry }) => geometry);
  const light = new Lighting(mood, { box: file.box, window: file.window, dark: file.dark, lamps, unit: now }, { room: of('room'), ...(!old && { case: of('case') }) }, bake && sized(bake, size), at, signal, size);
  light.set(hour);
  await light.ready();
  const kept: { dispose: () => void }[] = [light];
  const group = new Group();
  group.scale.copy(size);
  if (file.window) openUp(mood, file.window);
  const meshes: Mesh<BufferGeometry, ShaderMaterial>[] = [];
  for (const { piece: p, geometry } of all) {
    geometry.computeBoundingBox();
    const mirrors = light.mirrors(geometry.boundingBox!.getCenter(new Vector3()).multiply(size));
    const material = surface(mood, p.material, { mirrors, ...looks[p.material.split('@')[0]], lit: p.group === 'outside' ? nothing : light.glow(p.group as 'case' | 'room'), outside: p.group === 'outside', indoors: p.group === 'case' });
    kept.push(geometry, material);
    const mesh = new Mesh(geometry, material);
    mesh.name = p.material;
    if (p.material.endsWith('@front')) mesh.renderOrder = 5;
    meshes.push(mesh);
  }
  for (const mesh of gathered(meshes)) {
    if (!meshes.includes(mesh)) kept.push(mesh.geometry, mesh.material);
    group.add(mesh);
  }
  if (old) {
    const name = shell.pieces.find((p) => p.group === 'case')!.material;
    const [geometry, material] = [carcassOf(unit).geometry(), surface(mood, name, { ...looks[name.split('@')[0]], drawn: true, indoors: true })];
    kept.push(geometry, material);
    const mesh = new Mesh(geometry, material);
    mesh.scale.set(1 / size.x, 1 / size.y, 1 / size.z); // it has its true size already
    group.add(mesh);
  }
  still(group);
  const asides = new Map<string, { value: number }>();
  const aside = (thing: string) => asides.get(thing) ?? asides.set(thing, { value: 0 }).get(thing)!;
  return { group, mood, bounds: file.box, plan: file, boxes: file.boxes ?? {}, aside, unit: now, window: file.window, things: file.things, lamps, light, dispose: () => kept.forEach((k) => k.dispose()) };
}
