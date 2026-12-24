import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Persona } from './persona';
import type { Ear, Voice } from './voice';

let voice: typeof import('./voice');
beforeEach(async () => {
  vi.stubGlobal('window', {});
  vi.resetModules();
  voice = await import('./voice');
});
afterEach(() => void vi.useRealTimers());

const somebody = (called: string, character: Partial<Persona['voice']> = {}): Persona => ({ key: called.toLowerCase(), name: called, called, line: '', sample: '', cloth: '', voice: { like: /./, rate: 1, pitch: 1, ...character } });

/** A voice that keeps saying a sentence until the test lets it end. */
function speaker(more: Partial<Voice> = {}) {
  const said: string[] = [];
  const by: string[] = [];
  let end = () => {};
  voice.useVoice({
    say: (text, who) => {
      said.push(text);
      by.push(who.called);
      return new Promise((done) => (end = done));
    },
    stop: () => end(),
    ...more,
  });
  return { said, by, end: () => end() };
}
const settled = (check: () => void) => vi.waitFor(check, { interval: 2, timeout: 10_000 });

describe('an answer that is still being written', () => {
  it('is read from the first whole sentence on, one after the other', async () => {
    const { said, end } = speaker();
    const reader = new voice.Reader();
    for (const piece of ['You have it. It sta', 'nds in the study', ', on the third shelf', '. The next', ' one is miss']) reader.add(piece);
    await settled(() => expect(said).toEqual(['You have it.']));
    end();
    await settled(() => expect(said).toEqual(['You have it.', 'It stands in the study, on the third shelf.']));
    reader.add('ing!');
    const done = reader.finish();
    end();
    await settled(() => expect(said.at(-1)).toBe('The next one is missing!'));
    end();
    await done;
    expect(said).toHaveLength(3);
  });

  it('is read from the whole text as it stands too, every part once, in the voice of who says it', () => {
    const { said, by } = speaker({ ahead: true });
    const reader = new voice.Reader(somebody('Sam'));
    for (const text of ['It sta', 'It stands in the study.', 'It stands in the study. The next', 'It stands in the study. The next one']) reader.upTo(text);
    void reader.finish();
    expect(said).toEqual(['It stands in the study.', 'The next one']);
    expect(by).toEqual(['Sam', 'Sam']);
  });

  it('is only cut where a sentence ends', async () => {
    const { said } = speaker({ ahead: true });
    const reader = new voice.Reader();
    reader.add('It is number 2.5 of the series, 3.50 at the market. “Do you want it?” she asked');
    expect(said).toEqual(['It is number 2.5 of the series, 3.50 at the market.', '“Do you want it?”']);
  });

  it('is not chopped into single words', () => {
    const { said } = speaker({ ahead: true });
    const reader = new voice.Reader();
    reader.add('Yes. Two. ');
    expect(said).toEqual([]);
    void reader.finish();
    expect(said).toEqual(['Yes. Two.']);
  });

  it('is read line by line when it is a list', () => {
    const { said } = speaker({ ahead: true });
    const reader = new voice.Reader();
    for (const piece of ['- The Colour of ', 'Magic\n- The Light Fant', 'astic\n- Mo']) reader.add(piece);
    expect(said).toEqual([expect.stringContaining('The Colour of Magic'), expect.stringContaining('The Light Fantastic')]);
  });

  it('says nothing for an empty end', async () => {
    const { said } = speaker({ ahead: true });
    const reader = new voice.Reader();
    reader.add('That was all of them.\n\n');
    void reader.finish();
    await new voice.Reader().finish();
    expect(said).toEqual(['That was all of them.']);
  });

  it('takes the initials of a writer in one breath', () => {
    const { said } = speaker({ ahead: true });
    const reader = new voice.Reader();
    reader.add('That is The Hobbit by J. R. R. Tolkien. It stands in the study.');
    expect(said[0]).toBe('That is The Hobbit by J. R. R. Tolkien.');
  });
});

