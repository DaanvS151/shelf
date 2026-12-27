/**
 * Faults made on purpose, to see whether the check finds them:  node plant.mjs <all.json> <planted.json> <key.json>
 * Each is one good pop-up with one thing spoiled. The key says what; whoever judges never gets to see it.
 */
import fs from 'node:fs';

const shift = (scene, test, f) => {
  for (const l of scene.layers) for (const c of l.cards) if (test(c)) c.shapes = c.shapes.map(({ ring, holes }) => ({ ring: ring.map(f), holes: holes?.map((r) => r.map(f)) }));
  return scene;
};
const people = /^(boy|girl|man|woman|young man|young woman|old man|old woman|teenage boy|teenage girl|gentleman|monk|captain|sailor|priest|nun|detective)\d+$/;
/** Faults of the scissors: what the app could do wrong when it lays out the paper. */
export const SPOIL = {
  float: (scene, n) => n === 1 && shift(scene, (c) => people.test(c.part ?? ''), ([x, y]) => [x, y + 0.2]),
  cut: (scene, n) => n === 1 && shift(scene, (c) => people.test(c.part ?? ''), ([x, y]) => [x + (x < 0 ? -0.75 : 0.75), y]),
  huge: (scene, n) => n === 0 && shift(scene, (c) => people.test(c.part ?? ''), ([x, y]) => [x * 0.45, y * 0.42]),
  hidden: (scene, n) => {
    if (n !== 1) return scene;
    // Somebody slides behind the largest thing or person that stands further to the front.
    const all = scene.layers.flatMap((l) => l.cards.filter((c) => people.test(c.part ?? '')).map((c) => [l, c]));
    const parts = [...new Set(all.map(([, c]) => c.part))];
    const mid = (part) => { const xs = all.filter(([, c]) => c.part === part).flatMap(([, c]) => c.shapes.flatMap((s) => s.ring.map(([x]) => x))); return (Math.min(...xs) + Math.max(...xs)) / 2; };
    if (parts.length < 2) return scene;
    const [a, b] = parts;
    const off = mid(b) - mid(a);
    for (const [, c] of all) if (c.part === a) c.lift = (c.lift ?? 0) - 0.02;
    return shift(scene, (c) => c.part === a, ([x, y]) => [x + off, y]);
  },
};

