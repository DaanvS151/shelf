/** Claude reads a photo of a shelf: every thing in it, each with a picture of its own. */
import type { Box, Point } from '../data/types';
import { bounds, fromSquare } from '../lib/geometry';
import { clock as timer, note, troubleOf } from '../lib/diary';
import { claude, explain, Trouble, written, type Sample } from './claude';
import { breather, colourOf, cut, load, straighten, views } from './image';
import { found, type Found, type Raw } from './shelf';
import { inPixels, outlineOf, pixels, shapeOf, sidesOf, spineOf } from './slant';

const FORMAT = `
The first picture is the whole photo. Any others are closer views of its parts, to help you read
small lettering; they show the same items again.

Answer with JSON only, one entry per item in reading order:
{"items":[{"kind":"book","text":"every word you can read","title":"","authors":[""],"series":"",
"volume":"","year":1965,"language":"en","confidence":0.0,"flat":false,"box":[0,0,0,0]}]}
"kind" is "book", also when you aren't sure, or "object" for what is called non_book above; then
"title" says what it is. "flat" is true for a book that lies on its side. "box" is [left, top, right,
bottom] in thousandths of the whole photo's width and height. Whatever isn't straight up or level,
because it leans, lies askew or is propped up, at any angle, has "corners" instead of "box":
[x,y,x,y,x,y,x,y], the four corners of the spine itself as it slants, also in thousandths of the
photo's width and height. "held" is true only for a book that somebody holds up or has put
down for this photo, its cover to the camera, whatever stands behind it; its box is all of that cover.
A volume with nothing but its writer's name on the spine is called "George Orwell (omnibus)". Leave "title" out when you can't read it, and "year" and
"series" unless you are certain. Leave out every other field that has nothing to say, too.`;

/** The owner says so, and the owner knows. */
export const HELD = `
The owner says about this photo: this is a book in my hand, or a few that I have put down. List only
those, each with "held": true, and nothing of what stands behind them. Read the title as well as you
can, also when it is blurred, small, on its side or partly covered; the lower the confidence then.`;

/** An answer can break off: a full shelf is a long one. */
const goOn = (had: Raw[]) => `
You have listed ${had.length} items of this photo already; the last ones were:
${had.slice(-4).map((raw) => JSON.stringify({ title: raw.title, text: raw.text, box: raw.box, corners: raw.corners })).join('\n')}
Go on with what comes after those, in the same format, without repeating any. If that was
everything, answer {"items":[]}.`;

/** What was read of one thing on a shelf. */
export interface Read {
  book?: Found;
  /** What it is, when it isn't a book. */
  object?: string;
  text?: string;
  confidence: number;
  /** In thousandths of the photo. */
  box: Box;
  /** The same of its corners when it slants, clockwise from the top left as it stands or lies. */
  corners?: Point[];
  flat: boolean;
  /** In degrees: how far the top is to the right, or the right end of what lies is down. */
  lean: number;
  /** Somebody holds it up, or has put it down for the photo. */
  held?: boolean;
}

/** And with a picture of its own. */
export interface Seen extends Read {
  image: string;
  colour?: string;
}

export type SavePicture = (picture: Blob) => string;

const PAUSES = [10, 60]; // seconds before the second and the third try
const PATIENCE = 300; // seconds without anything new
/** These stay as they are however often we ask. */
const FINAL = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'session_expired', 'images_unavailable', 'image_rejected', 'refused'];

const isOffline = () => globalThis.navigator?.onLine === false;
const isBack = () => new Promise<unknown>((next) => window.addEventListener('online', next, { once: true }));

/**
 * Reads a photo, in at most three tries. `sofar` hears what has been read while Claude is still
 * writing, `waits` that there is no connection, and that there is one again: that is no try. What it
 * throws can be told to the owner.
 */