describe('for a voice that wants a passage', () => {
  const passages = (text: string[]) => {
    const { said } = speaker({ ahead: true, passage: 200 });
    const reader = new voice.Reader();
    for (const piece of text) reader.add(piece);
    void reader.finish();
    return said;
  };

  it('a few sentences are said in one go, and the rest when it is over', () => {
    const one = 'It is in the study, on the third shelf. You read it in the spring and gave it four stars. ';
    const two = 'The next one is better, I think, and nobody has borrowed it.';
    expect(passages([one, two])).toEqual([one + two]);
    expect(passages([one, two, ' ', one, two])).toEqual([one + two, one + two]);
  });

  it('none is longer than that voice can say, and no word is lost', () => {
    const text = 'A short one, said fast. And then a longer one about a man who sails to an island and finds nobody there but a goat! '.repeat(6);
    const said = passages(text.match(/.{1,7}/g)!);
    expect(said.join(' ')).toBe(text.trim());
    expect(Math.max(...said.map((one) => one.length))).toBeLessThanOrEqual(200);
    expect(said.length).toBeLessThanOrEqual(6); // of twelve sentences
  });

  it('the lines of a list keep their pause', () => {
    expect(passages(['You have:\n- Emma\n- The Light Fantastic\n- Dune'])).toEqual(['You have: - Emma. - The Light Fantastic. - Dune']);
  });
});

describe('stopping', () => {
  it('is at once, and what was still waiting is never said', async () => {
    const { said, end } = speaker();
    void voice.speak('The first sentence.');
    const last = voice.speak('The second sentence.');
    await settled(() => expect(said).toHaveLength(1));
    voice.hush();
    end();
    await last;
    expect(said).toEqual(['The first sentence.']);
  });

  it('does not silence the next answer', async () => {
    const { said, end } = speaker();
    let speaking = false;
    voice.onSpeaking((now) => (speaking = now));
    const first = voice.speak('The first sentence.');
    await settled(() => expect(said).toHaveLength(1));
    voice.hush();
    await first;
    const next = voice.speak('Another answer.');
    await settled(() => expect(said).toEqual(['The first sentence.', 'Another answer.']));
    expect(speaking).toBe(true);
    end();
    await next;
    expect(speaking).toBe(false);
  });

  it('happens too when the sound is switched off, and then nothing is said', async () => {
    const stop = vi.fn();
    const { said } = speaker({ stop });
    void voice.speak('The first sentence.');
    await settled(() => expect(said).toHaveLength(1));
    voice.settings.sound = false;
    expect(stop).toHaveBeenCalled();
    await voice.speak('Not aloud.');
    expect(said).toHaveLength(1);
  });

  it('is seen: the screen is told who is speaking, and when it is quiet', async () => {
    const { said, end } = speaker();
    let talking = '';
    voice.onSpeaking((now, who) => (talking = now ? who!.called : 'nobody'));
    const all = [voice.speak('One sentence.', somebody('Nell')), voice.speak('And another.', somebody('Sam'))];
    expect(talking).toBe('Nell');
    await settled(() => expect(said).toHaveLength(1));
    end();
    await settled(() => expect(said).toHaveLength(2));
    expect(talking).toBe('Sam');
    end();
    await Promise.all(all);
    expect(talking).toBe('nobody');
    void voice.speak('One more.', somebody('Nell'));
    voice.hush();
    expect(talking).toBe('nobody');
  });
});

it('a voice that can work ahead has the next sentence before this one ends', () => {
  const { said } = speaker({ ahead: true });
  void voice.speak('The first sentence.');
  void voice.speak('The second sentence.');
  expect(said).toEqual(['The first sentence.', 'The second sentence.']);
});

it('a sentence that goes wrong does not hold up the next', async () => {
  const said: string[] = [];
  voice.useVoice({ say: (text) => (said.push(text), text.startsWith('Bad') ? Promise.reject(new Error('no sound')) : Promise.resolve()), stop: () => {} });
  await Promise.all([voice.speak('Bad luck.'), voice.speak('Good luck.')]);
  expect(said).toEqual(['Bad luck.', 'Good luck.']);
});

it('an emoji by itself is not said, nor a line', async () => {
  const { said } = speaker();
  await voice.speak('😀 —');
  expect(said).toEqual([]);
});

it('marks and links are not read out', () => {
  expect(voice.plain('# Tonight\n\n**Dune** or _Emma_,\nfrom [the top shelf](/shelf/1)')).toBe('Tonight Dune or Emma, from the top shelf');
});

