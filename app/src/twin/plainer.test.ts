import { Mesh, Scene, ShaderMaterial, Vector3, type Object3D, type WebGLRenderer } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { mind, onlyOfRefused, plainer } from './plainer';

/** A chip that refuses this program. */
const chip = (bad: unknown) => ({
  LINK_STATUS: 1,
  getProgramParameter: vi.fn((program: unknown) => program !== bad),
  getProgramInfoLog: vi.fn((program: unknown) => `about ${program}`),
  getShaderInfoLog: vi.fn((shader: unknown) => `about ${shader}`),
  getExtension: () => null,
});
afterEach(() => void vi.restoreAllMocks());

it('only asks the chip to explain what it refused', () => {
  const gl = chip('bad');
  const { getProgramInfoLog, getShaderInfoLog } = gl;
  onlyOfRefused(gl as never);
  expect([gl.getProgramInfoLog('good'), gl.getShaderInfoLog('a'), gl.getShaderInfoLog('b')]).toEqual(['', '', '']);
  expect([getProgramInfoLog, getShaderInfoLog].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  expect([gl.getProgramInfoLog('bad'), gl.getShaderInfoLog('c')]).toEqual(['about bad', 'about c']);
});

it('makes plainer what was refused, also what is only put in the scene later', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const [bad, good] = [{}, {}];
  const gl = chip(bad);
  const programs = new Map<unknown, unknown>();
  const renderer = { getContext: () => gl, debug: {} as WebGLRenderer['debug'], properties: { get: (m: unknown) => ({ programs: new Map([['', { program: programs.get(m) }]]) }) } };
  const thing = (program: unknown) => {
    const mesh = new Mesh(undefined, new ShaderMaterial({ defines: { SHADED: '' } }));
    programs.set(mesh.material, program);
    return mesh;
  };
  const extras = (o: Object3D) => 'SHADED' in ((o as Mesh).material as ShaderMaterial).defines;
  const scene = new Scene();
  const [there, fine, late] = [thing(bad), thing(good), thing(bad)];
  scene.add(there, fine);
  const again = vi.fn();
  const mend = mind(renderer as never, scene, again);
  renderer.debug.onShaderError!(gl as never, bad as never, 'v' as never, 'f' as never);
  await vi.waitFor(() => expect(again).toHaveBeenCalled());
  expect([there, fine, late].map(extras)).toEqual([false, true, true]);
  mend(late);
  expect(extras(late)).toBe(false);
});

it('leaves whatever moves something to set, also in the plainest there is', () => {
  const uniforms = { colour: { value: new Vector3(1, 0.5, 0) }, solid: { value: 1 } };
  const less = plainer(new ShaderMaterial({ uniforms, defines: { SHINY: '' } }))!;
  const least = plainer(less) as ShaderMaterial;
  expect(least).not.toBeInstanceOf(ShaderMaterial);
  expect([less, least].map((m) => (m as ShaderMaterial).uniforms.solid)).toEqual([uniforms.solid, uniforms.solid]);
  expect(plainer(least)).toBeUndefined();
});
