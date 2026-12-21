/**
 * Fixture data for the clickable prototype.
 *
 * - Books are real books visible in the sample photos in /public/samples.
 * - Boxes are approximate pixel rectangles [x0, y0, x1, y1] in each photo's own
 *   coordinate space, estimated by eye from the images (not by a detector).
 * - Compartment ids ("A-2-3" = bookcase A, column 2, row 3) and room names are
 *   MADE-UP PLACEHOLDERS chosen to roughly match the overview photos. The real
 *   numbering scheme gets decided during the first physical scan.
 * - Synopses / author notes are short placeholder texts written for the demo;
 *   in the real app they come from open sources (Open Library, Wikidata).
 */
import type {
  Book,
  Candidate,
  CoverStyle,
  HouseLayout,
  ReviewItem,
  Series,
} from './types';

const SCANNED = '2026-12-18T19:40:00Z';

// ---------------------------------------------------------------------------
// House layout: rooms, bookcases, compartments, photos
// ---------------------------------------------------------------------------

export const layout: HouseLayout = {
  rooms: [
    { id: 'blue-room', name: 'Blue room' },
    { id: 'loft', name: 'Loft' },
  ],
  bookcases: [
    {
      id: 'A',
      name: 'Bookcase A',
      roomId: 'blue-room',
      description: 'Black cubby wall, three bays',
      overviewPhotoId: 'p-a-overview',
    },
    {
      id: 'B',
      name: 'Bookcase B',
      roomId: 'loft',
      description: 'Wooden built-in under the roof slope',
      overviewPhotoId: 'p-b-overview',
    },
  ],
  compartments: [
    { id: 'A-2-3', bookcaseId: 'A', column: 2, row: 3, overviewBox: [775, 497, 985, 668], photoId: 'p-a-2-3' },
    { id: 'A-3-2', bookcaseId: 'A', column: 3, row: 2, overviewBox: [985, 300, 1200, 480], photoId: 'p-a-3-2' },
    { id: 'A-3-3', bookcaseId: 'A', column: 3, row: 3, overviewBox: [998, 492, 1448, 858], photoId: 'p-a-3-3' },
    { id: 'A-5-1', bookcaseId: 'A', column: 5, row: 1, overviewBox: [1458, 40, 1712, 262], photoId: 'p-a-5-1' },
    { id: 'A-5-5', bookcaseId: 'A', column: 5, row: 5, overviewBox: [1462, 865, 1712, 1020], photoId: 'p-a-5-5' },
    { id: 'B-2-3', bookcaseId: 'B', column: 2, row: 3, overviewBox: [845, 1150, 1415, 1385], photoId: 'p-b-2-3' },
  ],
  photos: [
    { id: 'p-a-overview', src: '/samples/a-overview.jpg', width: 2576, height: 1450, capturedAt: SCANNED },
    { id: 'p-b-overview', src: '/samples/b-overview.jpg', width: 1450, height: 2576, capturedAt: SCANNED },
    { id: 'p-a-2-3', src: '/samples/a-die-uile.jpg', width: 2576, height: 1450, compartmentId: 'A-2-3', capturedAt: SCANNED },
    { id: 'p-a-3-2', src: '/samples/a-angels-game.jpg', width: 2576, height: 1450, compartmentId: 'A-3-2', capturedAt: SCANNED },
    { id: 'p-a-3-3', src: '/samples/a-graham-greene.jpg', width: 2576, height: 1450, compartmentId: 'A-3-3', capturedAt: SCANNED },
    { id: 'p-a-5-1', src: '/samples/a-sherlock-box.jpg', width: 2576, height: 1450, compartmentId: 'A-5-1', capturedAt: SCANNED },
    { id: 'p-a-5-5', src: '/samples/a-lovely-bones.jpg', width: 2576, height: 1450, compartmentId: 'A-5-5', capturedAt: SCANNED },
    { id: 'p-b-2-3', src: '/samples/b-monte-cristo.jpg', width: 2576, height: 1450, compartmentId: 'B-2-3', capturedAt: SCANNED },
  ],
  scans: [
    {
      id: 'scan-2026-12-18',
      label: 'Bookcase A · 3 compartments',
      startedAt: SCANNED,
      compartmentIds: ['A-3-3', 'A-2-3', 'A-5-1'],
    },
  ],
};

// ---------------------------------------------------------------------------
// Series (volume lists drive the "which ones am I missing" view)
// ---------------------------------------------------------------------------

