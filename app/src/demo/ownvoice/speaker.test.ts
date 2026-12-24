import { beforeEach, describe, expect, it } from 'vitest';
import { Speaker, type Loudspeaker } from './speaker';
import type { FromWorker, ToWorker } from './worker';

const PIECE = 0.08;
let now = 0;
let asked: ToWorker[] = [];
let playing: { at: number; end: number; who: number; heard: () => void }[] = [];
let cut = 0;
const loudspeaker: Loudspeaker = {
  get now() {
    return now;
  },
  play(sound, at, heard) {
    const one = { at, end: at + sound.length / 24_000, who: sound[0], heard };
    playing.push(one);
    return () => (cut++, void (playing = playing.filter((other) => other !== one)));
  },
};
let speaker: Speaker;

const made = (id: number, pieces: number, over = true) => {
  for (let n = 0; n < pieces; n++) speaker.take({ did: 'sound', id, sound: new Float32Array(1920).fill(id) });
  if (over) speaker.take({ did: 'say', id, sound: pieces * PIECE, work: 0.1, first: 0.05, bytes: 1 } as FromWorker);
};
/** Time goes by, and what has sounded is over. */
const wait = async (seconds: number) => {
  now += seconds;
  const over = playing.filter(({ end }) => end <= now);
  playing = playing.filter(({ end }) => end > now);
  over.forEach(({ heard }) => heard());
  await Promise.resolve();
};
const told = async (promise: Promise<boolean>) => Promise.race([promise, Promise.resolve('not yet')]);

beforeEach(() => {
  [now, asked, playing, cut] = [10, [], [], 0];
  speaker = new Speaker((what) => asked.push(what), loudspeaker);
});

describe('one sentence after the other', () => {
  it('begins when there is a little in hand, not when all of it is there', () => {
    void speaker.say('Hello.', 'nell');
    made(1, 2, false);
    expect(playing).toHaveLength(0);
    made(1, 1, false);
    expect(playing).toHaveLength(3);
    expect(playing[1].at).toBeCloseTo(playing[0].end);
  });

  it('a very short one is said too', () => {
    void speaker.say('No.', 'nell');
    made(1, 1);
    expect(playing).toHaveLength(1);
  });

  it('asks for the next one while the first is heard, and puts it behind that', async () => {
    const [first, second] = [speaker.say('One.', 'vimes'), speaker.say('Two.', 'granny')];
    expect(asked).toMatchObject([{ do: 'say', who: 'vimes' }, { do: 'say', who: 'granny' }]);
    made(1, 10);
    made(2, 10);
    const [a, b] = [playing.filter(({ who }) => who === 1), playing.filter(({ who }) => who === 2)];
    expect(b[0].at).toBeGreaterThan(a.at(-1)!.end + 0.1);
    await wait(0.85);
    expect(await told(first)).toBe(true);
    expect(await told(second)).toBe('not yet');
    await wait(5);
    expect(await told(second)).toBe(true);
    expect(speaker.speaking).toBe(false);
    expect(speaker.waits).toHaveLength(1); // only the first one kept anybody waiting
  });

  it('that comes too slowly waits a moment instead of stumbling at every step', async () => {
    void speaker.say('Slow.', 'nemo');
    made(1, 3, false);
    await wait(1);
    made(1, 1, false);
    expect(playing).toHaveLength(0);
    made(1, 2, false);
    expect(playing).toHaveLength(3);
    expect(playing[0].at).toBeGreaterThan(now);
    expect(speaker.gaps).toBe(1);
    await wait(1);
    made(1, 3, false);
    expect(playing).toHaveLength(0); // and next time it takes more in hand
    made(1, 1, false);
    expect(playing).toHaveLength(4);
  });
});

describe('stop', () => {
  it('is silence at once, and whatever is still being made is never heard', async () => {
    const said = [speaker.say('One.', 'vimes'), speaker.say('Two.', 'granny')];
    made(1, 10, false);
    speaker.stop();
    expect(playing).toHaveLength(0);
    expect(cut).toBe(10);
    expect(asked.at(-1)).toEqual({ do: 'stop', id: 2 });
    expect(await Promise.all(said)).toEqual([true, true]);
    made(1, 5);
    expect(playing).toHaveLength(0);
  });

  it('and the next answer begins with a clean slate', () => {
    void speaker.say('One.', 'vimes');
    made(1, 40);
    speaker.stop();
    void speaker.say('Three.', 'granny');
    made(1, 3);
    made(2, 3);
    expect(playing.map(({ who }) => who)).toEqual([2, 2, 2]);
    expect(playing[0].at).toBeLessThan(now + 0.1);
  });
});

describe('when it breaks', () => {
  it('what is there is still heard, and after that the rest is for somebody else', async () => {
    const said = ['One.', 'Two.', 'Three.', 'Four.'].map((text) => speaker.say(text, 'vimes'));
    made(1, 10);
    made(2, 10);
    made(3, 5, false);
    await wait(0.2);
    speaker.fail();
    const later = speaker.say('Five.', 'vimes');
    expect(playing.map(({ who }) => who).filter((who) => who > 2)).toEqual([]); // half of the third would be heard twice
    expect(await told(said[2])).toBe('not yet');
    await wait(0.7);
    expect([await told(said[0]), await told(said[1]), await told(said[2])]).toEqual([true, 'not yet', 'not yet']);
    await wait(1);
    expect(await Promise.all([...said, later])).toEqual([true, true, false, false, false]);
    expect(speaker.speaking).toBe(false);
    expect(await speaker.say('Six.', 'vimes')).toBe(false);
  });

  it('halfway what is being heard, that isn’t said again', async () => {
    const said = [speaker.say('One.', 'vimes'), speaker.say('Two.', 'granny')];
    made(1, 5, false);
    await wait(0.2);
    speaker.fail();
    expect(await told(said[0])).toBe('not yet');
    await wait(1);
    expect(await Promise.all(said)).toEqual([true, false]);
  });

  it('before anything was heard, somebody else says all of it', async () => {
    const said = [speaker.say('One.', 'vimes'), speaker.say('Two.', 'granny')];
    made(1, 5, false);
    speaker.fail();
    expect(playing).toEqual([]);
    expect(await Promise.all(said)).toEqual([false, false]);
  });

  it('stop is still silence', async () => {
    const said = [speaker.say('One.', 'vimes'), speaker.say('Two.', 'granny')];
    made(1, 10);
    await wait(0.2);
    speaker.fail();
    speaker.stop();
    expect(playing).toEqual([]);
    expect(await Promise.all(said)).toEqual([true, true]);
  });
});
