/** Who there is: how old, and what they wear and do when nobody says anything about it. */
import type { Colour, Someone } from '../recipe';
import type { Age, Build } from './body';
import type { Ears, Profile } from './faces';
import { HATS } from './heads';
import { LEGENDS } from './legends';
import type { Feels } from './pose';
import type { Pen } from './shape';
import type { Worn } from './wardrobe';

export interface Kind {
  age: Age;
  her?: boolean;
  /** Next to others of that age. */
  high?: number;
  /** So many times as big as with others of that age: a dwarf has a large head. */
  build?: Partial<Build>;
  /** What they mean by armour. */
  armour?: Worn;
  /** On the head, whatever they wear: the ears of an elf, the ring of light of an angel. */
  mark?: (p: Pen) => void;
  /** A ghost: all of it nearly white, and no feet. */
  pale?: boolean;
  /** All of it cut from one stone, on a pedestal; with a colour it is of bronze or gilded. */
  stone?: boolean;
  /** Another face than people have. */
  face?: Profile;
  ears?: Ears;
  /** How they look when what they do says nothing about it. */
  feels?: Feels;
  /** One of these, always the same for the same person. */
  wears: Worn[];
  /** From every row one of the looks; '' is none. */
  looks?: string[][];
  does?: string[];
  holds?: string[];
  colour?: Colour;
  skin?: Someone['skin'];
  also?: string[];
  /** A trade that both have: what is different when the looks say it is the other one (a teacher with a moustache). */
  other?: Partial<Kind>;
}

const HIS_HAIR = ['short hair', 'parted hair', 'curls', 'tousled hair', 'short hair'];
const HER_HAIR = ['bob', 'long hair', 'bun', 'loose hair', 'pinned up hair', 'ponytail'];
/** At work it is out of the way. */
const WORK_HAIR = ['bob', 'bun', 'low bun', 'ponytail', 'pinned up hair'];
const BEARDS = ['', '', '', 'moustache', 'beard', 'sideburns'];

