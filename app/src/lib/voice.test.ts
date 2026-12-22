import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ear, Voice } from './voice';

let voice: typeof import('./voice');
beforeEach(async () => {
  vi.stubGlobal('window', {});
  vi.resetModules();
  voice = await import('./voice');
});
afterEach(() => void vi.useRealTimers());

/** A voice that keeps saying a sentence until the test lets it end. */
function speaker(more: Partial<Voice> = {}) {
  const said: string[] = [];
  let end = () => {};
  voice.useVoice({
    say: (text) => {
      said.push(text);
      return new Promise((done) => (end = done));
    },
    stop: () => end(),
    ...more,
  });
  return { said, end: () => end() };
}
const settled = (check: () => void) => vi.waitFor(check, { interval: 2 });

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

  // Every full stop with a space behind it ends a sentence, so the voice drops after each initial.
  it.fails('takes the initials of a writer in one breath', () => {
    const { said } = speaker({ ahead: true });
    const reader = new voice.Reader();
    reader.add('That is The Hobbit by J. R. R. Tolkien. It stands in the study.');
    expect(said[0]).toBe('That is The Hobbit by J. R. R. Tolkien.');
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
    const { said } = speaker();
    void voice.speak('The first sentence.');
    await settled(() => expect(said).toHaveLength(1));
    voice.hush();
    void voice.speak('Another answer.');
    await settled(() => expect(said).toEqual(['The first sentence.', 'Another answer.']));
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

  it('is seen: the screen is told when something is being said and when it is quiet', async () => {
    const { said, end } = speaker();
    let speaking = false;
    voice.onSpeaking((now) => (speaking = now));
    const all = [voice.speak('One sentence.'), voice.speak('And another.')];
    expect(speaking).toBe(true);
    await settled(() => expect(said).toHaveLength(1));
    end();
    await settled(() => expect(said).toHaveLength(2));
    expect(speaking).toBe(true);
    end();
    await Promise.all(all);
    expect(speaking).toBe(false);
    void voice.speak('One more.');
    voice.hush();
    expect(speaking).toBe(false);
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

it('marks and links are not read out', () => {
  expect(voice.plain('# Tonight\n\n**Dune** or _Emma_,\nfrom [the top shelf](/shelf/1)')).toBe('Tonight Dune or Emma, from the top shelf');
});

describe('the voice of the phone', () => {
  const spoken: { text: string; lang: string; voice?: { name: string } }[] = [];
  const phone = (...voices: [name: string, lang: string][]) => {
    spoken.length = 0;
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(readonly text: string) {} });
    vi.stubGlobal('window', { speechSynthesis: { getVoices: () => voices.map(([name, lang]) => ({ name, lang })), speak: (u: (typeof spoken)[number]) => spoken.push(u), cancel: () => {} } });
  };

  it('speaks the language that was chosen, as close to home as it can', () => {
    phone(['US', 'en-US'], ['British', 'en_GB'], ['Dutch', 'nl-NL'], ['French', 'fr-FR']);
    void voice.phone.say('Good evening');
    expect(spoken[0]).toMatchObject({ text: 'Good evening', lang: 'en_GB', voice: { name: 'British' } });
    voice.settings.tongue = 'af';
    void voice.phone.say('Goeie naand');
    expect(spoken[1].voice?.name).toBe('Dutch');
    phone(['Dutch', 'nl-NL'], ['Afrikaans', 'af-ZA']);
    void voice.phone.say('Goeie naand');
    expect(spoken[0].voice?.name).toBe('Afrikaans');
  });

  it('is asked for by language when the phone has not listed its voices yet', () => {
    phone();
    void voice.phone.say('Good evening');
    expect(spoken[0]).toMatchObject({ lang: 'en-ZA' });
    expect(spoken[0].voice).toBeUndefined();
  });

  it('that never says it has finished does not hold up the answer for ever', async () => {
    vi.useFakeTimers();
    phone(['British', 'en-GB']);
    let over = false;
    void voice.phone.say('Good evening').then(() => (over = true));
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
