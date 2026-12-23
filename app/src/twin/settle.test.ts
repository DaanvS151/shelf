import { PerspectiveCamera, Vector2, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { beside, Settle, strip } from './settle';

/** Counts what is drawn; `on` is the target of each drawing of the scene: nothing for the screen. */
function phone() {
  const canvas = { width: 600, height: 1200 };
  let target: unknown = null;
  const passes: unknown[] = [];
  const renderer = {
    domElement: canvas,
    extensions: { has: () => true },
    properties: { get: () => ({}) },
    state: { bindTexture: () => {}, unbindTexture: () => {} },
    getContext: () => ({ copyTexSubImage2D: () => {} }),
    getPixelRatio: () => 2,
    setViewport: () => {},
    initRenderTarget: () => {},
    setRenderTarget: (to: unknown) => (target = to),
    render: () => {
      passes.push(target);
      if (!target) full = true;
    },
  };
  const camera = new PerspectiveCamera(60, 0.5);
  camera.position.z = 3;
  camera.setViewOffset(300, 600, 0, 12, 300, 600);
  camera.updateMatrixWorld();
  const shot = { crisp: { value: 0 }, stray: { value: new Vector2() } };
  const settle = new Settle(renderer as unknown as WebGLRenderer, camera, shot);
  const scenes: { on: unknown; crisp: number; x: number }[] = [];
  let full = true; // all of the screen is drawn on, and not only the part for fewer pixels
  const draw = vi.fn(() => {
    scenes.push({ on: target, crisp: shot.crisp.value, x: camera.view!.offsetX });
    if (!target) full = settle.share === 1;
  });
  /** Frames at rest until it is done. */
  const rest = (dt = 1 / 60, most = 500) => {
    let n = 0;
    while (n < most && settle.rest(dt, draw)) {
      n++;
      expect(full).toBe(true);
    }
    return n;
  };
  return { settle, camera, shot, scenes, passes, draw, rest };
}

describe('the picture at rest', () => {
  it('is made in 24 drawn frames, and then nothing is drawn', () => {
    const { settle, scenes, passes, draw, rest } = phone();
    settle.move(1 / 60, draw);
    expect(passes).toHaveLength(0); // the quick picture goes straight to the screen
    expect(rest() / 60).toBeLessThan(0.95);
    const out = scenes.slice(1).filter((s) => s.on);
    expect(out).toHaveLength(8);
    expect(scenes.slice(1).filter((s) => !s.on)).toHaveLength(1);
    expect(passes.filter((p) => !p)).toHaveLength(15); // laid over it, in steps
    const drawn = scenes.length + passes.length;
    expect(rest()).toBe(0);
    expect(scenes.length + passes.length).toBe(drawn);
  });

  it('has what still moves drawn over it, never in it, and knows what stands before that', () => {
    const { settle, scenes, draw, rest } = phone();
    const over = vi.fn();
    settle.over = over;
    settle.move(1 / 60, draw);
    expect(over).not.toHaveBeenCalled(); // it is in the quick picture
    rest();
    const laid = over.mock.calls.length;
    expect(laid).toBe(16); // each time that something is shown
    expect(over.mock.calls.every(([depth]) => depth)).toBe(true);
    const drawn = scenes.length;
    settle.again(draw);
    expect(over).toHaveBeenCalledTimes(laid + 1);
    expect(scenes).toHaveLength(drawn); // the room itself isn't drawn for that
  });

  it('leaves the camera and the materials as they were', () => {
    const { settle, camera, shot, scenes, draw, rest } = phone();
    settle.move(1 / 60, draw);
    rest();
    expect(new Set(scenes.map((s) => s.x)).size).toBeGreaterThan(7);
    expect([camera.view!.offsetX, camera.view!.offsetY]).toEqual([0, 12]);
    expect([shot.crisp.value, shot.stray.value.length()]).toEqual([0, 0]);
  });

  it('gives way in the next frame when something moves, and melts away in a few', () => {
    const { settle, scenes, passes, draw } = phone();
    settle.move(1 / 60, draw);
    for (let n = 0; n < 7; n++) settle.rest(1 / 60, draw);
    const before = scenes.length;
    settle.move(1 / 60, draw);
    expect(scenes.slice(before)).toEqual([{ on: null, crisp: 0, x: 0 }]);
    for (let n = 0; n < 100; n++) settle.rest(1 / 60, draw);
    const laid = () => passes.filter((p) => !p).length;
    const was = laid();
    for (let n = 0; n < 30; n++) settle.move(1 / 60, draw);
    expect(laid() - was).toBeLessThanOrEqual(11);
  });

  it('is made in smaller pieces where fewer pixels are drawn, and stops early when that takes long', () => {
    const { settle, scenes, draw, rest } = phone();
    settle.share = 0.6;
    settle.move(1 / 60, draw);
    rest();
    expect(scenes.length - 2).toBe(12); // four shots of three strips each
    const slow = phone();
    slow.settle.move(1 / 60, slow.draw);
    slow.rest(0.15);
    expect(slow.scenes.length - 2).toBeLessThan(12);
  });

  it('goes only to all pixels on a phone that is slow as it is, softly', () => {
    const { settle, scenes, passes, draw, rest } = phone();
    settle.able = false;
    settle.share = 0.6;
    settle.move(1 / 60, draw);
    const before = scenes.length;
    expect(rest() / 60).toBeCloseTo(0.9, 1);
    expect(settle.share).toBe(1);
    expect(scenes.length - before).toBe(1);
    expect(passes.filter((p) => !p).length).toBeGreaterThan(50);
  });

  it('goes on with fewer pixels without another picture at rest', () => {
    const { settle, scenes, draw, rest } = phone();
    settle.move(1 / 60, draw);
    rest();
    const before = scenes.length;
    settle.goOn(draw, () => (settle.share = 0.7));
    expect(settle.share).toBe(0.7);
    expect(scenes.length - before).toBe(1);
    expect(rest()).toBe(0);
  });

  it('has shots that lie round the middle of a pixel, and hardly outside it', () => {
    const shots = Array.from({ length: 16 }, (_, n) => beside(n));
    for (const c of [0, 1]) expect(shots.reduce((sum, s) => sum + s[c], 0)).toBeCloseTo(0, 10);
    expect(Math.max(...shots.map(([x, y]) => Math.hypot(x, y)))).toBeLessThan(0.96);
  });
});

it('leaves no row undrawn between two strips, whatever the height of the screen', () => {
  for (let height = 600; height < 3300; height++)
    for (let pieces = 1; pieces < 12; pieces++) {
      const strips = Array.from({ length: pieces }, (_, piece) => strip(height, piece, pieces));
      if (strips[0][0] !== 0 || strips.at(-1)![1] !== height || strips.some(([low], n) => n && low !== strips[n - 1][1])) throw new Error(`${height} rows in ${pieces} strips`);
    }
});
