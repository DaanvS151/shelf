/**
 * The things in a room that are only a shape: a table, a chair, a rug, a lamp. Each kind is one small
 * file; where they stand is in the description of the room. Their light, their shade and their
 * shadow follow from that (probes.ts, glow.ts, sun.ts), so moving one is a change of numbers.
 */
import { AdditiveBlending, BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Matrix4, Box3, Mesh, MeshBasicMaterial, MeshMatcapMaterial, Quaternion, Ray, type ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';
import { broke } from '../lib/diary';
import { later, patient } from '../lib/patient';
import { gathered } from './gather';
import type { Block } from './glow';
import { fetched, finishes, footOf, lampsOf, placeOf, shapes, still, surface, type RoomModel, type ShapeFile, type ThingAt } from './room';

interface ThingFile extends ShapeFile {
  /** Boxes that are roughly its shape: from corner to corner, in its own coordinates, and how much light they keep (all of it if it isn't said). */
  blocks: [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, solid?: number][];
  /** Round bars, from end to end and how thick (the radius). If it has these, they make its shadow and the boxes don't. */
  rods?: [ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number][];
}

/** The preview may only have so many files, so there the two of a kind are one: how long the first is, the first, and the second (see vite.config.ts). */
async function shapeOf(kind: string, signal: AbortSignal): Promise<[ThingFile, ArrayBuffer]> {
  const at = `${import.meta.env.BASE_URL}rooms/things/${kind}`;
  if (import.meta.env.MODE !== 'demo') return Promise.all([fetched(`${at}.json`, signal).then((r) => r.json() as Promise<ThingFile>), fetched(`${at}.bin`, signal).then((r) => r.arrayBuffer())]);
  const both = await fetched(`${at}.all.bin`, signal).then((r) => r.arrayBuffer());
  const end = 4 + new DataView(both).getUint32(0, true);
  return [JSON.parse(new TextDecoder().decode(new Uint8Array(both, 4, end - 4))) as ThingFile, both.slice(end)];
}

/** Metres: what is lower only lies there. */
export const FLAT = 0.02;

export class Things {
  readonly group = new Group();
  private readonly kept: { dispose: () => void }[] = [];
  private readonly made = new Map<string, { group: Group; blocks: ThingFile['blocks']; rods?: ThingFile['rods'] }>();
  private gone = false;

  /** `late` hears of what arrives after the room was shown. */
  constructor(private readonly room: RoomModel, private readonly signal: AbortSignal, private readonly late = () => {}) {
    still(this.group);
  }

  /** Brings in the ones that aren't living ornaments (`others`), and puts them in their places. */
  async furnish(others: (kind: string) => boolean) {
    const missing: ThingAt[] = [];
    await Promise.all(
      this.room.things
        .filter((t) => !others(t.kind) && !this.made.has(t.id) && !this.room.plan.unseen?.things?.includes(t.id))
        .map((t) =>
          this.make(t).catch((e: unknown) => {
            if (e instanceof TypeError) missing.push(t); // the connection dropped
            else this.without(t, e);
          }),
        ),
    );
    this.place();
    void this.bring(missing);
  }

  /** The room is there without them; they come in as soon as they can. */
  private async bring(missing: ThingAt[]) {
    const bring = async (t: ThingAt) => {
      await later(2000);
      if (this.signal.aborted) return;
      await patient(async () => this.made.has(t.id) || this.make(t), this.signal, [4000, 10_000, 30_000, 60_000]);
      if (this.gone) return;
      this.place();
      this.late();
    };
    await Promise.all(missing.map((t) => bring(t).catch((e: unknown) => this.without(t, e))));
  }

  private without(t: ThingAt, e: unknown) {
    if (this.signal.aborted) return;
    console.warn(t.kind, e); // the room is fine without it
    broke(e, `a thing in the room, ${t.kind}`);
  }

  private async make(thing: ThingAt) {
    const [file, blob] = await shapeOf(thing.kind, this.signal);
    const looks = await finishes(file);
    if (this.gone) return;
    const { mood, lamps, light, things } = this.room;
    const middle = new Vector3().setFromMatrixPosition(placeOf(thing, things));
    const lamp = lamps.find((l) => l.id === thing.id);
    const group = new Group();
    const meshes: Mesh<BufferGeometry, ShaderMaterial>[] = [];
    let edged = false;
    for (const { piece, geometry } of shapes(file, blob)) {
      this.kept.push(geometry);
      const [name, part] = piece.material.split('@');
      const flat = lies(geometry);
      const material = surface(mood, thing.front ? `${piece.material}@front` : piece.material, { ...looks[name], lamp, mirrors: light.mirrors(middle), shaded: piece.shade !== undefined, aside: this.room.aside(footOf(thing, this.room.things)), ...(flat && { flat, lit: mood.floor.value }) });
      this.kept.push(material);
      const mesh = new Mesh(geometry, material);
      mesh.userData.covers = flat && cornered(geometry); // the floor under it
      if (thing.front) mesh.renderOrder = 5;
      if (part === 'hour' || part === 'minute')
        mesh.onBeforeRender = () => {
          const now = new Date();
          const hours = now.getHours() + now.getMinutes() / 60;
          mesh.rotation.z = -2 * Math.PI * (part === 'hour' ? hours / 12 : hours);
          mesh.updateMatrixWorld();
        };
      meshes.push(mesh);
      if (flat && !edged) {
        const [line, dark] = [contact(geometry), new MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, vertexColors: true, toneMapped: false })];
        this.kept.push(line, dark);
        group.add(new Mesh(line, dark));
        edged = true;
      }
    }
    for (const mesh of gathered(meshes)) {
      if (!meshes.includes(mesh)) this.kept.push(mesh.geometry, mesh.material);
      group.add(mesh);
    }
    const under = feet(file.blocks, thing.scale);
    if (under) {
      const dark = new MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, vertexColors: true, toneMapped: false });
      const mesh = new Mesh(under, dark);
      const aside = (mesh.userData.aside = this.room.aside(footOf(thing, things)));
      mesh.onBeforeRender = () => void (dark.opacity = 1 - aside.value); // it goes along with what stands on it
      this.kept.push(under, dark);
      group.add(mesh);
    }
    if (thing.light && lamp) group.add(this.glass(thing.light, lamp.gives));
    still(group); // see place
    this.made.set(thing.id, { group, blocks: file.blocks, rods: file.rods });
    this.group.add(group);
  }

  /** Puts every thing where the description says, and takes away what isn't in it any more. */
  place() {
    const { things, lamps, light } = this.room;
    const now = lampsOf(things);
    for (const l of lamps) l.there = now.some(({ id }) => id === l.id);
    for (const l of now) {
      const known = lamps.find(({ id }) => id === l.id);
      if (known) {
        known.at.copy(l.at);
        Object.assign(known, { watts: l.watts, colour: l.colour });
      }
      else lamps.push({ ...l, on: 0 });
    }
    const blocks: Block[] = [];
    for (const [id, { group, blocks: own, rods }] of this.made) {
      const thing = things.find((t) => t.id === id);
      group.visible = Boolean(thing);
      if (!thing) continue;
      group.matrix.copy(placeOf(thing, things));
      group.updateMatrixWorld(true);
      for (const [ax, ay, az, bx, by, bz, r] of rods ?? []) {
        const [a, b] = [new Vector3(ax, ay, az), new Vector3(bx, by, bz)];
        const along = b.clone().sub(a);
        const middle = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize())).setPosition(a.add(b).divideScalar(2));
        blocks.push({ to: group.matrix.clone().multiply(middle).invert(), half: new Vector3(r, (along.length() + Math.min(r, 0.04)) / 2, r), solid: 1, rod: true });
      }
      for (const [x0, y0, z0, x1, y1, z1, solid = 1] of rods ? [] : own) {
        if (y1 - y0 < FLAT) continue; // a rug takes no light from what stands round it
        const middle = new Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        blocks.push({ to: group.matrix.clone().multiply(middle).invert(), half: new Vector3(x1 - x0, y1 - y0, z1 - z0).multiplyScalar(0.5), solid });
      }
    }
    // The living ones don't tell their shape, but the description says how large they are.
    for (const t of things) if (!this.made.has(t.id) && t.size) blocks.push({ to: placeOf(t, things).multiply(new Matrix4().makeTranslation(0, t.size[1] / 2, 0)).invert(), half: new Vector3(...t.size).multiplyScalar(0.42), solid: 1 });
    light.blocks = blocks;
    light.stirred();
  }

  /** The haze of light round a lamp, and the bulb if you see it: what else shines is a thin material. */
  private glass({ at, bulb, face, haze: dazzles = 1, aim = [0, -1, 0] }: NonNullable<ThingAt['light']>, gives: Vector3): Group {
    const keep = <T extends { dispose: () => void }>(thing: T) => (this.kept.push(thing), thing);
    const { mood } = this.room;
    const lamp = new Group();
    lamp.position.set(...at);
    if (bulb || face) {
      const glass = keep(new MeshMatcapMaterial({ matcap: keep(frosted()) }));
      const ball = new Mesh(keep(new SphereGeometry(bulb ?? face, 20, 14)), glass);
      if (face) {
        ball.scale.z = 0.12;
        ball.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...aim).normalize());
      }
      ball.onBeforeRender = () => {
        const [e, day] = [gives.x, 0.1 + 0.6 * mood.sky.value.y];
        glass.color.setRGB(day + 5 * e, day + 3.5 * e, 0.96 * day + 1.7 * e);
      };
      lamp.add(ball);
    }
    const haze = keep(new SpriteMaterial({ map: keep(halo(face ? [0.9, 0.52, 0.16, 0.045] : [0.9, 0.36, 0.12, 0.035])), blending: AdditiveBlending, depthWrite: false, transparent: true }));
    if (face) haze.color.setRGB(1.2, 1.3, 1.6); // an open mouth is whiter and dazzles more than a shade
    const sprite = new Sprite(haze);
    sprite.renderOrder = 6; // over what can step aside
    const eye = new Vector3();
    const [ray, from, hit] = [new Ray(), new Vector3(), new Vector3()];
    const walls = (this.room.plan.solids ?? []).map(({ x, y, z }) => new Box3(new Vector3(x[0], y[0], z[0]), new Vector3(x[1], y[1], z[1])));
    const looks = face ? new Vector3(...aim).normalize() : undefined;
    sprite.onBeforeRender = (_renderer, _scene, camera) => {
      // Not through a wall that stands free, and out of a shade only the way it looks.
      ray.origin.setFromMatrixPosition(camera.matrixWorld);
      const far = ray.direction.copy(from.setFromMatrixPosition(lamp.matrixWorld)).sub(ray.origin).length();
      ray.direction.divideScalar(far);
      const seen = !walls.some((w) => (ray.intersectBox(w, hit)?.distanceTo(ray.origin) ?? Infinity) < far);
      const turned = looks ? Math.min(1, Math.max(0, 0.15 + 1.2 * looks.dot(lamp.worldToLocal(eye.copy(ray.origin)).normalize()))) : 1;
      haze.opacity = seen ? Math.min(1, 0.9 * gives.x) * turned * dazzles : 0;
      // It hangs in the air before the lamp, equally large to the eye: otherwise a ceiling cuts it off in a straight line.
      lamp.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
      const nearer = Math.min(0.9 / eye.length(), 0.4);
      sprite.position.copy(eye).multiplyScalar(nearer);
      sprite.scale.setScalar(1.7 * (1 - nearer));
      sprite.updateMatrixWorld();
    };
    lamp.add(sprite);
    return lamp;
  }

  dispose() {
    this.gone = true;
    this.kept.forEach((k) => k.dispose());
  }
}