export async function readPhoto(photo: Blob, instructions: string, save: SavePicture, stop: AbortController, sofar: (read: Read[]) => void = () => {}, waits: (waiting: boolean) => void = () => {}): Promise<Seen[]> {
  const { signal } = stop;
  const unlessStopped = <T>(work: Promise<T>) =>
    new Promise<T>((done, fail) => {
      signal.addEventListener('abort', () => fail(signal.reason as Error));
      work.then(done, fail);
    });
  // Only the time that the page is awake counts: in a phone that is put away everything stands still.
  let waited = 0;
  const took = timer();
  const clock = setInterval(() => !isOffline() && (waited += 5) >= PATIENCE && stop.abort(new Error('Reading this photo took too long')), 5000);
  const had: Raw[] = [];
  let size: Size = { width: 1, height: 1 };
  const hear = (more: Raw[]) => {
    waited = 0;
    if (!signal.aborted) sofar([...had, ...more].flatMap((raw) => thing(raw, size) ?? []));
  };
  try {
    const sample = await unlessStopped(claude(true));
    const images = await unlessStopped(pictures(sample, photo, (whole) => (size = { width: whole.width, height: whole.height })));
    for (let n = 0; ; n++) {
      if (isOffline()) {
        waits(true);
        await unlessStopped(isBack());
        waits(false);
      }
      try {
        await unlessStopped(ask(sample, images, instructions, had, hear, signal));
        return await unlessStopped(withPictures(photo, had, save, signal));
      } catch (error) {
        const { code, reason } = error as { code?: string; reason?: string };
        if (signal.aborted) throw error;
        if (isOffline()) {
          n = -1; // it begins again when the connection is back
          continue;
        }
        if (code === 'refused') throw new Error('Claude couldn’t use this photo. Take it again from a slightly different angle');
        if (n === PAUSES.length || reason === 'usage_limit' || FINAL.includes(code ?? '')) throw explain(code ? error : new Trouble(''));
        await unlessStopped(new Promise((next) => setTimeout(next, PAUSES[n] * 1000)));
      }
    }
  } catch (error) {
    const late = waited >= PATIENCE;
    if (late || !signal.aborted) note('photo', { what: 'a scan', why: 'not read', because: late ? 'too long' : troubleOf(error)?.why, kilobytes: photo.size / 1000, read: had.length, seconds: took() });
    throw error;
  } finally {
    clearInterval(clock);
  }
}

type Size = Pick<ImageBitmap, 'width' | 'height'>;

async function pictures(sample: Sample, photo: Blob, measure: (whole: Size) => void): Promise<Blob[]> {
  const most = (await sample.limits()).images?.maxCount ?? 1;
  const whole = await load(photo);
  measure(whole);
  try {
    return await views(whole, Math.min(4, most));
  } finally {
    whole.close(); // 50 MB that nobody needs while Claude is reading
  }
}

/** Without what was in the first part of the answer as well: nothing stands twice in one place. */
const fresh = (more: Raw[], had: Raw[]) =>
  more.filter((raw) => {
    const box = boxIn(raw);
    return box && !had.some((h) => boxIn(h)?.every((v, n) => Math.abs(v - box[n]) < 8));
  });

/** Adds everything in the photo to `had`. What was heard before an answer broke off isn't asked again. */
async function ask(sample: Sample, images: Blob[], instructions: string, had: Raw[], hear: (more: Raw[]) => void, signal: AbortSignal) {
  for (let round = 0; ; round++) {
    let count = 0;
    const onText = ({ text }: { text: string }) => {
      const more = fresh(written(text), had);
      if (more.length > count) hear(more);
      count = more.length;
    };
    try {
      const { text, truncated } = await sample(`${instructions}\n${FORMAT}${had.length ? goOn(had) : ''}`, { images, modelTier: 'default', cache: false, signal, onText });
      const more = fresh(written(text), had);
      had.push(...more);
      hear([]);
      if (!truncated && /\[[^]*\]/.test(text)) return;
      if (!more.length || round === 3) throw new Trouble('');
    } catch (error) {
      had.push(...fresh(written((error as { text?: string }).text ?? ''), had));
      throw error;
    }
  }
}

