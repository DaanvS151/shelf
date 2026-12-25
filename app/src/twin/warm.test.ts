import { Mesh, ShaderMaterial, Texture } from 'three';
import { expect, it, vi } from 'vitest';
import { warm } from './warm';

it('brings the pictures of what is new to the chip, and stops when nobody wants it any more', async () => {
  const on = new AbortController();
  const pictures = Array.from({ length: 4 }, () => Object.assign(new Texture({ width: 1, height: 1 } as never), { needsUpdate: true }));
  const part = new Mesh(undefined, new ShaderMaterial({ uniforms: Object.fromEntries(pictures.map((value, n) => [`p${n}`, { value }])) }));
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (now += 10)); // each step is a slice of its own
  const renderer = { info: { programs: [] }, properties: { get: () => ({}) }, initTexture: vi.fn(() => void (renderer.initTexture.mock.calls.length === 2 && on.abort())) };
  await warm(renderer as never, part, { pause: 0, signal: on.signal });
  expect(renderer.initTexture).toHaveBeenCalledTimes(2);
  await warm(renderer as never, part, { pause: 0 });
  expect(renderer.initTexture).toHaveBeenCalledTimes(6);
  vi.restoreAllMocks();
});
