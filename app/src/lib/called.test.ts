import { describe, expect, it } from 'vitest';
import { asksTheirLife, calledIn, hushedIn, isForAll, isVote } from './called';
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
  it('is not who is told to be quiet, unless that is all that is said', () => {
    expect(calledIn('sshh gandalf, granny did you like it', club)).toEqual({ to: ['granny'], about: ['gandalf'] });
    expect(calledIn('Be quiet, Vimes and Gandalf. Is it any good?', club)).toEqual({ to: [], about: ['vimes', 'gandalf'] });
    expect(to('gandalf hush, what does poirot think?')).toEqual(['poirot']);
    expect(to('shh gandalf')).toEqual(['gandalf']);
    expect(hushedIn('sshh gandalf, granny did you like it', club)).toEqual(['gandalf']);
    expect(hushedIn('Quiet, Vimes! Is it any good?', club)).toEqual(['vimes']);
    expect(hushedIn('gandalf quiet please, what about you granny', club)).toEqual(['gandalf']);
  });
  it.each(['Gandalf, is it a quiet book?', 'Gandalf, silence of the lambs, any good?', 'Gandalf, quiet evening at home, what do I read?', 'What do you think of The Silence, Gandalf?', 'Is it quiet, Gandalf?', 'shh gandalf'])('is nobody told to be quiet: %s', (text) => {
    expect(hushedIn(text, club)).toEqual([]);
    expect(to(text)).toEqual(['gandalf']);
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

describe('a question about their own life', () => {
  it.each(['who of you has been in a submarine', 'Have any of you ever met a dragon?', 'Wie van julle was al in Botswana?'])('%s', (text) => expect(asksTheirLife(text)).toBe(true));
  it.each(['Have you got a book about submarines?', 'Do you have anything with a dragon?'])('is not: %s', (text) => expect(asksTheirLife(text)).toBe(false));
});

describe('a question for all of them', () => {
  it.each(['What do you all think of Vimes?', 'And the rest of you?', 'Wat dink julle almal?'])('%s', (text) => expect(isForAll(text)).toBe(true));
  it('is not every question', () => expect(isForAll('Is this any good?')).toBe(false));
});