/** A rug: it has the light of the floor under it. */
function lies(geometry: BufferGeometry): boolean {
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new Vector3());
  return size.y < 0.03 && size.x > 0.5 && size.z > 0.5 && geometry.boundingBox!.min.y < 0.03;
}

/** The middle of something that lies, and half of its size. */
function spanned(geometry: BufferGeometry) {
  const { min, max } = geometry.boundingBox!;
  return [(min.x + max.x) / 2, (min.z + max.z) / 2, (max.x - min.x) / 2, (max.z - min.z) / 2];
}

/** A round one has nothing near its corners. */
function cornered(geometry: BufferGeometry): boolean {
  const at = geometry.getAttribute('position');
  const [mx, mz, hx, hz] = spanned(geometry);
  return Array.from({ length: at.count }, (_, n) => Math.min(Math.abs(at.getX(n) - mx) / hx, Math.abs(at.getZ(n) - mz) / hz)).some((v) => v > 0.8);
}

/** Where a rug lies on the floor it is dark: a thin line that fades within two centimetres. */
function contact(geometry: BufferGeometry): BufferGeometry {
  const [mx, mz, hx, hz] = spanned(geometry);
  const straight = cornered(geometry);
  const sides = straight ? 4 : 48;
  const ring = (out: number) =>
    Array.from({ length: sides }, (_, n) => ((n + 0.5) / sides) * 2 * Math.PI).flatMap((a) => {
      const [c, s] = straight ? [Math.sign(Math.cos(a)), Math.sign(Math.sin(a))] : [Math.cos(a), Math.sin(a)];
      return [mx + c * (hx + out), 0.0012, mz + s * (hz + out)];
    });
  const line = new BufferGeometry();
  line.setAttribute('position', new Float32BufferAttribute([...ring(-0.004), ...ring(0.02)], 3));
  line.setAttribute('color', new Float32BufferAttribute([0.55, 0].flatMap((dark) => Array(sides).fill([1, 1, 1, dark]).flat()), 4));
  line.setIndex(Array.from({ length: sides }, (_, a) => [a, (a + 1) % sides, a + sides, (a + 1) % sides, ((a + 1) % sides) + sides, a + sides]).flat());
  return line;
}

