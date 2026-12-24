/**
 * Pocket TTS (Kyutai) in the page: from pieces of words to sound, 80 milliseconds at a time. The loop is that
 * of sherpa-onnx; the arithmetic is in kernels.c. onnxruntime-web is 15 MB and needed three seconds for
 * one second of sound when it was tried, mostly because it copies all that the model remembers at every step. This does
 * only what this one model needs: what it remembers of a sentence stays where it is and only grows.
 */
export interface Index {
  /** How many bytes all numbers take together. */
  size: number;
  /** What they are, where they begin, and how many. */
  index: Record<string, [kind: string, at: number, ...shape: number[]]>;
  /** The pieces of words it knows, and how likely each is. */
  pieces: string[];
  scores: number[];
}

type Address = number;
type Kernels = Record<string, (...numbers: number[]) => number>;

export const RATE = 24_000;
export const FRAME = 1920; // samples in 80 ms
const MOST = 500; // frames in one sentence, 40 seconds
const ROOM = 176 + 160 + MOST; // a voice of 14 seconds, the words, and the sound
const [WIDE, HEADS, LAYERS] = [1024, 16, 6];
const HEAD = 64;
const CHUNK = 32; // pieces that go through the model together
// The decoder looks back 250 places of 5 ms, and makes sixteen in a frame.
const [INNER, INNER_HEADS, INNER_LAYERS, BACK, PLACES] = [512, 8, 2, 250, 16];
const BACKROOM = BACK + 32 * PLACES;

const turns = (at: number, to: Float32Array) => {
  for (let i = 0; i < HEAD / 2; i++) {
    const angle = at * Math.exp((-Math.log(10_000) * 2 * i) / HEAD);
    to[2 * i] = Math.cos(angle);
    to[2 * i + 1] = Math.sin(angle);
  }
};

/** Half precision to ordinary numbers. */
export function halves(from: Uint16Array): Float32Array {
  const to = new Float32Array(from.length);
  for (let i = 0; i < from.length; i++) {
    const [e, m] = [(from[i] >> 10) & 31, from[i] & 1023];
    const size = e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24;
    to[i] = from[i] & 0x8000 ? -size : size;
  }
  return to;
}

/** What a voice said before, as the model remembers it: every sentence begins from there. */
export interface Memory {
  places: number;
  keys: Float32Array;
}

export class Model {
  /** How the processor multiplies whole numbers: 0 is the slow way. */
  readonly way: number;
  private readonly memory: WebAssembly.Memory;
  private readonly base: Address;
  private end: Address;
  private readonly at: Record<string, Address> = {};
  private readonly k: Kernels;
  private places = 0; // how much the model remembers now
  private heard = 0; // how far the decoder is, in places of 5 ms
  private kept = 0; // and how many of those it has at hand

  constructor(
    code: WebAssembly.Module,
    private readonly known: Index,
  ) {
    this.base = 65_536; // before that is the stack
    this.end = this.base + known.size;
    const lay = (name: string, floats: number) => {
      this.at[name] = this.end;
      this.end += (floats * 4 + 64) & ~15;
    };
    for (let n = 0; n < LAYERS; n++) lay(`keys${n}`, 2 * ROOM * WIDE);
    for (let n = 0; n < INNER_LAYERS; n++) lay(`back${n}`, 2 * BACKROOM * INNER);
    // Room to work in. A frame of the decoder is never larger than what goes in here.
    for (const name of ['x', 'y', 'z']) lay(name, 160_000);
    for (const name of ['large', 'larger']) lay(name, 3 * CHUNK * WIDE + 40_000);
    lay('bytes', 60_000);
    lay('small', 2 * 2 * FRAME);
    lay('turn', HEAD);
    lay('given', INNER);
    lay('time', INNER);
    lay('noise', 32);
    for (const [name, floats] of Object.entries(WINDOWS)) lay(`was.${name}`, floats);
    this.memory = new WebAssembly.Memory({ initial: Math.ceil(this.end / 65_536) });
    const { exports } = new WebAssembly.Instance(code, { env: { memory: this.memory } });
    this.k = exports as Kernels;
    this.way = this.k.probe();
  }

  get bytes() {
    return this.memory.buffer.byteLength;
  }

  /** The numbers come in pieces, in any order. */
  fill(part: Uint8Array, from: number) {
    new Uint8Array(this.memory.buffer).set(part, this.base + from);
  }

