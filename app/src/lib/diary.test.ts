import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Home, Kept, Line } from './diary';

let kept: Kept | undefined;
let writes: number;
let line: () => void;
const home: Home = {
  read: async () => (line(), structuredClone(kept)),
  write: async (log) => {
    line();
    writes++;
    kept = structuredClone(log);
  },
};

/** The app as it is after a start, with nothing in memory. */
async function open(phone = 'one') {
  vi.resetModules();
  const [diary, { keep }] = await Promise.all([import('./diary'), import('./keep')]);
  diary.begin(phone, 'abc', () => 'home');
  return { ...diary, keep, all: () => diary.log.lines };
}
const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') });
  [kept, writes, line] = [undefined, 0, () => {}];
});
afterEach(() => void vi.useRealTimers());

describe('what is in the log', () => {
  it('has the time, the screen, the version and what happened', async () => {
    const { note, all } = await open();
    note('freeze', { seconds: 1.23456, at: 'a.js:12' });
    expect(all()).toMatchObject([{ at: '2026-12-24T10:00:00.000Z', where: 'home', app: 'abc', on: 'one', kind: 'freeze', facts: { seconds: 1.23, at: 'a.js:12' } }]);
  });

  it('is one line with a count when it goes on and on, and the worst of it counts', async () => {
    const { note, all } = await open();
    note('answer', { what: 'ops', why: 'slow', seconds: 12 });
    await pass(60);
    note('answer', { what: 'ops', why: 'slow', seconds: 31 });
    note('answer', { what: 'ops', why: 'slow', seconds: 14 });
    note('answer', { what: 'snapshot', why: 'slow', seconds: 14 });
    expect(all().map(({ n, last, facts }) => [n, last, facts.seconds])).toEqual([[3, '2026-12-24T10:01:00.000Z', 31], [undefined, undefined, 14]]);
    await pass(25 * 3600);
    note('answer', { what: 'ops', why: 'slow', seconds: 9 });
    expect(all()).toHaveLength(3); // another day
  });

  it('never quotes what an error was about', async () => {
    const { broke, note, all } = await open();
    const said = (work: () => unknown) => {
      try {
        work();
      } catch (error) {
        broke(error, 'test');
      }
    };
    const secret = 'dune and lady jessica';
    said(() => JSON.parse(secret));
    said(() => ('title' in (secret as unknown as object)));
    said(() => ((undefined as unknown as Record<string, string>)[secret]));
    said(() => ((undefined as unknown as { volumes: string }).volumes));
    said(() => {
      throw new Error(`${secret} is not here: https://shelf.example/book?q=dune`);
    });
    broke({ name: secret, message: secret, stack: `Error: ${secret}\n at ${secret} (https://a.example/x/index-1.js?q=dune:3:14)` }, 'test');
    broke(secret, 'test');
    note('photo', { why: 'see https://shelf.example/book?q=dune&token=1 for somebody@example.com 0123456789' });
    const text = JSON.stringify(all());
    expect(text).not.toMatch(/dune|jessica|example|token|0123/i);
    expect(text).toContain("Cannot read properties of undefined (reading 'volumes')");
    expect(text).toContain('index-1.js:3:14');
    expect(text).toContain('SyntaxError');
  });

  it('has the same error once, whoever hears of it, and none that only says something was stopped', async () => {
    const { broke, all } = await open();
    const error = new TypeError('Failed to fetch dynamically imported module: https://x.example/assets/LensScreen-a1.js');
    broke(error, 'window');
    broke(error, 'the screen');
    broke(new DOMException('stopped', 'AbortError'), 'window');
    broke(new Error('ResizeObserver loop completed with undelivered notifications.'), 'window');
    expect(all()).toMatchObject([{ kind: 'part', facts: { what: 'LensScreen-a1.js', by: 'window' } }]);
    expect(all()[0].n).toBeUndefined();
  });

  it('tells what kind of trouble an answer had', async () => {
    const { troubleOf } = await open();
    const why = (error: unknown) => troubleOf(error)?.why;
    expect([{ code: 'upstream_error', reason: 'usage_limit' }, { code: 'not_granted' }, { code: 'refused' }, new TypeError('Failed to fetch'), { status: 503 }, { status: 409 }, { code: 'odd' }].map(why)).toEqual(['limit', 'permission', 'refused', 'connection', 'nobody there', 'refused', 'something else']);
    expect(troubleOf({ code: 'cancelled' })).toBeUndefined();
  });

  it('stays small, and what happens all the time doesn’t push out what happened once', async () => {
    const { trimmed, MOST, LARGEST } = await open();
    const made = (n: number, kind: Line['kind'], long = 10): Line => ({ id: `${n}`, at: new Date(n * 1000).toISOString(), on: 'one', app: 'abc', where: 'home', kind, facts: { what: `${n}`.padEnd(long, 'x') } });
    const many = trimmed([made(0, 'lost'), ...Array.from({ length: 400 }, (_, n) => made(n + 1, 'answer'))]);
    expect([many.length, many[0].kind, many.at(-1)!.id]).toEqual([MOST, 'lost', '400']);
    expect(JSON.stringify(trimmed(Array.from({ length: 250 }, (_, n) => made(n, 'answer', 900)))).length).toBeLessThan(LARGEST + 10);
  });
});