const RUG = 0.0115; // how high a foot may stand on the floor or on a rug
/** Where a thin foot touches the floor it is dark: a tight round spot that fades. The wide shade under it all is worked out in glow.ts. */
function feet(blocks: ThingFile['blocks'], scale = 1): BufferGeometry | undefined {
  const spots = blocks.filter(([x0, y0, z0, x1, y1, z1]) => y0 < 0.01 && y1 > 0.1 && Math.max(x1 - x0, z1 - z0) < 0.12);
  if (!spots.length) return undefined;
  const sides = 14;
  const [at, dark, index]: number[][] = [[], [], []];
  spots.forEach(([x0, , z0, x1, , z1], n) => {
    const [r, x, z] = [(x1 - x0 + z1 - z0) / 4, (x0 + x1) / 2, (z0 + z1) / 2];
    for (const [out, much] of [[0, 0.6], [r, 0.6], [r + 0.014, 0.26], [r + 0.045, 0]])
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * 2 * Math.PI;
        at.push(x + out * Math.cos(a), RUG / scale, z + out * Math.sin(a));
        dark.push(1, 1, 1, much);
      }
    for (let ring = 0; ring < 3; ring++)
      for (let k = 0; k < sides; k++) {
        const [a, b] = [(n * 4 + ring) * sides + k, (n * 4 + ring) * sides + ((k + 1) % sides)];
        index.push(a, b, a + sides, b, b + sides, a + sides);
      }
  });
  const under = new BufferGeometry();
  under.setAttribute('position', new Float32BufferAttribute(at, 3));
  under.setAttribute('color', new Float32BufferAttribute(dark, 4));
  under.setIndex(index);
  return under;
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

function halo([core, near, round, far]: number[]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const draw = canvas.getContext('2d')!;
  const fall = draw.createRadialGradient(64, 64, 0, 64, 64, 64);
  fall.addColorStop(0, `rgba(255,214,160,${core})`);
  fall.addColorStop(0.08, `rgba(255,190,120,${near})`);
  fall.addColorStop(0.22, `rgba(255,175,100,${round})`);
  fall.addColorStop(0.5, `rgba(255,165,90,${far})`);
  fall.addColorStop(1, 'rgba(255,160,80,0)');
  draw.fillStyle = fall;
  draw.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}
