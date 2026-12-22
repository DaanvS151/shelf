import { Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector4, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Polished } from './polished';

/** Where you stand in the blue room, looking at the bookcase. */
function eye(down: number, z = 3.6) {
  const camera = new PerspectiveCamera(60, 0.48);
  camera.position.set(1.2, 1.3, z);
  camera.lookAt(1.2, 1.3 - down, 0);
  camera.updateMatrixWorld();
  return camera;
}

async function mirror(camera: PerspectiveCamera) {
  const renderer = { setRenderTarget: vi.fn(), compileAsync: () => Promise.resolve(), clear: vi.fn(), render: vi.fn() };
  const floor = new Mesh(undefined, new ShaderMaterial({ uniforms: { mirrored: { value: null }, toMirror: { value: camera.matrix.clone() }, mirrors: { value: 0 } } }));
  const polished = new Polished(renderer as unknown as WebGLRenderer, new Scene(), floor, camera, () => {});
  await Promise.resolve();
  polished.draw(camera);
  return { polished, renderer, uniforms: floor.material.uniforms };
}

describe('the tiled floor', () => {
  it('shows a thing where a line from your eye by way of the floor would meet it', async () => {
    const camera = eye(0.2);
    const { uniforms } = await mirror(camera);
    // A book 0.6 m up, seen in the floor: as far under it as it is above.
    const [floor, book] = [new Vector4(), new Vector4(1.0, 0.6, 0, 1)];
    const { x, y, z } = camera.position;
    const share = y / (y + book.y);
    floor.set(x + (book.x - x) * share, 0, z + (book.z - z) * share, 1);
    const [there, here] = [book, floor].map((p) => p.clone().applyMatrix4(uniforms.toMirror.value));
    expect(here.x / here.w).toBeCloseTo(there.x / there.w, 6);
    expect(here.y / here.w).toBeCloseTo(there.y / there.w, 6);
  });

  it('costs nothing when the floor is out of sight, and stops when it is taken away', async () => {
    const near = await mirror(eye(0, 0.5));
    expect(near.renderer.render).not.toHaveBeenCalled();
    expect(near.uniforms.mirrors.value).toBe(0);
    const whole = await mirror(eye(0.2));
    expect(whole.renderer.render).toHaveBeenCalledTimes(1);
    expect(whole.uniforms.mirrors.value).toBe(1);
    whole.polished.dispose();
    expect(whole.uniforms.mirrors.value).toBe(0);
  });
});
