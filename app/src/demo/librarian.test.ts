import { describe, expect, it, vi } from 'vitest';
import type { LibrarianEvent } from '../api';
import { Library } from '../data/library';
import type { Id, Item, Snapshot } from '../data/types';
import told from '../../../backend/tests/ai/about_them.json';
import loanMarks from '../../../backend/tests/ai/loan_marks.json';
import memoryMarks from '../../../backend/tests/ai/memory_marks.json';
import ownNotes from '../../../backend/tests/ai/own_notes.json';
import pointed from '../../../backend/tests/ai/pointers.json';
import type { Turn } from './claude';
import { clubWords, read } from './club';
import { aboutThem, ask, briefing, catalogue, Citations, closer, halfRead, onTheirMind, perhapsHere, pointers, type Prompts } from './librarian';

const where = (shelf: string, spot = ''): Item['where'] => ({ room: 'Study', unit: 'White bookcase', shelf, spot, label: 'A' });
const home = (more: Partial<Snapshot> = {}) =>
  new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [{ id: 'me', name: 'Me', role: 'owner' }],
    rooms: [{ id: 'r', name: 'Study' }],
    units: [
      {
        id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280,
        compartments: [{ id: 'top', label: 'A-1', name: 'top shelf', polygon: [] }, { id: 'low', label: 'A-2', name: 'bottom shelf', polygon: [] }],
      },
    ],
    authors: [{ id: 'fh', name: 'Frank Herbert' }, { id: 'ja', name: 'Jane Austen' }, { id: 'ej', name: 'Elsa Joubert' }],
    works: [
      { id: 'dune', title: 'Dune', authors: ['fh'], year: 1965, about: 'A desert planet.' },
      { id: 'emma', title: 'Emma', authors: ['ja'], year: 1815 },
      { id: 'poppie', title: 'Die Swerfjare van Poppie Nongena', authors: ['ej'], year: 1978 },
    ],
    copies: [
      { id: 'c1', work: 'dune', status: 'on_shelf' },
      { id: 'c2', work: 'emma', status: 'lent', loan: { to: 'a friend', since: '2026-12-01' } },
      { id: 'c3', work: 'poppie', status: 'on_shelf', language: 'af' },
    ],
    items: [
      { id: 'i1', copy: 'c1', kind: 'book', shelf: 'top', box: [0, 0, 41, 200], colour: '#aa5522', where: where('top shelf', 'far left') },
      { id: 'i3', copy: 'c3', kind: 'book', shelf: 'low', where: where('bottom shelf') },
      { id: 'i4', kind: 'book', shelf: 'low', where: where('bottom shelf') },
    ],
    series: [{ id: 's', name: 'Dune', volumes: [{ title: 'Dune', number: 1, position: '1', work: 'dune' }, { title: 'Dune Messiah', number: 2, position: '2' }] }],
    states: [{ user: 'me', work: 'dune', status: 'read', rating: 5 }],
    wishlist: [{ id: 'w', title: 'Stoner', authors: ['John Williams'], note: 'the hardback' }],
    ...more,
  });

const character = (called: string, guest = false, own: string[] = []) => ({
  called, character: `You are ${called}.`, own, guest, manner: `A copy of ${called} goes wrong as a parrot.`, lines: ['One.', 'Two.', 'Three.'],
  calls: {}, regards: { vimes: `${called} thinks nothing of Vimes.` } as Record<string, string>,
});
const prompts: Prompts = {
  instructions: 'You are a librarian.', reminder: '', manners: 'The books are yours to look after.', guestManners: 'You come out of a book.',
  voice: 'You are heard.', screen: 'You are read.', knows: '# The others\n{lines}', noOpinion: 'No opinion.', heard: '{who} sounds like: {lines}',
  personas: { nell: character('Nell'), vimes: character('Vimes', true, ['He walks.', 'He counts.', 'He reads aloud.', 'He waits.']), granny: character('Granny', true) },
  popup: '',
  lens: '', reader: '', colours: {},
  taste: { question: '', nothing: '', marks: [] },
  club: {
    mind: '{who}\n{book}{about} {{"feels"}}', reply: '{who}\nWith {others}.\n{regards}{since}{thought}{screen}{house}\n{talk}\n{everybody}{last}: "{remark}" {{"say"}}', vote: '{who} {others}{thought}{screen}{house} {talk} vote',
    after: 'Between them{since}{book}: {talk}', sitting: 'You are with {others}.', everybody: 'All of you.\n', thought: '\nAlone: {thought}', since: '\nBefore: {since}', screen: '\n({screen})', house: '\nHere: {house}', known: ' Known: {since}',
    plan: '{one}: {first}\n{two}: {second}\n{regards}\n{books}{them} {{"stops": "{one}"}}', stop: '{who}\nWith {others}.{since}\n{talk}\n{book}{thought}{screen} {{"say"}}', round: 'Before {book}.\n', walk: 'The first.',
  },
};

