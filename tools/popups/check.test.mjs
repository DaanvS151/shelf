/** The faults that a script should find by itself, in words and recipe. The picture needs the drawing library: see README. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { wordsOf } from './words.mjs';

const good = () => ({ openings: [
  { place: 'coast', time: 'dawn', weather: 'wind', people: [{ who: 'Jim', what: 'boy', colour: 'green', skin: 'light', does: 'listening', looks: ['short hair', 'blond hair', 'waistcoat'] }], things: [{ what: 'sailing boat' }], say: 'The old sailor at the inn stands on the cliffs all day with a telescope. If a man with one leg ever comes by, Jim Hawkins is to tell him at once.' },
  { place: 'harbour', time: 'day', weather: 'clear', people: [{ who: 'Long John Silver', what: 'sailor', colour: 'purple', skin: 'light', does: 'talking', holds: 'crutch', looks: ['wooden leg', 'tricorne'] }], things: [{ what: 'parrot' }], say: "He dies and leaves a treasure map. The cook on the ship that sails to look for it has one leg, but Long John Silver is so clean and friendly that it can't be him." },
  { place: 'island', time: 'dusk', weather: 'clear', people: [{ who: 'Jim', what: 'boy', colour: 'green', skin: 'light', does: 'frightened', looks: ['short hair', 'blond hair', 'waistcoat'] }], things: [{ what: 'goat' }], say: "On the island somebody in rags comes out from behind the trees. He's been alone there for three years, and asks Jim if he happens to have a piece of cheese on him." },
] });
const SOURCE = 'Treasure Island. Robert Louis Stevenson. Jim Hawkins, Long John Silver and Ben Gunn look for the treasure of Captain Flint.';
const fails = (change) => { const b = good(); change(b.openings); return wordsOf(b, SOURCE).found.filter(([bad]) => bad === 'fail').map((f) => f[2]); };

test('a good one passes', () => assert.deepEqual(fails(() => {}), []));
const FAULTS = {
  'too long': (o) => { o[0].say += ` ${o[1].say}`; },
  'too short': (o) => { o[0].say = 'Jim meets a sailor.'; },
  'an exclamation mark': (o) => { o[0].say = o[0].say.replace('at once.', 'at once!'); },
  'a slogan': (o) => { o[0].say = 'Young Jim is swept into a world of danger and greed on the high seas, where he must learn whom he can trust and whom he cannot.'; },
  'a misspelt name': (o) => { o[1].say = o[1].say.replace('Silver', 'Silvor'); },
  'another skin': (o) => { o[2].people[0].skin = 'dark'; },
  'other hair': (o) => { o[2].people[0].looks = ['long hair', 'black hair']; },
  'somebody else by that name': (o) => { o[2].people[0].what = 'old woman'; },
  'a thing that nobody can cut': (o) => { o[0].things = [{ what: 'gramophone record collection' }]; },
  'a place that is not there': (o) => { o[0].place = 'nowhere in particular'; },
  'twice the same place and hour': (o) => { Object.assign(o[2], { place: 'harbour', time: 'day' }); },
  'an empty scene': (o) => { o[0].people = []; o[0].things = []; },
};
for (const [name, change] of Object.entries(FAULTS)) test(`finds ${name}`, () => assert.ok(fails(change).length));