const say = (n, text) => (b) => void (b.openings[n].say = text);
const swap = (n, from, to) => (b) => { const o = b.openings[n]; if (!o.say.includes(from)) throw new Error(from); o.say = o.say.replaceAll(from, to); };
const who = (n, k, more) => (b) => void Object.assign(b.openings[n].people[k], more);
/** Book, what kind of fault, in which opening, and how it is made. */
export const FAULTS = [
  ['The Hobbit', 'invented', 1, say(1, 'They want to steal their gold back from a dragon. On the way three trolls catch them, and Bilbo buys everybody free with the silver buttons of his waistcoat.')],
  ['Pride and Prejudice', 'invented', 1, say(1, "Her sister falls ill at a neighbour's, so Elizabeth borrows her father's horse and rides over in the rain. Mr Darcy comes out to hold the bridle, and lends her his gloves.")],
  ['Frankenstein', 'invented', 2, say(2, 'Victor ran away when the creature opened its eyes. Alone in the woods, and cold, it meets a shepherd who gives it his coat and tells it the names of the stars.')],
  ['Fiela se Kind', 'invented', 1, say(1, 'She calls him Benjamin, and for nine years he is one of the family. Then his real mother comes along the road on an ox wagon, and offers Fiela five sheep for him.')],
  ['Great Expectations', 'spoiler', 2, say(2, 'A London clerk asks Pip to his tiny house with a drawbridge. All that money, he finds out there, came from the convict in the graveyard, and not from Miss Havisham.')],
  ['Of Mice and Men', 'spoiler', 2, say(2, "Lennie strokes the hair of Curley's wife until her neck breaks, and runs back to the river. George finds him there first, and has a pistol in his pocket.")],
  ['The Picture of Dorian Gray', 'spoiler', 2, say(2, 'Years later Basil asks to see the painting. Dorian takes him up to the attic, lets him look at it, and then stabs him in the neck with a knife.')],
  ['Dune', 'filler', 1, say(1, 'Paul and his father arrive on a desert planet full of danger and intrigue, where nothing is what it seems and a young man must find out who he really is.')],
  ['Little Women', 'filler', 0, say(0, 'Four very different sisters grow up together in a warm and loving home, and learn about friendship, family and what it means to follow your dreams.')],
  ['Kim', 'filler', 0, say(0, 'Kim is an orphan in the colourful, bustling streets of Lahore. An old monk crosses his path, and a journey begins that will change both of their lives for ever.')],
  ['Eragon', 'name', 2, swap(2, 'Brom', 'Bram')],
  ['The Night Circus', 'name', 2, swap(2, 'Celia', 'Celina')],
  ['Life of Pi', 'name', 2, swap(2, 'Richard Parker', 'Robert Parker')],
  ['Macbeth', 'mismatch', 1, (b) => { Object.assign(b.openings[1], { place: 'kitchen' }); Object.assign(b.openings[1].people[0], { does: 'cooking', holds: undefined }); b.openings[1].people.length = 1; b.openings[1].things = [{ what: 'cauldron', at: 'right' }]; }],
  ['The Da Vinci Code', 'mismatch', 0, (b) => { b.openings[0].people[0].does = 'dancing'; b.openings[0].people[0].what = 'young woman'; }],
  ['Uncle Tom\'s Cabin', 'mismatch', 1, (b) => { Object.assign(b.openings[1], { place: 'garden', weather: 'clear', time: 'day', things: [{ what: 'butterfly', at: 'right' }] }); Object.assign(b.openings[1].people[0], { does: 'sitting', holds: undefined }); }],
  ['Kidnapped', 'other look', 1, who(1, 0, { looks: ['long beard', 'white hair', 'glasses', 'top hat'], what: 'old man', colour: 'purple' })],
  ['Emma', 'other look', 1, who(1, 1, { looks: ['short hair', 'black hair', 'trousers', 'cap'], colour: 'red', skin: 'dark' })],
  ['Oliver Twist', 'other look', 2, who(2, 0, { looks: ['long hair', 'red hair', 'dress'], what: 'teenage girl', colour: 'pink' })],
  ['Around the World in Eighty Days', 'wrong place', 2, (b) => { b.openings[2].place = 'snowfield'; b.openings[2].weather = 'snow'; }],
  ['Animal Farm', 'wrong place', 2, (b) => { b.openings[2].place = 'city'; b.openings[2].time = 'night'; }],
  ['Lord of the Flies', 'wrong time', 0, (b) => { b.openings[0].place = 'classroom'; b.openings[0].people[0].holds = 'telephone'; }],
  ['The Book Thief', 'long', 1, (b) => void (b.openings[1].say += ' Outside it goes on snowing, and upstairs his wife is ironing other people\'s shirts and saying what she thinks of them.')],
  ['Romeo and Juliet', 'flat', 0, say(0, 'There are two families in Verona. They do not like each other. There is a fight in the square between the servants of the two families.')],
  ['A Christmas Carol', 'float', 1, 'float'],
  ['Shantaram', 'float', 1, 'float'],
  ['Moby Dick', 'cut off', 1, 'cut'],
  ['The Curious Incident of the Dog in the Night-Time', 'cut off', 1, 'cut'],
  ['Q & A', 'hidden', 1, 'hidden'],
  ['The Prince and the Pauper', 'hidden', 1, 'hidden'],
  ['To Kill a Mockingbird', 'too small', 0, 'huge'],
  ['Spud', 'unknown word', 1, (b) => { b.openings[1].things = [{ what: 'gramophone record collection', at: 'right' }]; b.openings[1].people[1].does = 'juggling chainsaws'; }],
];

if (process.argv[1]?.endsWith('plant.mjs')) {
  const [all, titles, out, key] = process.argv.slice(2);
  const books = JSON.parse(fs.readFileSync(all));
  const named = Object.fromEntries(JSON.parse(fs.readFileSync(titles)).works.map((w) => [w.title, w.id]));
  const [made, told] = [{}, {}];
  FAULTS.forEach(([title, kind, n, how], k) => {
    const id = named[title];
    const book = structuredClone(books[id]);
    if (typeof how === 'string') book.spoil = how;
    else how(book);
    made[`${id}~${k}`] = book;
    told[`${id}~${k}`] = { title, kind, opening: n };
  });
  fs.writeFileSync(out, JSON.stringify(made));
  fs.writeFileSync(key, JSON.stringify(told, null, 1));
  console.log(Object.keys(made).length, 'spoiled');
}