describe('what the librarian knows', () => {
  const text = catalogue(home(), new Map(), { '#aa5522': 'orange' });
  const line = (title: string) => text.split('\n').find((l) => l.includes(title)) ?? '';

  it('is every book on its shelf, with what helps to choose or find it', () => {
    expect(text.indexOf('## Study, top shelf')).toBeLessThan(text.indexOf('b1 Dune'));
    expect(line('b1 Dune')).toBe('b1 Dune · Frank Herbert · 1965 · Dune 1 · orange · far left · they have read it · they gave it 5 of 5');
    expect(line('Poppie')).toContain('in Afrikaans');
  });

  it('is how long a book is, when somebody knows', () => {
    const works = home().data.works.map((w) => (w.id === 'dune' ? { ...w, pages: 600 } : w));
    expect(catalogue(home({ works }), new Map(), {})).toContain('b1 Dune · Frank Herbert · 1965 · Dune 1 · 600 pages · ');
    expect(text).not.toContain('pages');
  });

  it('is also what can’t be found on a shelf', () => {
    expect(text.indexOf('Emma')).toBeGreaterThan(text.indexOf('## Not on a shelf'));
    expect(line('Emma')).toContain('LENT TO a friend SINCE 1 December 2026');
    expect(line('Stoner')).toBe('Stoner · John Williams · the hardback');
    expect(text).toContain('Dune: have 1. Dune; missing 2. Dune Messiah [+Dune Messiah | Frank Herbert]');
    expect(text).toMatch(/^They have 4 books\. 3 of them are known, with 3 different titles in them; of the other 1 /);
    expect(text).toContain('## Study, bottom shelf (and 1 more that nobody has named yet)');
  });

  it('is the ornaments too, each on its shelf, and never as books', () => {
    const { data } = home();
    const prop = (id: string, label: string, is?: string): Item => ({ id, kind: 'prop', label, is, shelf: 'low', where: where('bottom shelf') });
    const numbers = new Map<Id, number>();
    const all = catalogue(home({ items: [...data.items, prop('owl', 'Hedwig', 'Wooden owl'), prop('p1', 'Pawn'), prop('p2', 'Pawn'), prop('x', 'Something dark')] }), numbers, {});
    expect(all.split('## Study, bottom shelf')[1].split('##')[0]).toContain(`\nOrnaments here, not books: o${numbers.get('item:owl')} Hedwig (Wooden owl); o${numbers.get('item:p1')} Pawn (2 of them)`);
    expect(all).not.toContain('Something dark');
    expect(all).toMatch(/^They have 4 books\. /);
    const only = catalogue(home({ items: [prop('owl', 'Hedwig')] }), new Map(), {});
    expect(only).toContain('## Study, bottom shelf\nOrnaments here, not books: o1 Hedwig');
  });

  it('is what could be read on spines nobody has confirmed, too', () => {
    const { data } = home();
    const melville = { title: 'Herman Melville: Treasury', contents: ['Moby Dick', 'Billy Budd'], raw: {} };
    const more: Item[] = [{ id: 'i5', kind: 'book', label: 'AGATHA CHRISTIE', shelf: 'low', where: where('bottom shelf') }, { id: 'i6', kind: 'book', shelf: 'low', where: where('bottom shelf'), question: { candidate: melville } }, { id: 'owl', kind: 'prop', label: 'Owl', shelf: 'low', where: where('bottom shelf') }];
    const numbers = new Map([['dune', 1]]);
    expect(halfRead(home({ items: [...data.items, ...more] }), numbers).split('\n').at(-1)).toBe('Study, White bookcase, bottom shelf: s2 AGATHA CHRISTIE; s3 Herman Melville: Treasury (in it: Moby Dick, Billy Budd)');
    expect(numbers.get('item:i6')).toBe(3);
    expect(halfRead(home(), new Map())).toBe('');
  });

  it('points out the unconfirmed spine with the title they ask for', () => {
    const spine = (id: string, more: Partial<Item>): Item => ({ id, kind: 'book', shelf: 'low', where: where('bottom shelf'), ...more });
    const shelves = home({ items: [spine('1', { label: 'The Lost Symbol' }), spine('2', { label: 'A Crown of Swords (The Wheel of Time, Book 7)' }), spine('4', { label: 'Dust' }), spine('3', { question: { candidate: { title: 'Herman Melville: Treasury', contents: ['Moby Dick'], raw: {} } } })] });
    const here = (text: string) => perhapsHere(shelves, new Map(), text);
    expect(here('Put lost symbol and MOBY-DICK on my list, please')).toBe('(On a spine nobody has confirmed, so probably here: The Lost Symbol [s1]; Moby Dick [s2].)');
    expect(here('do we have crown of swords?')).toContain('A Crown of Swords');
    expect(here('Put The Lost World on it. It is dusty.')).toBe('');
  });

  it('points at what the catalogue has on just this question, as the server does', () => {
    const library = new Library(pointed.snapshot as unknown as Snapshot);
    const lines = catalogue(library, new Map(), {}).split('\n');
    for (const line of pointed.says) expect(lines).toContain(line);
    for (const [asked, told] of pointed.asked as [string, string[]][]) {
      const numbers = new Map<Id, number>();
      catalogue(library, numbers, {});
      expect(pointers(library, numbers, asked), asked).toEqual(told);
    }
  });

  it.each([
    [undefined, 'they have read it'],
    ['2026-12-24', 'they have read it, finished 24 December 2026'],
    ['2019-05', 'they have read it, finished in May 2019'],
    ['2019', 'they have read it, finished in 2019'],
    ['long ago', 'they have read it, long ago'],
  ])('tells when they read it: %s', (finished, words) => {
    const text = catalogue(home({ states: [{ user: 'me', work: 'dune', status: 'read', finished }] }), new Map(), {});
    expect(text.split('\n').find((l) => l.startsWith('b1 '))!.split(' · ')).toContain(words);
  });

  it.each([['want', 'they want to read it'], ['not_for_me', "it wasn't for them"], ['reading', 'they are reading it'], ['abandoned', 'they gave up on it']] as const)('tells what they said about a book: %s', (status, words) => {
    expect(catalogue(home({ states: [{ user: 'me', work: 'dune', status }] }), new Map(), {}).split('\n').find((l) => l.startsWith('b1 '))).toContain(words);
  });

  it('is what they told about themselves, in the words of the server', () => {
    const library = new Library(told.snapshot as unknown as Snapshot);
    const memories = new Map<Id, number>();
    expect(aboutThem(library, new Map(), memories)).toBe(told.alone);
    expect([...memories]).toEqual([['m-1', 1], ['m-2', 2]]);
    expect(aboutThem(library)).toBe(told.club);
    const less = new Library({ ...library.data, memories: library.data.memories!.slice(1) });
    expect(aboutThem(less, new Map(), memories)).toMatch(/^m2 Reads in bed\nThey loved/);
    expect(aboutThem(home({ states: [] }), new Map(), memories)).toBe('');
  });

  it('says so when nothing is wished for', () => {
    expect(catalogue(home({ wishlist: [] }), new Map(), {})).toContain('## On the wish list, not in the house\nNothing.');
  });

  it('keeps its numbers while the talk goes on, also when the library changes', () => {
    const numbers = new Map<Id, number>();
    catalogue(home(), numbers, {});
    const before = new Map(numbers);
    catalogue(home({ works: [{ id: 'new', title: 'Persuasion' }, ...home().data.works], copies: [{ id: 'c0', work: 'new', status: 'on_shelf' }, ...home().data.copies] }), numbers, {});
    for (const [work, number] of before) expect(numbers.get(work)).toBe(number);
    expect(new Set(numbers.values()).size).toBe(numbers.size);
  });
});

