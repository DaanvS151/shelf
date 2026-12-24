/**
 * The librarians in their own voices, made on this phone. Off until somebody asks for it, since it has to be fetched
 * first. A phone that is too slow for it, or an app that doesn't allow it, says so, and everything stays as it was.
 */
import { keep } from '../../lib/keep';
import { persona } from '../../lib/persona';
import type { Can, Maker } from './can';
import type { File, List } from './files';
import { Speaker, type Loudspeaker, type Made } from './speaker';
import type { FromWorker, ToWorker } from './worker';

export type State =
  /** Not known yet, or this page has none. */
  | { is: 'absent' }
  /** `size` is what has to be fetched, in bytes; `once` when it stays on this phone. */
  | { is: 'off'; size: number; once: boolean; trouble?: string }
  | { is: 'fetching'; size: number; done: number }
  | { is: 'trying' }
  | { is: 'ready' }
  | { is: 'slow'; speed: number }
  | { is: 'impossible' };

/** What the phone and its browser give, or a test. */
export interface Host {
  list: () => Promise<List | undefined>;
  get: (file: File, signal: AbortSignal) => Promise<ArrayBuffer>;
  isHere: (file: string) => Promise<boolean>;
  lasts: () => Promise<boolean>;
  tidy: (files: string[]) => Promise<void>;
  forget: (file: string) => Promise<void>;
  can: () => Promise<Can>;
  loudspeaker: () => Loudspeaker & { wake: () => Promise<boolean> };
}

export const ENOUGH = 1.15; // seconds of sound in a second: any slower and it falters
const TRIAL = 'I know where that book is, it stands in the study.';
const PAUSE = 4000;
const LITTLE = 4e6; // bytes, no more than a photo: a voice that has changed, not the whole model
const CHOICE = 'voices';
const NEWS = 'ownvoice';

const DROPPED = 'The connection dropped. Switch it on again to go on.';
const DAMAGED = 'A part of the download was damaged. Switch it on to fetch that part again.';
const FULL = 'Your phone has no memory to spare for this now. Close some apps and try again.';
const FAILED = 'They can’t start. Switch it on to try again.';

/**
 * What happened, kept with their choices, because nobody who works on this app can hold this phone: whether the app allows
 * it, how long it took and how fast it goes. Nothing about who uses it or what was said.
 */
export function note(what: Record<string, unknown>) {
  let before = {};
  try {
    before = JSON.parse(keep.get(NEWS) ?? '{}') as object;
  } catch {
    /* another version wrote it */
  }
  keep.set(NEWS, JSON.stringify({ ...before, ...what, at: new Date().toISOString().slice(0, 16) }));
}

const short = (value: number) => Math.round(value * 100) / 100;

export class Own {
  private state: State = { is: 'absent' };
  private readonly told = new Set<() => void>();
  private files?: Promise<List | undefined>;
  private running?: AbortController;
  private maker?: Maker;
  private speaker?: Speaker;
  private loud?: ReturnType<Host['loudspeaker']>;
  private awake: Promise<boolean> = Promise.resolve(true);
  private round = 0;
  private people: string[] = [];
  private speeds: number[] = [];

  constructor(private readonly host: Host) {}

  now = () => this.state;
  subscribe = (tell: () => void) => {
    this.told.add(tell);
    return () => void this.told.delete(tell);
  };
  private set(state: State) {
    this.state = state;
    this.told.forEach((tell) => tell());
  }

  private list = () => (this.files ??= this.host.list());
  private all = ({ engine, known, parts, voices }: List): File[] => [engine.quick, known, ...parts, voices];

  /** What it would take, for whoever looks at the choice. */
  async look(trouble?: string) {
    if (this.state.is !== 'absent' && this.state.is !== 'off') return;
    const list = await this.list();
    if (!list) return void (this.files = undefined);
    let size = 0;
    for (const { file, bytes } of this.all(list)) if (!(await this.host.isHere(file))) size += bytes;
    const once = await this.host.lasts();
    if (this.state.is === 'absent' || this.state.is === 'off') this.set({ is: 'off', size, once, trouble });
  }

