/** Claude reads a photo of a shelf: every thing in it, each with a picture of its own. */
import type { Box, Matrix } from '../data/types';
import { unlean } from '../lib/geometry';
import { claude, explain, Trouble, type Sample } from './claude';
import { breather, colourOf, cut, load, straighten, views } from './image';
import { found, type Found, type Raw } from './shelf';

const FORMAT = `
The first picture is the whole photo. Any others are closer views of its parts, to help you read
small lettering; they show the same items again.

Answer with JSON only, one entry per item in reading order:
{"items":[{"kind":"book","text":"every word you can read","title":"","authors":[""],"series":"",
"volume":"","year":1965,"language":"en","confidence":0.0,"flat":false,"lean":0,"box":[0,0,0,0]}]}
"kind" is "book", also when you aren't sure, or "object" for what is called non_book above; then
"title" says what it is. "flat" is true for a book that lies on its side. "lean" is how many degrees
it leans to the right, negative to the left. "box" is [left, top, right, bottom] in thousandths of
the whole photo's width and height. Leave "title" out when you can't read it, and "year" and
"series" unless you are certain. Leave out every other field that has nothing to say, too.`;

/** One thing on a shelf as read from a photo. */
export interface Seen {
  book?: Found;
  /** What it is, when it isn't a book. */
  object?: string;
  text?: string;
  confidence: number;
  /** In thousandths of the photo. */
  box: Box;
  flat: boolean;
  lean: number;
  image: string;
  colour?: string;
}

export type SavePicture = (picture: Blob) => string;

const PAUSES = [10, 60]; // seconds before the second and the third try
const PATIENCE = 300; // seconds for one photo
/** These stay as they are however often we ask. */
const FINAL = ['not_granted', 'sampling_disabled', 'session_expired', 'images_unavailable', 'image_rejected', 'refused'];

/** Reads a photo, in at most three tries. What it throws can be told to the owner. */
export async function readPhoto(photo: Blob, instructions: string, save: SavePicture, stop: AbortController): Promise<Seen[]> {
  const { signal } = stop;
  const unlessStopped = <T>(work: Promise<T>) =>
    new Promise<T>((done, fail) => {
      signal.addEventListener('abort', () => fail(signal.reason as Error));
      work.then(done, fail);
    });
  // Only the time that the page is awake counts: in a phone that is put away everything stands still.
  let waited = 0;
  const clock = setInterval(() => (waited += 5) >= PATIENCE && stop.abort(new Error('Reading this photo took too long')), 5000);
  try {
    const sample = await unlessStopped(claude());
    for (let n = 0; ; n++) {
      try {
        return await unlessStopped(once(sample, photo, instructions, save, signal));
      } catch (error) {
        const { code } = error as { code?: string };
        if (signal.aborted) throw error;
        if (n === PAUSES.length || FINAL.includes(code ?? '')) throw explain(code ? error : new Trouble(''));
        await unlessStopped(new Promise((next) => setTimeout(next, PAUSES[n] * 1000)));
      }
    }
  } finally {
    clearInterval(clock);
  }
}

async function once(sample: Sample, photo: Blob, instructions: string, save: SavePicture, signal: AbortSignal): Promise<Seen[]> {
  const most = (await sample.limits()).images?.maxCount ?? 1;
  const whole = await load(photo);
  const images = await views(whole, Math.min(4, most));
  whole.close(); // 50 MB that nobody needs while Claude is reading
  const answer = await sample.json<{ items?: Raw[] } | null>(`${instructions}\n${FORMAT}`, { images, modelTier: 'default', cache: false, signal });
  if (!Array.isArray(answer?.items)) throw new Error('That is no list of books');
  const image = await load(photo);
  const breathe = breather();
  const seen: Seen[] = [];
  for (const raw of answer.items) {
    const box = boxIn(raw);
    if (box) seen.push(await thing(raw, box, image, save));
    await breathe();
    signal.throwIfAborted();
  }
  image.close();
  return seen;
}

function boxIn({ box }: Raw): Box | undefined {
  const all = Array.isArray(box) ? box.map((v) => Math.min(1000, Math.max(0, Number(v)))) : [];
  return all.length === 4 && all[2] - all[0] > 2 && all[3] - all[1] > 2 ? (all as Box) : undefined;
}

async function thing(raw: Raw, box: Box, photo: ImageBitmap, save: SavePicture): Promise<Seen> {
  const flat = Boolean(raw.flat);
  const lean = flat ? 0 : Math.max(-45, Math.min(45, Number(raw.lean) || 0));
  const picture = await upright(photo, box, lean);
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  // A "book set" is a book; a "bookend", a "notebook" and whatever else it may be called are not.
  const object = typeof raw.kind === 'string' && !/^\s*books?(?![a-z])/i.test(raw.kind);
  return {
    book: !object && title ? found({ ...raw, series: raw.series || undefined, volume: raw.volume || undefined }) : undefined,
    object: object ? title || 'object' : undefined,
    text: typeof raw.text === 'string' ? raw.text.slice(0, 300) : undefined,
    confidence: Math.min(1, Math.max(0, Number(raw.confidence) || 0)),
    box,
    flat,
    lean,
    image: save(picture),
    colour: await colourOf(picture),
  };
}

/** One thing cut out of the photo, and straight, also when it leans. */
function upright(photo: ImageBitmap, box: Box, lean: number): Promise<Blob> {
  const px = box.map((v, n) => (v / 1000) * (n % 2 ? photo.height : photo.width)) as Box;
  if (Math.abs(lean) < 5) return cut(photo, px, 900);
  const [w, h] = unlean(px, lean);
  const a = (lean * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const turned: Matrix = [
    [w * c, -h * s, (px[0] + px[2] - w * c + h * s) / 2],
    [w * s, h * c, (px[1] + px[3] - w * s - h * c) / 2],
    [0, 0, 1],
  ];
  const k = Math.min(1, 900 / h);
  return straighten(photo, turned, w * k, h * k);
}
