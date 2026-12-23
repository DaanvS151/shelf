import { describe, expect, it } from 'vitest';
import { calledIn, isForAll, isVote } from './called';
import { personaOf } from './persona';

const club = 'vimes,gandalf,atticus,poirot,granny'.split(',').map(personaOf);
const to = (text: string, room = club) => calledIn(text, room).to;

describe('who a question is meant for', () => {
  it('is whoever is spoken to, also when the name is spelled wrong', () => {
    expect(to('Granny, what would you give a friend?')).toEqual(['granny']);
    expect(to('and you hurcule?')).toEqual(['poirot']);
    expect(to('Is this any good, Mister Vimes?')).toEqual(['vimes']);
    expect(to('Vimes and Gandalf, which one?')).toEqual(['vimes', 'gandalf']);
  });
  it('is not somebody’s own granny, and nobody who isn’t there', () => {
    expect(to('What would my granny like?')).toEqual([]);
    expect(to('Nemo, is this any good?')).toEqual([]);
  });
  it('is not who it is about', () => {
    expect(calledIn('Granny, is Vimes right?', club)).toEqual({ to: ['granny'], about: ['vimes'] });
    expect(calledIn('What do you think of Gandalf?', club)).toEqual({ to: [], about: ['gandalf'] });
    expect(to('Vimes or Granny?')).toEqual([]);
  });
  it('knows which Sam is there', () => {
    expect(to('Sam, any good?')).toEqual(['vimes']);
    expect(to('Sam, any good?', ['sam', 'vimes'].map(personaOf))).toEqual(['sam']);
  });
});

describe('a vote', () => {
  it.each(["Let's vote", 'Vote!', 'Can we take a vote?', 'Hands up: Dune or Emma?', 'Kom ons stem', 'Put it to a vote'])('%s', (text) => expect(isVote(text)).toBe(true));
  it.each(['Who did people vote for in it?', 'Is there a book about the vote for women?', 'Stem jy saam?'])('is not: %s', (text) => expect(isVote(text)).toBe(false));
});

describe('a question for all of them', () => {
  it.each(['What do you all think of Vimes?', 'And the rest of you?', 'Wat dink julle almal?'])('%s', (text) => expect(isForAll(text)).toBe(true));
  it('is not every question', () => expect(isForAll('Is this any good?')).toBe(false));
});
