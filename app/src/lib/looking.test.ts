import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, Offline, type Verdict } from '../api';
import { Looking } from './looking';

vi.mock('./photo', () => ({ shrink: async (photo: Blob) => photo }));
vi.mock('./looks', () => ({ loadLooks: async () => {} }));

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
    const told = vi.fn();
    lens.attend(told);
    const seen = lens.see({ photo });
    lens.leave();
    await seen;
    expect(told).not.toHaveBeenCalled(); // nobody is there to hear it
    lens.mark(0);
    expect(lens.enter('')).toBe(true);
    expect(lens.look).toMatchObject({ books: [dune], marked: 0, width: 40 });
  });

  it('comes back from the history, with the photo a little later, and nobody reads it again', async () => {
    const asked = reads([dune]);
    vi.spyOn(api, 'lookPhoto').mockResolvedValue(photo);
    const lens = new Looking();
    lens.recall({ id: 'l', at: '2026-12-22T10:00:00Z', photo: 'looks/a.jpg', books: [dune] });
    expect(lens.enter(',', undefined, false)).toBe(true); // the screen opens anew, as from any other link
    const told = vi.fn();
    lens.attend(told);
    expect(lens.look).toMatchObject({ books: [dune], past: true });
    expect(lens.look?.url).toBeUndefined();
    await rest();
    expect(lens.look).toMatchObject({ books: [dune], past: true, photo, width: 40 });
    expect(told).not.toHaveBeenCalled();
    expect(asked).not.toHaveBeenCalled();
    lens.leave();
    expect(lens.enter(',', undefined, false)).toBe(false); // whoever taps the eye wants the camera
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

  it('is read by itself too when the phone never said that it was offline', async () => {
    const asked = reads(new Offline(), new Offline(), [dune]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ photo });
    vi.useFakeTimers();
    lens.again(); // by hand, and still nothing
    await vi.advanceTimersByTimeAsync(5000);
    expect(lens.look?.offline).toBe(true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(lens.look?.books).toEqual([dune]);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(asked).toHaveBeenCalledTimes(3);
  });

  it('is left alone once the photo has gone, or when it went wrong in another way', async () => {
    const asked = reads(new Offline(), new Error('Too busy'));
    const lens = new Looking();
    lens.enter('');
    await lens.see({ photo });
    vi.useFakeTimers();
    lens.clear();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(asked).toHaveBeenCalledTimes(1);
    await lens.see({ photo });
    await vi.advanceTimersByTimeAsync(600_000);
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('knows which books were bought, until that turns out otherwise', async () => {
    reads([dune, { ...dune, title: 'Emma' }], [dune]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ photo });
    const [first, second] = [lens.bought(0), lens.bought(1)];
    expect(lens.look?.added).toEqual({ 0: {}, 1: {} });
    lens.mark(1);
    first({ work: 'dune' });
    second(undefined);
    expect(lens.look?.added).toEqual({ 0: { work: 'dune' } });
    // The answer about a book in the last photo says nothing about this one.
    await lens.see({ photo });
    lens.bought(0);
    first(undefined);
    second({ work: 'emma' });
    expect(lens.look?.added).toEqual({ 0: {} });
  });

  it('leaves it to the library once a book that was bought is in it', async () => {
    reads([dune, dune]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ photo });
    const became = lens.bought(0);
    became({ work: 'dune' });
    lens.arrived(0);
    lens.arrived(1); // this one was ours already
    expect(lens.look?.added).toEqual({ 0: { work: 'dune', here: true } });
    became(undefined); // Undo
    expect(lens.look?.added).toEqual({});
  });

  it('is a new photo when somebody opens it anew, unless they haven’t seen the answer yet', async () => {
    let answer: (books: Verdict[]) => void = () => undefined;
    vi.spyOn(api, 'lens').mockReset().mockImplementation(() => new Promise((done) => (answer = (books) => done({ books, seconds: 1 }))));
    const lens = new Looking();
    lens.enter('');
    lens.attend(() => {});
    const seen = lens.see({ photo });
    lens.leave(); // before the photo is even there
    expect(lens.waits()).toBe(false);
    expect(lens.enter('', undefined, false)).toBe(true);
    lens.leave();
    await rest();
    answer([dune]);
    await seen;
    expect(lens.waits()).toBe(true);
    expect(lens.enter('', undefined, false)).toBe(true);
    lens.attend(() => {});
    expect(lens.waits()).toBe(false);
    lens.leave();
    expect(lens.enter('')).toBe(true); // back from the page of the book
    expect(lens.enter('', undefined, false)).toBe(false);
    expect(lens.look).toBeUndefined();
  });

  it('keeps a photo that waits for the connection', async () => {
    reads(new Offline(), new Error('Too busy'));
    const lens = new Looking();
    lens.enter('');
    lens.attend(() => {});
    await lens.see({ photo });
    lens.leave();
    expect(lens.enter('', undefined, false)).toBe(true);
    lens.attend(() => {});
    lens.again();
    await rest();
    expect(lens.look?.trouble).toBe('Too busy');
    expect(lens.enter('', undefined, false)).toBe(false);
  });

  it('shows ours when one of them is tapped in the photo', async () => {
    reads([dune, dune]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ photo });
    lens.mark(0);
    expect(lens.look?.unfolded).toBeUndefined();
    lens.mark(1, true);
    lens.mark(0);
    expect(lens.look).toMatchObject({ marked: 0, unfolded: true });
    lens.fold();
    expect(lens.look?.unfolded).toBe(false);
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

describe('a barcode nobody knows', () => {
  const book = { title: 'Smart-Kids English Grade 1' };
  const workbook: Verdict = { ...dune, ...book, book };

  it('gives its number to the book on the next photo, the front', async () => {
    reads([], [workbook]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ isbn: '9781485701156' }, photo);
    expect(lens.loose).toBe('9781485701156');
    lens.clear(true);
    await lens.see({ photo });
    expect(lens.look?.books).toMatchObject([{ book: { isbn: '9781485701156' } }]);
    expect(lens.loose).toBeUndefined();
  });

  it('gives it to none of several, nor to a later one', async () => {
    reads([], [workbook, dune], [workbook]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ isbn: '9781485701156' }, photo);
    await lens.see({ photo });
    await lens.see({ photo });
    expect(lens.look?.books).toEqual([workbook]);
  });

  it('is let go by whoever closes it', async () => {
    reads([], [workbook]);
    const lens = new Looking();
    lens.enter('');
    await lens.see({ isbn: '9781485701156' }, photo);
    lens.clear();
    await lens.see({ photo });
    expect(lens.look?.books).toEqual([workbook]);
  });

  it('keeps the number nobody knew until a front is read, and sends it along', async () => {
    const book = { source: 'manual', title: 'Dune' };
    const asked = reads([], [], [{ ...dune, book }], [dune]);
    const lens = new Looking();
    lens.enter(',');
    await lens.see({ isbn: '9781485701156' }, photo);
    expect(lens.loose).toBe('9781485701156');
    lens.clear(true);
    await lens.see({ photo }); // too blurred
    lens.clear(true);
    await lens.see({ photo });
    expect(asked.mock.calls.map(([what]) => what.number)).toEqual([undefined, '9781485701156', '9781485701156']);
    expect(lens.look?.books?.[0].book).toEqual({ ...book, isbn: '9781485701156' });
    lens.clear();
    await lens.see({ photo });
    expect(asked.mock.calls.at(-1)![0].number).toBeUndefined();
  });

  it('asks for the front when it is another book than was found behind the number', async () => {
    reads([dune]);
    const lens = new Looking();
    lens.enter(',');
    await lens.see({ isbn: '9780441172719' }, photo);
    lens.mistaken();
    expect([lens.look, lens.loose]).toEqual([undefined, '9780441172719']);
    lens.leave();
    expect(lens.enter(',', undefined, false)).toBe(true); // also from the page where it was typed
    expect(lens.loose).toBe('9780441172719');
  });
});
