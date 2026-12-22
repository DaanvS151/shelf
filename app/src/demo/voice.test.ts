import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ear } from '../lib/voice';

type Tell<T> = (what: T) => void;

/** What claude.ai lends a page: its hearing and its voice, both on the test's command. */
function host(offers: { dictation?: { refuses?: string }; tts?: { refuses?: string } }) {
  let partial: Tell<{ text: string }> = () => {};
  let final: Tell<{ text: string }> = () => {};
  let state: Tell<{ state: string; reason?: string }> = () => {};
  const said: string[] = [];
  const refuse = (code: string) => Promise.reject(Object.assign(new Error(code), { code }));
  const dictation = offers.dictation && {
    start: () => (offers.dictation!.refuses ? refuse(offers.dictation!.refuses) : (state({ state: 'listening' }), Promise.resolve())),
    stop: async () => state({ state: 'idle', reason: 'stopped' }),
    onPartial: (tell: typeof partial) => (partial = tell),
    onFinal: (tell: typeof final) => (final = tell),
    onState: (tell: typeof state) => (state = tell),
  };
  const sounds = new Set<string>();
  const tts = offers.tts && {
    add: (lines: { text: string; voice?: string; rate?: number }[]) => {
      if (offers.tts!.refuses) return refuse(offers.tts!.refuses);
      for (const { text, voice, rate } of lines) (said.push(text), sounds.add(`${voice} ${rate}`));
      return Promise.resolve();
    },
    stop: () => {},
  };
  const byPhone: string[] = [];
  vi.stubGlobal('SpeechSynthesisUtterance', class { onend?: () => void; constructor(readonly text: string) {} });
  vi.stubGlobal('window', {
    claude: { use: async (what: string) => ({ dictation, tts })[what] ?? null },
    speechSynthesis: { getVoices: () => [], cancel: () => {}, speak: (u: { text: string; onend: () => void }) => (byPhone.push(u.text), u.onend()) },
  });
  return { hears: (text: string) => partial({ text }), settles: (text: string) => final({ text }), falls: () => state({ state: 'idle', reason: 'error' }), said, sounds, byPhone };
}

/** The app after the voice was borrowed. */
async function lent() {
  vi.resetModules();
  const [voice, { lendVoice }] = await Promise.all([import('../lib/voice'), import('./voice')]);
  await lendVoice();
  return voice;
}
const ear = () => {
  const heard: unknown[] = [];
  return { heard, words: (text, final) => heard.push([text, final]), done: (text, trouble) => heard.push(['done', text, trouble]) } as Ear & { heard: unknown[] };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('a question that is dictated', () => {
  it('is shown while it is spoken, and asked when it has been quiet for a moment', async () => {
    const { hears, settles } = host({ dictation: {} });
    const voice = await lent();
    const e = ear();
    voice.listen(e);
    hears('where is');
    settles('Where is Dune,');
    hears('and');
    settles('and Emma?');
    expect(e.heard).toEqual([['where is', false], ['Where is Dune,', true], ['Where is Dune, and', false], ['Where is Dune, and Emma?', true]]);
    await vi.advanceTimersByTimeAsync(900);
    expect(e.heard).toHaveLength(4); // may still be thinking of the next word
    await vi.advanceTimersByTimeAsync(400);
    expect(e.heard.at(-1)).toEqual(['done', 'Where is Dune, and Emma?', undefined]);
  });

  it('is not asked when nothing was said', async () => {
    host({ dictation: {} });
    const voice = await lent();
    const e = ear();
    voice.listen(e);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(e.heard).toEqual([['done', '', 'nothing']]);
  });

  it('is asked at once when somebody taps, and forgotten when they call it off', async () => {
    const { hears } = host({ dictation: {} });
    const voice = await lent();
    const first = ear();
    const listening = voice.listen(first);
    hears('where is dune');
    listening.stop();
    await vi.advanceTimersByTimeAsync(1);
    expect(first.heard.at(-1)).toEqual(['done', 'where is dune', undefined]);
    const second = ear();
    const other = voice.listen(second);
    hears('where is');
    other.cancel();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(second.heard).toEqual([['where is', false]]);
  });

  it('is kept as far as it came when the hearing falls away', async () => {
    const { hears, falls } = host({ dictation: {} });
    const voice = await lent();
    const e = ear();
    voice.listen(e);
    hears('where is dune');
    falls();
    expect(e.heard.at(-1)).toEqual(['done', 'where is dune', undefined]);
  });

  it.each([
    ['not_granted', 'refused'],
    ['dismissed', 'refused'],
    ['busy', 'failed'],
  ])('says what is wrong: %s is "%s"', async (code, trouble) => {
    host({ dictation: { refuses: code } });
    const voice = await lent();
    const e = ear();
    voice.listen(e);
    await vi.advanceTimersByTimeAsync(1);
    expect(e.heard).toEqual([['done', '', trouble]]);
  });

  it('is not offered where the page around it does not lend its hearing', async () => {
    host({});
    expect((await lent()).canHear()).toBe(false);
  });
});

describe('an answer in the preview', () => {
  it('is spoken by the voice that is lent', async () => {
    const { said, byPhone } = host({ tts: {} });
    const voice = await lent();
    await voice.speak('It is in the study.');
    expect([said, byPhone]).toEqual([['It is in the study.'], []]);
  });

  it('sounds different for every librarian', async () => {
    const { sounds } = host({ tts: {} });
    const voice = await lent();
    const { PERSONAS } = await import('../lib/persona');
    for (const who of PERSONAS) await voice.speak('Good evening.', who);
    expect(sounds.size).toBe(PERSONAS.length);
  });

  it('is not spoken at all when somebody said no to a voice', async () => {
    const { byPhone } = host({ tts: { refuses: 'not_granted' } });
    await (await lent()).speak('It is in the study.');
    expect(byPhone).toEqual([]);
  });

  it('is spoken by the phone when that voice can’t be had, from the first sentence on', async () => {
    const { byPhone } = host({ tts: { refuses: 'unavailable' } });
    const voice = await lent();
    await voice.speak('It is in the study.');
    await voice.speak('On the top shelf.');
    expect(byPhone).toEqual(['It is in the study.', 'On the top shelf.']);
  });

  it('is spoken by the phone when no voice is lent', async () => {
    const { byPhone } = host({});
    await (await lent()).speak('It is in the study.');
    expect(byPhone).toEqual(['It is in the study.']);
  });
});