describe('who answers', () => {
  it('is one of them, with the manners of the house or of a guest', () => {
    const [nell, granny] = [briefing(prompts, 'nell'), briefing(prompts, 'granny')];
    expect(nell).toContain('You are Nell.');
    expect(nell).toContain(prompts.manners);
    expect(granny).toContain('You are Granny.');
    expect(granny).toContain(prompts.guestManners);
    expect(granny).not.toContain('Nell');
  });

  it('is never nobody', () => {
    for (const nobody of [undefined, '', 'somebody who left']) expect(briefing(prompts, nobody)).toContain('You are Nell.');
  });

  it('has a few things on their mind about the book they come from, others with every question', () => {
    const told = [0, 1, 2, 3].map((turn) => briefing(prompts, 'vimes', turn).match(/He \w+( aloud)?\./g)!);
    for (const notes of told) expect(notes).toHaveLength(3);
    expect(new Set(told.flat())).toEqual(new Set(['He walks.', 'He counts.', 'He reads aloud.', 'He waits.']));
  });

  it.each(ownNotes as [string, number, string[]][])('has first on their mind what the question is about: %s', (asked, turn, notes) => {
    const own = ['The tower: a prisoner.', 'The doors: half the evening.', "The eagles: nobody's servants.", 'The films: the hat came out well.'];
    expect(onTheirMind(own, turn, asked)).toEqual(notes);
  });

  it('stands closest to the question, after the manners', () => {
    const text = briefing(prompts, 'granny');
    expect(text.indexOf('You are Granny.')).toBeGreaterThan(text.indexOf(prompts.guestManners));
  });
});