describe('the voice of the phone', () => {
  const spoken: { text: string; lang: string; rate: number; pitch: number; voice?: { name: string } }[] = [];
  const phone = (...voices: [name: string, lang: string][]) => {
    spoken.length = 0;
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(readonly text: string) {} });
    vi.stubGlobal('window', { speechSynthesis: { getVoices: () => voices.map(([name, lang]) => ({ name, lang })), speak: (u: (typeof spoken)[number]) => spoken.push(u), cancel: () => {} } });
  };

  it('speaks the language that was chosen, as close to home as it can', () => {
    const nell = somebody('Nell');
    phone(['US', 'en-US'], ['British', 'en_GB'], ['Dutch', 'nl-NL'], ['French', 'fr-FR']);
    void voice.phone.say('Good evening', nell);
    expect(spoken[0]).toMatchObject({ text: 'Good evening', lang: 'en_GB', voice: { name: 'British' } });
    voice.settings.tongue = 'af';
    void voice.phone.say('Goeie naand', nell);
    expect(spoken[1].voice?.name).toBe('Dutch');
    phone(['Dutch', 'nl-NL'], ['Afrikaans', 'af-ZA']);
    void voice.phone.say('Goeie naand', nell);
    expect(spoken[0].voice?.name).toBe('Afrikaans');
  });

  it('suits who is speaking, where the phone has such a voice', () => {
    phone(['Ryan', 'en-GB'], ['Sonia', 'en-GB'], ['Emma', 'en-US'], ['Afrikaans', 'af-ZA']);
    void voice.phone.say('Good evening', somebody('Nell', { like: /sonia/i, rate: 1.1, pitch: 0.9 }));
    expect(spoken.at(-1)).toMatchObject({ voice: { name: 'Sonia' }, rate: 1.1, pitch: 0.9 });
    void voice.phone.say('Good evening', somebody('Atticus', { like: /daniel/i, tongues: ['en-US', 'en'] }));
    expect(spoken.at(-1)?.voice?.name).toBe('Emma');
    voice.settings.tongue = 'af'; // everybody speaks it then
    void voice.phone.say('Goeie naand', somebody('Atticus', { tongues: ['en-US', 'en'] }));
    expect(spoken.at(-1)?.voice?.name).toBe('Afrikaans');
  });

  it('is asked for by language when the phone has not listed its voices yet', () => {
    phone();
    void voice.phone.say('Good evening', somebody('Nell'));
    expect(spoken[0]).toMatchObject({ lang: 'en-ZA' });
    expect(spoken[0].voice).toBeUndefined();
  });

  it('that never says it has finished does not hold up the answer for ever', async () => {
    vi.useFakeTimers();
    phone(['British', 'en-GB']);
    let over = false;
    void voice.phone.say('Good evening', somebody('Nell')).then(() => (over = true));
    await vi.advanceTimersByTimeAsync(500);
    expect(over).toBe(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(over).toBe(true);
  });

  it('is no problem when there is none', async () => {
    vi.stubGlobal('window', {});
    await expect(voice.speak('Good evening')).resolves.toBeUndefined();
  });
});

