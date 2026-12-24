/**
 * Makes the sound, away from the page so that nothing there falters. It takes passages one after the other, sends
 * every 80 milliseconds as soon as they are there, and looks in between whether somebody said stop. On a phone with
 * enough cores there are two of these: one thinks what comes next, the other makes sound of that (see can.ts).
 */
import { halves, Model, FRAME, RATE, type Index, type Memory } from './model';
import { passages, Pieces } from './tokens';

export type ToWorker =
  /** May you do this work here at all? */
  | { do: 'try' }
  /** With a line to another worker one of them only thinks, and the other is the mouth. */
  | { do: 'begin'; engine: ArrayBuffer; known: ArrayBuffer; line?: MessagePort; mouth?: boolean }
  /** `sound`: the mouth needs it too. */
  | { do: 'part'; data: ArrayBuffer; at: number; sound?: boolean }
  | { do: 'voices'; data: ArrayBuffer; who: Record<string, [at: number, frames: number, rests?: number]> }
  | { do: 'say'; id: number; text: string; who: string }
  /** Get to know these people when there is nothing else to do. */
  | { do: 'meet'; who: string[] }
  /** Everything up to this one. */
  | { do: 'stop'; id: number };

export type FromWorker =
  | { did: 'try'; wasm: string; quick: boolean }
  /** The part of `begin`, `part` or `voices` is done. */
  | { did: 'begin'; way: number }
  | { did: 'part' | 'voices' }
  | { did: 'sound'; id: number; sound: Float32Array<ArrayBuffer> }
  /** All of it: seconds of sound, seconds of work (of the busiest, where two do it), and seconds until the first sound. `bytes`: the memory for that. */
  | { did: 'say'; id: number; sound: number; work: number; first: number; bytes: number }
  | { did: 'fail'; id?: number; name: string; message: string };

const STEPS = 1; // in which noise becomes sound: its makers use one
const SPREAD = Math.sqrt(0.7); // how lively: more also makes more slips of the tongue
const OVER = -4; // how sure it must be that this was all
const AFTER = 3; // frames after the end, or the last sound is cut off
// Silence around what is said, in samples, where the model leaves less. A loudspeaker that was asleep swallows the first
// sound, and without the rest behind it an answer seems to be cut off. The server at home does the same.
const [BEFORE, BEHIND] = [0.1 * RATE, 0.25 * RATE];
const LOUDER = 1.7; // the model speaks softly, and a phone's loudspeaker is small
// A silence between two sentences, and how long one may get (see `again`).
const [A_REST, LONGEST_REST] = [0.18 * RATE, 1.3 * RATE];
const AUDIBLE = 0.01;
/** The smallest program with one of the instructions that newer browsers have: i32x4.relaxed_dot_i8x16_i7x16_add_s. */
const QUICK = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 10, 20, 1, 18, 0, 65, 0, 253, 17, 65, 0, 253, 17, 65, 0, 253, 17, 253, 147, 2, 26, 11]);
const KNOWN = 8; // people whose voice is remembered: 5 to 10 MB each

let model: Model | undefined;
let pieces: Pieces | undefined;
let heard = new Uint16Array();
let people: Record<string, [at: number, frames: number, rests?: number]> = {};
const met = new Map<string, Memory>();
let line: { id: number; text: string; who: string }[] = [];
let toMeet: string[] = [];
let busy = false;

const tell = (what: FromWorker, give: Transferable[] = []) => postMessage(what, { transfer: give });
const unpack = (data: ArrayBuffer) => new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

/** Lets a message in. */
const door = new MessageChannel();
const breath = () => new Promise<void>((go) => ((door.port1.onmessage = () => go()), door.port2.postMessage(0)));

function memoryOf(who: string): Memory {
  const known = met.get(who);
  met.delete(who); // to the end of the row
  const [at, frames] = people[who];
  const memory = known ?? model!.meet(halves(heard.subarray(at * 512, (at + frames) * 512)));
  met.set(who, memory);
  if (met.size > KNOWN) met.delete(met.keys().next().value!);
  return memory;
}

