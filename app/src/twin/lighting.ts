/**
 * All the light of one room: which sources there are, what was baked of them, and how they add up now.
 *
 * A source without a bake, or a lamp that isn't where it was baked, is estimated instead
 * (estimate.ts). So a room looks right with an old bake and with none.
 */
import { BufferGeometry, DataTexture, FloatType, Float32BufferAttribute, LinearFilter, RepeatWrapping, type Texture, Vector3, Vector4, type WebGLRenderer } from 'three';
import { estimate, gridOf, lamp, patch, skyIn } from './estimate';
import { Glow, takenOf, type Block } from './glow';
import { landsAt, tune, type Opening } from './hours';
import type { Mirrored, Moods } from './light';
import type { Occupied } from './occupied';
import { picture } from './picture';
import { Probes, unpicked, type Grid, type Shares, type Three } from './probes';
import type { Bounds } from './room';

export interface Lit {
  image: string;
  scale: Three;
  vivid: number;
}
type Group = 'case' | 'room' | 'spines' | 'floor';

/** The room all round, as it is seen from one spot. */
interface Seen {
  at: Three;
  images: Record<string, Lit>;
}

/** What the bake left behind (twin/bake.py). */
export interface BakeFile {
  format: number;
  /** Where each lamp was. */
  lamps: Record<string, Three>;
  /** What each of them gave, of red, green and blue. */
  bulbs?: Record<string, Three>;
  suns: number[];
  light: Record<Group, Record<string, Lit>>;
  around: Seen & { more?: (Seen & { from: Three; to: Three })[] };
  probes: Grid & { images: Record<string, { image: string; scale: number }> };
}
export const FORMAT = 3;

/** A lamp as it stands in the room now. */
export interface Lamp {
  id: string;
  at: Vector3;
  colour: Three;
  watts: number;
  radius: number;
  /** It stays on at night. */
  late?: boolean;
  /** How far it is on by day, in a room that has little daylight. */
  day?: number;
  /** And how far in the evening, where another lamp leads. */
  evening?: number;
  /** Whether it is in the room; how far it is on (0 to 1) follows softly. */
  there: boolean;
  on: number;
  /** Somebody has put this one out. */
  out?: boolean;
  /** What it gives now, for the glass and the shade round it. */
  gives: Vector3;
}

const SAME = 0.02; // metres: nearer than this it is where it was baked
const SUNS = [9, 12.5, 17];
const FADES = 0.6; // seconds

export class Lighting {
  private readonly probes: Probes;
  /** What nobody has baked. */
  private readonly guess: Probes;
  private readonly pale?: DataTexture;
  private readonly glows: Partial<Record<Group | 'around', Glow>> = {};
  /** What is mirrored round a corner, and between which corners. */
  private readonly corners: { glow: Glow; seen: Seen; low: Vector3; high: Vector3; own: Mirrored }[] = [];
  private readonly loaded = new Map<string, Promise<void>>();
  private readonly here = new Set<string>();
  private hour = 12;
  private stale = true; // the shares, or what there is to add up
  private settled = true;
  private begun = false; // it has been put together once
  private turns = false; // a lamp or the hour is on its way
  private readonly up = new Set<Texture>(); // the pictures that are on the graphics chip
  private moved = true; // what stands in the room
  private refilled = true; // what stands on the shelves
  private taken?: DataTexture;
  blocks: Block[] = [];
  /** For looking at one kind of light alone, what is left out: 'sky', 'lamp', 'sun-' (what has bounced), 'direct' (the sun itself). */
  readonly without = new Set<string>();

  constructor(
    private readonly mood: Moods,
    private readonly room: { box: Bounds; window?: Opening; dark?: Three; lamps: Lamp[]; unit: { width: number; height: number } },
    shell: Partial<Record<'case' | 'room', BufferGeometry[]>>,
    private readonly bake: BakeFile | undefined,
    private readonly at: string,
    private readonly signal: AbortSignal,
    size?: Vector3,
  ) {
    this.probes = new Probes(bake?.probes ?? gridOf(room.box));
    this.guess = new Probes(this.probes.grid);
    this.probes.place(mood);
    mood.probes.value = this.probes.texture;
    mood.guess.value = this.guess.texture;
    const { left, right, back, ceiling } = room.box;
    mood.roomLow.value.set(left, 0, -0.3);
    mood.roomHigh.value.set(right, ceiling, back);
    mood.unitSize.value.set(room.unit.width, room.unit.height);
    if (shell.case) this.glows.case = new Glow(1024, 1024, shell.case, size);
    if (shell.room) this.glows.room = new Glow(1024, 1024, shell.room, size);
    this.glows.floor = new Glow(512, 512, [flooring(room.box)]);
    this.glows.spines = new Glow(256, 256);
    mood.front.value = this.glows.spines.target.texture;
    mood.floor.value = this.glows.floor.target.texture;
    if (bake) {
      this.glows.around = new Glow(256, 128);
      mood.around.value = this.glows.around.target.texture;
      mood.aroundAt.value.set(...bake.around.at);
      this.corners = (bake.around.more ?? []).map(({ from, to, ...seen }) => {
        const glow = new Glow(256, 128);
        const [low, high] = [new Vector3(...from), new Vector3(...to)];
        return { glow, seen, low, high, own: { around: { value: glow.target.texture }, aroundAt: { value: new Vector3(...seen.at) }, roomLow: { value: low }, roomHigh: { value: high } } };
      });
    } else {
      this.pale = new DataTexture(new Float32Array(32 * 16 * 4).fill(1), 32, 16);
      Object.assign(this.pale, { type: FloatType, wrapS: RepeatWrapping, minFilter: LinearFilter, magFilter: LinearFilter });
      mood.around.value = this.pale;
      mood.aroundAt.value.set((left + right) / 2, 1.25, back / 2);
    }
  }