describe('the voice of the server at home', () => {
  /** Sounds that play until the test ends them, a server that makes one when told to, and a phone. */
  function home(about: object = { voice: true, hearing: false }) {
    const playing: string[] = [];
    const asked: { text: string; persona: string }[] = [];
    const wanted: AbortSignal[] = [];
    const answer: ((response: Response) => void)[] = [];
    const phone: string[] = [];
    let over = () => {};
    vi.stubGlobal('Audio', class {
      onended?: () => void;
      onpause?: () => void;
      constructor(readonly src: string) {}
      play() {
        playing.push(this.src);
        over = () => this.onended?.();
        return Promise.resolve();
      }
      pause() {
        this.onpause?.();
      }
    });
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      onend?: () => void;
      constructor(readonly text: string) {}
    });
    vi.stubGlobal('window', {
      speechSynthesis: { getVoices: () => [], cancel: () => {}, speak: (u: { text: string; onend: () => void }) => (phone.push(u.text), queueMicrotask(u.onend)) },
    });
    vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
      if (path.endsWith('/about')) return Promise.resolve(Response.json(about));
      asked.push(JSON.parse(String(init.body)));
      wanted.push(init.signal!);
      return new Promise<Response>((done) => answer.push(done));
    });
    return { playing, asked, wanted, phone, answer, make: (n: number) => answer[n](new Response('sound')), refuse: (n: number) => answer[n](new Response('{}', { status: 502 })), over: () => over() };
  }

  it('makes the next sentence while the first is heard, each in the voice of who says it', async () => {
    const { playing, asked, make, over } = home();
    await voice.askHome();
    const said = [voice.speak('It is in the study.', somebody('Sam')), voice.speak('On the top shelf.', somebody('Nell'))];
    await settled(() => expect(asked).toEqual([{ text: 'It is in the study.', persona: 'sam' }]));
    await Promise.resolve();
    expect(asked).toHaveLength(1); // the next only when this one is there, or it might overtake it
    make(0);
    await settled(() => expect(asked[1]).toEqual({ text: 'On the top shelf.', persona: 'nell' }));
    make(1); // it waits for its turn
    await settled(() => expect(playing).toHaveLength(1));
    over();
    await settled(() => expect(playing).toHaveLength(2));
    over();
    await Promise.all(said);
  });

  it('gives way to the phone when it does not answer, and is left alone for a while', async () => {
    const { playing, asked, phone, refuse } = home();
    await voice.askHome();
    const said = voice.speak('It is in the study.');
    await settled(() => expect(asked).toHaveLength(1));
    refuse(0);
    await said;
    await voice.speak('On the top shelf.');
    expect(phone).toEqual(['It is in the study.', 'On the top shelf.']);
    expect(asked).toHaveLength(1);
    expect(playing).toEqual([]);
  });

  it('is not used for Afrikaans, or when there is none', async () => {
    const { asked, phone } = home({ voice: false, hearing: false });
    await voice.askHome();
    await voice.speak('It is in the study.');
    voice.useVoice(voice.homeVoice());
    voice.settings.tongue = 'af';
    await voice.speak('Dit staan in die studeerkamer.');
    voice.settings.tongue = 'en';
    expect(phone).toHaveLength(2);
    expect(asked).toEqual([]);
  });

  it('stops in the middle of a sentence, and says nothing more', async () => {
    const { playing, asked, wanted, phone, make } = home();
    await voice.askHome();
    const said = [voice.speak('It is in the study.'), voice.speak('On the top shelf.')];
    await settled(() => expect(asked).toHaveLength(1));
    make(0);
    await settled(() => expect([playing.length, asked.length]).toEqual([1, 2]));
    voice.hush();
    expect(wanted[1].aborted).toBe(true); // so the server doesn't make it for nobody
    make(1);
    await Promise.all(said); // no longer waits for the end
    expect(playing).toHaveLength(1);
    expect(phone).toEqual([]);
  });

  it('is heard while it is still being made, where the phone can do that', async () => {
    const { playing, asked, phone, answer, over } = home();
    const given: string[] = [];
    let ended = 0;
    class Source extends EventTarget {
      static isTypeSupported = () => true;
      readyState = 'open';
      addSourceBuffer = () => {
        const buffer = new EventTarget();
        const appendBuffer = (piece: Uint8Array) => (given.push(new TextDecoder().decode(piece)), queueMicrotask(() => buffer.dispatchEvent(new Event('updateend'))));
        return Object.assign(buffer, { updating: false, appendBuffer });
      };
      endOfStream = () => void ((this.readyState = 'ended'), ended++);
    }
    vi.stubGlobal('MediaSource', Source);
    Object.assign(window, { MediaSource: Source });
    vi.spyOn(URL, 'createObjectURL').mockImplementation((source) => (setTimeout(() => (source as MediaSource).dispatchEvent(new Event('sourceopen'))), 'blob:it'));
    await voice.askHome();
    void voice.speak('It is in the study.');
    void voice.speak('On the top shelf.');
    await settled(() => expect(asked).toHaveLength(1));
    let more!: ReadableStreamDefaultController<Uint8Array>;
    answer[0](new Response(new ReadableStream({ start: (it) => void (more = it) })));
    const write = (text: string) => more.enqueue(new TextEncoder().encode(text));
    write('one ');
    await settled(() => expect([playing.length, asked.length, given]).toEqual([1, 2, ['one ']]));
    write('two');
    await settled(() => expect(given).toEqual(['one ', 'two']));
    expect(ended).toBe(0);
    more.close();
    await settled(() => expect(ended).toBe(1));
    // The second breaks off before there was a sound of it: then the phone says it.
    answer[1](new Response(new ReadableStream({ start: (it) => it.error(new TypeError('gone')) })));
    expect(phone).toEqual([]);
    over();
    await settled(() => expect(phone).toEqual(['On the top shelf.']));
    vi.restoreAllMocks();
  });

  it('is asked for again when there was no connection the first time', async () => {
    home();
    const good = fetch;
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    await voice.askHome();
    vi.stubGlobal('fetch', good);
    const { asked } = home();
    await voice.askHome();
    void voice.speak('It is in the study.');
    await settled(() => expect(asked).toHaveLength(1));
  });
});

