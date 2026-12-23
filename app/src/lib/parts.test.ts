import { createElement, lazy, Suspense } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { part } from './parts';

it('a part that is here opens at once, and one that is not is waited for', async () => {
  const load = vi.fn(async () => ({ default: () => 'the room' }));
  const fetched = part(load);
  const seen = () => renderToStaticMarkup(createElement(Suspense, { fallback: 'nothing yet' }, createElement(lazy(fetched))));
  expect(seen()).toContain('nothing yet');
  await vi.waitFor(() => expect(seen()).toBe('the room'));
  const times = load.mock.calls.length;
  seen();
  expect(load).toHaveBeenCalledTimes(times);
});

it('a part that did not arrive is asked for again', async () => {
  const load = vi.fn(async () => 'here').mockRejectedValueOnce(new Error('offline'));
  const fetched = part(load);
  await expect(fetched()).rejects.toThrow('offline');
  expect(await fetched()).toBe('here');
});
