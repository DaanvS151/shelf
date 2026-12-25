/** Who looks after the books on this phone (their characters live on the server, ai/personas.py). */
import { useSyncExternalStore } from 'react';
import { keep } from './keep';

export interface Persona {
  key: string;
  name: string;
  /** Whom "is he right?" can be about. */
  is?: 'he' | 'she' | 'they';
  /** What the others call them. In a room their turns start with it. */
  called: string;
  /** The book they come out of; the app's own librarians have none. */
  from?: string;
  /** Anything that is about that book. */
  own?: RegExp;
  /** What they know from their own life (backend ai/lives.py), for "who of you has ever…". */
  knows?: RegExp;
  /** A question in a language that is more theirs than the others'. */
  tongue?: RegExp;
  line: string;
  /** What they sound like, to try before choosing. */
  sample: string;
  /** The second colour of their portrait. */
  cloth: string;
  voice: { like: RegExp; rate: number; pitch: number; tongues?: string[] };
}

// Phones name their voices in many ways; the short codes are Android's.
const WOMAN = /female|hazel|libby|sonia|susan|fiona|kate|serena|martha|gb-x-(fis|gba|gbc|gbg)|us-x-(sfg|tpc|tpf|iob|iog)/i;
const MAN = /\bmale|ryan|george|daniel|arthur|luke|oliver|thomas|gb-x-(gbb|gbd|rjs)|us-x-(iol|iom|tpd)/i;
const AMERICAN = ['en-US', 'en-CA', 'en-GB', 'en'];
const BRITISH = ['en-GB', 'en-IE', 'en-AU', 'en'];

