import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { whileSeen } from './rooms';

const page = Object.assign(new EventTarget(), { hidden: false });
const turns = (hidden: boolean) => (Object.assign(page, { hidden }), page.dispatchEvent(new Event('visibilitychange')));
beforeEach(() => (vi.useFakeTimers(), void vi.stubGlobal('document', page)));
afterEach(() => (vi.useRealTimers(), void vi.unstubAllGlobals()));

it('is only tired of waiting after it was looked at for so long', () => {
  const tired = vi.fn();
  whileSeen(tired);
  vi.advanceTimersByTime(4000);
  turns(true);
  vi.advanceTimersByTime(60_000);
  turns(false);
  vi.advanceTimersByTime(5000);
  expect(tired).not.toHaveBeenCalled();
  vi.advanceTimersByTime(2000);
  expect(tired).toHaveBeenCalledOnce();
});

it('waits no longer once it is there', () => {
  const tired = vi.fn();
  whileSeen(tired)();
  turns(false);
  vi.advanceTimersByTime(60_000);
  expect(tired).not.toHaveBeenCalled();
});
