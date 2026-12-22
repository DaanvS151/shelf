import { beforeEach, expect, test, vi } from 'vitest';
import { leaveToasts, shown, toast } from './Toasts';

vi.useFakeTimers();
beforeEach(() => vi.runAllTimers());

const undo = { action: { label: 'Undo', run: () => undefined } };
const texts = () => shown().map((t) => t.text);

test('one thing is said at a time', () => {
  toast('Every size follows');
  toast('Copied');
  expect(texts()).toEqual(['Copied']);
});

test('an Undo stays its full time, whatever else is said', () => {
  toast('Off the shelf', undo);
  vi.advanceTimersByTime(2000);
  toast("Your changes can't be saved right now", { action: { label: 'Try now', run: () => undefined } });
  toast('No connection', { bad: true });
  expect(texts()).toEqual(['Off the shelf', 'No connection']);
  vi.advanceTimersByTime(3900);
  expect(texts()).toContain('Off the shelf');
  vi.advanceTimersByTime(200);
  expect(texts()).toEqual(['No connection']);
});

test('a newer Undo takes the place of the one before it', () => {
  toast('Off the shelf', undo);
  toast('Lent to Anna', undo);
  expect(texts()).toEqual(['Lent to Anna']);
});

test('whoever said something can take it away, and only that', () => {
  const away = toast('Republic added', undo);
  toast('Copied');
  away();
  away();
  expect(texts()).toEqual(['Copied']);
});

test('on another page a complaint goes, and the way back stays', () => {
  toast('Off the shelf', undo);
  toast('No connection', { bad: true });
  leaveToasts('/more');
  expect(texts()).toEqual(['Off the shelf']);
});
