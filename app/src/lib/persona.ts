/** Who looks after the books on this phone (their characters live on the server, ai/personas.py). */
import { keep } from './keep';

export interface Persona {
  key: string;
  name: string;
  /** Whom "is he right?" can be about. */
  is?: 'he' | 'she';
  /** What the others call them. In a room their turns start with it. */
  called: string;
  /** The book they come out of; the app's own librarians have none. */
  from?: string;
  /** Anything that is about that book. */
  own?: RegExp;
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
    line: 'Ran a second-hand bookshop. Dry, quick, kinder than she sounds.',
    sample: 'Something short for tonight? The Old Man and the Sea. A hundred pages, one fish.',
    cloth: '#8d2620',
    voice: { like: WOMAN, rate: 1.05, pitch: 1 },
  },
  {
    key: 'hester',
    name: 'Hester',
    is: 'she',
    called: 'Hester',
    tongue: /\b(nie|hierdie|daardie|watter|hoekom|boeke?|vir|lees|het|ons|dink|jy|julle)\b/i,
    line: 'Thirty years in a Karoo town library. Unhurried, exact, at home in Afrikaans.',
    sample: "If you can't sleep, not a thriller. The Hobbit, from the beginning. You know how it ends, so you can stop anywhere.",
    cloth: '#6f6d33',
    voice: { like: /female|leah|tessa|imani/i, rate: 0.96, pitch: 0.94 },
  },
  {
    key: 'theo',
    name: 'Theo',
    is: 'he',
    called: 'Theo',
    line: 'An archivist. Knows how books came about, and who turned them down.',
    sample: 'More than twenty publishers turned down Dune. The one that took it was known for car repair manuals.',
    cloth: '#2f62a5',
    voice: { like: MAN, rate: 1.08, pitch: 1.04 },
  },
  {
    key: 'sam',
    name: 'Sam',
    is: 'she',
    called: 'Sam',
    line: 'The friend who reads too much. Relaxed, blunt, strong on fantasy.',
    sample: "The first one's great and about three hundred pages too long, which you'll forgive.",
    cloth: '#bf4f35',
    voice: { like: /natasha|lily|daniel|karen|moira/i, rate: 1.1, pitch: 1.02, tongues: ['en-AU', 'en-IE', 'en-GB', 'en'] },
  },
  {
    key: 'plain',
    name: 'The librarian',
    called: 'The librarian',
    line: 'No character. Answers, and stops.',
    sample: "It's in the blue room, middle section, fifth shelf.",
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
    line: 'Treats a missing book as a missing person. No patience with kings.',
    sample: "The Count of Monte Cristo. A man is wronged and spends a thousand pages getting even. I'd have had to arrest him about halfway.",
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
    line: 'Short temper, long view. Knows what a book will wake in you.',
    sample: 'The Hobbit? I know it well. I recommended the burglar.',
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
    line: 'Gives every book a fair hearing, and drives a fair bargain.',
    sample: "A Town Like Alice. It's told by an elderly solicitor who gets his facts in order first. You don't often see that in a love story.",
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
    line: 'Draws a small conclusion about you, then finds the book.',
    sample: 'The Curious Incident of the Dog in the Night-Time. The boy has order, and he has method. I would have engaged him at once.',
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
    line: 'Tells you which book you need, not the one you asked for.',
    sample: "Macbeth. Three witches out on a heath in that weather, and not one of them dressed for it.",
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
    line: 'First impressions, freely given and now and then withdrawn.',
    sample: 'The Age of Innocence. Everybody behaves beautifully, and nobody says a word of what they mean. I felt quite at home.',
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
    line: 'Sits down, thinks, and finds it. Kind, even about bad books.',
    sample: 'The Kalahari Typing School for Men? I am in that one, so it is not for me to say. But the typing is very good.',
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
    line: 'Reads with her whole weight behind it. Good company for children.',
    sample: "Treasure Island. Start it after supper, and don't tell anyone you'll only read one chapter.",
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
    line: 'What a book can do for you, said with great charm.',
    sample: "Vanity Fair is about me, so naturally it's the best thing on your shelves. The heroine is somebody called Amelia.",
    cloth: '#14714c',
    voice: { like: WOMAN, rate: 1.1, pitch: 1.2, tongues: BRITISH },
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
    const there = those(day === today() ? visitors : keep.get('librarian'));
    return there.length ? there : [PERSONAS[0]];
  },
  get current(): Persona {
    return persona.room[0];
  },
  /** Whoever wrote the slip that a talk began with answers in it, whoever looks after the books. They leave when the day is over, or without names. */
  visit(...keys: string[]) {
    keep.set('visit', keys.length ? `${today()} ${[...new Set(keys)].join(',')}` : undefined);
  },
  /** One key, or several for a book club. */
  choose(...keys: string[]) {
    persona.visit();
    const { room } = persona;
    if (keys.length > 1 && room.length === 1) keep.set('alone', room[0].key);
    keep.set('librarian', keys.join(','));
    if (keys.length > 1) keep.set('club', keys.join(','));
  },
  /** Whoever was there before the club came. */
  get alone(): Persona {
    return those(keep.get('alone'))[0] ?? persona.current;
  },
  /** The book club as it was the last time. */
  get club(): Persona[] {
    const last = those(keep.get('club'));
    return last.length > 1 ? last : those(FIRST_CLUB);
  },
};

/** "Nell", "the librarian" or "the book club", for in a sentence. */
export const nameOf = (room: Persona[]) => (room.length > 1 ? 'the book club' : room[0].key === 'plain' ? 'the librarian' : room[0].name);

/** A portrait; `small` is only the face. */
export const portrait = (key: string, small = false) => `${import.meta.env.BASE_URL}people/${key}${small ? '-s' : ''}.webp`;
