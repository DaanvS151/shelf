import { describe, expect, it } from 'vitest';
import { passages, Pieces } from './tokens';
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
  it('without anything to say is nothing', () => expect(passages(' … ')).toEqual([]));
});
