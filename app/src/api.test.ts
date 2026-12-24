import { describe, expect, it, vi } from 'vitest';
import { api, HttpError, Offline, picture, type LibrarianEvent } from './api';
import { log } from './lib/diary';

/** The server answers this, whatever is asked. Returns what was asked. */
function answering(answer: () => Response) {
  const asked: { path: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    asked.push({ path, init });
    return answer();
  });
  return asked;
}

describe('what a person reads when something goes wrong', () => {
  const complaint = (answer: () => Response) => {
    answering(answer);
    return api.scans().then(
      () => 'nothing',
      (error: Error) => error,
    );
  };

  it('is the server’s own reason when it gives one', async () => {
    const error = await complaint(() => Response.json({ detail: 'That scan is already finished' }, { status: 409 }));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 409, message: 'That scan is already finished' });
  });

  it.each([
    ['a page instead of an answer', () => new Response('<h1>Internal Server Error</h1>', { status: 500 }), 'Something went wrong (500)'],
    ['a list of faults meant for programmers', () => Response.json({ detail: [{ loc: ['body'], msg: 'field required' }] }, { status: 422 }), 'Something went wrong (422)'],
  ])('is short for %s', async (_what, answer, words) => {
    expect(await complaint(answer)).toMatchObject({ message: words });
  });

  it.each([
    ['there is no connection', () => { throw new TypeError('Failed to fetch'); }],
    ['only the proxy in front of the server answers', () => new Response('Bad Gateway', { status: 502 })],
    ['the server is starting', () => new Response('', { status: 503 })],
    ['the server is too slow', () => new Response('', { status: 504 })],
  ])('is that the library can’t be reached when %s', async (_when, answer) => {
    const error = await complaint(answer);
    expect(error).toBeInstanceOf(Offline);
    expect(error).toMatchObject({ message: "Can't reach the library right now" });
  });
});

describe('the library', () => {
  it('is only sent again when it has changed', async () => {
    const asked = answering(() => new Response(null, { status: 304 }));
    expect(await api.snapshot('"7"')).toBeNull();
    expect(new Headers(asked[0].init.headers).get('If-None-Match')).toBe('"7"');
  });
});

it('a search in the catalogue carries every sign of the title, and nothing empty', async () => {
  const asked = answering(() => Response.json([]));
  await api.catalogue({ title: 'Q & A = ?', author: '' });
  const { searchParams } = new URL(asked[0].path, 'http://shelf');
  expect([...searchParams]).toEqual([['title', 'Q & A = ?']]);
});