export const series: Series[] = [
  {
    id: 'cemetery',
    name: 'The Cemetery of Forgotten Books',
    authors: ['Carlos Ruiz Zafón'],
    volumes: [
      { number: 1, title: 'The Shadow of the Wind', year: 2001 },
      { number: 2, title: "The Angel's Game", year: 2008 },
      { number: 3, title: 'The Prisoner of Heaven', year: 2011 },
      { number: 4, title: 'The Labyrinth of the Spirits', year: 2016 },
    ],
  },
  {
    id: 'enders-saga',
    name: "Ender's Saga",
    authors: ['Orson Scott Card'],
    volumes: [
      { number: 1, title: "Ender's Game", year: 1985 },
      { number: 2, title: 'Speaker for the Dead', year: 1986 },
      { number: 3, title: 'Xenocide', year: 1991 },
      { number: 4, title: 'Children of the Mind', year: 1996 },
      { number: 5, title: 'Ender in Exile', year: 2008 },
    ],
  },
  {
    id: 'witcher',
    name: 'The Witcher',
    authors: ['Andrzej Sapkowski'],
    volumes: [
      { number: 1, title: 'The Last Wish' },
      { number: 2, title: 'Sword of Destiny' },
      { number: 3, title: 'Blood of Elves' },
      { number: 4, title: 'Time of Contempt' },
      { number: 5, title: 'Baptism of Fire' },
      { number: 6, title: 'The Tower of the Swallow' },
      { number: 7, title: 'The Lady of the Lake' },
      { number: 8, title: 'Season of Storms' },
    ],
  },
  {
    id: 'gentleman-bastard',
    name: 'Gentleman Bastard',
    authors: ['Scott Lynch'],
    volumes: [
      { number: 1, title: 'The Lies of Locke Lamora', year: 2006 },
      { number: 2, title: 'Red Seas Under Red Skies', year: 2007 },
      { number: 3, title: 'The Republic of Thieves', year: 2013 },
    ],
  },
  {
    id: 'newbury-hobbes',
    name: 'Newbury & Hobbes',
    authors: ['George Mann'],
    volumes: [
      { number: 1, title: 'The Affinity Bridge', year: 2008 },
      { number: 2, title: 'The Osiris Ritual', year: 2009 },
      { number: 3, title: 'The Immorality Engine', year: 2011 },
      { number: 4, title: "The Executioner's Heart", year: 2013 },
      { number: 5, title: 'The Revenant Express', year: 2019 },
    ],
  },
  {
    id: 'johnny-maxwell',
    name: 'Johnny Maxwell',
    authors: ['Terry Pratchett'],
    volumes: [
      { number: 1, title: 'Only You Can Save Mankind', year: 1992 },
      { number: 2, title: 'Johnny and the Dead', year: 1993 },
      { number: 3, title: 'Johnny and the Bomb', year: 1996 },
    ],
  },
  { id: 'discworld', name: 'Discworld', authors: ['Terry Pratchett'], volumes: [], totalVolumes: 41 },
  { id: 'die-uile', name: 'Die Uile', authors: ['Cor Dirks'], volumes: [] },
];

// ---------------------------------------------------------------------------
// Library: confirmed books with their exact physical position
// ---------------------------------------------------------------------------

const c = (bg: string, fg: string, accent?: string): CoverStyle => ({ bg, fg, accent });