/** The same words always sound the same. */
function chance(text: string) {
  let seed = [...text].reduce((sum, c) => (Math.imul(sum, 31) + c.codePointAt(0)!) | 0, 7);
  const even = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  return () => Float32Array.from({ length: 32 }, () => SPREAD * Math.sqrt(-2 * Math.log(1 - even())) * Math.cos(2 * Math.PI * even()));
}

/** From the one who thinks to the mouth: the next 80 milliseconds, or that this was all. */
type Thought = { id: number; began: number; rests: number } & ({ frame: Float32Array; fresh: boolean } | { work: number; bytes: number });

const clock = () => (performance.timeOrigin + performance.now()) / 1000; // the same in every worker
let other: MessagePort | undefined;
let stopped = -1;
let spoken = { id: -1, sound: 0, work: 0, first: 0 };
let still = 0; // how long it has been quiet
let hush = new Float32Array(FRAME); // the 80 ms before
let lead: Float32Array<ArrayBuffer>[] | undefined; // until the first sound of a passage

/** Peaks come close to 1 and never over it; what lies under 0.7 only gets louder. As at home, in pocket.py. */
function louder(sound: Float32Array) {
  for (let i = 0; i < sound.length; i++) {
    const loud = Math.abs(sound[i]) * LOUDER;
    sound[i] = Math.sign(sound[i]) * (loud > 0.7 ? 0.7 + 0.3 * Math.tanh((loud - 0.7) / 0.3) : loud);
  }
}

const hum = (sample: number) => Math.abs(sample) > AUDIBLE;

function send(id: number, sound: Float32Array<ArrayBuffer>) {
  louder(sound);
  tell({ did: 'sound', id, sound }, [sound.buffer]);
}

/** The silence that is still wanted, which is made quicker than sound. */
function rest(id: number, samples: number) {
  if (samples <= 0) return;
  const sound = new Float32Array(samples);
  tell({ did: 'sound', id, sound }, [sound.buffer]);
}

/** The silence of just now once more, to and fro, for somebody who takes their time between two sentences. */
function again(id: number, samples: number) {
  if (samples < 1) return;
  const was = hush;
  const sound = Float32Array.from({ length: Math.round(samples) }, (_, i) => was[Math.floor(i / FRAME) % 2 ? i % FRAME : FRAME - 1 - (i % FRAME)]);
  send(id, sound);
}

function utter(thought: Thought) {
  const { id, began, rests } = thought;
  if (id <= stopped) return;
  if (spoken.id !== id) spoken = { id, sound: 0, work: 0, first: 0 };
  if ('work' in thought) {
    if (spoken.sound) rest(id, BEHIND * rests - still);
    tell({ did: 'say', ...spoken, work: other ? Math.max(spoken.work, thought.work) : spoken.work + thought.work, bytes: other ? model!.bytes + thought.bytes : model!.bytes });
    spoken.id = -1;
    return;
  }
  const since = clock();
  if (thought.fresh) model!.hush();
  const sound = model!.sound(thought.frame) as Float32Array<ArrayBuffer>;
  spoken.sound += FRAME / RATE;
  spoken.work += clock() - since;
  spoken.first ||= clock() - began;
  if (thought.fresh) {
    if (spoken.sound > FRAME / RATE) rest(id, BEHIND * rests - still); // the passage before this one
    lead = [];
  }
  const quiet = sound.findIndex(hum);
  if (lead) {
    // Some voices wait a second before they begin. Of that only the last bit stays.
    if (quiet < 0) return void (lead = [...lead.slice(-1), sound]);
    rest(id, BEFORE - lead.length * FRAME - quiet);
    for (const silence of lead) send(id, silence);
    lead = undefined;
  } else {
    const own = still + quiet;
    // As at home (unhurried in pocket.py): the same silence again, so that the room doesn't fall away.
    if (quiet >= 0 && own >= A_REST) again(id, Math.min(own * rests, Math.max(LONGEST_REST, own)) - own);
  }
  hush = sound.slice();
  const last = sound.findLastIndex(hum);
  still = last < 0 ? still + sound.length : sound.length - 1 - last;
  send(id, sound);
}

