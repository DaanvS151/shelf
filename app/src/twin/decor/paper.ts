/**
 * One of the librarians cut out of paper, as in a toy theatre. They lie flat until they are wanted, tip up,
 * and turn over like a page when they take another pose or when somebody else comes. Their foot is at the origin.
 */
import { Group, type Mesh, PlaneGeometry, type ShaderMaterial, type Texture, Vector3 } from 'three';
import { cutOf, figureOf, TALL, type Pose } from '../../lib/figures';
import { mix, smooth, spring, type Kit } from './kit';

const [TURN, RISE] = [0.42, 0.7]; // seconds

export class Paper {
  readonly group = new Group();
  private readonly card = new Group();
  private readonly pictures = new Map<string, Promise<Texture | undefined>>();
  private readonly shapes = new Map<string, Mesh>();
  private readonly shadow: Mesh;
  private shown?: Mesh;
  private next?: Mesh;
  private wanted = '';
  private up = 0; // 0 lies, 1 stands
  private goes = 0;
  private page = 1; // how far the page has turned
  who?: string;
  pose: Pose = 'rest';

  /**
   * @param high from the foot to the top of the hat, in metres
   * @param lean how far it leans back, in radians: whoever is looked at from above
   * @param left it looks and points to the left
   */
  constructor(private readonly kit: Kit, readonly high: number, private readonly lean = 0, private readonly left = false, private readonly wake: () => void = () => {}) {
    this.shadow = kit.shadow(high * 0.42, high * 0.2, 0.5);
    this.group.add(this.shadow, this.card);
    this.group.visible = false;
    this.group.userData.paper = true;
  }

  /** Who stands here, and how. It is fetched when it is needed. */
  show(who: string, pose: Pose = 'rest') {
    const [key, first] = [`${who} ${pose}`, !this.shown];
    if (key === this.wanted) return;
    [this.wanted, this.who, this.pose] = [key, who, pose];
    void this.shape(who, pose).then((mesh) => {
      if (!mesh || this.wanted !== key) return;
      if (first || this.kit.calm || !this.goes) {
        this.swap(mesh);
        this.page = 1;
      } else [this.next, this.page] = [mesh, 0];
      this.wake();
    });
  }

  /** Tips up, or lies down again. */
  stand(up: boolean) {
    this.goes = up ? 1 : 0;
    this.wake();
  }
  get stands() {
    return this.goes === 1;
  }

  /** Brighter than the room is, 1: as bright. */
  light(much: number) {
    if (much === this.much) return;
    for (const mesh of this.shapes.values()) (mesh.material as ShaderMaterial).uniforms.colour.value.setScalar(much);
    this.much = much;
  }
  private much = 1;

  /** Where the mouth is, in the room. */
  mouth(): Vector3 {
    return this.card.localToWorld(new Vector3(0, this.high * 0.86, 0));
  }

  private async shape(who: string, pose: Pose): Promise<Mesh | undefined> {
    const found = cutOf(who, pose);
    if (!found) return undefined;
    const key = `${who} ${found.pose}`;
    const there = this.shapes.get(key);
    if (there) return there;
    if (!this.pictures.has(who)) this.pictures.set(who, this.kit.photo(figureOf(who)).catch(() => void this.pictures.delete(who)));
    const map = await this.pictures.get(who);
    if (!map || this.shapes.has(key)) return this.shapes.get(key);
    const { size: [wide, tall], cut: [x, y, w, h, foot] } = found;
    const scale = this.high / TALL;
    const plane = new PlaneGeometry(w * scale, h * scale).translate((w / 2 - foot) * scale, (h * scale) / 2, 0);
    const uv = plane.getAttribute('uv');
    for (let n = 0; n < uv.count; n++) uv.setXY(n, (x + uv.getX(n) * w) / wide, 1 - (y + (1 - uv.getY(n)) * h) / tall);
    const mesh = this.kit.mesh(plane, this.kit.surface({ map, rough: 0.95, both: true, cut: true }));
    (mesh.material as ShaderMaterial).uniforms.colour.value.setScalar(this.much);
    mesh.renderOrder = 7;
    this.shapes.set(key, mesh);
    return mesh;
  }

  private swap(mesh: Mesh) {
    if (this.shown) this.card.remove(this.shown);
    this.card.add((this.shown = mesh));
    this.next = undefined;
  }

  /** True as long as it moves. */
  step(dt: number): boolean {
    if (!this.shown) return false;
    const { kit, goes } = this;
    const before = [this.up, this.page];
    this.up = kit.calm ? goes : goes ? Math.min(1, this.up + dt / RISE) : Math.max(0, this.up - dt / (RISE * 0.6));
    if (this.page < 1) {
      this.page = Math.min(1, this.page + dt / TURN);
      if (this.next && this.page >= 0.5) this.swap(this.next);
    }
    const up = goes ? spring(this.up, 0.5) : smooth(0, 1, this.up);
    this.group.visible = this.up > 0;
    this.card.rotation.x = mix(-Math.PI / 2, -this.lean, up);
    this.card.rotation.y = this.page < 1 ? (this.page < 0.5 ? this.page : this.page - 1) * Math.PI : 0;
    this.card.scale.x = this.left ? -1 : 1;
    (this.shadow.material as { opacity: number } & typeof this.shadow.material).opacity = 0.5 * this.up;
    return before[0] !== this.up || before[1] !== this.page;
  }
}