export const books: Book[] = [
  // ---- A-3-2 (a-angels-game.jpg) ----
  {
    id: 'angels-game',
    title: "The Angel's Game",
    authors: ['Carlos Ruiz Zafón'],
    series: { id: 'cemetery', name: 'The Cemetery of Forgotten Books', number: 2 },
    year: 2008,
    publisher: 'Weidenfeld & Nicolson',
    edition: 'Translated by Lucia Graves',
    format: 'Hardback',
    language: 'en',
    synopsis:
      'In 1920s Barcelona, struggling pulp writer David Martín accepts an offer from a mysterious publisher to write a book unlike any other — and his life begins to echo the dark story he is creating. A gothic companion to The Shadow of the Wind.',
    authorNote:
      'Carlos Ruiz Zafón (1964–2020) was a Spanish novelist whose Cemetery of Forgotten Books cycle is among the most-read Spanish-language fiction of its time.',
    subjects: ['Gothic fiction', 'Barcelona', 'Books about books'],
    cover: c('#2d5aa6', '#f3e9d6', '#d0483a'),
    placement: { compartmentId: 'A-3-2', photoId: 'p-a-3-2', box: [598, 195, 1518, 350], arrangement: 'stack', index: 1, of: 10 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'immorality-engine',
    title: 'The Immorality Engine',
    authors: ['George Mann'],
    series: { id: 'newbury-hobbes', name: 'Newbury & Hobbes', number: 3 },
    year: 2011,
    publisher: 'Tor',
    format: 'Hardback',
    language: 'en',
    synopsis:
      'In a steam-powered Victorian London, Sir Maurice Newbury and Miss Veronica Hobbes investigate the death of a notorious criminal — who then appears to die all over again.',
    authorNote: 'George Mann (b. 1978) is a British writer of steampunk, mystery and Doctor Who fiction.',
    subjects: ['Steampunk', 'Mystery'],
    cover: c('#3d4a4c', '#efe8da', '#c87d55'),
    placement: { compartmentId: 'A-3-2', photoId: 'p-a-3-2', box: [602, 338, 1455, 462], arrangement: 'stack', index: 2, of: 10 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'radleys',
    title: 'The Radleys',
    authors: ['Matt Haig'],
    year: 2010,
    publisher: 'Canongate',
    format: 'Hardback',
    language: 'en',
    synopsis:
      'The Radleys seem like an ordinary family in a quiet English village. They are in fact abstaining vampires — and one violent night threatens to expose the secret the parents have kept even from their own children.',
    authorNote: 'Matt Haig (b. 1975) is an English novelist and journalist, author of The Midnight Library.',
    subjects: ['Vampires', 'Family', 'Dark comedy'],
    cover: c('#2a2c30', '#f0ebe3', '#c33b32'),
    placement: { compartmentId: 'A-3-2', photoId: 'p-a-3-2', box: [598, 450, 1455, 560], arrangement: 'stack', index: 3, of: 10 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'at-home',
    title: 'At Home',
    subtitle: 'A Short History of Private Life',
    authors: ['Bill Bryson'],
    year: 2010,
    publisher: 'Doubleday',
    edition: 'Special illustrated edition',
    format: 'Hardback',
    language: 'en',
    synopsis:
      'Bryson walks room by room through his Victorian rectory in Norfolk, using each one — the kitchen, the bedroom, the stairs — to tell how ordinary domestic life came to be the way it is.',
    authorNote:
      'Bill Bryson (b. 1951) is an American-British author of travel, science and history books, including A Short History of Nearly Everything.',
    subjects: ['History', 'Domestic life', 'Non-fiction'],
    cover: c('#c8241e', '#f6efe4', '#1a1a1a'),
    placement: { compartmentId: 'A-3-2', photoId: 'p-a-3-2', box: [335, 200, 530, 1345], arrangement: 'row', index: 1, of: 4 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'night-circus',
    title: 'The Night Circus',
    authors: ['Erin Morgenstern'],
    year: 2011,
    publisher: 'Harvill Secker',
    format: 'Paperback',
    language: 'en',
    synopsis:
      'The circus arrives without warning and opens only at night. Behind its black-and-white tents, two young illusionists are bound into a contest neither fully understands — and fall in love.',
    authorNote: 'Erin Morgenstern (b. 1978) is an American author and multimedia artist. The Night Circus was her debut.',
    subjects: ['Fantasy', 'Romance', 'Magic'],
    cover: c('#161616', '#f1f1ef', '#c43a3a'),
    placement: { compartmentId: 'A-3-2', photoId: 'p-a-3-2', box: [1505, 350, 1695, 1275], arrangement: 'row', index: 2, of: 4 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'ladies-grace-adieu',
    title: 'The Ladies of Grace Adieu',
    subtitle: 'and Other Stories',
    authors: ['Susanna Clarke'],
    year: 2006,
    publisher: 'Bloomsbury',
    edition: 'Slipcased',
    format: 'Hardback',
    language: 'en',
    synopsis:
      'Eight stories set in the world of Jonathan Strange & Mr Norrell, in which women, fairies and a few hapless gentlemen practise enchantments across English history.',
    authorNote: 'Susanna Clarke (b. 1959) is an English author, best known for Jonathan Strange & Mr Norrell and Piranesi.',
    subjects: ['Fantasy', 'Short stories'],
    cover: c('#6f6e6c', '#1f1f1f', '#2a2a2a'),
    placement: { compartmentId: 'A-3-2', photoId: 'p-a-3-2', box: [1790, 248, 1965, 1290], arrangement: 'row', index: 4, of: 4 },
    addedAt: SCANNED,
    source: 'scan',
  },

  // ---- A-5-5 (a-lovely-bones.jpg) ----
  {
    id: 'lovely-bones',
    title: 'The Lovely Bones',
    authors: ['Alice Sebold'],
    year: 2002,
    publisher: 'Picador',
    format: 'Paperback',
    language: 'en',
    synopsis:
      'Fourteen-year-old Susie Salmon narrates from her own heaven, watching her family and friends try to go on living in the years after her murder.',
    authorNote: 'Alice Sebold (b. 1963) is an American writer; The Lovely Bones was her first novel.',
    subjects: ['Literary fiction', 'Grief'],
    cover: c('#3b4170', '#eef0f6', '#9fb0d8'),
    placement: { compartmentId: 'A-5-5', photoId: 'p-a-5-5', box: [545, 198, 1452, 335], arrangement: 'stack', index: 1, of: 11 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'book-thief',
    title: 'The Book Thief',
    authors: ['Markus Zusak'],
    year: 2005,
    publisher: 'Black Swan',
    format: 'Paperback',
    language: 'en',
    synopsis:
      'Narrated by Death: Liesel Meminger, a foster girl in Nazi Germany, steals books and shares them with her neighbours during the bombing raids — and with the Jewish man hidden in her basement.',
    authorNote: 'Markus Zusak (b. 1975) is an Australian writer of German and Austrian descent.',
    subjects: ['Historical fiction', 'World War II', 'Books about books'],
    cover: c('#e7d7bf', '#5a1f1a', '#8d2b25'),
    placement: { compartmentId: 'A-5-5', photoId: 'p-a-5-5', box: [580, 430, 1448, 598], arrangement: 'stack', index: 3, of: 11 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'fight-club',
    title: 'Fight Club',
    authors: ['Chuck Palahniuk'],
    year: 1996,
    publisher: 'Vintage',
    format: 'Paperback',
    language: 'en',
    synopsis:
      'An insomniac office worker and a charismatic soap salesman start an underground fight club that grows into something far more dangerous.',
    authorNote: 'Chuck Palahniuk (b. 1962) is an American novelist known for transgressive fiction.',
    subjects: ['Satire', 'Psychological fiction'],
    cover: c('#3a2a24', '#f3ede6', '#b9452f'),
    placement: { compartmentId: 'A-5-5', photoId: 'p-a-5-5', box: [605, 960, 1430, 1018], arrangement: 'stack', index: 9, of: 11 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'last-wish',
    title: 'The Last Wish',
    authors: ['Andrzej Sapkowski'],
    series: { id: 'witcher', name: 'The Witcher', number: 1 },
    year: 1993,
    publisher: 'Gollancz',
    edition: 'Translated by Danusia Stok',
    format: 'Paperback',
    language: 'en',
    synopsis:
      'Linked stories introducing Geralt of Rivia, a mutated monster-hunter for hire in a world where the line between monsters and men is rarely clear.',
    authorNote: 'Andrzej Sapkowski (b. 1948) is a Polish fantasy writer and the creator of The Witcher saga.',
    subjects: ['Fantasy', 'Short stories'],
    cover: c('#4a3a30', '#e8dccb', '#b8a27a'),
    placement: { compartmentId: 'A-5-5', photoId: 'p-a-5-5', box: [615, 1015, 1430, 1102], arrangement: 'stack', index: 10, of: 11 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'enders-game',
    title: "Ender's Game",
    authors: ['Orson Scott Card'],
    series: { id: 'enders-saga', name: "Ender's Saga", number: 1 },
    year: 1985,
    publisher: 'Orbit',
    format: 'Paperback',
    language: 'en',
    synopsis:
      "Child prodigy Andrew 'Ender' Wiggin is taken to an orbiting Battle School to be trained as the commander humanity needs against an alien invasion.",
    authorNote: "Orson Scott Card (b. 1951) is an American science-fiction writer; Ender's Game won the Hugo and Nebula awards.",
    subjects: ['Science fiction', 'Military SF'],
    cover: c('#15294a', '#e9f1fb', '#4aa3df'),
    placement: { compartmentId: 'A-5-5', photoId: 'p-a-5-5', box: [622, 1100, 1420, 1192], arrangement: 'stack', index: 11, of: 11 },
    addedAt: SCANNED,
    source: 'scan',
  },

  // ---- A-3-3 (a-graham-greene.jpg) ----
  {
    id: 'lorna-doone',
    title: 'Lorna Doone',
    authors: ['R. D. Blackmore'],
    year: 1869,
    publisher: "Reader's Digest",
    edition: "Reader's Digest World's Best Reading",
    format: 'Leather-bound',
    language: 'en',
    synopsis:
      "A romance of 17th-century Exmoor: farmer John Ridd falls in love with Lorna, raised by the outlaw Doone clan who murdered his father.",
    authorNote: 'Richard Doddridge Blackmore (1825–1900) was an English novelist and market gardener.',
    subjects: ['Classics', 'Historical romance'],
    cover: c('#1b2130', '#e6cf8f', '#e6cf8f'),
    placement: { compartmentId: 'A-3-3', photoId: 'p-a-3-3', box: [298, 532, 1335, 728], arrangement: 'stack', index: 3, of: 9, group: 'left-hand' },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'little-women',
    title: 'Little Women',
    authors: ['Louisa May Alcott'],
    year: 1868,
    publisher: "Reader's Digest",
    edition: "Reader's Digest World's Best Reading",
    format: 'Leather-bound',
    language: 'en',
    synopsis:
      'The four March sisters — Meg, Jo, Beth and Amy — grow up in Civil War-era Massachusetts while their father is away at the front.',
    authorNote: 'Louisa May Alcott (1832–1888) was an American novelist and poet.',
    subjects: ['Classics', 'Coming of age', 'Family'],
    cover: c('#7a2a26', '#ead6a6', '#ead6a6'),
    placement: { compartmentId: 'A-3-3', photoId: 'p-a-3-3', box: [300, 725, 1335, 885], arrangement: 'stack', index: 4, of: 9, group: 'left-hand' },
    addedAt: SCANNED,
    source: 'scan',
  },

  // ---- A-2-3 (a-die-uile.jpg) ----
  {
    id: 'uile-gimnasium',
    title: 'Die Uile in die gimnasium',
    authors: ['Cor Dirks'],
    series: { id: 'die-uile', name: 'Die Uile' },
    format: 'Hardback',
    language: 'af',
    authorNote: "Cor Dirks wrote the long-running 'Uile' adventure series for young Afrikaans readers.",
    subjects: ['Afrikaans', 'Youth adventure'],
    cover: c('#c8452e', '#1d1512', '#f0d2a8'),
    placement: {
      compartmentId: 'A-2-3',
      photoId: 'p-a-2-3',
      box: [420, 1245, 1240, 1345],
      arrangement: 'stack',
      index: 6,
      of: 6,
      landmark: 'under the flower pot',
    },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'republic-of-thieves',
    title: 'The Republic of Thieves',
    authors: ['Scott Lynch'],
    series: { id: 'gentleman-bastard', name: 'Gentleman Bastard', number: 3 },
    year: 2013,
    publisher: 'Gollancz',
    format: 'Hardback',
    language: 'en',
    synopsis:
      'Locke Lamora and Jean Tannen are hired to rig an election in the city of Karthain — and the opposing side has hired Sabetha, the only woman Locke has ever loved.',
    authorNote: 'Scott Lynch (b. 1978) is an American fantasy author.',
    subjects: ['Fantasy', 'Heist'],
    cover: c('#5c5f63', '#f0e2a0', '#d9d2c4'),
    placement: { compartmentId: 'A-2-3', photoId: 'p-a-2-3', box: [1235, 458, 1420, 1310], arrangement: 'row', index: 1, of: 4 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'johnny-bomb',
    title: 'Johnny and the Bomb',
    authors: ['Terry Pratchett'],
    series: { id: 'johnny-maxwell', name: 'Johnny Maxwell', number: 3 },
    year: 1996,
    publisher: 'Doubleday',
    format: 'Hardback',
    language: 'en',
    synopsis:
      "Johnny Maxwell and his friends discover that a bag lady's shopping trolley can travel in time — and land in their own town on the night of a 1941 air raid.",
    authorNote: 'Sir Terry Pratchett (1948–2015) was an English humorist and the author of the Discworld novels.',
    subjects: ['Time travel', 'Young adult', 'Humour'],
    cover: c('#e9858f', '#3a1a1f', '#7a2430'),
    placement: { compartmentId: 'A-2-3', photoId: 'p-a-2-3', box: [1422, 330, 1530, 1325], arrangement: 'row', index: 2, of: 4 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'going-postal',
    title: 'Going Postal',
    authors: ['Terry Pratchett'],
    series: { id: 'discworld', name: 'Discworld', number: 33 },
    year: 2004,
    publisher: 'Corgi',
    format: 'Paperback',
    language: 'en',
    synopsis:
      "Con man Moist von Lipwig is offered a choice: hang, or take over Ankh-Morpork's derelict Post Office and get the mail moving again.",
    authorNote: 'Sir Terry Pratchett (1948–2015) was an English humorist and the author of the 41-novel Discworld series.',
    subjects: ['Fantasy', 'Humour', 'Satire'],
    cover: c('#2aa1d8', '#0f2333', '#f3f0e6'),
    placement: { compartmentId: 'A-2-3', photoId: 'p-a-2-3', box: [1705, 520, 1860, 1262], arrangement: 'row', index: 3, of: 4 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'uile-omnibus',
    title: 'Die Uile Omnibus 1',
    authors: ['Cor Dirks'],
    series: { id: 'die-uile', name: 'Die Uile' },
    format: 'Hardback',
    language: 'af',
    authorNote: "Cor Dirks wrote the long-running 'Uile' adventure series for young Afrikaans readers.",
    subjects: ['Afrikaans', 'Youth adventure', 'Omnibus'],
    cover: c('#1c2026', '#e9662f', '#4fae4a'),
    placement: { compartmentId: 'A-2-3', photoId: 'p-a-2-3', box: [1935, 335, 2088, 1310], arrangement: 'row', index: 4, of: 4 },
    addedAt: SCANNED,
    source: 'scan',
  },

  // ---- B-2-3 (b-monte-cristo.jpg) ----
  {
    id: 'monte-cristo',
    title: 'The Count of Monte Cristo',
    authors: ['Alexandre Dumas'],
    year: 1844,
    publisher: 'Barnes & Noble',
    edition: 'Leatherbound Classics',
    format: 'Leather-bound',
    language: 'en',
    synopsis:
      "Wrongly imprisoned in the Château d'If, Edmond Dantès escapes, finds a hidden fortune and returns as the Count of Monte Cristo to take revenge on the men who betrayed him.",
    authorNote: 'Alexandre Dumas (1802–1870) was a French writer of historical adventure, also known for The Three Musketeers.',
    subjects: ['Classics', 'Adventure', 'Revenge'],
    cover: c('#2357a8', '#f3d98a', '#c8322b'),
    placement: { compartmentId: 'B-2-3', photoId: 'p-b-2-3', box: [482, 503, 660, 1190], arrangement: 'row', index: 3 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'lord-of-the-rings',
    title: 'The Lord of the Rings',
    authors: ['J. R. R. Tolkien'],
    year: 1954,
    publisher: 'HarperCollins',
    edition: 'Illustrated by Alan Lee',
    format: 'Hardback',
    language: 'en',
    synopsis:
      'Frodo Baggins inherits a plain gold ring and sets out across Middle-earth to destroy it before the Dark Lord Sauron can reclaim it.',
    authorNote: 'J. R. R. Tolkien (1892–1973) was an English writer and philologist.',
    subjects: ['Fantasy', 'Classics'],
    cover: c('#efeae0', '#b73b2a', '#3c5a83'),
    placement: { compartmentId: 'B-2-3', photoId: 'p-b-2-3', box: [660, 472, 965, 1190], arrangement: 'row', index: 4 },
    addedAt: SCANNED,
    source: 'scan',
  },
  {
    id: 'hobbit',
    title: 'The Hobbit',
    authors: ['J. R. R. Tolkien'],
    year: 1937,
    publisher: 'HarperCollins',
    edition: 'Illustrated by Alan Lee',
    format: 'Hardback',
    language: 'en',
    synopsis:
      'Bilbo Baggins, a comfort-loving hobbit, is swept into a quest with thirteen dwarves to reclaim their mountain home from the dragon Smaug.',
    authorNote: 'J. R. R. Tolkien (1892–1973) was an English writer and philologist, author of The Lord of the Rings.',
    subjects: ['Fantasy', 'Classics', 'Adventure'],
    cover: c('#2f3d33', '#d8d0a8', '#9fa77d'),
    // leaning book: unrotated spine rectangle around its centre, rotated 26° clockwise
    placement: {
      compartmentId: 'B-2-3',
      photoId: 'p-b-2-3',
      box: [1034, 522, 1128, 1142],
      angle: 26,
      arrangement: 'row',
      index: 5,
      landmark: 'leaning against the stack',
    },
    addedAt: SCANNED,
    source: 'scan',
  },
];

// ---------------------------------------------------------------------------
// Review queue: the agent's genuinely hard cases from the latest scan
// ---------------------------------------------------------------------------

const cand = (
  id: string,
  title: string,
  authors: string[],
  confidence: number,
  cover: CoverStyle,
  extra: Partial<Candidate> = {},
): Candidate => ({ id, kind: 'book', title, authors, confidence, cover, ...extra });

export const reviewQueue: ReviewItem[] = [
  {
    id: 'r-graham-greene',
    scanId: 'scan-2026-12-18',
    photoId: 'p-a-3-3',
    box: [298, 180, 1365, 426],
    placement: { compartmentId: 'A-3-3', arrangement: 'stack', index: 1, of: 9, group: 'left-hand' },
    flags: ['Author-only spine', 'Omnibus'],
    rationale:
      "The spine shows only the author's name. Heinemann/Octopus printed several Greene omnibus volumes and the contents aren't on the spine — check the title page.",
    candidates: [
      cand('gg-omnibus', 'Graham Greene', ['Graham Greene'], 0.41, c('#7d1d2e', '#e9cf8a', '#e9cf8a'), {
        editionNote: 'Heinemann/Octopus omnibus · which volume is unknown',
        year: 1977,
        format: 'Hardback',
        publisher: 'Heinemann/Octopus',
      }),
      cand('gg-stories', 'Collected Stories', ['Graham Greene'], 0.22, c('#6b2333', '#e6d3a0'), {
        editionNote: 'Heinemann/Bodley Head · similar red binding',
        year: 1972,
        format: 'Hardback',
      }),
      cand('gg-power-glory', 'The Power and the Glory', ['Graham Greene'], 0.11, c('#3d2b25', '#e9dcc0'), {
        editionNote: 'Single novel · would normally be titled on the spine',
        year: 1940,
        format: 'Hardback',
      }),
    ],
    status: 'pending',
  },
  {
    id: 'r-caine-mutiny',
    scanId: 'scan-2026-12-18',
    photoId: 'p-a-3-3',
    box: [1362, 210, 2185, 365],
    placement: { compartmentId: 'A-3-3', arrangement: 'stack', index: 1, of: 6, group: 'right-hand' },
    flags: ['Gilt text', 'Tiny title panel'],
    rationale:
      "Ornate gilt binding; the title panel is small and set vertically. Reads 'HERMAN WOUK — THE \u201cCAINE\u201d MUTINY' at low resolution.",
    candidates: [
      cand('caine', 'The Caine Mutiny', ['Herman Wouk'], 0.74, c('#5a3a2c', '#e5cf96', '#e5cf96'), {
        editionNote: 'Decorative leather-bound reprint',
        year: 1951,
        format: 'Leather-bound',
        synopsis:
          'A young ensign joins the battered minesweeper USS Caine in the Pacific war, under a captain whose behaviour grows ever more erratic.',
      }),
      cand('youngblood', 'Youngblood Hawke', ['Herman Wouk'], 0.09, c('#2d3a4a', '#e3d6b5'), {
        editionNote: 'Same author · different length',
        year: 1962,
      }),
      cand('winds-war', 'The Winds of War', ['Herman Wouk'], 0.06, c('#4a3a2a', '#e8d9b0'), {
        editionNote: 'Same author · usually much thicker',
        year: 1971,
      }),
    ],
    status: 'pending',
  },
  {
    id: 'r-colette',
    scanId: 'scan-2026-12-18',
    photoId: 'p-a-3-3',
    box: [1355, 410, 2185, 532],
    placement: { compartmentId: 'A-3-3', arrangement: 'stack', index: 3, of: 6, group: 'right-hand' },
    flags: ['Gilt text', 'Worn tooling'],
    rationale:
      "Gilt text partly unreadable. 'COLETTE' is clear; the title panel looks like 'THE LAST OF CHÉRI AND STORIES'. Binding matches the leather classics set beside it.",
    candidates: [
      cand('last-cheri', 'The Last of Chéri', ['Colette'], 0.46, c('#9b1f24', '#ecd28f', '#ecd28f'), {
        editionNote: "Collector's leather edition, with stories",
        year: 1926,
        format: 'Leather-bound',
      }),
      cand('cheri', 'Chéri', ['Colette'], 0.27, c('#8a2a2a', '#efdcae'), {
        editionNote: 'The first Chéri novel · same binding exists',
        year: 1920,
      }),
      cand('gigi', 'Gigi and Other Stories', ['Colette'], 0.12, c('#7c2c3a', '#ead8b4'), {
        editionNote: "Possible if the panel says '…AND STORIES'",
        year: 1944,
      }),
    ],
    status: 'pending',
  },
  {
    id: 'r-hoe-om-te-skrywe',
    scanId: 'scan-2026-12-18',
    photoId: 'p-a-2-3',
    box: [345, 822, 1235, 950],
    placement: { compartmentId: 'A-2-3', arrangement: 'stack', index: 1, of: 6, landmark: 'under the flower pot' },
    flags: ['Faded cloth', 'Afrikaans', 'Low contrast'],
    rationale:
      "Faded cloth spine. 'HOE OM TE SKRYWE' and 'LANGENHOVEN' are legible, the co-author's initials are not. Imprint at the foot: Nasionale Pers, Kaapstad.",
    candidates: [
      cand('hoe-om', 'Hoe om te skrywe', ['E. C. Pienaar', 'C. J. Langenhoven'], 0.58, c('#8f8c84', '#2b2a27', '#5a5852'), {
        editionNote: 'Nasionale Pers, Kaapstad · early edition',
        language: 'af',
        format: 'Cloth',
        publisher: 'Nasionale Pers',
      }),
      cand('hoe-om-later', 'Hoe om te skrywe', ['E. C. Pienaar', 'C. J. Langenhoven'], 0.19, c('#7e7a70', '#26241f'), {
        editionNote: 'Later printing · different spine layout',
        language: 'af',
        format: 'Cloth',
      }),
      cand('ons-weg', 'Ons weg deur die wêreld', ['C. J. Langenhoven'], 0.07, c('#6b5a44', '#efe3cc'), {
        editionNote: 'Same author and publisher',
        language: 'af',
      }),
    ],
    status: 'pending',
  },
  {
    id: 'r-ruiter',
    scanId: 'scan-2026-12-18',
    photoId: 'p-a-2-3',
    box: [385, 1122, 1240, 1240],
    placement: { compartmentId: 'A-2-3', arrangement: 'stack', index: 4, of: 6, landmark: 'under the flower pot' },
    flags: ['Torn jacket', 'Afrikaans'],
    rationale:
      "Torn dust jacket; the title script is readable but the author panel only shows '…IKRO'. Mikro (C. H. Kühn) published a novel with this title.",
    candidates: [
      cand('ruiter-mikro', 'Die ruiter in die nag', ['Mikro'], 0.63, c('#d8cfbf', '#1e1a16', '#b8562f'), {
        editionNote: 'Hardback with dust jacket',
        language: 'af',
        format: 'Hardback',
      }),
      cand('ruiter-dirks', 'Die ruiter in die nag', ['Cor Dirks'], 0.11, c('#cfc5b4', '#2a221c'), {
        editionNote: 'Neighbouring books are by Cor Dirks',
        language: 'af',
      }),
      cand('toiings', 'Toiings', ['Mikro'], 0.06, c('#a4643a', '#f4e8d4'), {
        editionNote: "Mikro's best-known novel",
        language: 'af',
        year: 1934,
      }),
    ],
    status: 'pending',
  },
  {
    id: 'r-notebook',
    scanId: 'scan-2026-12-18',
    photoId: 'p-a-3-3',
    box: [2345, 195, 2455, 945],
    cropRotation: -90,
    placement: { compartmentId: 'A-3-3', arrangement: 'row', index: 3, of: 4, group: 'top-right' },
    flags: ['Not a book?', 'Stationery'],
    rationale:
      "Spine reads 'The Classic 100 Days Notebook' — this looks like a blank journal, not a book. I'd leave it out of the catalogue.",
    candidates: [
      {
        id: 'nb-object',
        kind: 'not_a_book',
        title: 'Blank notebook',
        authors: [],
        editionNote: "'The Classic 100 Days Notebook' · stationery",
        confidence: 0.86,
        cover: c('#6c4f7a', '#f0e6f2', '#d7a6c9'),
      },
      cand('nb-book', 'The Classic 100 Days Notebook', [], 0.14, c('#6c4f7a', '#f0e6f2'), {
        editionNote: 'Keep it anyway (e.g. a filled-in journal)',
      }),
    ],
    status: 'pending',
  },
  {
    id: 'r-sherlock',
    scanId: 'scan-2026-12-18',
    photoId: 'p-a-5-1',
    box: [780, 480, 1475, 1150],
    placement: { compartmentId: 'A-5-1', arrangement: 'row', index: 3, of: 3, landmark: 'behind the painted tin' },
    flags: ['Boxed kit', 'Partly hidden', 'No spine'],
    rationale:
      "Box front half-hidden behind a decorative tin. Visible: '…LOCK …MES', '…WATSON', 'DUANE SWIERCZYNSKI' — matches Quirk Books' interactive Sherlock Holmes kit.",
    candidates: [
      cand('crimes-watson', 'The Crimes of Dr. Watson', ['Duane Swierczynski'], 0.67, c('#c9a671', '#2a2420', '#5b4a3c'), {
        editionNote: 'An Interactive Sherlock Holmes Mystery · boxed, with removable clues',
        year: 2007,
        format: 'Boxed set',
        publisher: 'Quirk Books',
        synopsis:
          "Dr. Watson's own case notes, with facsimile clues tucked into envelopes, invite the reader to solve a mystery alongside Holmes.",
      }),
      {
        id: 'sh-object',
        kind: 'not_a_book',
        title: 'Game or puzzle box',
        authors: [],
        editionNote: 'Treat as a non-book object',
        confidence: 0.21,
        cover: c('#4c4038', '#efe3cc'),
      },
      cand('complete-sherlock', 'The Complete Sherlock Holmes', ['Arthur Conan Doyle'], 0.05, c('#2b2f3a', '#e5d7b0'), {
        editionNote: 'Unlikely: no matching spine visible',
      }),
    ],
    status: 'pending',
  },
];

// ---------------------------------------------------------------------------
// Stand-in for an open catalogue lookup (Open Library / Wikidata) used by
// "Search instead" on the review screen.
// ---------------------------------------------------------------------------

type Entry = [title: string, author: string, year?: number, language?: 'en' | 'af'];

const catalogueEntries: Entry[] = [
  ['Brighton Rock', 'Graham Greene', 1938],
  ['The Power and the Glory', 'Graham Greene', 1940],
  ['The Heart of the Matter', 'Graham Greene', 1948],
  ['The End of the Affair', 'Graham Greene', 1951],
  ['The Quiet American', 'Graham Greene', 1955],
  ['Our Man in Havana', 'Graham Greene', 1958],
  ['The Third Man', 'Graham Greene', 1950],
  ['The Caine Mutiny', 'Herman Wouk', 1951],
  ['Marjorie Morningstar', 'Herman Wouk', 1955],
  ['Chéri', 'Colette', 1920],
  ['The Last of Chéri', 'Colette', 1926],
  ['Gigi', 'Colette', 1944],
  ['Claudine at School', 'Colette', 1900],
  ['Hoe om te skrywe', 'C. J. Langenhoven', undefined, 'af'],
  ['Die ruiter in die nag', 'Mikro', undefined, 'af'],
  ['Toiings', 'Mikro', 1934, 'af'],
  ['Die Uile en die rampokkers', 'Cor Dirks', undefined, 'af'],
  ['Die Suiderkruis', 'Karin', undefined, 'af'],
  ['The Crimes of Dr. Watson', 'Duane Swierczynski', 2007],
  ['A Study in Scarlet', 'Arthur Conan Doyle', 1887],
  ['The Hound of the Baskervilles', 'Arthur Conan Doyle', 1902],
  ['Great Expectations', 'Charles Dickens', 1861],
  ["Tom Brown's School Days", 'Thomas Hughes', 1857],
  ['The Shadow of the Wind', 'Carlos Ruiz Zafón', 2001],
  ['Kidnapped', 'Robert Louis Stevenson', 1886],
  ['The Master of Ballantrae', 'Robert Louis Stevenson', 1889],
  ['The Mill on the Floss', 'George Eliot', 1860],
  ['Far from the Madding Crowd', 'Thomas Hardy', 1874],
];

const PALETTE: [string, string][] = [
  ['#5a2a2a', '#ecd9b4'],
  ['#28364a', '#e6dcc4'],
  ['#3f4a36', '#ebe2c8'],
  ['#4a3a2c', '#f0e4cc'],
  ['#2f2a36', '#e8dcc6'],
  ['#6a4a2a', '#f3e7cf'],
];

export const catalogue: Candidate[] = catalogueEntries.map(([title, author, year, language], i) => {
  const [bg, fg] = PALETTE[i % PALETTE.length];
  return {
    id: `cat-${i}`,
    kind: 'book',
    title,
    authors: [author],
    year,
    language: language ?? 'en',
    editionNote: 'Open catalogue match',
    confidence: 1,
    cover: { bg, fg },
  };
});