export const KINDS: Record<string, Kind> = {
  ...LEGENDS,
  man: { age: 'grown', wears: ['suit', 'jersey', 'shirt', 'waistcoat', 'coat'], looks: [HIS_HAIR, BEARDS, ['', '', '', 'glasses', 'stout', 'thin']], also: ['guy', 'father', 'dad', 'husband', 'neighbour', 'uncle', 'brother', 'stranger', 'writer', 'gentle man', 'poet', 'traveller', 'wanderer', 'adventurer', 'vagabond', 'tramp'] },
  'young man': { age: 'grown', high: 0.98, wears: ['jersey', 'waistcoat', 'shirt', 'braces'], looks: [HIS_HAIR, ['', '', 'thin']], also: ['lad', 'youth', 'student', 'boyfriend', 'suitor', 'apprentice', 'brother'] },
  'teenage boy': { age: 'teen', wears: ['jersey', 'braces', 'shirt', 'waistcoat'], looks: [['short hair', 'tousled hair', 'curls', 'parted hair']], also: ['teenager', 'schoolboy', 'cabin boy', 'student', 'stowaway'] },
  boy: { age: 'child', wears: ['jersey', 'braces', 'shirt', 'waistcoat'], looks: [['short hair', 'tousled hair', 'curls', 'parted hair'], ['', '', 'cap', 'glasses']], also: ['son', 'child', 'kid', 'young boy', 'pupil', 'runaway child', 'runaway', 'orphan', 'lost child', 'little boy', 'brother'] },
  /** Can only just walk: small, and most of it head. */
  toddler: { age: 'child', high: 0.7, build: { head: 1.22 }, wears: ['shirt', 'jersey'], looks: [['short hair', 'tousled hair', 'curls']], also: ['small child', 'little child', 'infant', 'baby boy'] },
  woman: { age: 'grown', her: true, wears: ['dress', 'blouse', 'coat', 'long dress'], looks: [HER_HAIR, ['', '', '', 'glasses', 'stout', 'scarf']], also: ['mother', 'mom', 'mum', 'wife', 'lady friend', 'aunt', 'girlfriend', 'widow', 'heroine', 'parent', 'lady’s companion'] },
  'young woman': { age: 'grown', her: true, high: 0.98, wears: ['dress', 'blouse', 'long dress'], looks: [HER_HAIR], also: ['sister', 'fiancée'] },
  bride: { age: 'grown', her: true, high: 0.98, wears: ['wedding dress'], looks: [HER_HAIR], holds: ['flowers'], colour: 'white', also: ['young bride', 'woman in a wedding dress'] },
  diver: { age: 'grown', high: 1.02, wears: ['diving suit'], looks: [['diving helmet']], does: ['standing', 'walking'], colour: 'brown', also: ['deep-sea diver', 'deep sea diver'] },
  boxer: { age: 'grown', wears: ['bare'], looks: [['short hair'], ['boxing gloves']], does: ['fighting', 'fighting', 'standing'], colour: 'red', other: { wears: ['running kit'], looks: [['bob', 'bun'], ['boxing gloves']] }, also: ['prizefighter', 'prize fighter', 'pugilist'] },
  'teenage girl': { age: 'teen', her: true, wears: ['dress', 'blouse', 'jersey'], looks: [['long hair', 'ponytail', 'plaits', 'bob', 'loose hair']], also: ['schoolgirl'] },
  girl: { age: 'child', her: true, wears: ['dress', 'dress', 'blouse', 'jersey'], looks: [['plaits', 'ponytail', 'bob', 'long hair', 'curls']], also: ['daughter', 'young girl', 'little sister'] },
  'old man': { age: 'old', wears: ['suit', 'waistcoat', 'coat', 'jersey'], looks: [['balding', 'balding', 'short hair', 'bald'], ['white hair', 'grey hair'], ['', 'long beard', 'beard', 'moustache', 'glasses']], holds: ['', 'walking stick', 'walking stick'], also: ['grandfather', 'grandpa', 'oupa', 'elder', 'sage', 'beggar', 'old gentleman'] },
  'old woman': { age: 'old', her: true, wears: ['long dress', 'blouse', 'apron'], looks: [['low bun', 'bun', 'pinned up hair'], ['white hair', 'grey hair'], ['', 'shawl', 'glasses', 'shawl']], holds: ['', '', 'basket', 'walking stick'], also: ['grandmother', 'grandma', 'granny', 'ouma', 'crone', 'old lady'] },
  gentleman: { age: 'grown', wears: ['frock coat'], looks: [['parted hair', 'curls', 'short hair'], ['sideburns', 'moustache', '', 'pointed beard'], ['top hat', '', '', 'bowler hat']], holds: ['', '', 'walking stick'], colour: 'black', also: ['sir', 'lord', 'count', 'duke', 'baron', 'rich man', 'banker', 'nobleman', 'victorian man', 'dandy'] },
  lady: { age: 'grown', her: true, wears: ['long dress', 'gown'], looks: [['pinned up hair', 'bun', 'low bun', 'curls'], ['', 'flowered hat', '']], holds: ['', '', '', 'umbrella'], colour: 'purple', also: ['countess', 'duchess', 'baroness', 'noblewoman', 'victorian woman', 'gentlewoman', 'miss'] },
  soldier: { age: 'grown', wears: ['uniform'], looks: [['short hair'], ['helmet', 'peaked cap', 'helmet']], holds: [''], colour: 'green', also: ['private', 'trooper', 'infantryman', 'fighter', 'recruit', 'corporal', 'rebel', 'guard', 'cavalry', 'cavalryman', 'hussar', 'dragoon'] },
  doctor: { age: 'grown', wears: ['white coat'], looks: [HIS_HAIR, ['', 'glasses', 'moustache']], holds: ['', 'bag'], colour: 'blue', other: { looks: [WORK_HAIR, ['', 'glasses']] }, also: ['physician', 'surgeon', 'medic', 'dentist', 'psychiatrist', 'vet', 'healer', 'dr watson'] },
  nurse: { age: 'grown', her: true, wears: ['apron'], looks: [WORK_HAIR, ['nurse’s cap']], holds: ['', 'tray', ''], colour: 'blue', other: { wears: ['white coat'], looks: [HIS_HAIR] }, also: ['sister of mercy', 'midwife', 'matron', 'ward sister', 'carer'] },
  teacher: { age: 'grown', her: true, wears: ['skirt suit', 'blouse', 'long dress'], looks: [['bun', 'pinned up hair', 'low bun', 'bob'], ['', 'glasses']], holds: ['book', 'book', 'open book', ''], colour: 'red', other: { wears: ['suit', 'waistcoat'], looks: [['parted hair', 'balding', 'short hair'], ['glasses', '', 'moustache']] }, also: ['governess', 'schoolmistress', 'schoolmaster', 'librarian', 'lecturer', 'schoolteacher', 'tutor', 'headmaster', 'headmistress', 'reader', 'bookworm', 'person reading', 'young woman reading', 'bibliophile', 'scholar with a book'] },
  scientist: { age: 'grown', wears: ['white coat'], looks: [['tousled hair', 'tousled hair', 'balding', 'curls'], ['glasses', 'moustache', 'glasses'], ['grey hair', 'white hair', '', '']], holds: ['', 'magnifying glass', 'open book', ''], colour: 'teal', other: { looks: [WORK_HAIR, ['glasses', '']] }, also: ['professor', 'inventor', 'chemist', 'researcher', 'physicist', 'biologist', 'engineer', 'genius', 'mad scientist', 'scholar', 'astronomer', 'archaeologist'] },
  worker: { age: 'grown', wears: ['dungarees'], looks: [HIS_HAIR, ['cap'], ['', 'moustache', 'beard', '']], holds: ['hammer', 'hammer', '', 'spade'], colour: 'blue', other: { looks: [WORK_HAIR, ['headscarf']] }, also: ['labourer', 'workman', 'mechanic', 'builder', 'carpenter', 'factory worker', 'smith', 'blacksmith', 'craftsman', 'plumber', 'docker', 'bricklayer'] },
  miner: { age: 'grown', wears: ['dungarees'], looks: [['short hair'], ['miner’s helmet'], ['beard', 'moustache', 'beard', '']], holds: ['pickaxe', 'pickaxe', 'lantern'], colour: 'yellow', also: ['coal miner', 'pitman', 'digger', 'gold digger', 'prospector', 'collier', 'quarryman'] },
  farmer: { age: 'grown', wears: ['dungarees', 'braces', 'waistcoat'], looks: [HIS_HAIR, ['straw hat', 'straw hat', 'felt hat'], ['', 'beard', '', 'moustache']], holds: ['pitchfork', 'spade', 'rake', ''], colour: 'brown', other: { wears: ['dungarees', 'apron'], looks: [WORK_HAIR, ['straw hat', 'headscarf']] }, also: ['farm hand', 'gardener', 'boer', 'peasant', 'shepherd', 'villager', 'settler', 'countryman', 'woodcutter'] },
  'farm wife': { age: 'grown', her: true, wears: ['apron'], looks: [['bun', 'low bun', 'plaits'], ['bonnet', 'headscarf', 'bonnet']], holds: ['basket', 'bucket', 'basket', ''], colour: 'blue', also: ['farmer’s wife', "farmer's wife", 'peasant woman', 'milkmaid', 'boer woman', 'pioneer woman', 'countrywoman', 'tannie', 'shepherdess'] },
  cook: { age: 'grown', wears: ['apron'], looks: [HIS_HAIR, ['chef’s hat'], ['moustache', 'moustache', ''], ['stout', '', 'stout']], holds: ['tray', '', 'knife'], colour: 'red', other: { looks: [WORK_HAIR, ['headscarf', 'maid’s cap', ''], ['stout', '']] }, also: ['chef', 'baker', 'innkeeper', 'confectioner', 'waiter', 'butcher', 'pastry chef', 'barkeeper', 'publican'] },
  maid: { age: 'grown', her: true, high: 0.98, wears: ['apron'], looks: [['bun', 'low bun', 'pinned up hair'], ['maid’s cap']], holds: ['tray', 'broom', '', 'basket'], colour: 'black', also: ['servant', 'housekeeper', 'kitchen maid', 'waitress', 'nanny', 'housemaid', 'chambermaid', 'servant girl'] },
  butler: { feels: 'stern', age: 'grown', wears: ['frock coat'], looks: [['parted hair', 'balding'], ['', 'sideburns'], ['thin', '']], holds: ['tray', 'tray', ''], colour: 'black', also: ['valet', 'footman', 'manservant', 'head waiter'] },
  policeman: { feels: 'stern', age: 'grown', high: 1.03, wears: ['uniform'], looks: [['short hair'], ['police helmet', 'police helmet', 'peaked cap'], ['moustache', '', 'moustache']], holds: ['', '', 'lantern'], colour: 'blue', other: { looks: [WORK_HAIR, ['peaked cap']] }, also: ['police officer', 'constable', 'cop', 'sergeant', 'watchman', 'policemen', 'policewoman', 'gendarme'] },
  detective: { age: 'grown', wears: ['raincoat'], looks: [['short hair', 'parted hair'], ['felt hat', 'felt hat', 'cap'], ['', 'moustache', '']], holds: ['magnifying glass', 'magnifying glass', 'pipe', ''], colour: 'brown', other: { looks: [WORK_HAIR, ['felt hat', '']] }, also: ['inspector', 'sleuth', 'investigator', 'private eye', 'sherlock holmes', 'stranger in a coat'] },
  spy: { feels: 'stern', age: 'grown', wears: ['raincoat'], looks: [['short hair'], ['felt hat'], ['scarf', '', 'scarf']], holds: ['briefcase', 'letter', ''], does: ['walking', 'waiting', 'standing', 'sneaking'], colour: 'grey', other: { looks: [WORK_HAIR, ['felt hat', 'headscarf']] }, also: ['secret agent', 'undercover agent', 'agent'] },
  thief: { feels: 'stern', age: 'grown', high: 0.96, wears: ['jersey'], looks: [['short hair', 'tousled hair'], ['mask'], ['woolly hat', 'cap'], ['thin', '']], holds: ['sack', 'sack', 'lantern'], does: ['sneaking', 'sneaking', 'walking', 'standing'], colour: 'grey', other: { looks: [WORK_HAIR, ['mask'], ['woolly hat', 'hood']] }, also: ['burglar', 'robber', 'bandit', 'assassin', 'rogue', 'highwayman', 'criminal', 'murderer', 'pickpocket', 'outlaw', 'villain'] },
  prisoner: { feels: 'sad', age: 'grown', wears: ['prison clothes'], looks: [['short hair', 'bald', 'tousled hair'], ['', '', 'beard'], ['', 'thin']], does: ['standing', 'waiting', 'walking', 'hands behind the back'], other: { looks: [WORK_HAIR] }, also: ['convict', 'inmate', 'captive', 'jailbird', 'prisoner of war', 'galley slave', 'convicted man'] },
  judge: { feels: 'stern', age: 'grown', wears: ['judge’s robe'], looks: [['short hair'], ['wig'], ['', 'glasses', 'stout']], holds: ['book', 'hammer', ''], colour: 'red', other: { looks: [WORK_HAIR, ['wig']] }, also: ['magistrate', 'lawyer', 'barrister', 'justice', 'advocate', 'attorney', 'chancellor', 'notary'] },
  priest: { age: 'grown', wears: ['cassock'], looks: [['parted hair', 'short hair', 'balding'], ['', 'glasses', '', 'grey hair']], holds: ['book', 'cross', 'book', ''], colour: 'black', other: { looks: [WORK_HAIR] }, also: ['vicar', 'pastor', 'reverend', 'clergyman', 'minister', 'parson', 'preacher', 'curate', 'bishop', 'missionary'] },
  monk: { age: 'grown', high: 0.98, wears: ['habit'], looks: [['tonsure'], ['', '', 'beard', 'stout']], holds: ['', 'book', 'candle'], does: ['standing', 'walking', 'hands behind the back', 'waiting'], colour: 'brown', also: ['friar', 'abbot', 'hermit', 'pilgrim', 'buddhist', 'prior', 'brother in a cowl'] },
  nun: { age: 'grown', her: true, wears: ['habit'], looks: [['veil']], holds: ['', 'book', 'cross', 'candle'], does: ['standing', 'walking', 'waiting', 'talking'], colour: 'black', also: ['abbess', 'mother superior', 'novice', 'prioress', 'convent girl'] },
  rabbi: { age: 'grown', wears: ['frock coat', 'coat'], looks: [['short hair', 'curls'], ['long beard', 'beard', 'long beard'], ['side curls', '', 'side curls'], ['skullcap', 'felt hat'], ['', 'grey hair', 'white hair']], holds: ['open book', 'book', 'scroll', ''], colour: 'black', also: ['rebbe', 'talmudist', 'jewish scholar', 'cantor'] },
  sailor: { age: 'grown', wears: ['sailor suit', 'sailor suit', 'jersey'], looks: [HIS_HAIR, ['sailor’s cap'], ['', '', 'beard', '']], holds: ['', 'rope', '', 'sack'], colour: 'blue', other: { looks: [WORK_HAIR, ['sailor’s cap']] }, also: ['seaman', 'mariner', 'deckhand', 'crew', 'fisherman', 'navy man', 'sailors', 'whaler', 'boatman', 'ferryman'] },
  captain: { age: 'grown', wears: ['captain’s coat'], looks: [['short hair', 'balding'], ['beard', 'beard', 'sideburns'], ['peaked cap'], ['', 'white hair', 'grey hair']], holds: ['telescope', '', 'pipe'], colour: 'blue', other: { looks: [WORK_HAIR, ['peaked cap']] }, also: ['sea captain', 'skipper', 'admiral', 'first mate', 'navigator', 'old sailor', 'explorer'] },
  pilot: { age: 'grown', wears: ['flying jacket'], looks: [['short hair', 'parted hair'], ['flying helmet', 'flying helmet', 'peaked cap'], ['', 'scarf', 'moustache']], holds: ['', '', 'map'], colour: 'brown', other: { looks: [WORK_HAIR, ['flying helmet'], ['', 'scarf']] }, also: ['airman', 'aviator', 'flyer', 'flight captain', 'fighter pilot'] },
  officer: { feels: 'stern', age: 'grown', high: 1.02, wears: ['officer'], looks: [['short hair', 'parted hair'], ['peaked cap'], ['moustache', '', 'moustache']], holds: [''], colour: 'brown', other: { looks: [WORK_HAIR, ['peaked cap']] }, also: ['general', 'colonel', 'major', 'lieutenant', 'commander', 'commandant', 'military man'] },
  hunter: { age: 'grown', wears: ['tunic'], looks: [HIS_HAIR, ['feathered cap', 'felt hat', 'fur hat'].filter((h) => h in HATS), ['beard', 'moustache', '']], holds: ['gun', 'gun', 'bow'], colour: 'green', other: { looks: [['ponytail', 'plaits'], ['felt hat', '']] }, also: ['woodsman', 'huntsman', 'gamekeeper', 'forester', 'trapper', 'poacher', 'marksman', 'ranger of the woods', 'ranger'] },
  cowboy: { age: 'grown', wears: ['chaps'], looks: [['short hair', 'tousled hair'], ['cowboy hat'], ['moustache', '', 'sideburns']], holds: ['', 'rope', 'gun', ''], does: ['hands on hips', 'standing', 'walking', 'waiting'], colour: 'blue', other: { looks: [['plaits', 'ponytail', 'long hair'], ['cowboy hat']] }, also: ['rancher', 'sheriff', 'gunslinger', 'outlaw of the west', 'cattleman', 'gaucho', 'ranger of the plains', 'wild west'] },
  athlete: { age: 'grown', wears: ['running kit'], looks: [['short hair', 'curls', 'afro'], ['thin', '']], does: ['running', 'running', 'standing', 'hands on hips'], colour: 'red', other: { looks: [['ponytail', 'bob', 'bun'], ['thin', '']] }, also: ['runner', 'sportsman', 'sportswoman', 'footballer', 'sprinter', 'jogger', 'marathon runner', 'champion', 'player of games'] },
  dancer: { age: 'grown', her: true, wears: ['tutu'], looks: [['bun', 'bun', 'low bun'], ['thin']], does: ['dancing', 'dancing', 'arms up'], colour: 'pink', other: { wears: ['blouse'], looks: [['short hair', 'curls'], ['thin']] }, also: ['ballerina', 'ballet dancer', 'dancing girl', 'ballet'] },
  musician: { age: 'grown', wears: ['frock coat'], looks: [['tousled hair', 'curls', 'parted hair'], ['', 'moustache', '']], holds: ['violin', 'violin', 'guitar', 'trumpet'], colour: 'black', other: { wears: ['long dress', 'gown'], looks: [WORK_HAIR] }, also: ['violinist', 'fiddler', 'minstrel', 'bard', 'composer', 'player', 'conductor', 'busker', 'troubadour', 'singer'] },
  businesswoman: { age: 'grown', her: true, wears: ['skirt suit'], looks: [['bob', 'bob', 'low bun', 'short hair'], ['', '', 'glasses']], holds: ['briefcase', 'phone', 'briefcase', ''], colour: 'teal', other: { wears: ['suit'], looks: [HIS_HAIR] }, also: ['manager', 'secretary', 'office worker', 'journalist', 'politician', 'boss', 'modern woman', 'assistant'] },
  astronaut: { age: 'grown', high: 1.02, wears: ['spacesuit'], looks: [['short hair'], ['space helmet']], does: ['standing', 'waving', 'walking'], colour: 'orange', other: { looks: [['bob'], ['space helmet']] }, also: ['cosmonaut', 'spaceman', 'space explorer', 'starship captain', 'martian', 'alien'] },
};

