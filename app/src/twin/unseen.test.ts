import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { Unseen, type Living } from './unseen';

const wall = { x: [-1, 1], y: [0, 2.5], z: [-0.2, 0] } as { x: [number, number]; y: [number, number]; z: [number, number] };
const camera = new PerspectiveCamera(60, 0.5, 0.05, 50);
camera.position.set(0, 1.5, 3);
camera.updateMatrixWorld();
const under = camera.clone();
under.position.y = -1.5;
under.lookAt(0, 0.4, 0);
under.updateMatrixWorld();

const box = (x: number, y: number, z: number, size = 0.2) => {
  const mesh = new Mesh(new BoxGeometry(size, size, size), new MeshBasicMaterial());
  mesh.position.set(x, y, z);
  return mesh;
};

/** Whether each of them is drawn. */
function drawn(all: Object3D[], from = camera, living: Living[] = [], more: Object3D[] = all, below = false) {
  const unseen = new Unseen([wall]);
  unseen.know(all);
  let seen: boolean[] = [];
  unseen.without(from, living, () => (seen = more.map((o) => o.visible)), below);
  expect(more.every((o) => o.visible)).toBe(true); // and afterwards everything is as it was
  return seen;
}

describe('what nobody can see', () => {
  it('is not drawn beside the picture, behind you or behind a wall', () => {
    expect(drawn([box(0, 1.5, 1), box(5, 1.5, 1), box(0, 1.5, 6), box(0, 1.5, -1)])).toEqual([true, false, false, false]);
  });

  it('is drawn when only a part of it looks round the wall', () => {
    expect(drawn([box(1.1, 1.5, -0.6, 0.3), box(0, 2.6, -0.5, 0.4), box(0, 1.5, 0)])).toEqual([true, true, true]);
  });

  it('knows a flat piece by the side it turns to you', () => {
    const [to, from] = [0, Math.PI].map((turn) => new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial()).rotateY(turn));
    for (const one of [to, from]) one.position.set(0, 1.5, 1);
    expect(drawn([to, from])).toEqual([true, false]);
  });

  it('leaves out what stepped aside, until it comes back', () => {
    const shade = box(0, 1.5, 1);
    const aside = (shade.userData.aside = { value: 1 });
    expect(drawn([shade])).toEqual([false]);
    aside.value = 0.5;
    expect(drawn([shade])).toEqual([true]);
  });

  it('is what the floor would show under a rug', () => {
    const rug = new Mesh(new BoxGeometry(1, 0.01, 1), new MeshBasicMaterial());
    rug.position.set(0, 0.005, 1.5);
    rug.userData.covers = true;
    // Seen from 1.5 metres under the floor, at three metres: what is low and behind the middle shines in the rug.
    expect(drawn([rug, box(0, 1.2, 0.3), box(0.8, 1.2, 0.3)], under, [], undefined, true).slice(1)).toEqual([false, true]);
    const away = new Group().add(rug); // taken away
    away.visible = false;
    const low = box(0, 1.2, 0.3);
    expect(drawn([away, low], under, [], [low], true)).toEqual([true]);
  });

  it('counts for ornaments that rest, and never for one that is played with', () => {
    const living = (more: Partial<Living> = {}) => {
      const group = new Group();
      group.position.set(0, 1, -1);
      group.updateMatrixWorld();
      return { ornament: { group, size: [0.1, 0.1, 0.1] }, kit: { shades: [] }, playing: false, there: 1, ...more } as Living;
    };
    const all = [living(), living({ playing: true }), living({ there: 0.5 }), living({ playing: true, there: 0 })];
    expect(drawn([], camera, all, all.map((l) => l.ornament.group))).toEqual([false, true, true, false]);
  });
});
