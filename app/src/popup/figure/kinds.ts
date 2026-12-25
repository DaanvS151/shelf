/** Who there is: how old, and what they wear and do when nobody says anything about it. */
import type { Colour, Someone } from '../recipe';
import type { Age } from './body';
import { LEGENDS } from './legends';
import type { Worn } from './wardrobe';

export interface Kind {
  age: Age;
  her?: boolean;
  /** Next to others of that age. */
  high?: number;
  /** One of these, always the same for the same person. */
  wears: Worn[];
  /** From every row one of the looks; '' is none. */
  looks?: string[][];
  does?: string[];
  holds?: string[];
  colour?: Colour;
  skin?: Someone['skin'];
  also?: string[];
}

const HIS_HAIR = ['short hair', 'parted hair', 'curls', 'tousled hair', 'short hair'];
const HER_HAIR = ['bob', 'long hair', 'bun', 'loose hair', 'pinned up hair', 'ponytail'];
const BEARDS = ['', '', '', 'moustache', 'beard', 'sideburns'];

export const KINDS: Record<string, Kind> = {
  ...LEGENDS,
  man: { age: 'grown', wears: ['suit', 'jersey', 'shirt', 'waistcoat', 'coat'], looks: [HIS_HAIR, BEARDS, ['', '', '', 'glasses', 'stout', 'thin']], also: ['guy', 'father', 'dad', 'husband', 'neighbour', 'uncle', 'brother', 'stranger', 'writer'] },
  'young man': { age: 'grown', high: 0.98, wears: ['jersey', 'waistcoat', 'shirt', 'braces'], looks: [HIS_HAIR, ['', '', 'thin']], also: ['lad', 'youth', 'student', 'boyfriend', 'suitor', 'apprentice', 'brother'] },
  'teenage boy': { age: 'teen', wears: ['jersey', 'braces', 'shirt', 'waistcoat'], looks: [['short hair', 'tousled hair', 'curls', 'parted hair']], also: ['teenager', 'schoolboy', 'cabin boy'] },
  boy: { age: 'child', wears: ['jersey', 'braces', 'shirt', 'waistcoat'], looks: [['short hair', 'tousled hair', 'curls', 'parted hair'], ['', '', 'cap', 'glasses']], also: ['son', 'child', 'kid', 'young boy', 'pupil', 'prince'] },
  woman: { age: 'grown', her: true, wears: ['dress', 'blouse', 'coat', 'long dress'], looks: [HER_HAIR, ['', '', '', 'glasses', 'stout', 'scarf']], also: ['mother', 'mom', 'mum', 'wife', 'lady friend', 'aunt', 'girlfriend', 'widow', 'heroine'] },
  'young woman': { age: 'grown', her: true, high: 0.98, wears: ['dress', 'blouse', 'long dress'], looks: [HER_HAIR], also: ['sister', 'fiancée', 'bride', 'student nurse'] },
  'teenage girl': { age: 'teen', her: true, wears: ['dress', 'blouse', 'jersey'], looks: [['long hair', 'ponytail', 'plaits', 'bob', 'loose hair']], also: ['schoolgirl'] },
  girl: { age: 'child', her: true, wears: ['dress', 'dress', 'blouse', 'jersey'], looks: [['plaits', 'ponytail', 'bob', 'long hair', 'curls']], also: ['daughter', 'young girl', 'little sister'] },
  'old man': { age: 'old', wears: ['suit', 'waistcoat', 'coat', 'jersey'], looks: [['balding', 'balding', 'short hair', 'bald'], ['white hair', 'grey hair'], ['', 'long beard', 'beard', 'moustache', 'glasses']], holds: ['', 'walking stick', 'walking stick'], also: ['grandfather', 'grandpa', 'oupa', 'elder', 'sage', 'old gentleman'] },
  'old woman': { age: 'old', her: true, wears: ['long dress', 'blouse', 'apron'], looks: [['low bun', 'bun', 'pinned up hair'], ['white hair', 'grey hair'], ['', 'shawl', 'glasses', 'shawl']], holds: ['', '', 'basket', 'walking stick'], also: ['grandmother', 'grandma', 'granny', 'ouma', 'crone', 'old lady'] },
  gentleman: { age: 'grown', wears: ['frock coat'], looks: [['parted hair', 'curls', 'short hair'], ['sideburns', 'moustache', '', 'pointed beard'], ['top hat', '', '', 'bowler hat']], holds: ['', '', 'walking stick'], colour: 'black', also: ['sir', 'lord', 'count', 'duke', 'baron', 'butler', 'rich man', 'banker', 'nobleman', 'victorian man', 'dandy'] },
  lady: { age: 'grown', her: true, wears: ['long dress', 'gown'], looks: [['pinned up hair', 'bun', 'low bun', 'curls'], ['', 'flowered hat', '']], holds: ['', '', '', 'umbrella'], colour: 'purple', also: ['countess', 'duchess', 'baroness', 'noblewoman', 'victorian woman', 'gentlewoman', 'miss'] },
  soldier: { age: 'grown', wears: ['uniform'], looks: [['short hair'], ['helmet', 'peaked cap', 'helmet']], holds: ['gun', 'gun', ''], colour: 'green', also: ['private', 'trooper', 'infantryman', 'fighter', 'recruit', 'corporal', 'rebel', 'guard'] },
  doctor: { age: 'grown', wears: ['white coat'], looks: [HIS_HAIR, ['', 'glasses', 'moustache']], holds: ['', 'bag'], colour: 'blue', also: ['physician', 'surgeon', 'medic', 'dentist', 'psychiatrist', 'vet', 'healer'] },
};
