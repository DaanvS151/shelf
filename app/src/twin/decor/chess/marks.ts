/** What lies on the board for whoever plays: light, where the picked one may go, and the last move. */
import { CircleGeometry, CustomBlending, DstColorFactor, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OneFactor, PlaneGeometry, RingGeometry, ZeroFactor } from 'three';
import type { Kit } from '../kit';
import type { Square } from './games';
import type { Match } from './match';
import { SQUARE } from './men';

export class Marks {
  readonly group = new Group();
  private readonly pool: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly dots: InstancedMesh;
  private readonly rings: InstancedMesh;
  private readonly trail: InstancedMesh;

  constructor(kit: Kit, edge: number) {
    // The light somebody switches on over a game: what lies below it gets brighter by a part of its own colour.
    const fall = kit.drawn(128, 128, (pen) => {
      const shine = pen.createRadialGradient(64, 64, 20, 64, 64, 90);
      shine.addColorStop(0, '#fff');
      shine.addColorStop(0.55, '#c4c4c4');
      shine.addColorStop(1, '#000');
      pen.fillStyle = shine;
      pen.fillRect(0, 0, 128, 128);
    });
    const light = new MeshBasicMaterial({ map: fall, transparent: true, depthWrite: false, toneMapped: false, blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
    this.pool = new Mesh(kit.keep(new PlaneGeometry(edge * 2, edge * 2).rotateX(-Math.PI / 2)), kit.keep(light));
    this.pool.position.y = 0.0009;
    this.pool.renderOrder = 5.1;
    this.group.add(this.pool);
    this.shine(0);
    const made = (shape: CircleGeometry | RingGeometry | PlaneGeometry, colour: string, opacity: number, most: number) => {
      const paint = kit.keep(new MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, toneMapped: false }));
      const mesh = kit.keep(new InstancedMesh(kit.keep(shape).rotateX(-Math.PI / 2), paint, most));
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 5.2;
      this.group.add(mesh);
      return mesh;
    };
    this.trail = made(new PlaneGeometry(SQUARE, SQUARE), '#6f95b4', 0.34, 3);
    this.dots = made(new CircleGeometry(0.0105, 32), '#c8323c', 0.92, 28);
    this.rings = made(new RingGeometry(0.0185, 0.0232, 40), '#c8323c', 0.92, 8);
  }

  /** How far the light over the board is up. */
  shine(much: number) {
    this.pool.visible = much > 0;
    this.pool.material.color.setScalar(0.16 * much);
  }

  /** @param from the square of the one that was picked up */
  show(match?: Match, from?: Square) {
    const can = from === undefined || !match ? [] : match.from(from);
    this.put(this.dots, can.filter((to) => !match!.on.has(to)));
    this.put(this.rings, can.filter((to) => match!.on.has(to)));
    this.put(this.trail, match?.last ?? []);
  }

  private put(mesh: InstancedMesh, squares: Square[]) {
    squares.forEach((square, k) => mesh.setMatrixAt(k, place.setPosition(((square % 8) - 3.5) * SQUARE, 0.0011, (3.5 - (square >> 3)) * SQUARE)));
    mesh.count = squares.length;
    mesh.visible = mesh.count > 0; // nothing isn't drawn, but costs as much
    mesh.instanceMatrix.needsUpdate = true;
  }
}
const place = new Matrix4();
