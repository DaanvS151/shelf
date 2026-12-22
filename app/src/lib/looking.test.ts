import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, Offline, type Verdict } from '../api';
import { Looking } from './looking';

vi.mock('./photo', () => ({ shrink: async (photo: Blob) => photo }));

const dune: Verdict = { title: 'Dune', authors: [], confidence: 1, verdict: 'new' };
const photo = new Blob(['a photo'], { type: 'image/jpeg' });
const rest = () => new Promise((next) => setTimeout(next));
let page: EventTarget;

beforeEach(() => {
  vi.useRealTimers();
  page = new EventTarget();
  vi.stubGlobal('window', {});
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page));
  vi.stubGlobal('createImageBitmap', async () => ({ width: 40, height: 30, close() {} }));
});

const reads = (...answers: (Verdict[] | Error)[]) =>
  vi.spyOn(api, 'lens').mockReset().mockImplementation(async () => {
    const answer = answers.shift()!;
    if (answer instanceof Error) throw answer;
    return { books: answer, seconds: 1 };
  });

describe('what the lens looks at', () => {
  it('is read on without its screen, and is still there for whoever comes back', async () => {
    reads([dune]);
    const lens = new Looking();
    lens.enter('');
    lens.told = vi.fn();
    const seen = lens.see({ photo });
    const { told } = lens;
    lens.leave();
    await seen;
    expect(told).not.toHaveBeenCalled(); // nobody is there to hear it
    lens.mark(0);
    expect(lens.enter('')).toBe(true);
    expect(lens.look).toMatchObject({ books: [dune], marked: 0, width: 40 });
  });

  it('is gone after a while, or when they look for something else', async () => {
    reads([dune], [dune]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ photo });
    lens.leave();
    expect(lens.enter('find=dune', 'dune')).toBe(false);
    expect(lens.look).toBeUndefined();
    await lens.see({ photo });
    lens.leave();
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000 });
    expect(lens.enter('find=dune', 'dune')).toBe(false);
  });

  it('is read again from the same photo when that went wrong', async () => {
    const asked = reads(new Error('Too busy'), [dune]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ photo });
    expect(lens.look).toMatchObject({ trouble: 'Too busy', offline: false, photo });
    lens.again();
    await rest();
    expect(lens.look).toMatchObject({ trouble: undefined, books: [dune] });
    expect(asked.mock.calls.map(([what]) => what.photo)).toEqual([photo, photo]);
  });

  it('is read by itself when the connection is back', async () => {
    const asked = reads(new Offline(), [dune]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ photo });
    expect(lens.look?.offline).toBe(true);
    page.dispatchEvent(new Event('online'));
    await rest();
    page.dispatchEvent(new Event('online'));
    await rest();
    expect(lens.look?.books).toEqual([dune]);
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('is a new photo when that comes before the first was read', async () => {
    const other = { ...dune, title: 'Emma' };
    let answer: (books: Verdict[]) => void = () => undefined;
    vi.spyOn(api, 'lens').mockReset().mockImplementationOnce(() => new Promise((done) => (answer = (books) => done({ books, seconds: 1 })))).mockResolvedValue({ books: [other], seconds: 1 });
    const lens = new Looking();
    lens.enter('');
    const first = lens.see({ photo });
    await rest();
    await lens.see({ photo: new Blob(['another']) });
    answer([dune]);
    await first;
    expect(lens.look?.books).toEqual([other]);
  });
});
