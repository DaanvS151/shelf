import { Quaternion, Vector3 } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GenreStage, isLow } from './stage';

/** A stage without anything to draw on: only what it decides. */
const stage = (more: Record<string, unknown> = {}) =>
  Object.assign(Object.create(GenreStage.prototype), {
    width: 384, height: 760, ratio: 1, done: true, cast: [{ id: 'a' }, { id: 'b' }], paths: [], goal: { lon: 0, lat: 0, zoom: 1 }, gaze: { lon: 0, lat: 0, zoom: 1 }, returning: [],
    renderer: { setPixelRatio: () => {}, setSize: () => {} }, seen: { screen: { value: { set: () => {} } }, eye: { value: new Vector3() } },
    hooks: { holds: vi.fn(), open: vi.fn(), near: vi.fn() }, books: { light: () => {}, flush: () => {} }, wake: () => {}, touch: () => {},
    ...more,
  });
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('can be turned while the room is still being built', () => {
  const s = stage({ shell: {}, done: false });
  s.resize(760, 384);
  expect([s.width, s.height]).toEqual([760, 384]);
});

it('has not ended before it is known where the books leave from', () => {
  const s = stage({ done: false, how: 'first', t: 0 });
  s.fly(0.05);
  expect(s.done).toBe(false);
});

it('leaves a book alone that is still on its way, and after that takes a tap beside it for "put it back"', () => {
  const s = stage({ hand: { n: 0, since: 1000 }, outlineOf: () => [[0, 0], [10, 0], [10, 10], [0, 10]], putBack: vi.fn() });
  s.tap(200, 200, 1300, 1350);
  s.tap(5, 5, 1400, 1450);
  expect(s.putBack).not.toHaveBeenCalled();
  expect(s.hooks.open).not.toHaveBeenCalled();
  s.tap(200, 200, 2000, 2050);
  expect(s.putBack).toHaveBeenCalledOnce();
  s.tap(5, 5, 2000, 2050);
  expect(s.hooks.open).toHaveBeenCalledWith('a');
});

it('stops choosing when somebody goes back', () => {
  const s = stage({ bring: vi.fn(), rest: [1, 2].map(() => ({ p: new Vector3(0, 0, -2), q: new Quaternion() })), places: [{ on: 1 }, { on: 1 }] });
  s.pick('b', ['a']);
  vi.advanceTimersByTime(200);
  s.back();
  vi.advanceTimersByTime(5000);
  expect(s.bring).not.toHaveBeenCalled();
  // And one that is begun again right after that goes on as usual.
  s.pick('b', ['a']);
  s.back();
  s.pick('b', ['a']);
  vi.advanceTimersByTime(5000);
  expect(s.bring).toHaveBeenCalledExactlyOnceWith('b');
});

it('keeps the words beside the book on a phone on its side', () => {
  const s = stage();
  for (const [w, h] of [[760, 322], [844, 328], [384, 760], [320, 500]]) {
    Object.assign(s, { width: w, height: h });
    const { at, grow } = s.handAt(0.22, 0.147);
    const f = s.lens;
    const [middle, wide] = [w / 2 + (at.x / -at.z) * f, (0.147 * grow * f) / -at.z];
    if (isLow(w, h)) expect(middle + wide / 2).toBeLessThan(w * 0.58);
    else expect(middle).toBe(w / 2);
    expect(middle - wide / 2).toBeGreaterThan(0);
  }
});