async function say(id: number, text: string, who: string) {
  const began = clock();
  const give = (thought: Thought) => (other ? other.postMessage(thought) : utter(thought));
  let work = 0;
  const rests = people[who]?.[2] ?? 1;
  for (const part of passages(text)) {
    let since = clock();
    const ids = pieces!.of(part);
    const noise = chance(part);
    model!.begin(memoryOf(who), ids);
    let last: Float32Array | undefined;
    let end = Math.ceil(((ids.length / 3 + 2) * RATE) / FRAME); // three pieces last at most a second
    for (let n = 0, over = false; n < end; n++) {
      const next = model!.next(last, noise(), STEPS);
      if (!over && next.over > OVER) [over, end] = [true, Math.min(end, n + AFTER)];
      if (n >= end) break;
      last = next.frame;
      work += clock() - since;
      give({ id, began, rests, frame: last, fresh: n === 0 });
      await breath();
      if (id <= stopped) return;
      since = clock();
    }
  }
  give({ id, began, rests, work, bytes: model!.bytes });
}

async function work() {
  if (busy) return;
  busy = true;
  for (;;) {
    const next = line.shift();
    if (next) {
      try {
        await say(next.id, next.text, next.who);
      } catch (error) {
        fail(error, next.id);
      }
    } else {
      const who = toMeet.shift();
      if (!who) break;
      try {
        if (people[who]) memoryOf(who);
      } catch {
        // No room, say. When they have something to say it is tried again, and then it counts.
      }
    }
    await breath();
  }
  busy = false;
}

const fail = (error: unknown, id?: number) => tell({ did: 'fail', id, name: (error as Error)?.name ?? 'Error', message: String((error as Error)?.message ?? error) });

/** What was asked first is done first, also what takes a while, like unpacking. */
let before = Promise.resolve();
const after = (what: () => unknown, id?: number) => (before = before.then(what).then(() => undefined, (error) => fail(error, id)));

addEventListener('message', ({ data }: MessageEvent<ToWorker>) => {
  if (data.do !== 'stop') return void after(() => take(data));
  stopped = data.id;
  line = line.filter(({ id }) => id > stopped);
});

async function take(data: Exclude<ToWorker, { do: 'stop' }>) {
  if (data.do === 'try') {
    const refused = await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).then(
      () => 'yes',
      (error: Error) => `${error.name}: ${error.message}`.slice(0, 160),
    );
    tell({ did: 'try', wasm: refused, quick: WebAssembly.validate(QUICK) });
  } else if (data.do === 'begin') {
    other = data.line;
    const [code, known] = await Promise.all([unpack(data.engine).then((bytes) => WebAssembly.compile(bytes)), unpack(data.known)]);
    const index = JSON.parse(new TextDecoder().decode(known)) as Index;
    model = new Model(code, index);
    pieces = new Pieces(index.pieces, index.scores);
    if (data.mouth) other!.onmessage = ({ data: thought }: MessageEvent<Thought>) => after(() => utter(thought), thought.id);
    tell({ did: 'begin', way: model.way });
  } else if (data.do === 'part') {
    model!.fill(new Uint8Array(await unpack(data.data)), data.at);
    tell({ did: 'part' });
  } else if (data.do === 'voices') {
    heard = new Uint16Array(await unpack(data.data));
    people = data.who;
    met.clear();
    tell({ did: 'voices' });
  } else if (data.do === 'say') {
    line.push(data);
    void work();
  } else {
    toMeet = data.who.filter((who) => !met.has(who)).slice(0, KNOWN);
    void work();
  }
}
