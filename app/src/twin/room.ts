/** The room round a bookcase: the shape and the light were made in Blender (see /twin). */
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, FrontSide, Group, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshMatcapMaterial, RepeatWrapping, SRGBColorSpace, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, Texture, Vector2, Vector3 } from 'three';
import { bytes } from '../api';
import type { Fixture } from './decor';
import { colour3, LIGHT, moods, nothing, type Moods, type Time } from './light';

export interface Lit {
  image: string;
  scale: number;
}

interface Piece {
  group: 'case' | 'room' | 'outside';
  material: string;
  vertices: number;
  indices: number;
  position: number;
  normal: number;
  tile: number;
  light: number;
  index: number;
}

export interface RoomFile {
  unit: { width: number; height: number; depth: number };
  bounds: Bounds;
  /** Lamps that shine in the evening: place and size of the bulb. */
  lamps: [x: number, y: number, z: number, radius: number][];
  pieces: Piece[];
  light: Record<'case' | 'room' | 'spines', Partial<Record<Time, Lit>>>;
  around: Partial<Record<Time, Lit>>;
  plain: Record<string, [colour: number[], rough: number, metal: number]>;
  /** What can be tapped here besides the things on the shelves. */
  fixtures?: Fixture[];
  /** Where most of the light comes from. */
  from?: Record<Time, [x: number, y: number, z: number]>;
}

/** Where you can stand. */
export interface Bounds {
  left: number;
  right: number;
  back: number;
  /** Height of the ceiling at the left wall, and how much it drops per metre to the right. */
  ceiling: number;
  slope: number;
}

/** Two pictures of light and their strength, shared by every surface they fall on. */
export interface Light {
  day: { value: Texture };
  evening: { value: Texture };
  scale: { value: Vector2 };
}

const light = (): Light => ({ day: { value: nothing }, evening: { value: nothing }, scale: { value: new Vector2(1, 1) } });

export interface RoomModel {
  group: Group;
  mood: Moods;
  bounds: Bounds;
  /** Size of the bookcase the room was made for, to fit another measurement. */
  unit: { width: number; height: number };
  /** The light on the spines, and the light on a book held out into the room. */
  spines: Light & { open: Record<Time, Color> };
  fixtures: Fixture[];
  from: Record<Time, Vector3>;
  /** Loads the other time of day if it isn't there yet. */
  ready: (time: Time) => Promise<void>;
  dispose: () => void;
}

const SHINY: Record<string, [gloss: number, blur: number]> = {
  'paint-black': [0.55, 3.2],
  floor: [0.8, 2.6],
  pine: [0.4, 3.6],
  beam: [0.2, 4],
  chessboard: [0.8, 2.2],
  clock: [0.25, 3],
  painting: [0.7, 1.2],
};