  private floats(at: Address, n: number) {
    return new Float32Array(this.memory.buffer, at, n);
  }
  private of(name: string): Address {
    return this.known.index[name] ? this.base + this.known.index[name][1] : 0;
  }

  /** to[t] = W x[t] + bias, for `times` rows that begin `hop` numbers after each other. */
  private product(name: string, x: Address, times: number, to: Address, hop?: number) {
    const [kind, , rows, cols] = this.known.index[name];
    const call = kind === 'p8' ? this.k.product8 : kind === 'p4' ? this.k.product4 : this.k.product32;
    call(this.of(name), this.of(`${name}.bias`), rows, cols, x, times, hop ?? cols, to, rows, this.at.bytes, this.at.small);
  }

  /** One layer of a transformer, in place. */
  private layer(name: string, x: Address, times: number, [wide, heads, room]: number[], keys: Address, places: number, from: (t: number) => number, turned: Float32Array[], last = false) {
    const { y, z, larger, turn, small } = this.at;
    const { k } = this;
    k.norm(x, y, times, wide, this.of(`${name}.gain1`), this.of(`${name}.shift1`), 1e-5);
    this.product(`${name}.ask`, y, times, larger);
    const values = keys + room * wide * 4;
    const bytes = new Uint8Array(this.memory.buffer);
    for (let t = 0; t < times; t++) {
      const row = larger + t * 3 * wide * 4;
      this.floats(turn, HEAD).set(turned[t]);
      k.turn(row, heads, HEAD, turn);
      k.turn(row + wide * 4, heads, HEAD, turn);
      for (let h = 0; h < heads; h++) {
        const put = (h * room + places + t) * HEAD * 4;
        const one = row + (wide + h * HEAD) * 4;
        bytes.copyWithin(keys + put, one, one + HEAD * 4);
        bytes.copyWithin(values + put, one + wide * 4, one + (wide + HEAD) * 4);
      }
    }
    if (last) return; // what is said about it isn't used
    for (let t = 0; t < times; t++) {
      const skip = from(t) * HEAD * 4;
      k.attend(larger + t * 3 * wide * 4, keys + skip, values + skip, heads, HEAD, room, places + t + 1 - from(t), y + t * wide * 4, small);
    }
    this.product(`${name}.give`, y, times, z);
    k.join(x, z, times, wide, this.of(`${name}.part1`));
    k.norm(x, y, times, wide, this.of(`${name}.gain2`), this.of(`${name}.shift2`), 1e-5);
    this.product(`${name}.up`, y, times, larger);
    k.gelu(larger, 4 * wide * times);
    this.product(`${name}.down`, larger, times, z);
    k.join(x, z, times, wide, this.of(`${name}.part2`));
  }

  /** Lets the model hear or read `times` rows that are in x. */
  private think(times: number, only = false) {
    const turned = Array.from({ length: times }, (_, t) => {
      const to = new Float32Array(HEAD);
      turns(this.places + t, to);
      return to;
    });
    for (let n = 0; n < LAYERS; n++) this.layer(`mind.${n}`, this.at.x, times, [WIDE, HEADS, ROOM], this.at[`keys${n}`], this.places, () => 0, turned, only && n === LAYERS - 1);
    this.places += times;
  }

  /** What is left in the memory of somebody who has just spoken: 512 numbers for each 80 ms of the clip. */
  meet(heard: Float32Array): Memory {
    this.places = 0;
    for (let from = 0; from < heard.length; from += CHUNK * INNER) {
      const some = heard.subarray(from, from + CHUNK * INNER);
      this.floats(this.at.y, some.length).set(some);
      this.product('hear', this.at.y, some.length / INNER, this.at.x);
      this.think(some.length / INNER, true);
    }
    const { places } = this;
    const keys = new Float32Array(LAYERS * 2 * HEADS * places * HEAD);
    this.each((at, n) => keys.set(this.floats(at, places * HEAD), n * places * HEAD));
    return { places, keys };
  }

  private each(what: (at: Address, n: number) => void) {
    for (let n = 0; n < LAYERS * 2 * HEADS; n++) what(this.at[`keys${Math.floor(n / (2 * HEADS))}`] + (n % (2 * HEADS)) * ROOM * HEAD * 4, n);
  }