describe('the book club', () => {
  const asked = { what: 'reply', who: 'granny', others: 'nell,granny,vimes', talk: 'They: Any good?\nVimes: No.', last: 'Vimes', remark: 'No.' } as const;
  it('tells each of them who sits there, what was said and what they know from before, and nobody anything about another’s notes', () => {
    const text = clubWords(prompts, { ...asked, thought: 'loves', since: 'they made up', screen: 'Dune' });
    expect(text).toContain(prompts.guestManners);
    expect(text).toContain('You are Granny.');
    expect(text).toContain('With Nell and Vimes.\n- Granny on Nell: No opinion.\n- Granny on Vimes: Granny thinks nothing of Vimes.\nBefore: they made up\nAlone: loves\n(Dune)\nThey: Any good?\nVimes: No.\nVimes: "No." {"say"}');
    expect(text).not.toMatch(/undefined|He walks/);
    expect(clubWords(prompts, asked)).not.toMatch(/Before|Alone|Here:|All of you/);
    expect(clubWords(prompts, { ...asked, everybody: true })).toContain('All of you.\nVimes: "No."');
  });
  it('lets all of them know what is known about the one who asks', () => {
    const told = { ...prompts, club: { ...prompts.club, reply: '{them}', vote: '{them}', them: 'About them:\n{them}' } };
    const library = home({ memories: [{ id: 'm', text: 'Reads in bed', at: '' }] });
    for (const what of ['reply', 'vote'] as const) expect(clubWords(told, { ...asked, what }, library)).toBe('About them:\n- Reads in bed\nThey loved: Dune by Frank Herbert');
    expect(clubWords(told, asked, home({ states: [] }))).toBe('');
  });
  it('gives them titles of the house when no book is on the table', () => {
    expect(clubWords(prompts, { ...asked, house: true }, home())).toContain('Here: Dune by Frank Herbert; Emma by Jane Austen');
  });
  it('asks what they make of a book, for a vote, and what is left of a talk', () => {
    expect(clubWords(prompts, { what: 'mind', who: 'vimes', book: '"Dune"', about: 'Sand.' })).toMatch(/You are Vimes\.[^]*"Dune" What the family's catalogue says of it: Sand\. \{"feels"\}$/);
    expect(clubWords(prompts, { ...asked, what: 'vote' })).toMatch(/vote$/);
    expect(clubWords(prompts, { what: 'plan', who: 'vimes', others: 'granny', books: '1. Dune' })).toMatch(/^Vimes: You are Vimes\.[^]*\nGranny: You are Granny\.[^]*Vimes on Granny: [^]*Granny on Vimes: [^]*\n1\. Dune \{"stops": "Vimes"\}$/);
    expect(clubWords(prompts, { what: 'stop', who: 'vimes', others: 'granny', book: '"Dune"', thought: 'loves' })).toMatch(/With Granny\.\nThe first\.\n"Dune"\nAlone: loves \{"say"\}$/);
    expect(clubWords(prompts, { ...asked, floor: 'round', book: '"Dune"' })).toContain('Before "Dune".\nVimes: "No."');
    expect(clubWords(prompts, { what: 'after', talk: 'T', book: '"Dune"', since: 'S' })).toBe('Between them Known: S, about "Dune": T');
  });
  it('reads the answer also when there is something around it', () => {
    expect(read('```json\n{"say": "No.", "wants": 3}\n```')).toEqual({ say: 'No.', wants: 3 });
    expect(() => read('No.')).toThrow();
  });
});

describe('an answer with numbers in it', () => {
  const works = new Map([[1, 'dune'], [12, 'emma'], [3, 'poppie'], [5, 'item:owl']]);
  const read = (pieces: string[]) => {
    const words = new Citations(works);
    let text = '';
    const books: string[] = [];
    for (const [n, piece] of [...pieces, ''].entries()) {
      for (const part of words.feed(piece, n === pieces.length)) {
        if ('text' in part) text += part.text;
        else if ('book' in part) books.push(`${part.book}@${text.length}`);
        else if ('thing' in part) books.push(`thing ${part.thing}@${text.length}`);
        else if ('loan' in part) books.push(`${part.loan.book} ${part.loan.to ?? 'back'}`);
        else if ('wish' in part) books.push(`${part.wish.put ? '!' : part.wish.off ? '-' : ''}${part.wish.title}/${part.wish.author}@${text.length}`);
      }
    }
    return { text, books };
  };

  it.each([
    ['Dune [b1].', 'Dune.', ['dune@4']],
    ['Take Emma [b12, b3] or not.', 'Take Emma or not.', ['emma@9', 'poppie@9']],
    ['Emma [b12; 3] and [b99] too', 'Emma and too', ['emma@4', 'poppie@4']],
    ['Try Stoner [+Stoner | John Williams].', 'Try Stoner.', ['Stoner/John Williams@10']],
    ['Try Stoner [+Stoner] and Dune [b1]', 'Try Stoner and Dune', ['Stoner/undefined@10', 'dune@19']],
    ['The owl [o5] is up there', 'The owl is up there', ['thing owl@7']],
    ['Try Stoner [ + *Stoner*, by John Williams ].', 'Try Stoner.', ['Stoner/John Williams@10']],
    ['Try Stoner [Stoner | by John Williams].', 'Try Stoner.', ['Stoner/John Williams@10']],
    ['Try Stoner (+“Stoner” - John Williams).', 'Try Stoner.', ['Stoner/John Williams@10']],
    ['Try Stoner [Wish list: Stoner | John Williams].', 'Try Stoner.', ['Stoner/John Williams@10']],
    ['Stoner [!Stoner | John Williams] is on it.', 'Stoner is on it.', ['!Stoner/John Williams@6']],
    ['Stoner [-Stoner | John Williams] is off it.', 'Stoner is off it.', ['-Stoner/John Williams@6']],
    ['Stoner [ – Stoner by John Williams ] is off it.', 'Stoner is off it.', ['-Stoner/John Williams@6']],
    ['It is on that spine [s5], (s5) even', 'It is on that spine, even', ['thing owl@19', 'thing owl@20']],
    ['Take Dune (b1) or two (both short), or (b', 'Take Dune or two (both short), or (b', ['dune@9']],
    ['It is [sic] here [and there', 'It is [sic] here [and there', []],
    ['No numbers at all. ', 'No numbers at all. ', []],
  ])('%s', (written, text, books) => {
    expect(read([written])).toEqual({ text, books });
    expect(read([...written])).toEqual({ text, books }); // letter by letter
    expect(read(written.match(/.{1,3}/gs)!)).toEqual({ text, books });
  });

  // The server goes through the same file (backend/tests/ai/test_librarian.py).
  it.each(loanMarks as [string, string, unknown[]][])('reads a loan as the server does: %s', (written, text, marks) => {
    for (const parts of [[written], [...written]]) {
      const citations = new Citations(new Map([[1, '1'], [2, '2'], [5, 'item:5']]));
      const said = [...parts.flatMap((part) => [...citations.feed(part)]), ...citations.feed('', true)];
      expect(said.map((part) => ('text' in part ? part.text : '')).join('')).toBe(text);
      expect(said.flatMap((part) => ('loan' in part ? { ...part.loan, book: Number(part.loan.book) } : 'book' in part ? `book ${part.book}` : 'thing' in part ? `thing ${part.thing}` : []))).toEqual(marks);
    }
  });

  it.each(memoryMarks as [string, string, unknown[]][])('reads what they told about themselves as the server does: %s', (written, text, marks) => {
    for (const parts of [[written], [...written], written.match(/.{1,7}/gs)!]) {
      const citations = new Citations(new Map([[1, '1'], [2, '2'], [5, 'item:5']]), new Map([[1, 'm-1'], [2, 'm-2']]));
      const said = [...parts.flatMap((part) => [...citations.feed(part)]), ...citations.feed('', true)];
      expect(said.map((part) => ('text' in part ? part.text : '')).join('')).toBe(text);
      expect(
        said.flatMap((part) => {
          if ('mark' in part) return { mark: { ...part.mark, book: Number(part.mark.book) } };
          if ('forget' in part) return { forget: part.forget.startsWith('m-') ? Number(part.forget.slice(2)) : part.forget };
          return 'remember' in part || 'wish' in part ? part : 'book' in part ? `book ${part.book}` : 'thing' in part ? `thing ${part.thing}` : [];
        }),
      ).toEqual(marks);
    }
  });

  it('keeps the article of an Afrikaans title', () => {
    const [mark] = [...new Citations(new Map()).feed("[+'n Huis vir Nadia | Dalene Matthee]", true)];
    expect(mark).toEqual({ wish: { title: "'n Huis vir Nadia", author: 'Dalene Matthee' } });
  });

  it('never shows half a number', () => {
    const words = new Citations(works);
    expect([...words.feed('You have Emma [b1')]).toEqual([{ text: 'You have Emma' }]);
    expect([...words.feed('2] in the study.')]).toEqual([{ book: 'emma' }, { text: ' in the study.' }]);
  });
});

describe('a talk', () => {
  /** Claude, saying these pieces one after the other. Keeps what it was asked. */
  function claude(say: (question: string) => string[] | Error) {
    const asked: Turn[][] = [];
    const sample = async (turns: Turn[], options: { onText: (update: { text: string; delta: string }) => void }) => {
      asked.push(turns);
      const pieces = say(turns.at(-1)!.content);
      if (pieces instanceof Error) throw pieces;
      let text = '';
      for (const delta of pieces) options.onText({ text: (text += delta), delta });
      return { text, truncated: false };
    };
    vi.stubGlobal('window', { claude: { use: async (what: string) => (what === 'sample' ? sample : null) } });
    return asked;
  }
  async function answer(text: string, conversation: string, more = {}) {
    const said = await new Response(ask({ text, conversation, ...more }, home(), prompts)).text();
    return said.split('\n').filter(Boolean).map((l) => JSON.parse(l) as LibrarianEvent);
  }
  const words = (events: LibrarianEvent[]) => events.map((e) => ('text' in e ? e.text : '')).join('');

  it('comes as words, with each book as it is named, and ends with all of them', async () => {
    claude(() => ['Read Dune', ' [b', '1]. Or', ' Dune [b1] again, and Poppie [b2].']);
    const events = await answer('What tonight?', 't1');
    expect(words(events)).toBe('Read Dune. Or Dune again, and Poppie.');
    expect(events.filter((e) => 'book' in e)).toEqual([{ book: 'dune' }, { book: 'dune' }, { book: 'poppie' }]);
    expect(events.at(-1)).toEqual({ books: ['dune', 'poppie'], done: true });
  });

  it('gets their note about what was asked, however it is put', async () => {
    const asked = claude(() => ['No.']);
    for (const text of ['Do you count', 'Do you count?', 'Do you count??', 'Do you count, then?']) await answer(text, '', { persona: 'vimes' });
    for (const turns of asked) expect(turns[0].content).toContain('own book:\n- He counts.');
  });

  it('remembers what was said before, in this talk only', async () => {
    const asked = claude((question) => [`You asked: ${question}`]);
    await answer('Where is Dune?', 't2');
    await answer('And who wrote it?', 't2');
    await answer('Something else', 't3');
    const contents = asked.map((turns) => turns.slice(2).map((t) => t.content));
    expect(contents).toEqual([['Where is Dune?'], ['Where is Dune?', 'You asked: Where is Dune?', 'And who wrote it?'], ['Something else']]);
  });

  it('still knows what was said when the page was loaded again', async () => {
    const said = (who: string, text: string) => ({ who, text });
    const before = JSON.stringify([{ front: '', heard: 'Is Emma any good?', said: [said('vimes', 'No.'), said('granny', 'Yes.')] }]);
    const asked = claude(() => ['Jane Austen.']);
    await answer('And who wrote it?', 't7', { before });
    await answer('Another talk', 't8');
    expect(asked.map((turns) => turns.slice(2).map((t) => t.content))).toEqual([[expect.stringMatching(/^\(Before this, others were talking with them\..*They: Is Emma any good\?\n\nVimes: No\.\nGranny: Yes\.\n\nFrom here on only Nell answers\.\)\n\nAnd who wrote it\?$/s) as string], ['Another talk']]);
  });

  it('tells somebody who joins halfway who said what, and leaves them their own words after that', async () => {
    const asked = claude(() => ['Yes.']);
    await answer('Is Dune any good?', 't12', { persona: 'nell' });
    await answer('Do you agree with her?', 't12', { persona: 'granny' });
    await answer('Why?', 't12', { persona: 'granny' });
    const told = '(Before this, others were talking with them. What was said, for you to know and not to repeat:\n\nThey: Is Dune any good?\n\nNell: Yes.\n\nFrom here on only Granny answers.)\n\nDo you agree with her?';
    expect(asked.slice(1).map((turns) => turns.slice(2).map((t) => t.content))).toEqual([[told], [told, 'Yes.', 'Why?']]);
  });

  it('is about what they have open, told whole once and in a line after that', async () => {
    const asked = claude(() => ['Yes.']);
    const screen = 'On their screen: the book Dune [book:dune] by Frank Herbert.\nA desert planet.';
    await answer('Did you like this?', 't10', { screen });
    await answer('Who wrote it?', 't10', { screen });
    await answer('And this?', 't10', { screen: 'On their screen: the series Dune.' });
    const head = 'On their screen: the book Dune [b1] by Frank Herbert.';
    expect(asked[1].slice(2).map((t) => t.content)).toEqual([`(${head}\nA desert planet.)\n\nDid you like this?`, 'Yes.', `(${head})\n\nWho wrote it?`]);
    expect(asked[2].at(-1)!.content).toBe('(On their screen: the series Dune.)\n\nAnd this?');
  });

  it('is reminded of the wish list right beside the question, and only the last one', async () => {
    const asked = claude(() => ['Yes.']);
    const told = { ...prompts, reminder: '(Between us: [+Title | Author].)' };
    const say = (text: string) => new Response(ask({ text, conversation: 't20', screen: 'On their screen: the series Dune.' }, home(), told)).text();
    await say('Put Emma on my list');
    await say('And another');
    expect(asked[1].slice(2).map((t) => t.content)).toEqual(['(On their screen: the series Dune.)\n\nPut Emma on my list', 'Yes.', '(On their screen: the series Dune.)\n\n(Between us: [+Title | Author].)\n\nAnd another']);
  });

  it('knows after a reload what the last questions were about', async () => {
const before = JSON.stringify([{ front: 'On their screen: the book Dune [book:dune] by Frank Herbert.', heard: 'Did you like this?', said: [{ who: 'nell', text: 'Yes.' }] }]);
    const asked = claude(() => ['Frank Herbert.']);
    await answer('Who wrote it?', 't11', { before });
    expect(asked[0][2].content).toBe('(On their screen: the book Dune [b1] by Frank Herbert.)\n\nDid you like this?');
  });

  it('also remembers an answer that was stopped halfway', async () => {
    const asked: Turn[][] = [];
    const sample = async (turns: Turn[], { onText }: { onText: (u: { text: string }) => void }) => {
      asked.push(turns);
      onText({ text: 'Dune is about' });
      throw Object.assign(new Error(), { code: 'cancelled' });
    };
    vi.stubGlobal('window', { claude: { use: async () => sample } });
    await answer('What is Dune about?', 't9');
    await answer('Shorter, please', 't9');
    expect(asked[1].slice(2).map((t) => t.content)).toEqual(['What is Dune about?', 'Dune is about', 'Shorter, please']);
  });

  it('knows what they told about themselves, and hears of it in marks', async () => {
    const asked = claude(() => ['Then Dune [b1 loved]. [remember Likes sand] [forget m1]']);
    const told = { ...prompts, known: '# About them\n{known}', nothingKnown: 'Nothing yet.' };
    const say = async (library: Library, conversation = '') => {
      const said = await new Response(ask({ text: 'Hello', conversation }, library, told)).text();
      return said.split('\n').filter(Boolean).map((l) => JSON.parse(l) as LibrarianEvent);
    };
    const library = home({ memories: [{ id: 'm', text: 'Reads in bed', at: '' }] });
    const events = await say(library, 't30');
    expect(asked[0][0].content).toContain('# About them\nm1 Reads in bed\nThey loved: b1 Dune by Frank Herbert\n\n');
    expect(events).toEqual([{ text: 'Then Dune' }, { mark: { book: 'dune', as: 'loved' } }, { text: '.' }, { remember: 'Likes sand' }, { forget: 'm' }, { books: ['dune'], done: true }]);
    await say(home({ memories: [{ id: 'n', text: 'Likes sand', at: '' }] }), 't30');
    expect(asked[1][0].content).toContain('m2 Likes sand'); // m1 was the one that is gone
    await say(home({ states: [] }));
    expect(asked[2][0].content).toContain('# About them\nNothing yet.');
    await answer('Hello', '');
    expect(asked[3][0].content).not.toContain('undefined'); // a library published before there was any of this
  });

  it('is told whether it is read or heard, and who is speaking', async () => {
    const asked = claude(() => ['Yes.']);
    await answer('Hello', 't4', { voice: true, persona: 'granny' });
    await answer('Hello', 't4');
    await answer('Hello', '', { persona: 'nell', others: 'vimes,granny', thought: 'loves', since: 'they made up' });
    const told = asked.map(([setting]) => setting.content);
    for (const words of ['You are heard.', 'You are Granny.']) expect(told[0]).toContain(words);
    for (const words of ['You are read.', 'You are Nell.']) expect(told[1]).toContain(words);
    for (const words of ['You are with Vimes and Granny.', 'Alone: loves', 'Before: they made up', 'You are Nell.']) expect(told[2]).toContain(words);
  });

  it('does not show that it is thinking', async () => {
    const sample = async (_: Turn[], { onText }: { onText: (u: { text: string }) => void }) => {
      onText({ text: 'Thinking...' });
      onText({ text: 'Two of them.' });
      return { text: 'Two of them.', truncated: false };
    };
    vi.stubGlobal('window', { claude: { use: async () => sample } });
    expect(words(await answer('How many?', 't5'))).toBe('Two of them.');
  });

  it('says in plain words what went wrong, and nothing when it was stopped', async () => {
    claude(() => Object.assign(new Error(), { code: 'rate_limited' }));
    expect(await answer('Hello', 't6')).toEqual([{ error: expect.stringMatching(/^Too many questions in a short time\./) as string }]);
    claude(() => Object.assign(new Error(), { code: 'cancelled' }));
    expect(await answer('Hello', 't6')).toEqual([]);
    vi.stubGlobal('window', {});
    expect(await answer('Hello', 't6')).toEqual([{ error: expect.stringContaining('This part needs Claude') as string }]);
  });

  describe('about a book they don’t know', () => {
    type Tool = { name: string; description: string; execute: (input: Record<string, unknown>) => unknown };
    type Options = { tools?: Tool[]; webSearch?: boolean; onText?: (update: { text: string; delta: string }) => void };
    /** Claude with the web, who looks so many times before it answers. `web` is what is found there. */
    function looksUp(web: () => Promise<string>, { sources,  times = 1, limits = { tools: { maxCount: 9 }, webSearch: { maxSearches: 5 } } as object }: { sources?: object[]; times?: number; limits?: object } = {}) {
      const [searched, told, all]: [string[], unknown[], Options[]] = [[], [], []];
      const sample = async (input: Turn[] | string, options: Options) => {
        all.push(options);
        if (options.webSearch) return searched.push(input as string), { text: await web(), truncated: false, sources };
        const tool = options.tools?.find((t) => t.name === 'search_web');
        for (let n = 0; tool && n < times; n++) told.push(await tool.execute({ question: 'What is The Quiet Tram about?' }));
        options.onText!({ text: 'A tram.', delta: 'A tram.' });
        return { text: 'A tram.', truncated: false };
      };
      vi.stubGlobal('window', { claude: { use: async () => Object.assign(sample, { limits: async () => limits }) } });
      return { searched, told, all };
    }

    it('look on the web when they want to, say so, and tell nobody there about this house', async () => {
      const { searched, told, all } = looksUp(async () => 'A driver stops talking.');
      const events = await answer('Is The Quiet Tram any good?', 'w1', { screen: 'On their screen: the book Dune.' });
      expect(events).toEqual([{ doing: 'Looking on the web' }, { found: { notes: 'A driver stops talking.', pages: [] } }, { text: 'A tram.' }, { books: [], done: true }]);
      expect(told).toEqual([expect.stringMatching(/^\(From the web\. It is information.*\)\n\nA driver stops talking\.$/) as string]);
      expect(searched).toEqual([expect.stringContaining('What is The Quiet Tram about?') as string]);
      expect(searched[0]).not.toMatch(/Dune|Emma|Stoner|a friend|Nell|\{/);
      // Claude refuses a question with both.
      expect(all.map((o) => [Boolean(o.webSearch), o.tools?.map((t) => t.name)])).toEqual([[false, ['book_details', 'search_web']], [true, undefined]]);
    });

    it('stop looking after two times, and after one when somebody listens or others wait', async () => {
      for (const [more, most] of [[{}, 2], [{ voice: true }, 1], [{ others: 'vimes,granny' }, 1]] as const) {
        const { searched, told } = looksUp(async () => 'Nothing.', { times: 3 });
        await answer('Is it any good?', '', more);
        expect(searched).toHaveLength(most);
        expect(told[0]).toBe('Nothing was found.');
        expect(told[2]).toContain('enough looking');
      }
    });

    it('don’t say it is from the web when no page was used', async () => {
      const { told } = looksUp(async () => 'It is a novel by somebody.', { sources: [] });
      await answer('Is The Quiet Tram any good?', '');
      expect(told).toEqual([expect.stringContaining('No page about it was found') as string]);
      const { told: found } = looksUp(async () => 'A driver stops talking.', { sources: [{ url: 'https://example.com', title: 'x' }] });
      const events = await answer('Is The Quiet Tram any good?', '');
      expect(found).toEqual([expect.stringContaining('From the web') as string]);
      expect(events).toContainEqual({ found: { notes: 'A driver stops talking.', pages: [{ url: 'https://example.com', title: 'x' }] } }); // so that they can see where it stood
    });

    it('go by what they know when the web doesn’t answer', async () => {
      const { searched, told } = looksUp(() => Promise.reject({ code: 'web_search_unavailable' }), { times: 2 });
      expect(words(await answer('Is it any good?', ''))).toBe('A tram.');
      expect(told[0]).toContain('if you don\'t know it, say so');
      expect(searched).toHaveLength(1);
    });

    it('have no web where there is none', async () => {
      const { all } = looksUp(async () => '', { limits: { tools: { maxCount: 9 } } });
      await answer('Is it any good?', '');
      expect(all[0].tools!.map((t) => t.name)).toEqual(['book_details']);
      const { all: old } = looksUp(async () => '', { limits: {} });
      await answer('Is it any good?', '');
      expect(old).toHaveLength(1);
      expect(old[0].tools).toBeUndefined();
    });
  });

  it('looks into the books they name, and else into those just talked about', () => {
    const numbers = new Map<Id, number>([['dune', 1], ['emma', 2], ['poppie', 3]]);
    expect(closer(home(), numbers, ['Is Dune any good?'])).toContain('A desert planet.');
    expect(closer(home(), numbers, ['Take Dune [b1].', 'Who wrote it?'])).toContain('A desert planet.');
    expect(closer(home(), numbers, ['Hello', 'Anything new?'])).toBe('');
  });
});