it('a better photo of a bookcase goes as it is, with its corners once they are asked for', async () => {
  const asked = answering(() => Response.json({ scan: null, corners: true }));
  const photo = new File(['large'], 'IMG_1.jpg', { type: 'image/jpeg' });
  expect(await api.wholePhoto('u', photo)).toEqual({ scan: null, corners: true });
  await api.wholePhoto('u', photo, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  expect(asked.map((a) => a.path)).toEqual(['/api/units/u/photo', '/api/units/u/photo']);
  const [first, second] = asked.map((a) => a.init.body as FormData);
  expect([...first.keys()]).toEqual(['photo']);
  expect(first.get('photo')).toMatchObject({ name: 'IMG_1.jpg', size: 5 });
  expect(second.get('corners')).toBe('[[0,0],[1,0],[1,1],[0,1]]');
});

describe('the librarian’s answer', () => {
  /** An answer that arrives in these pieces, whatever they cut through. */
  const inPieces = (bytes: Uint8Array, size: number) =>
    new Response(
      new ReadableStream({
        start(out) {
          for (let at = 0; at < bytes.length; at += size) out.enqueue(bytes.slice(at, at + size));
          out.close();
        },
      }),
    );
  const events: LibrarianEvent[] = [{ doing: 'Looking on the shelves' }, { text: 'Émile Zola, ' }, { text: 'and “Nana”.\n' }, { book: 'w1' }, { books: ['w1'], done: true }];

  it.each([1, 7, 10_000])('comes through whole in pieces of %i bytes', async (size) => {
    const bytes = new TextEncoder().encode(events.map((e) => `${JSON.stringify(e)}\n`).join(''));
    answering(() => inPieces(bytes, size));
    const heard: LibrarianEvent[] = [];
    for await (const event of api.ask({ text: 'Zola?', conversation: 'c' })) heard.push(event);
    expect(heard).toEqual(events);
  });

  it('can be shown before it is finished', async () => {
    let write = (_: string) => {};
    const body = new ReadableStream({ start: (out) => void (write = (line) => out.enqueue(new TextEncoder().encode(line))) });
    answering(() => new Response(body));
    const answer = api.ask({ text: 'Zola?', conversation: 'c' });
    const first = answer.next();
    await vi.waitFor(() => expect(body.locked).toBe(true), { interval: 5, timeout: 10_000 });
    write('{"text":"Yes, "}\n{"text":"tw');
    expect((await first).value).toEqual({ text: 'Yes, ' });
  });
});

describe('a picture', () => {
  const width = (ratio: number, wanted?: number) => {
    vi.stubGlobal('window', { devicePixelRatio: ratio });
    return new URL(picture('covers/a.jpg', wanted), 'http://shelf').searchParams.get('w');
  };

  it('is as large as the screen can show, and no larger', () => {
    expect(width(1, 90)).toBe('96');
    expect(width(3, 46)).toBe('200');
    expect(width(2.6, 150)).toBe('400');
    expect(width(3, 900)).toBe('1600');
  });

  it('is the original when nobody says how wide it is shown', () => {
    expect(width(3)).toBeNull();
    expect(picture('covers/a.jpg')).toBe('/media/covers/a.jpg');
  });
});

it('waits longer for a photo that is larger', async () => {
  answering(() => Response.json({ scan: 's' }));
  const patience = vi.spyOn(AbortSignal, 'timeout');
  await api.wholePhoto('u', new Blob([new Uint8Array(20_000)]));
  await api.wholePhoto('u', new Blob([new Uint8Array(20_000_000)]));
  const [small, large] = patience.mock.calls.map(([ms]) => ms / 1000);
  patience.mockRestore();
  expect(small).toBeCloseTo(120, 0);
  expect(large).toBeGreaterThan(250); // a phone that sends one megabit in a second gets it there
});

describe('how a scan went is in the log', () => {
  const scan = (status: string, more: object = {}) => answering(() => Response.json({ id: `${status}-scan`, status, photos: 3, lost: 0, ...more }));
  const scans = () => log.lines.filter((line) => line.kind === 'scan').map((line) => line.facts);

  it('and photos that were left out when it was stopped are no failures', async () => {
    const captures = [{ id: 'a', status: 'done' }, { id: 'b', status: 'failed' }, { id: 'c', status: 'failed', stopped: true }];
    scan('processing', { id: 'kept' });
    await api.stopScan('kept', true);
    scan('done', { id: 'kept', books: 24, lost: 2, captures });
    await api.scan('kept');
    expect(scans()).toMatchObject([{ how: 'done', photos: 3, books: 24, failed: 1, stopped: 1 }]);
  });
  it('and one that was stopped while photos were still taken, once', async () => {
    for (const how of ['done', 'undone']) {
      scan(how, { id: `early ${how}`, books: 5 });
      await api.stopScan(`early ${how}`, how === 'done');
      await api.scan(`early ${how}`);
      await api.stopScan(`early ${how}`, false);
    }
    expect(scans().slice(-2)).toMatchObject([{ how: 'done', photos: 3, books: 5 }, { how: 'undone' }]);
    expect(scans()).toHaveLength(3);
  });
  it('and one that was thrown away as well, once', async () => {
    scan('processing', { id: 'gone' });
    await api.scan('gone');
    scan('undone', { id: 'gone' });
    await api.stopScan('gone', false);
    await api.scan('gone');
    expect(scans().slice(3)).toMatchObject([{ how: 'undone' }]);
  });
});