  /** Begins a sentence in a voice. */
  begin({ places, keys }: Memory, pieces: number[]) {
    this.each((at, n) => this.floats(at, places * HEAD).set(keys.subarray(n * places * HEAD, (n + 1) * places * HEAD)));
    this.places = places;
    const table = new Int8Array(this.memory.buffer, this.of('words'), (this.known.index.words[2] as number) * WIDE);
    const scale = this.floats(this.of('words.scale'), this.known.index.words[2]);
    for (let from = 0; from < pieces.length; from += CHUNK) {
      const some = pieces.slice(from, from + CHUNK);
      const rows = this.floats(this.at.x, some.length * WIDE);
      some.forEach((id, n) => {
        for (let i = 0; i < WIDE; i++) rows[n * WIDE + i] = table[id * WIDE + i] * scale[id];
      });
      this.think(some.length, true);
    }
  }

  /** What comes after this frame (after nothing, at first): how sure it is that this was all, and the next one. */
  next(last: Float32Array | undefined, noise: Float32Array, steps: number): { over: number; frame: Float32Array } {
    const { x, y, z, given } = this.at;
    this.floats(z, 32).set(last ?? this.floats(this.of('begin'), 32));
    this.product('listen', z, 1, x);
    this.think(1);
    this.k.norm(x, y, 1, WIDE, this.of('gain'), this.of('shift'), 1e-5);
    const [mind, sure] = [this.floats(y, WIDE), this.floats(this.of('over'), WIDE + 1)];
    let over = sure[WIDE];
    for (let i = 0; i < WIDE; i++) over += mind[i] * sure[i];
    this.product('flow.given', y, 1, given);
    const frame = Float32Array.from(noise);
    for (let n = 0; n < steps; n++) {
      const way = this.flow(frame, n / steps, (n + 1) / steps);
      for (let i = 0; i < 32; i++) frame[i] += way[i] / steps;
    }
    return { over, frame };
  }

  private readonly moments = new Map<string, Float32Array>();
  /** What the two moments between which the noise is cleared say; the same few come back all the time. */
  private moment(from: number, to: number): Float32Array {
    const key = `${from} ${to}`;
    const known = this.moments.get(key);
    if (known) return known;
    const { x, y, z } = this.at;
    const sum = new Float32Array(INNER);
    const often = this.floats(this.of('flow.turns'), 128);
    [from, to].forEach((moment, n) => {
      const waves = this.floats(x, 256);
      for (let i = 0; i < 128; i++) [waves[i], waves[i + 128]] = [Math.cos(moment * often[i]), Math.sin(moment * often[i])];
      this.product(`flow.time${n}.a`, x, 1, y);
      this.k.silu(y, y, INNER);
      this.product(`flow.time${n}.b`, y, 1, z);
      const [out, gain] = [this.floats(z, INNER), this.floats(this.of(`flow.time${n}.gain`), INNER)];
      const mean = out.reduce((a, b) => a + b, 0) / INNER;
      const by = 1 / Math.sqrt(1e-5 + out.reduce((a, b) => a + (b - mean) ** 2, 0) / (INNER - 1));
      for (let i = 0; i < INNER; i++) sum[i] += (out[i] * gain[i] * by) / 2;
    });
    this.moments.set(key, sum);
    return sum;
  }

  private flow(frame: Float32Array, from: number, to: number): Float32Array {
    const { x, y, z, noise, time, given, larger } = this.at;
    const { k } = this;
    const moment = this.moment(from, to);
    const [all, some] = [this.floats(time, INNER), this.floats(given, INNER)];
    for (let i = 0; i < INNER; i++) all[i] = moment[i] + some[i];
    k.silu(time, time, INNER);
    this.floats(noise, 32).set(frame);
    this.product('flow.in', noise, 1, x);
    const row = INNER * 4;
    for (let n = 0; n < 6; n++) {
      this.product(`flow.${n}.set`, time, 1, larger);
      k.norm(x, y, 1, INNER, this.of(`flow.${n}.gain`), this.of(`flow.${n}.shift`), 1e-6);
      k.modulate(y, INNER, larger, larger + row);
      this.product(`flow.${n}.a`, y, 1, z);
      k.silu(z, z, INNER);
      this.product(`flow.${n}.b`, z, 1, y);
      k.join(x, y, 1, INNER, larger + 2 * row);
    }
    this.product('flow.set', time, 1, larger);
    k.norm(x, y, 1, INNER, 0, 0, 1e-6);
    k.modulate(y, INNER, larger, larger + row);
    this.product('flow.out', y, 1, z);
    return this.floats(z, 32);
  }