  /** What something mirrors whose middle is here, if that isn't what the room as a whole does. */
  mirrors = (p: Vector3): Partial<Mirrored> => this.corners.find(({ low, high }) => p.clone().clamp(low, high).distanceTo(p) < 0.01)?.own ?? {};

  /** The picture that a part of the shell reads its light from. */
  glow = (group: 'case' | 'room') => this.glows[group]?.target.texture;

  private get suns() {
    return this.bake?.suns ?? SUNS;
  }

  /** The light of this hour. */
  set(hour: number) {
    this.hour = hour;
    this.stale = this.turns = true;
    this.tuned(hour);
  }

  /** Something was moved, taken away or brought in: a lamp too. */
  stirred() {
    this.moved = this.stale = true;
  }

  /** A lamp that came or went: its light comes and goes softly. Tells whether it is still on its way. */
  step(dt: number): boolean {
    const burns = (l: Lamp) => l.there && !l.out;
    const late = this.room.lamps.filter((l) => l.on !== Number(burns(l)));
    for (const l of late) l.on = Math.min(1, Math.max(0, l.on + (burns(l) ? dt : -dt) / FADES));
    if (late.length) this.stale = this.turns = true;
    return late.length > 0;
  }

  /** The books and ornaments on the shelves. */
  shelve(full: Occupied) {
    this.taken?.dispose();
    this.taken = takenOf(full);
    this.refilled = true;
  }

  /** Brings in the pictures of what shines at this hour. Without a connection there is an estimate. */
  async ready(hour = this.hour): Promise<void> {
    const shares = this.tuned(hour);
    if (hour !== this.hour) this.tuned(this.hour);
    await this.fetch([...shares].filter(([, share]) => share.some((s) => s > 0)).map(([name]) => name));
  }

  /** And of everything else, for later in the day. */
  rest = () => this.fetch([...this.tuned(this.hour).keys()]);

  private tuned = (hour: number) => tune(this.mood, hour, { opening: this.room.window, suns: this.suns, dark: this.room.dark, lamps: this.room.lamps.map(({ id, late, day, evening }) => ({ name: `lamp-${id}`, late, day, evening })) });

  private async fetch(names: string[]) {
    await Promise.all(names.map((name) => {
      if (!this.loaded.has(name)) this.loaded.set(name, this.fetchOne(name).catch(() => {}));
      return this.loaded.get(name);
    }));
  }

  private async fetchOne(name: string) {
    const { bake, glows, corners, at, signal } = this;
    if (!bake?.probes.images[name]) return;
    const get = async <L extends { image: string }>(lit: L) => ({ ...lit, texture: await picture(at + lit.image, { signal }) });
    const parts = [
      ...(Object.keys(glows) as (keyof typeof glows)[]).map((g) => [glows[g]!, g === 'around' ? bake.around.images[name] : bake.light[g][name]] as const),
      ...corners.map(({ glow, seen }) => [glow, seen.images[name]] as const),
    ];
    const [grid, ...pictures] = await Promise.all([get(bake.probes.images[name]), ...parts.map(([, lit]) => get(lit))]);
    parts.forEach(([glow], n) => glow.layers.set(name, pictures[n]));
    this.probes.layers.set(name, unpicked(pixels(grid.texture.image as ImageBitmap), this.probes.grid, grid.scale));
    grid.texture.dispose();
    this.here.add(name);
    if (this.tuned(this.hour).get(name)?.some((share) => share > 0)) this.stale = true; // one for later changes nothing now
  }

  /** Whether there are pictures of this source as it is now. */
  private baked(name: string): boolean {
    if (!this.here.has(name)) return false;
    const lamp = this.room.lamps.find((l) => `lamp-${l.id}` === name);
    return !lamp || lamp.at.distanceTo(at.set(...this.bake!.lamps[lamp.id])) < SAME;
  }

  /** Something has changed that isn't drawn yet. */
  get due() {
    return this.stale || this.refilled;
  }