export const PERSONAS: Persona[] = [
  {
    key: 'nell',
    name: 'Nell',
    is: 'she',
    called: 'Nell',
    knows: /\b(?:bookshop)\b/i,
    line: 'Ran a second-hand bookshop for years. Quick and honest.',
    sample: "If you want something short, take The Old Man and the Sea. It's about a hundred pages, and nobody has ever told me they gave up on it.",
    cloth: '#8d2620',
    voice: { like: WOMAN, rate: 1.05, pitch: 1 },
  },
  {
    key: 'hester',
    name: 'Hester',
    is: 'she',
    called: 'Hester',
    tongue: /\b(nie|hierdie|daardie|watter|hoekom|boeke?|vir|lees|het|ons|dink|jy|julle)\b/i,
    knows: /\b(?:library|librarian|karoo)\b/i,
    line: 'A small-town librarian from the Karoo. Patient, and speaks Afrikaans too.',
    sample: "If you can't sleep, don't start a thriller. Read The Hobbit again. You know how it ends, so you can stop on any page.",
    cloth: '#6f6d33',
    voice: { like: /female|leah|tessa|imani/i, rate: 0.96, pitch: 0.94 },
  },
  {
    key: 'sam',
    name: 'Sam',
    is: 'they',
    called: 'Sam',
    knows: /\b(?:tasmania|australia|dentist)\b/i,
    line: 'Reads all the time, mostly fantasy. Relaxed, and always honest.',
    sample: "Start with The Eye of the World. It's a bit too long, but the story is so good that you won't mind.",
    cloth: '#bf4f35',
    voice: { like: /natasha|lily|daniel|karen|moira/i, rate: 1.1, pitch: 1.02, tongues: ['en-AU', 'en-IE', 'en-GB', 'en'] },
  },
  {
    key: 'plain',
    name: 'The librarian',
    called: 'The librarian',
    line: 'Gives short, plain answers. Has no character of its own.',
    sample: 'Dune is in the blue room, in the middle section, on the fifth shelf.',
    cloth: '#5b6166',
    voice: { like: /./, rate: 1.04, pitch: 1 },
  },
  {
    key: 'vimes',
    name: 'Sam Vimes',
    is: 'he',
    called: 'Vimes',
    from: 'Discworld',
    own: /discworld|pratchett|guards! guards|men at arms|feet of clay|fifth elephant|night watch|\bthud\b|\bsnuff\b|ankh.morpork|\bvimes\b|captain carrot|where.s my cow/i,
    knows: /\b(?:police|policeman|copper|arrested)\b/i,
    line: 'A grumpy, honest police commander. Good at finding missing books.',
    sample: "Read The Count of Monte Cristo. An innocent man is sent to prison, escapes, and takes revenge on everyone who put him there. I liked him, but I'd still have had to arrest him.",
    cloth: '#a97d08',
    voice: { like: MAN, rate: 1.02, pitch: 0.78, tongues: BRITISH },
  },
  {
    key: 'gandalf',
    name: 'Gandalf',
    is: 'he',
    called: 'Gandalf',
    from: 'The Lord of the Rings',
    own: /tolkien|lord of the rings|\bhobbits?\b|silmarillion|fellowship of the ring|two towers|return of the king|middle.earth|frodo|bilbo|sauron|mordor|balrog|gandalf|you shall not pass/i,
    knows: /\b(?:wizards?|magic|dragons?|elves|fireworks)\b/i,
    line: 'An impatient but kind old wizard. Likes books that give you courage.',
    sample: 'I know The Hobbit well, because I was there. I chose Bilbo for that journey when nobody else believed he could do it.',
    cloth: '#6b7074',
    voice: { like: MAN, rate: 0.9, pitch: 0.66, tongues: BRITISH },
  },
  {
    key: 'atticus',
    name: 'Atticus Finch',
    is: 'he',
    called: 'Atticus',
    from: 'To Kill a Mockingbird',
    own: /mockingbird|go set a watchman|harper lee|atticus|boo radley|scout finch|maycomb/i,
    knows: /\b(?:lawyer|court|jury)\b/i,
    line: "A calm lawyer from Alabama. Fair, even to a book he doesn't like.",
    sample: "Try A Town Like Alice. It's a love story told by an old lawyer, and he is careful to get every fact right. I liked him for that.",
    cloth: '#a07637',
    voice: { like: MAN, rate: 0.9, pitch: 0.86, tongues: AMERICAN },
  },
  {
    key: 'poirot',
    name: 'Hercule Poirot',
    is: 'he',
    called: 'Poirot',
    from: 'Agatha Christie',
    own: /agatha christie|poirot|orient express|roger ackroyd|death on the nile|miss marple|little gr[ea]y cells|\babc murders/i,
    knows: /\b(?:detective|murder|murderer|belgium)\b/i,
    line: 'A polite Belgian detective. Works out what you would like to read.',
    sample: 'You must read The Curious Incident of the Dog in the Night-Time. A boy wants to know who killed a dog, and he writes down every clue. I would give him a job at once.',
    cloth: '#74495f',
    voice: { like: MAN, rate: 0.98, pitch: 1.12, tongues: BRITISH },
  },
  {
    key: 'granny',
    name: 'Granny Weatherwax',
    is: 'she',
    called: 'Granny',
    from: 'Discworld',
    own: /discworld|pratchett|wyrd sisters|witches abroad|lords and ladies|maskerade|carpe jugulum|equal rites|tiffany aching|nanny ogg|weatherwax|wee free men|hat full of sky|wintersmith|shepherd.s crown|ate.nt dead/i,
    knows: /\b(?:witch|midwife|broomstick|goats?|bees)\b/i,
    line: 'A strict and sensible witch. Tells you which book will do you good.',
    sample: "Macbeth has three witches in it, and they meet outside in a thunderstorm. A witch with any sense would stay at home and make tea.",
    cloth: '#4d7180',
    voice: { like: WOMAN, rate: 0.95, pitch: 0.76, tongues: BRITISH },
  },
  {
    key: 'elizabeth',
    name: 'Elizabeth Bennet',
    is: 'she',
    called: 'Elizabeth',
    from: 'Pride and Prejudice',
    own: /pride (and|&) prejudice|jane austen|\bdarcy\b|sense (and|&) sensibility|mansfield park|northanger|persuasion|\bbennet\b|pemberley/i,
    knows: /\b(?:a ball|proposal|proposed)\b/i,
    line: 'Quick and cheerful. Says what she thinks, and admits when she was wrong.',
    sample: 'Do read The Age of Innocence. Everybody knows that two people are in love, and everybody is too polite to mention it. My own neighbours would have talked of nothing else.',
    cloth: '#4d8a2c',
    voice: { like: WOMAN, rate: 1.06, pitch: 1.12, tongues: BRITISH },
  },
  {
    key: 'ramotswe',
    name: 'Precious Ramotswe',
    is: 'she',
    called: 'Mma Ramotswe',
    from: "The No. 1 Ladies' Detective Agency",
    own: /ladies.? detective|mccall smith|kalahari typing|ramotswe|makutsi|tears of the giraffe|botswana/i,
    knows: /\b(?:detective|botswana|cattle)\b/i,
    line: 'A detective from Botswana. Patient and kind, even about a bad book.',
    sample: 'The Kalahari Typing School for Men is about a school where men learn to type, because they are too shy to learn it with the women. I am in that book myself, and I can tell you that it is a very good school.',
    cloth: '#2577ab',
    voice: { like: /female|leah|tessa|imani|asilia|ezinne/i, rate: 0.9, pitch: 0.92, tongues: ['en-ZA', 'en-KE', 'en-NG', 'en-GB', 'en'] },
  },
  {
    key: 'jo',
    name: 'Jo March',
    is: 'she',
    called: 'Jo',
    from: 'Little Women',
    own: /little women|alcott|good wives|jo.s boys|little men|\blaurie\b|jo march|marmee/i,
    knows: /\b(?:newspaper|theatricals)\b/i,
    line: 'Writes stories herself. Good at choosing books for children.',
    sample: "Read Treasure Island! There's a map, and a boy on a ship full of pirates. I meant to read one chapter and I was up half the night.",
    cloth: '#c05a17',
    voice: { like: WOMAN, rate: 1.14, pitch: 1.08, tongues: AMERICAN },
  },
  {
    key: 'becky',
    name: 'Becky Sharp',
    is: 'she',
    called: 'Becky',
    from: 'Vanity Fair',
    own: /vanity fair|thackeray|becky sharp|amelia sedley/i,
    knows: /\b(?:governess|champagne|gambled?)\b/i,
    line: 'Charming and ambitious. Tells you which book will impress people.',
    sample: "Vanity Fair is about me, so of course I think it's the best book there is. I behave rather badly in it, and you won't be bored for a minute.",
    cloth: '#14714c',
    voice: { like: WOMAN, rate: 1.1, pitch: 1.2, tongues: BRITISH },
  },
  {
    key: 'nemo',
    name: 'Captain Nemo',
    is: 'he',
    called: 'Nemo',
    from: 'Twenty Thousand Leagues Under the Sea',
    own: /jules verne|\bnemo\b|nautilus|thousand leagues|mysterious island|aronnax|ned land/i,
    knows: /\b(?:submarines?|under ?water|bottom of the sea|diving|shipwrecks?|duikboot)\b/i,
    line: 'An Indian prince with a submarine and a library on board. Proud, and hard to impress.',
    sample: 'Read The Old Man and the Sea. One man is alone in a small boat for three days, with a fish that is bigger than the boat. The writer knew the sea, and he does not waste a word.',
    cloth: '#1f7d7c',
    voice: { like: MAN, rate: 0.92, pitch: 0.94, tongues: ['en-IN', 'en-GB', 'en'] },
  },
];