  // ------------------------------------------------------------------------------ to sound

  /** A new sentence: what sounded before is forgotten. */
  hush() {
    this.heard = this.kept = 0;
    for (const [name, floats] of Object.entries(WINDOWS)) this.floats(this.at[`was.${name}`], floats).fill(0);
  }

  /** Puts what a window still needs of the frame before in front of this one, and keeps the end for the next. */
  private window(name: string, from: Address, floats: number, to: Address): Address {
    const was = WINDOWS[name];
    const bytes = new Uint8Array(this.memory.buffer);
    const keep = this.at[`was.${name}`];
    bytes.copyWithin(to, keep, keep + was * 4);
    bytes.copyWithin(to + was * 4, from, from + floats * 4);
    bytes.copyWithin(keep, to + floats * 4, to + (floats + was) * 4);
    return to;
  }

  /** 80 milliseconds of sound. */
  sound(frame: Float32Array): Float32Array {
    const { x, y, z, noise, large } = this.at;
    const { k } = this;
    const [std, mean] = [this.floats(this.of('std'), 32), this.floats(this.of('mean'), 32)];
    this.floats(noise, 32).set(frame.map((v, i) => v * std[i] + mean[i]));
    this.product('widen', noise, 1, y);
    // Every frame is spread over 32 places, of which the last sixteen go into the next one.
    const [now, was] = [this.floats(y, INNER), this.floats(this.at['was.spread'], INNER)];
    const [spread, out] = [this.floats(this.of('spread'), 2 * PLACES * INNER), this.floats(x, PLACES * INNER)];
    for (let t = 0; t < PLACES; t++) for (let i = 0; i < INNER; i++) out[t * INNER + i] = now[i] * spread[t * INNER + i] + was[i] * spread[(t + PLACES) * INNER + i];
    was.set(now);

    if (this.kept + PLACES > BACKROOM) this.shift();
    const turned = Array.from({ length: PLACES }, (_, t) => {
      const to = new Float32Array(HEAD);
      turns(this.heard + t, to);
      return to;
    });
    const { kept } = this;
    for (let n = 0; n < INNER_LAYERS; n++) this.layer(`voice.${n}`, x, PLACES, [INNER, INNER_HEADS, BACKROOM], this.at[`back${n}`], kept, (t) => Math.max(0, kept + t + 1 - BACK), turned);
    this.kept += PLACES;
    this.heard += PLACES;

    let places = PLACES;
    this.product('sound.in', this.window('in', x, places * INNER, large), places, z, INNER);
    let wide = INNER;
    for (const [n, times] of [6, 5, 4].entries()) {
      k.elu(z, z, places * wide);
      this.product(`sound.${n}.more`, this.window(`${n}.more`, z, places * wide, large), places, x, wide);
      places *= times;
      wide /= 2;
      k.elu(x, y, places * wide);
      this.product(`sound.${n}.a`, this.window(`${n}.a`, y, places * wide, large), places, z, wide);
      k.elu(z, z, (places * wide) / 2);
      this.product(`sound.${n}.b`, z, places, y);
      k.join(x, y, places, wide, 0);
      new Uint8Array(this.memory.buffer).copyWithin(z, x, x + places * wide * 4);
    }
    k.elu(z, z, places * wide);
    this.product('sound.out', this.window('out', z, places * wide, large), places, y, wide);
    // Rows are made by eight, and this one has one.
    const all = this.floats(y, places * 8);
    return Float32Array.from({ length: places }, (_, t) => all[t * 8]);
  }

  /** Lets go of what the decoder can't look back to any more. */
  private shift() {
    const bytes = new Uint8Array(this.memory.buffer);
    const off = this.kept - BACK;
    for (let n = 0; n < INNER_LAYERS; n++)
      for (let h = 0; h < 2 * INNER_HEADS; h++) {
        const at = this.at[`back${n}`] + h * BACKROOM * HEAD * 4;
        bytes.copyWithin(at, at + off * HEAD * 4, at + this.kept * HEAD * 4);
      }
    this.kept = BACK;
  }
}

/** How many numbers of the frame before each window still needs. */
const WINDOWS: Record<string, number> = {
  spread: INNER,
  in: 6 * INNER,
  '0.more': INNER,
  '0.a': 2 * 256,
  '1.more': 256,
  '1.a': 2 * 128,
  '2.more': 128,
  '2.a': 2 * 64,
  out: 2 * 64,
};
