import { Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector3, Vector4, type WebGLRenderer } from 'three';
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
  const renderer = { setRenderTarget: vi.fn(), getRenderTarget: () => null, compileAsync: () => Promise.resolve(), clear: vi.fn(), render: vi.fn() };
  const floor = new Mesh(undefined, new ShaderMaterial({ uniforms: { mirrored: { value: null }, toMirror: { value: camera.matrix.clone() }, mirrors: { value: 0 } } }));
  const polished = new Polished(renderer as unknown as WebGLRenderer, new Scene(), floor, camera, () => {});
  await new Promise((go) => setTimeout(go));
  while (polished.step(0.1));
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

  it('has something to show for every spot of floor on the screen, also when the view is shifted up or down', async () => {
    for (const shift of [-0.35, 0, 0.35]) {
      const camera = eye(0.05);
      camera.setViewOffset(412, 860, 0, shift * 860, 412, 860);
      camera.updateMatrixWorld();
      const { uniforms } = await mirror(camera);
      let spots = 0;
      for (let u = -0.95; u < 1; u += 0.38)
        for (let v = -0.95; v < 1; v += 0.19) {
          const ray = new Vector3(u, v, 0.5).unproject(camera).sub(camera.position);
          const { x, y, z } = camera.position;
          const t = -y / ray.y;
          if (!(t > 0) || z + ray.z * t < 0) continue;
          const at = new Vector4(x + ray.x * t, 0, z + ray.z * t, 1).applyMatrix4(uniforms.toMirror.value);
          spots++;
          for (const n of [at.x / at.w, at.y / at.w]) {
            expect(n).toBeGreaterThan(0);
            expect(n).toBeLessThan(1);
          }
        }
      if (shift >= 0) expect(spots).toBeGreaterThan(5);
    }
  });

  it('costs nothing when the floor is out of sight or the phone tires of it, and stops when it is taken away', async () => {
    const near = await mirror(eye(0, 0.5));
    expect(near.renderer.render).not.toHaveBeenCalled();
    const whole = await mirror(eye(0.2));
    expect(whole.renderer.render).toHaveBeenCalledTimes(1);
    expect(whole.uniforms.mirrors.value).toBe(1);
    whole.polished.tires = true;
    while (whole.polished.step(0.1));
    whole.polished.draw(eye(0.2));
    expect(whole.renderer.render).toHaveBeenCalledTimes(1);
    whole.polished.dispose();
    expect(whole.uniforms.mirrors.value).toBe(0);
  });

  it('can be drawn for every second picture while something moves, but never for the one that stays', async () => {
    const camera = eye(0.2);
    const { polished, renderer } = await mirror(camera);
    polished.spares = true;
    for (let n = 0; n < 10; n++) polished.draw(camera, true);
    expect(renderer.render).toHaveBeenCalledTimes(1 + 5);
    polished.draw(camera);
    polished.draw(camera);
    expect(renderer.render).toHaveBeenCalledTimes(1 + 5 + 2);
  });
});