describe('keeping it', () => {
  it('is written at once and then seldom, and never under a finger', async () => {
    const { keepIn, note, finger } = await open();
    await keepIn(home);
    note('tap');
    await pass(1);
    expect([writes, kept?.lines.length]).toEqual([1, 1]);
    for (let n = 0; n < 10; n++) note('freeze', { at: `${n}` });
    await pass(15);
    expect(writes).toBe(1);
    finger(true);
    await pass(30);
    expect(writes).toBe(1);
    finger(false);
    await pass(2);
    expect([writes, kept?.lines.length]).toEqual([2, 11]);
    await pass(600);
    expect(writes).toBe(2);
  });

  it('keeps the old lines after a reload and on another phone, and counts on', async () => {
    const first = await open();
    await first.keepIn(home);
    first.note('tap');
    first.note('lost');
    await pass(1);
    const again = await open();
    again.note('tap'); // before the old ones are there
    await again.keepIn(home);
    await pass(1);
    expect(kept?.lines.map(({ kind, n }) => [kind, n])).toEqual([['tap', 2], ['lost', undefined]]);
    const other = await open('two');
    other.note('tap');
    await other.keepIn(home);
    await pass(1);
    first.note('zoom'); // still open meanwhile
    await pass(30);
    expect(kept?.lines.map(({ on, kind }) => `${on} ${kind}`).sort()).toEqual(['one lost', 'one tap', 'one zoom', 'two tap']);
  });

  it('is tried again when it can’t be written, and never says so', async () => {
    const { keepIn, note, all } = await open();
    line = () => {
      throw new Error('away');
    };
    await keepIn(home);
    note('tap');
    await pass(10);
    expect(all()).toHaveLength(1);
    line = () => {};
    await pass(150);
    expect(kept?.lines).toHaveLength(1);
  });

  it('is empty after it was cleared, on every phone', async () => {
    const [first, other] = [await open(), await open('two')];
    for (const { keepIn, note } of [first, other]) {
      await keepIn(home);
      note('tap');
      await pass(30);
    }
    await first.clear();
    expect([first.all(), kept?.lines]).toEqual([[], []]);
    await pass(5);
    other.note('zoom');
    await pass(30);
    expect(kept?.lines.map(({ kind }) => kind)).toEqual(['zoom']);
  });

  it('says so when it can’t be cleared', async () => {
    const { keepIn, note, clear, all } = await open();
    await keepIn(home);
    note('tap');
    await pass(1);
    line = () => {
      throw new Error('away');
    };
    await expect(clear()).rejects.toThrow();
    expect(all()).toHaveLength(1);
  });

  it('writes nothing down when it is off, also when that is only known a little later', async () => {
    const { keepIn, note, log, keep, all } = await open();
    note('tap');
    keep.set('log', 'off');
    await keepIn(home);
    note('zoom');
    await pass(60);
    expect([all(), writes]).toEqual([[], 0]);
    log.on = true;
    note('lost');
    await pass(1);
    expect(kept?.lines.map(({ kind }) => kind)).toEqual(['lost']);
  });
});
