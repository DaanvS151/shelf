import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { whenBack } from './again';

let phone: EventTarget;
let page: EventTarget & { visibilityState: string };

beforeEach(() => {
  vi.useFakeTimers();
  phone = new EventTarget();
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('document', page);
  vi.stubGlobal('addEventListener', phone.addEventListener.bind(phone));
  vi.stubGlobal('removeEventListener', phone.removeEventListener.bind(phone));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const look = (how: 'visible' | 'hidden') => {
  page.visibilityState = how;
  page.dispatchEvent(new Event('visibilitychange'));
};

it.each([
  ['the phone says it is online', () => void phone.dispatchEvent(new Event('online'))],
  ['somebody looks at the app again', () => look('visible')],
  ['some time has passed', () => void vi.advanceTimersByTime(10_000)],
])('tries again when %s, and only once', (_when, happen) => {
  const what = vi.fn();
  whenBack(what);
  expect(what).not.toHaveBeenCalled();
  happen();
  expect(what).toHaveBeenCalledOnce();
  look('visible');
  phone.dispatchEvent(new Event('online'));
  vi.advanceTimersByTime(600_000);
  expect(what).toHaveBeenCalledOnce();
});

it('waits longer every time it fails, but never longer than a minute', () => {
  const after = (failed: number) => {
    const what = vi.fn();
    whenBack(what, failed);
    let seconds = 0;
    for (; !what.mock.calls.length; seconds++) vi.advanceTimersByTime(1000);
    return seconds;
  };
  expect([0, 1, 2, 50].map(after)).toEqual([10, 20, 30, 60]);
});

it('leaves the server alone while nobody looks', () => {
  const what = vi.fn();
  whenBack(what);
  look('hidden');
  vi.advanceTimersByTime(600_000);
  expect(what).not.toHaveBeenCalled();
  look('visible');
  expect(what).toHaveBeenCalledOnce();
});

it('can be called off', () => {
  const what = vi.fn();
  whenBack(what)();
  look('visible');
  phone.dispatchEvent(new Event('online'));
  vi.advanceTimersByTime(600_000);
  expect(what).not.toHaveBeenCalled();
});