/** Other words for the several people on one card. */
export const TOGETHER_ALSO: Record<string, string[]> = {
  crowd: ['people', 'group', 'mob', 'villagers', 'townspeople', 'audience', 'crowd of people', 'workers', 'bystanders', 'citizens', 'guests', 'refugees', 'passengers'],
  'crowd with three fingers up': ['crowd that salutes', 'people with three fingers up', 'silent salute', 'district eleven'],
  'crowd of men': ['men', 'miners', 'workmen', 'gang'],
  'crowd of long ago': ['peasants', 'pilgrims', 'medieval crowd', 'villagers of long ago'],
  courtiers: ['nobles', 'crowd in wigs', 'court'],
  'victorian crowd': ['ladies and gentlemen', 'crowd in victorian clothes', 'theatre audience', 'party guests'],
  romans: ['greeks', 'senators', 'athenians'],
  soldiers: ['army', 'troops', 'platoon', 'regiment', 'soldiers marching'],
  'indian crowd': ['crowd in india', 'people of india', 'indians', 'indian villagers'],
  'african crowd': ['crowd in africa', 'people of africa', 'african villagers', 'africans'],
  'men at arms': ['men-at-arms', 'guards with spears', 'soldiers of the king', 'spearmen', 'castle guards'],
  redcoats: ['british soldiers of long ago', 'soldiers of long ago', 'redcoat soldiers', 'napoleonic soldiers'],
  monks: ['group of monks', 'friars', 'procession of monks'],
  dancers: ['ballet', 'ballerinas', 'corps de ballet', 'ballet dancers'],
  'football team': ['footballers', 'football players', 'soccer team', 'soccer players', 'team of footballers'],
  'two walking arm in arm': ['couple arm in arm', 'couple walking arm in arm', 'couple out walking'],
  'two in a carriage': ['couple in a carriage', 'people in a carriage', 'two people in a carriage'],
  'two on horseback': ['couple on horseback', 'two on one horse', 'two people on horseback', 'two riders'],
  'adult and child': ['man and boy', 'father and son', 'man with a boy', 'grown-up and child', 'father with child', 'adult with child'],
  'man and girl': ['father and daughter', 'man with a girl'],
  'woman and boy': ['mother and son', 'woman with a boy'],
  'woman and girl': ['woman with a girl'],
  couple: ['lovers', 'man and woman', 'married couple', 'two people', 'bride and groom', 'husband and wife', 'newlyweds', 'family', 'friends', 'parents'],
  'embracing couple': ['couple embracing', 'lovers embracing', 'embrace', 'hug', 'two people embracing', 'kissing couple', 'reunion'],
  'one holding up another': ['wounded man with a helper', 'wounded soldier with a comrade', 'helping the wounded', 'two comrades', 'comrades'],
  'two in a boat': ['couple in a boat', 'people in a boat', 'people in a rowing boat', 'two people in a boat'],
  'two on a bench': ['couple on a bench', 'people on a bench', 'two people on a bench'],
  'three dwarves': ['dwarves', 'dwarfs', 'gnomes', 'company of dwarves', 'group of dwarves', 'goblins'],
  'three trolls': ['trolls', 'giants', 'ogres'],
  children: ['kids', 'schoolchildren', 'group of children', 'siblings', 'brothers and sisters', 'orphans', 'pupils', 'boys and girls', 'boys', 'girls'],
  'three witches': ['witches', 'weird sisters', 'the weird sisters', 'coven', 'witches round a cauldron'],
  'men in a balloon': ['people in a balloon', 'balloonists', 'aeronauts'],
  'boys with a pig on a pole': ['hunters with a pig', 'boys with a dead pig', 'pig on a pole'],
  'tossed in a blanket': ['boys tossing a boy in a blanket', 'blanket toss', 'boy tossed in a blanket'],
  'two in a lift': ['couple in a lift', 'people in a lift', 'two people in a lift'],
  'ladies of long ago': ['ladies', 'four ladies', 'four women', 'group of women', 'gossiping women', 'sisters of long ago'],
  'men carrying a bridge': ['bridge crew', 'bridgemen', 'slaves with a bridge', 'men with a bridge'],
  'men with axes': ['woodcutters', 'lumberjacks', 'axemen', 'group of woodcutters'],
  schoolboys: ['group of schoolboys', 'boys in uniform', 'schoolfellows'],
  'praying people': ['people praying', 'worshippers', 'congregation', 'kneeling people', 'group of praying people'],
  'mother with child': ['mother and child', 'widow with a child', 'mum and child', 'mother and daughter'],
};

/** What only she has, and what only he has. */
const HERS = /^(dress|long dress|gown|blouse|sari|skirt suit|tutu|bob|bun|low bun|plaits|pinned up hair|loose hair|bonnet|headscarf|flowered hat|hair ribbon|tiara|nurse’s cap|maid’s cap|wedding dress|bridal veil|pregnant|wrap dress|headwrap)$/;
const HIS = /^(moustache|beard|long beard|pointed beard|sideburns|balding|bald|side curls|braces|frock coat)$/;
/** Who that is, looking like this: a teacher with a moustache is a man. */
export function kindOf(name: string, looks: string[]): Kind {
  const k = KINDS[name];
  if (!k.other || !looks.some((l) => (k.her ? HIS : HERS).test(l)) || looks.some((l) => (k.her ? HERS : HIS).test(l))) return k;
  return { ...k, her: !k.her, ...k.other };
}