const byKey = new Map(PERSONAS.map((p) => [p.key, p]));
export const personaOf = (key: string) => byKey.get(key) ?? PERSONAS[0];

/** With more at one table nobody gets a word in. The server has the same limit. */
export const MOST = 6;
const FIRST_CLUB = 'vimes,gandalf,atticus,poirot,granny';

const those = (keys = '') => [...new Set(keys.split(','))].flatMap((k) => byKey.get(k) ?? []).slice(0, MOST);

const today = () => new Date().toDateString().replaceAll(' ', '-');

export const persona = {
  /** Everyone who answers: one of them, or the whole book club. */
  get room(): Persona[] {
    const [day, visitors] = keep.get('visit')?.split(' ') ?? [];
    const there = those(day === today() ? visitors : keep.get('company'));
    return there.length ? there : persona.club;
  },
  get current(): Persona {
    return persona.room[0];
  },
  /** Whoever wrote the slip that a talk began with answers in it, whoever looks after the books. They leave when the day is over, or without names. */
  visit(...keys: string[]) {
    keep.set('visit', keys.length ? `${today()} ${[...new Set(keys)].join(',')}` : undefined);
    for (const tell of told) tell();
  },
  /** One key, or several for a book club. */
  choose(...keys: string[]) {
    persona.visit();
    keep.set('alone', keys.length === 1 ? keys[0] : persona.alone.key);
    keep.set('company', keys.join(','));
    if (keys.length > 1) keep.set('club', keys.join(','));
    for (const tell of told) tell();
  },
  /** Whoever was there before the club came. Until the club became the first choice, `librarian` was who had been chosen. */
  get alone(): Persona {
    const before = those(keep.get('company') ? undefined : keep.get('librarian'));
    return (before.length === 1 ? before[0] : undefined) ?? those(keep.get('alone'))[0] ?? PERSONAS[0];
  },
  /** The book club as it was the last time. */
  get club(): Persona[] {
    const last = those(keep.get('club'));
    return last.length > 1 ? last : those(FIRST_CLUB);
  },
};

const told = new Set<() => void>();
const listen = (tell: () => void) => (told.add(tell), () => void told.delete(tell));
/** Everyone who answers, for what stays on the screen while somebody else is chosen. */
export function useRoom(): Persona[] {
  useSyncExternalStore(listen, () => persona.room.map((p) => p.key).join());
  return persona.room;
}

/** "Nell", "the librarian" or "the book club", for in a sentence. */
export const nameOf = (room: Persona[]) => (room.length > 1 ? 'the book club' : room[0].key === 'plain' ? 'the librarian' : room[0].name);

/** A portrait; `small` is only the face. */
export const portrait = (key: string, small = false) => `${import.meta.env.BASE_URL}people/${key}${small ? '-s' : ''}.webp`;
