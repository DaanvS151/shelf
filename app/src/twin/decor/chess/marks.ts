/** What lies on the board for whoever plays: where the picked one may go, and the last move. */
import { CircleGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three';
import type { Kit } from '../kit';
import type { Square } from './games';
import type { Match } from './match';
import { SQUARE } from './men';

export class Marks {
  readonly group = new Group();
  private readonly dots: InstancedMesh;
  private readonly rings: InstancedMesh;
  private readonly trail: InstancedMesh;

  constructor(kit: Kit) {
    const made = (shape: CircleGeometry | RingGeometry | PlaneGeometry, colour: string, opacity: number, most: number) => {
      const paint = kit.keep(new MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, toneMapped: false }));
      const mesh = kit.keep(new InstancedMesh(kit.keep(shape).rotateX(-Math.PI / 2), paint, most));
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 5.2;
      this.group.add(mesh);
      return mesh;
    };
    this.trail = made(new PlaneGeometry(SQUARE, SQUARE), '#6f95b4', 0.34, 3);
    this.dots = made(new CircleGeometry(0.0105, 32), '#c8323c', 0.92, 28);
    this.rings = made(new RingGeometry(0.0185, 0.0232, 40), '#c8323c', 0.92, 8);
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
    mesh.instanceMatrix.needsUpdate = true;
  }
}
const place = new Matrix4();