  /** Puts the light together when something has changed. `passing`: somebody moves the room, so the pictures it takes go to the graphics chip one at a time first. But not while the light itself comes or goes: the walls would stay behind, and then catch up at once. */
  draw(renderer: WebGLRenderer, passing = false) {
    if (!this.due) return;
    this.settled = false;
    const { mood, glows, room, without, probes, guess } = this;
    const shares = this.tuned(this.hour);
    // Other books on the shelves change nothing but the shade in the bookcase.
    const only = !this.stale && this.begun;
    const parts = only ? [glows.case] : [...Object.values(glows), ...this.corners.map((c) => c.glow)];
    for (const part of parts)
      for (const [name, { texture }] of part?.layers ?? []) {
        if (this.up.has(texture) || !shares.get(name)?.some((s) => s > 0)) continue;
        this.up.add(texture);
        if (!passing || this.turns || !this.begun) continue;
        renderer.initTexture(texture);
        return;
      }
    this.stale = this.turns = false;
    this.begun = true;
    for (const l of room.lamps) {
      const share = shares.get(`lamp-${l.id}`)!.map((s) => s * l.on) as Three;
      shares.set(`lamp-${l.id}`, share);
      l.gives.set(...share);
    }
    if (without.has('direct')) mood.sun.value.set(0, 0, 0);
    for (const name of shares.keys()) if ([...without].some((w) => name.startsWith(w))) shares.set(name, [0, 0, 0]);
    const baked: Shares = new Map();
    const guessed: Shares = new Map();
    for (const [name, share] of shares) {
      const lamp = room.lamps.find((l) => `lamp-${l.id}` === name);
      if (this.baked(name)) baked.set(name, lamp ? rebulbed(share, lamp, this.bake!.bulbs?.[lamp.id]) : share);
      else guessed.set(name, share);
    }

    const own = room.lamps.map(({ id }) => `lamp-${id}`);
    const lamps = room.lamps.map(({ at, radius }) => new Vector4(at.x, at.y, at.z, radius));
    const { autoClear } = renderer;
    renderer.autoClear = false;
    if (this.moved) for (const g of ['case', 'room', 'floor'] as const) glows[g]?.darken(renderer, this.blocks, lamps);
    if ((this.moved || this.refilled) && this.taken) glows.case?.shelve(renderer, this.taken, room.unit);
    this.refilled = false;
    for (const part of parts) part?.mix(renderer, baked, own);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
    if (only) return;

    if (this.moved) guess.layers.clear();
    this.moved = false;
    for (const [name, share] of guessed) if (share.some((s) => s > 0) && !guess.layers.has(name)) guess.layers.set(name, this.estimated(name));
    mood.guessing.value = guessed.size ? 1 : 0;
    if (guessed.size) guess.mix(guessed);
    probes.mix(baked, guessed.size ? { shares: guessed, layers: guess.layers } : undefined);
    if (this.pale) probes.paintAround(this.pale);
  }

  /** The light stands still: gives back what only a change needs. */
  settle() {
    if (this.settled) return;
    this.settled = true;
    for (const glow of [...Object.values(this.glows), ...this.corners.map((c) => c.glow)]) glow.rest();
    this.up.clear();
  }

  private estimated(name: string): Float32Array {
    const { room, probes: { grid } } = this;
    const source = room.lamps.find((l) => `lamp-${l.id}` === name);
    const shine = source ? lamp(source.at, source) : room.window && (name === 'sky' ? skyIn(room.window) : patch(room.window, landsAt(room.window, this.suns[Number(name.slice(4))])));
    return shine ? estimate(grid, room.box, shine) : new Float32Array(grid.size[0] * grid.size[1] * grid.size[2] * 18).fill(0.35); // a room of which we know no window
  }

  /** The way to where most of the light at this point comes from. */
  towards = (p: Vector3) => this.probes.towards(p);

  dispose() {
    for (const thing of [this.taken, this.pale, this.probes, this.guess, ...Object.values(this.glows), ...this.corners.map((c) => c.glow)]) thing?.dispose();
  }
}
const at = new Vector3();

/** What a lamp gives that got another bulb since the bake: that much more, or of another colour. */
export const rebulbed = (share: Three, { watts, colour }: Pick<Lamp, 'watts' | 'colour'>, was?: Three): Three => (was ? (share.map((s, n) => (s * watts * colour[n]) / was[n]) as Three) : share);

/** Just above the floor, as a rug lies. */
function flooring({ left, right, back }: Bounds): BufferGeometry {
  const sheet = new BufferGeometry();
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
  sheet.setAttribute('position', new Float32BufferAttribute(corners.flatMap(([u, v]) => [left + (right - left) * u, 0.013, back * (1 - v)]), 3));
  sheet.setAttribute('normal', new Float32BufferAttribute(corners.flatMap(() => [0, 1, 0]), 3));
  sheet.setAttribute('glow', new Float32BufferAttribute(corners.flat(), 2));
  sheet.setIndex([0, 1, 2, 0, 2, 3]);
  return sheet;
}

function pixels(image: ImageBitmap): ImageData {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [image.width, image.height];
  const draw = canvas.getContext('2d', { willReadFrequently: true })!;
  draw.translate(0, image.height); // it was turned over for the graphics chip
  draw.scale(1, -1);
  draw.drawImage(image, 0, 0);
  return draw.getImageData(0, 0, image.width, image.height);
}