export async function picture(url: string, { colour = false, repeat = false, signal }: { colour?: boolean; repeat?: boolean; signal?: AbortSignal } = {}): Promise<Texture> {
  // Decoded off the main thread, so nothing stutters while it loads.
  const bitmap = await createImageBitmap(await bytes(url, signal), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const texture = new Texture(bitmap);
  texture.flipY = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = colour ? 8 : 1;
  if (colour) texture.colorSpace = SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX = /* glsl */ `
attribute vec2 tile;
attribute vec2 glow;
varying vec2 vTile, vGlow, vFront;
varying vec3 vWorld, vNormal;
uniform vec2 front;
void main() {
  vTile = tile;
  vFront = (position.xy + normal.xy * 0.03) / front; // clear of the board itself, where it is dark
  vGlow = glow;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 colour;
#ifdef HAS_MAP
uniform sampler2D map;
#endif
uniform sampler2D dayLight, eveningLight;
uniform vec2 lightScale;
uniform float gloss, metal, blur;
#ifdef STEPS_ASIDE
uniform float aside;
#endif
#ifdef MIRRORED
uniform sampler2D mirrored;
uniform mat4 toMirror;
uniform float mirrors;
#endif
#ifdef EMPTY_LIGHT
uniform sampler2D dayEmpty, eveningEmpty;
uniform vec2 emptyScale;
#endif
varying vec2 vTile, vGlow, vFront;
varying vec3 vWorld, vNormal;
${LIGHT}
void main() {
  vec3 base = colour;
  #ifdef HAS_MAP
  base *= texture2D(map, vTile).rgb;
  #endif
  float solid = 1.0;
  #ifdef STEPS_ASIDE
  solid = 1.0 - aside;
  if (solid < 0.01) discard;
  #endif
  #ifdef OUTSIDE
  gl_FragColor = vec4(base * mix(vec3(4.2), vec3(0.05, 0.08, 0.17), evening), 1.0);
  #else
  #ifdef DRAWN_LIGHT
  vec3 light = mix(vec3(0.70, 0.71, 0.72), vec3(0.64, 0.52, 0.40), evening) * vGlow.x;
  #else
  vec3 day = unpack(texture2D(dayLight, vGlow), lightScale.x), night = unpack(texture2D(eveningLight, vGlow), lightScale.y);
  #ifdef EMPTY_LIGHT
  // Where a book stood in Blender no light came at all. When it is taken out, some does: a share of
  // what would reach the front of an empty shelf.
  float least = 0.3 * exp(min(vWorld.z, 0.0) * 5.0);
  day = max(day, unpack(texture2D(dayEmpty, vFront), emptyScale.x) * least);
  night = max(night, unpack(texture2D(eveningEmpty, vFront), emptyScale.y) * least);
  #endif
  vec3 light = seenLight(day, night);
  #endif
  light *= shadeAt(vWorld);
  vec3 seen = base * light * (1.0 - metal);
  #ifdef VELVET
  // Its pile catches the light where you look along it, and swallows it where you look into it.
  float along = 1.0 - max(dot(normalize(vNormal), normalize(cameraPosition - vWorld)), 0.0);
  seen *= 0.8 + 2.4 * along * along * along;
  #endif
  #ifdef SHINY
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 v = normalize(cameraPosition - vWorld);
  float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  // In the dark of a shelf there is nothing to mirror.
  float open = smoothstep(0.0, 0.22, dot(light, vec3(0.333)));
  #ifdef INDOORS
  open *= mix(0.1, 1.0, max(n.z, 0.0)); // the inside of a shelf faces the shelf, not the room
  #endif
  #ifdef MIRRORED
  // Tiles: the joints are dull, and the glaze is never quite flat.
  float here = dot(texture2D(map, vTile).rgb, vec3(0.333));
  float glaze = smoothstep(0.2, 0.42, here) * mirrors;
  vec2 dent = vec2(dot(texture2D(map, vTile + vec2(0.006, 0.0)).rgb, vec3(0.333)), dot(texture2D(map, vTile + vec2(0.0, 0.006)).rgb, vec3(0.333))) - here;
  vec4 at = toMirror * vec4(vWorld, 1.0);
  vec2 spot = at.xy / at.w + clamp(dent, -0.12, 0.12) * vec2(0.06, 0.12);
  // What is further from the floor is seen less sharply; it is also further up in the mirror.
  vec3 other = textureLod(mirrored, spot, 1.2).rgb * 0.5 + textureLod(mirrored, spot, 2.6).rgb * 0.3 + textureLod(mirrored, spot, 4.0).rgb * 0.2;
  seen = mix(seen, seen * 0.8 + other * (0.2 + 1.6 * f), glaze);
  open *= 1.0 - glaze;
  #endif
  seen += mirror(reflect(-v, n), blur) * mix(vec3(f * gloss * open), base * 1.5, metal) + base * light * metal * 0.7;
  #endif
  gl_FragColor = vec4(seen, solid);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** What a surface is made of; the texture may still be loading. */
export function surface(mood: Moods, name: string, options: { colour?: number[]; map?: Texture; light?: Light; empty?: { light: Light; width: number; height: number }; drawn?: boolean; metal?: number; shine?: [number, number]; outside?: boolean; indoors?: boolean }): ShaderMaterial {
  const [plain, where] = name.split('@');
  const shine = options.shine ?? SHINY[plain];
  const defines: Record<string, string> = {};
  if (options.map) defines.HAS_MAP = '';
  if (shine || options.metal) defines.SHINY = '';
  if (where === 'front') defines.STEPS_ASIDE = '';
  if (options.outside) defines.OUTSIDE = '';
  if (options.drawn) defines.DRAWN_LIGHT = '';
  if (options.indoors) defines.INDOORS = '';
  if (options.empty) defines.EMPTY_LIGHT = '';
  if (plain === 'floor') defines.MIRRORED = '';
  if (plain === 'velvet') defines.VELVET = '';
  return new ShaderMaterial({
    name,
    defines,
    uniforms: {
      ...mood,
      colour: { value: colour3(options.colour ?? [1, 1, 1]) },
      map: { value: options.map ?? nothing },
      dayLight: options.light?.day ?? { value: nothing },
      eveningLight: options.light?.evening ?? { value: nothing },
      lightScale: options.light?.scale ?? { value: new Vector2(1, 1) },
      dayEmpty: options.empty?.light.day ?? { value: nothing },
      eveningEmpty: options.empty?.light.evening ?? { value: nothing },
      emptyScale: options.empty?.light.scale ?? { value: new Vector2(1, 1) },
      front: { value: new Vector2(options.empty?.width ?? 1, options.empty?.height ?? 1) },
      gloss: { value: shine?.[0] ?? 0 },
      blur: { value: shine?.[1] ?? 2 },
      metal: { value: options.metal ?? 0 },
      mirrored: { value: nothing },
      toMirror: { value: new Matrix4() },
      mirrors: { value: 0 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: plain === 'drape' || plain === 'voile' || options.metal ? DoubleSide : FrontSide,
    transparent: where === 'front',
  });
}

/** Nobody has made this room; a connection that dropped is something else. */
export class NoSuchRoom extends Error {}

export async function loadRoom(scene: string, time: Time, signal: AbortSignal): Promise<RoomModel> {
  const at = `${import.meta.env.BASE_URL}rooms/${scene}/`;
  const get = async (name: string) => {
    const response = await fetch(at + name, { signal });
    // The server answers an address it doesn't know with the app itself.
    if (response.status === 404 || response.headers.get('content-type')?.startsWith('text/html')) throw new NoSuchRoom(at + name);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response;
  };
  const [file, blob] = await Promise.all([get('room.json').then((r) => r.json() as Promise<RoomFile>), get('room.bin').then((r) => r.arrayBuffer())]);
  const mood = moods();
  const lights: Record<string, Light> = { case: light(), room: light(), spines: light(), outside: light() };
  const open = { day: new Color(0.5, 0.5, 0.5), evening: new Color(0.5, 0.4, 0.3) };
  const loaded = new Map<Time, Promise<void>>();
  const kept: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(thing: T) => (kept.push(thing), thing);

  const ready = (when: Time): Promise<void> => {
    const known = loaded.get(when);
    if (known) return known;
    const work = (async () => {
      const other = when === 'day' ? 'evening' : 'day';
      const first = !loaded.has(other);
      const parts = await Promise.all(
        [...Object.entries(file.light), ['around', file.around] as const].map(async ([name, sets]) => {
          const lit = sets[when];
          return lit && ([name, lit.scale, keep(await picture(at + lit.image, { signal }))] as const);
        }),
      );
      for (const part of parts) {
        if (!part) continue;
        const [name, scale, texture] = part;
        if (name === 'around') {
          texture.wrapS = RepeatWrapping;
          mood[`${when}Around`].value = texture;
          mood.aroundScale.value[when === 'day' ? 'x' : 'y'] = scale;
          if (first) {
            mood[`${other}Around`].value = texture;
            mood.aroundScale.value.set(scale, scale);
          }
          continue;
        }
        const one = lights[name];
        one[when].value = texture;
        one.scale.value[when === 'day' ? 'x' : 'y'] = scale;
        if (first) {
          one[other].value = texture;
          one.scale.value.set(scale, scale);
        }
        if (name === 'spines') open[when].copy(average(texture, scale)); // others hold on to this one
      }
    })();
    loaded.set(when, work);
    work.catch(() => loaded.delete(when));
    return work;
  };

  const names = new Set(file.pieces.map((p) => p.material.split('@')[0]).filter((n) => !file.plain[n]));
  const [maps] = await Promise.all([
    Promise.all([...names].map(async (n) => [n, keep(await picture(`${import.meta.env.BASE_URL}rooms/${n}.webp`, { colour: true, repeat: true, signal }))] as const)).then((m) => new Map(m)),
    ready(time),
  ]);

  const group = new Group();
  for (const p of file.pieces) {
    const geometry = keep(new BufferGeometry());
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(blob, p.position, p.vertices * 3), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Int8Array(blob, p.normal, p.vertices * 3), 3, true));
    geometry.setAttribute('tile', new BufferAttribute(new Float32Array(blob, p.tile, p.vertices * 2), 2));
    geometry.setAttribute('glow', new BufferAttribute(new Uint16Array(blob, p.light, p.vertices * 2), 2, true));
    geometry.setIndex(new BufferAttribute(p.vertices > 65535 ? new Uint32Array(blob, p.index, p.indices) : new Uint16Array(blob, p.index, p.indices), 1));
    const name = p.material.split('@')[0];
    const plain = file.plain[name];
    const metal = plain?.[2] ?? 0;
    const material = keep(
      surface(mood, p.material, {
        map: maps.get(name),
        colour: plain?.[0],
        metal,
        shine: metal ? [1, 1 + plain[1] * 4] : plain && plain[1] < 0.45 ? [0.7, 2.4] : undefined,
        light: lights[p.group],
        empty: p.group === 'case' ? { light: lights.spines, ...file.unit } : undefined,
        outside: p.group === 'outside',
        indoors: p.group === 'case',
      }),
    );
    const mesh = new Mesh(geometry, material);
    mesh.name = p.material;
    if (p.material.endsWith('@front')) mesh.renderOrder = 5;
    group.add(mesh);
  }
  for (const lamp of file.lamps) group.add(bulb(lamp, mood, keep));
  return {
    group,
    mood,
    bounds: file.bounds,
    unit: file.unit,
    spines: { ...lights.spines, open },
    fixtures: file.fixtures ?? [],
    from: { day: new Vector3(...(file.from?.day ?? [-0.6, 2.2, 2.6])), evening: new Vector3(...(file.from?.evening ?? [file.unit.width / 2, 2.3, 1.6])) },
    ready,
    dispose: () => kept.forEach((k) => k.dispose()),
  };
}

/** The mean light in a picture of light. */
function average(texture: Texture, scale: number): Color {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const draw = canvas.getContext('2d', { willReadFrequently: true })!;
  draw.drawImage(texture.image as ImageBitmap, 0, 0, 16, 16);
  const { data } = draw.getImageData(0, 0, 16, 16);
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += ((data[i + c] / 255) ** 3 * scale) / 256;
  return new Color(sum[0], sum[1], sum[2]);
}

/** Frosted glass as it is lit from the window side: light at the top left, darker round the edge. */
function frosted(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const draw = canvas.getContext('2d')!;
  const round = draw.createRadialGradient(24, 20, 2, 32, 32, 34);
  round.addColorStop(0, '#fff');
  round.addColorStop(0.6, '#f4f1ec');
  round.addColorStop(1, '#c4bfb7');
  draw.fillStyle = round;
  draw.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A lamp you can see: the bulb, and the haze of light round it in the evening. */
function bulb([x, y, z, radius]: [number, number, number, number], mood: Moods, keep: <T extends { dispose: () => void }>(thing: T) => T): Group {
  const lamp = new Group();
  lamp.position.set(x, y, z);
  const glass = keep(new MeshMatcapMaterial({ matcap: keep(frosted()) }));
  if (radius > 0) lamp.add(new Mesh(keep(new SphereGeometry(radius, 20, 14)), glass));
  else {
    // a frosted bowl on the wall
    const profile = [0, 0.05, 0.09, 0.118, 0.13, 0.126].map((r, n) => new Vector2(r, [0.062, 0.057, 0.043, 0.02, -0.006, -0.03][n]));
    const bowl = new Mesh(keep(new LatheGeometry(profile, 40)), glass);
    bowl.rotation.z = -Math.PI / 2;
    glass.side = DoubleSide;
    lamp.add(bowl);
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const draw = canvas.getContext('2d')!;
  const fall = draw.createRadialGradient(64, 64, 0, 64, 64, 64);
  fall.addColorStop(0, 'rgba(255,214,160,0.85)');
  fall.addColorStop(0.18, 'rgba(255,190,120,0.34)');
  fall.addColorStop(0.5, 'rgba(255,170,95,0.08)');
  fall.addColorStop(1, 'rgba(255,160,80,0)');
  draw.fillStyle = fall;
  draw.fillRect(0, 0, 128, 128);
  const haze = keep(new SpriteMaterial({ map: keep(new CanvasTexture(canvas)), blending: AdditiveBlending, depthWrite: false, transparent: true }));
  const sprite = new Sprite(haze);
  sprite.scale.setScalar(radius > 0 ? 0.75 : 0.9);
  sprite.onBeforeRender = () => {
    haze.opacity = 0.9 * mood.evening.value;
    const e = mood.evening.value;
    glass.color.setRGB(0.62 + 5.4 * e, 0.6 + 3.6 * e, 0.56 + 1.7 * e);
  };
  lamp.add(sprite);
  return lamp;
}
