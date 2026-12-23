import { describe, expect, it } from 'vitest';
import { personaOf } from './persona';
import { inOne, turnsOf } from './turns';

const room = ['vimes', 'gandalf', 'granny', 'ramotswe'].map(personaOf);
const said = (text: string, more = false) => turnsOf(text, room, more).map((t) => `${t.who}: ${t.text}`);

describe('a room of librarians', () => {
  it('is split by who speaks', () => {
    expect(said("Vimes: No. It's about a king.\nGandalf: You say that of every book.\n\nVimes: They keep having kings.")).toEqual([
      "vimes: No. It's about a king.",
      'gandalf: You say that of every book.',
      'vimes: They keep having kings.',
    ]);
  });
  it('knows them by every name they have, dressed up or not', () => {
    expect(said('**Granny Weatherwax:** Put it back after.\n__Sam Vimes__: Loft.\nMMA RAMOTSWE : It is the third one.')).toEqual([
      'granny: Put it back after.',
      'vimes: Loft.',
      'ramotswe: It is the third one.',
    ]);
  });
  it('gives words without a name to whoever sits first', () => {
    expect(said('No, we have not.\nGandalf: A pity.')).toEqual(['vimes: No, we have not.', 'gandalf: A pity.']);
  });
  it('keeps two turns of the same person together', () => {
    expect(said('Vimes: No.\nVimes: Not here.')).toEqual(['vimes: No.\n\nNot here.']);
  });
  it('only takes a name at the start of a line for a speaker', () => {
    expect(said('Vimes: I asked Gandalf: he knows nothing.')).toEqual(['vimes: I asked Gandalf: he knows nothing.']);
  });
  it('never shows half a name while the answer is being written', () => {
    const whole = 'Vimes: No, not here.\nGandalf: Look in the loft.';
    for (let n = 1; n <= whole.length; n++) {
      const [first = '', second] = said(whole.slice(0, n), true);
      expect('vimes: No, not here.'.startsWith(first)).toBe(true);
      if (second !== undefined) expect('gandalf: Look in the loft.'.startsWith(second)).toBe(true);
    }
  });
  it('knows who is answered when they say so, and writes it back like that', () => {
    const written = 'Vimes: No, not here.\nGandalf to Vimes: Look again.\nMma Ramotswe to Granny Weatherwax: He may be right.';
    expect(turnsOf(written, room).map((t) => [t.who, t.to])).toEqual([['vimes', undefined], ['gandalf', 'vimes'], ['ramotswe', 'granny']]);
    expect(turnsOf(inOne(turnsOf(written, room)), room)).toEqual(turnsOf(written, room));
    for (let n = 1; n <= written.length; n++) {
      for (const { text } of turnsOf(written.slice(0, n), room, true)) expect(text).not.toMatch(/Gandalf|Granny|\bto\b/);
    }
  });
  it('knows them by what they call each other, in Afrikaans, and when it is to somebody else', () => {
    const written = 'Vimes: Nee.\nGandalf to Mistress Weatherwax: Look again.\nGranny aan Mister Vimes: Ja.\nMma Ramotswe to Vimes and Granny: Sit down.\nVimes to everybody: No.';
    const turns = turnsOf(written, room);
    expect(turns.map((t) => [t.who, t.to])).toEqual([['vimes', undefined], ['gandalf', 'granny'], ['granny', 'vimes'], ['ramotswe', 'vimes'], ['vimes', undefined]]);
    for (let n = 1; n <= written.length; n++) for (const { text } of turnsOf(written.slice(0, n), room, true)) expect(text).toMatch(/^(N(e(e(\.?)?)?)?|L.*|J.*|S.*|N.*|)$/);
    expect(said('Vimes: To be fair, no.\nHe had it coming: all of it.')).toEqual(['vimes: To be fair, no.\nHe had it coming: all of it.']);
  });
  it('is not how somebody on their own talks, also not right after a talk in a room', () => {
    expect(turnsOf('Poirot: No.', [personaOf('poirot')])).toEqual([{ who: 'poirot', text: 'No.' }]);
    expect(turnsOf('Poir', [personaOf('poirot')], true)).toEqual([]);
  });
  it('leaves one librarian alone', () => {
    expect(turnsOf('Sam: that is what the note says.', [personaOf('nell')])).toEqual([{ who: 'nell', text: 'Sam: that is what the note says.' }]);
    expect(turnsOf('  ', [personaOf('nell')])).toEqual([]);
  });
});
