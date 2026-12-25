/** What can be cut from paper, in words: whoever writes down what is in a scene chooses from this. The server has it too (backend ai/popup_words.json). */
import { EVERYBODY, THINGS } from './compose';
import { BORNE, HELD, LOOKS, POSES } from './figure/figure';
import { PLACES } from './places';

export const WORDS = {
  places: Object.fromEntries(Object.entries(PLACES).map(([name, { when }]) => [name, when])),
  things: Object.keys(THINGS),
  people: Object.keys(EVERYBODY),
  does: Object.keys(POSES),
  holds: [...Object.keys(HELD), ...BORNE],
  looks: LOOKS,
};