describe('listening', () => {
  /** What the phone's hearing would report, on the test's command. */
  class Speech {
    static now: Speech;
    static fails = false;
    onresult?: (e: unknown) => void;
    onerror?: (e: { error: string }) => void;
    onend?: () => void;
    lang = '';
    constructor() {
      Speech.now = this;
    }
    start() {
      if (Speech.fails) throw new DOMException('busy', 'InvalidStateError');
    }
    stop() {
      this.onend?.();
    }
    abort() {
      this.onend?.();
    }
    hears(final: boolean, ...words: string[]) {
      this.onresult?.({ results: words.map((transcript, n) => Object.assign([{ transcript }], { isFinal: final || n < words.length - 1 })) });
    }
  }
  const ear = () => {
    const heard: unknown[] = [];
    return { heard, words: (text, final) => heard.push([text, final]), done: (...result) => heard.push(['done', ...result]) } as Ear & { heard: unknown[] };
  };
  beforeEach(() => {
    Speech.fails = false;
    vi.stubGlobal('window', { SpeechRecognition: Speech });
  });

  it('shows the words as they come, and ends with the whole question', () => {
    const e = ear();
    voice.listen(e);
    Speech.now.hears(false, 'where is');
    Speech.now.hears(true, 'where is', ' the hobbit ');
    Speech.now.onend!();
    expect(e.heard).toEqual([['where is', false], ['where is  the hobbit', true], ['done', 'where is  the hobbit', undefined]]);
  });

  it.each([
    ['no-speech', 'nothing'],
    ['not-allowed', 'refused'],
    ['service-not-allowed', 'refused'],
    ['network', 'failed'],
  ])('says what went wrong: %s is "%s"', (error, trouble) => {
    const e = ear();
    voice.listen(e);
    Speech.now.onerror!({ error });
    Speech.now.onend!();
    expect(e.heard).toEqual([['done', '', trouble]]);
  });

  it('that can’t begin says so too', async () => {
    Speech.fails = true;
    const e = ear();
    voice.listen(e);
    await settled(() => expect(e.heard).toEqual([['done', '', 'failed']]));
  });

  it('uses what was heard when it is stopped, and forgets it when it is called off', () => {
    const stopped = ear();
    const first = voice.listen(stopped);
    Speech.now.hears(false, 'where is dune');
    first.stop();
    expect(stopped.heard.at(-1)).toEqual(['done', 'where is dune', undefined]);
    const called = ear();
    const second = voice.listen(called);
    Speech.now.hears(false, 'where is');
    second.cancel();
    expect(called.heard).toEqual([['where is', false]]);
  });

  it('makes the phone quiet first, so it does not hear itself', async () => {
    const { said, end } = speaker();
    void voice.speak('A very long answer.');
    const rest = voice.speak('And more of it.');
    await settled(() => expect(said).toHaveLength(1));
    voice.listen(ear());
    end();
    await rest;
    expect(said).toHaveLength(1);
  });

  it('is only offered where it can be done', () => {
    expect(voice.canHear()).toBe(true);
    voice.useEars(null); // a page that does not let us use the microphone
    expect(voice.canHear()).toBe(false);
    vi.stubGlobal('window', {});
    voice.useEars(() => ({ stop: () => {}, cancel: () => {} }));
    expect(voice.canHear()).toBe(true);
  });
});