  /** They chose it before, and everything is here but perhaps a few voices that have changed: then it needs no asking. */
  async wake() {
    if (keep.get(CHOICE) !== 'own') return;
    await this.look();
    if (this.state.is === 'off' && this.state.size < LITTLE) await this.on();
  }

  async on() {
    if (this.running) return;
    const mine = (this.running = new AbortController());
    const { signal } = mine;
    // Switched off in the meantime, and perhaps on again.
    const over = () => signal.aborted;
    const list = await this.list();
    if (over()) return;
    if (!list) return this.off('They can’t be fetched now. Is there a connection?');
    const files = this.all(list);
    const missing = new Set<string>();
    for (const { file } of files) if (!(await this.host.isHere(file))) missing.add(file);
    if (over()) return;
    const size = files.reduce((sum, { file, bytes }) => sum + (missing.has(file) ? bytes : 0), 0);
    this.set(size ? { is: 'fetching', size, done: 0 } : { is: 'trying' });
    const { maker, quick, worker, wasm } = await this.host.can();
    note({ wasm, worker, quick });
    if (over()) return maker?.end();
    if (!maker) return this.give({ is: 'impossible' });
    this.maker = maker;
    const answers: { did: FromWorker['did']; done: (what: FromWorker) => void; fail: (error: Error) => void }[] = [];
    maker.hears = (what) => {
      if (what.did === 'fail') {
        const waiting = answers.splice(0);
        if (waiting.length) waiting.forEach(({ fail }) => fail(Object.assign(new Error(what.message), { name: what.name })));
        else this.broken(what.name, what.message);
        return;
      }
      const at = answers.findIndex(({ did }) => did === what.did);
      if (at >= 0) answers.splice(at, 1)[0].done(what);
      else this.speaker?.take(what);
    };
    const ask = <T extends FromWorker['did']>(what: ToWorker, did: T, give?: Transferable[]) =>
      new Promise<Extract<FromWorker, { did: T }>>((done, fail) => {
        answers.push({ did, done: done as (what: FromWorker) => void, fail });
        maker.send(what, give);
      });
    let dropped = false;
    const damaged: string[] = [];
    /** A file that can't be unpacked. */
    const unless = (...files: File[]) => (error: Error) => {
      if (error.name === 'TypeError' || error.name === 'SyntaxError') damaged.push(...files.map(({ file }) => file));
      throw error;
    };
    try {
      let done = 0;
      const began = Date.now();
      const fetched = async (file: File) => {
        const data = await this.host.get(file, signal).catch((error: unknown) => {
          dropped = true;
          throw error;
        });
        signal.throwIfAborted();
        if (missing.has(file.file)) this.set({ is: 'fetching', size, done: Math.min(size, (done += file.bytes)) });
        return data;
      };
      const program = quick ? list.engine.quick : list.engine.plain;
      const [engine, known] = [await fetched(program), await fetched(list.known)];
      const { way } = await ask({ do: 'begin', engine, known }, 'begin', [engine, known]).catch(unless(program, list.known));
      const parts = [...list.parts];
      const some = async () => {
        for (let part; (part = parts.shift()); ) {
          const data = await fetched(part);
          await ask({ do: 'part', data, at: part.at, sound: part.sound }, 'part', [data]).catch(unless(part));
        }
      };
      await Promise.all([some(), some()]);
      const voices = await fetched(list.voices);
      await ask({ do: 'voices', data: voices, who: list.voices.who }, 'voices', [voices]).catch(unless(list.voices));
      signal.throwIfAborted();
      note({ way, stored: await this.host.lasts(), ...(size && { megabytes: short(size / 1e6), fetching: short((Date.now() - began) / 1000) }) });
      void this.host.tidy(files.map(({ file }) => file));

      this.set({ is: 'trying' });
      this.people = Object.keys(list.voices.who);
      const who = this.voiceOf(persona.room[0].key);
      const trial = async (text: string) => {
        maker.send({ do: 'say', id: 0, text, who });
        const how = await new Promise<Made>((heard, fail) => answers.push({ did: 'say', done: (what) => heard(what as Made), fail }));
        signal.throwIfAborted();
        return how;
      };
      await trial('Yes.'); // a browser gets quicker at what it has done before
      let how = await trial(TRIAL);
      for (let n = 0; n < 2 && how.sound / how.work < ENOUGH; n++) {
        await new Promise((next) => setTimeout(next, n * PAUSE)); // it may have been busy
        signal.throwIfAborted();
        how = await trial(TRIAL);
      }
      const speed = short(how.sound / how.work);
      note({ speed, first: short(how.first), memory: Math.round(how.bytes / 1e6) });
      if (speed < ENOUGH) return this.give({ is: 'slow', speed });
      this.loud ??= this.host.loudspeaker();
      this.speeds = [];
      this.speaker = new Speaker((what) => maker.send(what), this.loud, (what) => this.made(what));
      keep.set(CHOICE, 'own');
      this.set({ is: 'ready' });
      this.meet();
    } catch (error) {
      if (over()) return;
      const { name, message } = error as Error;
      note({ trouble: `${name}: ${message}`.slice(0, 160) });
      if (name === 'CompileError' || name === 'LinkError' || name === 'RuntimeError') return this.give({ is: 'impossible' });
      this.end();
      await Promise.all(damaged.map((file) => this.host.forget(file)));
      this.off(dropped ? DROPPED : damaged.length ? DAMAGED : name === 'RangeError' ? FULL : FAILED);
    }
  }

