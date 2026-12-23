import { describe, expect, it } from 'vitest';
import { cueFor } from './cue';
import { personaOf } from './persona';
import type { Exchange } from './talk';

const people = (keys: string) => keys.split(',').map(personaOf);
const club = people('vimes,gandalf,atticus,poirot,granny');
const parts = (cue: string) => cue.split(',').map((part) => part.split(':'));
const first = (cue: string) => parts(cue)[0][0];
/** A round as it goes when everybody does what was arranged. */
const went = (heard: string, cue: string) => ({ heard, cue, said: parts(cue).map(([who, , to]) => ({ who, to, text: 'Yes.', books: [] })) }) as unknown as Exchange;

const talk = (room: typeof club, questions: number) => {
  const past: Exchange[] = [];
  for (let n = 0; n < questions; n++) past.push(went(`Is book ${n} any good?`, cueFor(`Is book ${n} any good?`, room, past)));
  return past.map((e) => e.cue!);
};
const AGREES = ['backs', 'further', 'grudging', 'yields', 'half'];
const DIFFERS = ['half', 'asker', 'earlier', 'flat', 'scene', 'holds', 'sides'];
const moves = (cue: string) => parts(cue).flatMap(([, how]) => how ?? []);

describe('a round of the book club', () => {
  it('has somebody who answers, and somebody there who answers them', () => {
    for (const cue of talk(club, 40)) {
      const [[a, how], ...rest] = parts(cue);
      expect(how).toBeUndefined();
      expect(rest.length).toBeGreaterThan(0);
      expect(rest[0][2]).toBe(a);
      for (const [who, , to] of rest) {
        expect(who).not.toBe(to);
        expect(club.map((p) => p.key)).toEqual(expect.arrayContaining([who, to]));
      }
    }
  });

  it('knows whom "they" is about', () => {
    const talk = people('nell,sam,atticus');
    const judged = cueFor('Nell, are they right?', talk, [went('Is Dune any good?', 'sam,atticus:flat:sam')]);
    expect(judged).toBe('nell:rules:sam,sam:ruled:nell');
  });

  it.each([['five', club], ['two', people('jo,nell')], ['six', people('gandalf,jo,sam,hester,elizabeth,granny')]])('never does the same twice running, and both agrees and disagrees, with %s', (_, room) => {
    const cues = talk(room, 40);
    cues.slice(1).forEach((cue, n) => expect(moves(cue).filter((how) => moves(cues[n]).includes(how))).toEqual([]));
    cues.slice(2).forEach((_cue, n) => {
      const three = cues.slice(n, n + 3).flatMap(moves);
      expect(three.some((how) => AGREES.includes(how))).toBe(true);
      expect(three.some((how) => DIFFERS.includes(how))).toBe(true);
    });
  });

  it('lets everybody speak, and changes who talks with whom', () => {
    const cues = talk(club, 12);
    expect(new Set(cues.map(first)).size).toBe(5);
    expect(new Set(cues.map((cue) => [first(cue), parts(cue)[1][0]].sort().join())).size).toBeGreaterThan(6);
  });

  it('begins with whoever is spoken to, also when the name is spelled wrong', () => {
    expect(first(cueFor('Granny, what would you give a friend?', club, []))).toBe('granny');
    expect(first(cueFor('and you hurcule?', people('vimes,poirot,atticus'), []))).toBe('poirot');
    expect(cueFor('Vimes, is Dune any good?', club, [])).toMatch(/^vimes,/);
  });

  it('doesn’t take somebody’s own granny for one of them', () => {
    const others = ['1', '2', '3', '4', '5', '6'].map((n) => first(cueFor(`what does my granny like ${n}`, club, [])));
    expect(new Set(others).size).toBeGreaterThan(1);
  });

  it('lets two of them speak who are asked together', () => {
    for (const text of ['Vimes and Gandalf, what do you think?', 'Vimes, Gandalf, any good?', 'vimes en gandalf wat dink julle']) expect(cueFor(text, club, [])).toMatch(/^vimes,gandalf:\w+:vimes/);
  });

  it('begins with the one without a name when that one is tapped', () => {
    expect(first(cueFor('The librarian, is Dune any good?', people('nell,plain,jo'), []))).toBe('plain');
    expect(first(cueFor('The librarian of Auschwitz, any good?', people('nell,jo'), []))).not.toBe('plain');
  });

  it('knows which Sam is there', () => {
    expect(first(cueFor('Sam, any good?', people('nell,sam'), []))).toBe('sam');
    expect(first(cueFor('Sam, any good?', people('nell,vimes'), []))).toBe('vimes');
  });

  it('is begun by whoever speaks the language', () => {
    expect(first(cueFor('Wat lees ek vir my ma wat nie kan slaap nie?', people('vimes,granny,hester'), []))).toBe('hester');
  });

  it('is a vote when they ask for one', () => {
    for (const text of ['vote!', 'Let’s vote', 'let us vote on it', 'put it to the vote', 'who votes for Dune?', 'hands up who likes Dune', 'stem: Fiela of Poppie', 'kom ons stem']) expect(cueFor(text, people('nell,sam'), [])).toBe('nell:votes,sam:votes');
    for (const text of ['any book about the right to vote?', 'something about how women got the vote', 'die stem van die boek']) expect(cueFor(text, people('nell,sam'), [])).not.toContain('votes');
  });

  // Atticus, Granny and Vimes spoke, in that order.
  const row = [went('Is Dune any good?', 'atticus,granny:flat:atticus,vimes:sides:granny')];
  it.each([
    ['Granny, is he right?', 'granny', 'vimes'],
    ['Granny, is Atticus right?', 'granny', 'atticus'],
    ['Is Vimes right, Granny?', 'granny', 'vimes'],
    ['granny is vimes right', 'granny', 'vimes'],
    ['is vimes right granny', 'granny', 'vimes'],
    ['Poirot, is she right?', 'poirot', 'granny'],
    ['Granny, is she right?', 'granny', 'vimes'], // nobody else is a she
    ['Do you agree with Atticus, Poirot?', 'poirot', 'atticus'],
    ['Poirot, stem jy saam met Atticus?', 'poirot', 'atticus'],
    ['Granny vs Vimes, who is right?', '(gandalf|poirot)', '(granny|vimes)'],
    ['who’s right, Vimes or Granny?', '(gandalf|poirot)', '(granny|vimes)'],
    ['I agree with Vimes', '(gandalf|poirot)', 'vimes'],
    ['I don’t agree with any of you', '(gandalf|poirot)', 'vimes'],
    ['do you all agree?', '(gandalf|poirot)', 'vimes'],
    ['Stem julle saam?', '(gandalf|poirot)', 'vimes'],
  ])('can be stirred up: %s', (text, judge, judged) => {
    const cue = cueFor(text, club, row);
    expect(cue).toMatch(new RegExp(`^${judge}:rules:${judged},`));
    const [ruling, back] = parts(cue);
    expect(back).toEqual([ruling[2], 'ruled', ruling[0]]);
  });

  it.each(['is this book right for me?', 'something for people who agree on nothing', 'my husband says it’s a waste of time, is he right?', 'a book in which everybody argues'])('isn’t stirred up by: %s', (text) => {
    expect(cueFor(text, club, row)).not.toContain('rules');
  });

  it('is about one of them when they ask that, who then has something to say', () => {
    for (const text of ['Vimes, what do you think of Poirot?', 'What do you think of Poirot, Vimes?', 'Vimes, do you like Poirot?', 'does vimes like poirot']) expect(cueFor(text, club, [])).toBe('vimes:knows:poirot,poirot:stung:vimes');
    expect(cueFor('what do you make of Hester?', club, [])).toMatch(/^(\w+)(,\1)?:knows:hester/); // who isn't there
  });

  it('never makes the plain one agree or disagree', () => {
    const cues = talk(people('plain,nell'), 12);
    expect(new Set(cues.flatMap(parts).filter(([who]) => who === 'plain').flatMap(([, how]) => how ?? []))).toEqual(new Set(['facts']));
  });
});

describe('one of them alone', () => {
  const alone = (who: string, text: string, past: Exchange[] = []) => cueFor(text, people(who), past);

  it('knows the others when they come up, also as "him"', () => {
    const cue = alone('vimes', 'what do you think of Poirot?');
    expect(cue).toBe('vimes:knows:poirot');
    expect(alone('vimes', 'would you arrest him?', [went('', cue)])).toBe(cue);
    expect(alone('jo', 'what do you think of the rest of the book club?').split(',')).toHaveLength(4);
    for (const text of ['what about the others in the club?', 'who do you like best here?', 'which of the librarians would you trust?']) expect(alone('jo', text).split(',')).toHaveLength(4);
  });

  it('gets nothing extra otherwise', () => {
    for (const text of ['Where is Dune?', 'something for my granny', 'Vimes, any good?', 'what else did he write?']) expect(alone('vimes', text)).toBe('');
  });
});
