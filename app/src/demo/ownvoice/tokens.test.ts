import { describe, expect, it } from 'vitest';
import sounds from '../../../../backend/src/shelf/voices/clips/sounds.json';
import { passages, Pieces, spelled } from './tokens';
import known from './tokens.fixture.json';

/** What sherpa-onnx makes of sentences as the librarians say them, with only the pieces that occur in them. */
const { pieces, scores, sentences } = known as { pieces: string[]; scores: number[]; sentences: [text: string, pieces: string[]][] };

describe('a sentence as the model reads it', () => {
  const cut = new Pieces(pieces, scores);
  it.each(sentences)('%s', (text, wanted) => {
    expect(cut.of(text).map((id) => pieces[id])).toEqual(wanted);
  });

  it('knows letters that it was never shown by the one they look like', () => {
    expect(cut.of('Café')).toEqual(cut.of('Cafe'));
    expect(cut.of('It’s “here”…')).toEqual(cut.of('It\'s "here"...'));
  });
});

describe('a long text', () => {
  it('is said in one go when it isn’t that long', () => {
    const said = `${'It is in the study. The third shelf, next to Emma. '.repeat(3)}Shall I show you the way?`;
    expect(passages(said)).toEqual([said]);
  });

  it('is said in as many parts as it needs, without losing a word', () => {
    const long = 'It stands in the study, on the left, beside the atlas; I put it there myself, and nobody has touched it since. '.repeat(5);
    const parts = passages(long);
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((part) => part.length <= 200)).toBe(true);
    expect(parts.join(' ').match(/\w+/g)).toEqual(long.match(/\w+/g));
  });
  it.each([' … ', '😀', 'Οδύσσεια 👍🏽'])('without anything to say is nothing: %s', (text) => expect(passages(text)).toEqual([]));

  // The same as in backend/tests/voices/test_pocket.py.
  it.each([
    ['Yes. It is there. Good.', 'Yes, It is there. Good.'],
    ['No! Not that one.', 'No, Not that one.'],
    ['Of course. It is there.', 'Of course. It is there.'],
    ['Mr. Darcy is there.', 'Mr. Darcy is there.'],
    ['J. R. R. Tolkien wrote it.', 'J. R. R. Tolkien wrote it.'],
    ['Yes.', 'Yes.'],
    ['Yes: the first is missing.', 'Yes, the first is missing.'],
    ['No — it is upstairs; look there.', 'No, it is upstairs; look there.'],
    ['Well - who knows?', 'Well, who knows?'],
    ['“Yes”: that is what he said.', '“Yes”, that is what he said.'],
    ['You have: - Emma. - Dune.', 'You have, Emma. Dune.'],
    ['It is there. One thing: it is heavy.', 'It is there. One thing: it is heavy.'],
    ['At 10:30 we read aloud.', 'At 10:30 we read aloud.'],
    ['Read the Οδύσσεια 😀👍🏽 by Homer.', 'Read the by Homer.'],
    ['£5 for naïve Zoë.', '£5 for naïve Zoë.'],
  ])('%s', (text, said) => expect(passages(text)).toEqual([said]));
});

describe('a name in the spelling that sounds right', () => {
  it.each([
    [sounds.everybody, 'I like Vimes, and Vimes’s boots.', 'I like Vymes, and Vymes’s boots.'],
    [sounds.atticus, "I'd ask. I’d say it in my mind, I think: Iris isn't I.", "Ah'd ask. Ah'd say it in mah mind, Ah think: Iris isn't Ah."],
    [{}, 'I, Claudius', 'I, Claudius'],
  ])('%#', (says, text, read) => expect(spelled(text, says as Record<string, string>)).toBe(read));
});