async function withPictures(photo: Blob, had: Raw[], save: SavePicture, signal: AbortSignal): Promise<Seen[]> {
  const image = await load(photo);
  const breathe = breather();
  const seen: Seen[] = [];
  try {
    for (const raw of had) {
      const read = thing(raw, image);
      if (read) {
        const picture = await cutOut(image, read);
        seen.push({ ...read, image: save(picture), colour: await colourOf(picture) });
      }
      await breathe();
      signal.throwIfAborted();
    }
  } finally {
    image.close();
  }
  return seen;
}

const round = (v: number) => Math.round(v * 10) / 10;
const within = (v: unknown) => Math.min(1000, Math.max(0, Number(v)));
const inside = (box: number[]) => box.map(within) as Box;
const isPlace = ([x0, y0, x1, y1]: Box) => x1 - x0 > 2 && y1 - y0 > 2;

/** The corners in an answer, in any order and within the photo; nothing when there aren't four. */
function cornersIn({ corners }: Raw): Point[] | undefined {
  const all = [corners].flat(2).map(Number);
  return all.length === 8 && all.every(Number.isFinite) ? [0, 2, 4, 6].map((n) => [within(all[n]), within(all[n + 1])]) : undefined;
}

function boxIn(raw: Raw): Box | undefined {
  const corners = cornersIn(raw);
  const boxes = [corners && bounds(corners), Array.isArray(raw.box) && raw.box.length === 4 ? raw.box : undefined];
  return boxes.flatMap((box) => (box ? [inside(box)] : [])).find(isPlace);
}

/** Where it is and how it slants. An answer without corners says how far it leans. */
function placeIn(raw: Raw, box: Box, size: Size): Pick<Read, 'box' | 'corners' | 'flat' | 'lean'> {
  const flat = Boolean(raw.flat);
  const points = cornersIn(raw);
  const spine = points && spineOf(pixels(points, size), flat);
  if (!spine) return { box, flat, lean: flat || points ? 0 : Math.max(-90, Math.min(90, Number(raw.lean) || 0)) };
  const { box: level, lean = 0 } = shapeOf(spine.corners, spine.flat);
  const back = ([x, y]: Point): Point => [round((x / size.width) * 1000), round((y / size.height) * 1000)];
  // What is almost straight is no thicker for that, as the box around its corners would make it.
  if (!lean) return { box: inside([...back([level[0], level[1]]), ...back([level[2], level[3]])]), flat: spine.flat, lean };
  return { box, corners: spine.corners.map(back), flat: spine.flat, lean: round(lean) };
}

function thing(raw: Raw, size: Size): Read | undefined {
  const box = boxIn(raw);
  if (!box) return undefined;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  // A "book set" is a book; a "bookend", a "notebook" and whatever else it may be called are not.
  const object = typeof raw.kind === 'string' && !/^\s*books?(?![a-z])/i.test(raw.kind);
  return {
    book: !object && title ? found({ ...raw, series: raw.series || undefined, volume: raw.volume || undefined }) : undefined,
    object: object ? title || 'object' : undefined,
    text: typeof raw.text === 'string' ? raw.text.slice(0, 300) : undefined,
    confidence: Math.min(1, Math.max(0, Number(raw.confidence) || 0)),
    held: raw.held === true || undefined,
    ...placeIn(raw, box, size),
  };
}

/** One thing cut out of the photo along its slant, and straight: a standing book upright, a lying one level. */
function cutOut(photo: ImageBitmap, read: Read): Promise<Blob> {
  const shape = inPixels(read, photo);
  if (!shape.lean) return cut(photo, shape.box, 900);
  const [w, h] = sidesOf(shape);
  const k = Math.min(1, 900 / Math.max(w, h));
  return straighten(photo, fromSquare(read.corners ? pixels(read.corners, photo) : outlineOf(shape)), w * k, h * k);
}