  off(trouble?: string) {
    this.end();
    keep.set(CHOICE, undefined);
    if (this.state.is === 'absent') return;
    this.set({ is: 'off', size: 0, once: true });
    void this.look(trouble);
  }

  /** It can't be, or not fast enough. A phone that managed it before gets another chance the next time. */
  private give(state: State) {
    this.end();
    if (state.is === 'impossible') keep.set(CHOICE, undefined);
    this.set(state);
  }

  private end() {
    this.running?.abort();
    this.running = undefined;
    this.speaker?.fail(); // it stays, for what is still to be heard
    this.maker?.end();
    this.maker = undefined;
  }

  private broken(name: string, message: string) {
    note({ trouble: `${name}: ${message}`.slice(0, 160) });
    if (this.state.is === 'ready') this.off('They stopped working. Switch them on to try again.');
  }

  /** A phone that gets hot gets slow: when the last answers all took longer to make than to say, it ends. */
  private made({ sound, work }: Made) {
    if (sound < 1) return; // "Yes." says nothing about speed
    this.speeds = [...this.speeds, short(sound / work)].slice(-5);
    note({ speeds: this.speeds, waits: this.speaker?.waits.slice(-5).map(short), gaps: this.speaker?.gaps });
    if (this.speeds.length === 5 && this.speeds.every((speed) => speed < 1)) this.give({ is: 'slow', speed: Math.max(...this.speeds) });
  }

  private voiceOf = (who: string) => (this.people.includes(who) ? who : (this.people.find((key) => key === 'plain') ?? this.people[0]));
  private meet = () => this.maker?.send({ do: 'meet', who: persona.room.map(({ key }) => this.voiceOf(key)) });

  get ready() {
    return this.state.is === 'ready';
  }

  /** Resolves when it was heard, or stopped; false when somebody else has to say it. */
  async say(text: string, who: string): Promise<boolean> {
    const mine = this.round;
    // One after the other, so that they stay in order.
    const awake = (this.awake = this.awake.then(() => this.loud?.wake() ?? false));
    const heard = await awake;
    if (mine !== this.round) return true;
    return heard && this.speaker ? this.speaker.say(text, this.voiceOf(who)) : false;
  }

  stop() {
    this.round++;
    this.speaker?.stop();
    if (this.ready) this.meet();
  }
}
