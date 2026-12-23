import { describe, expect, it, vi } from 'vitest';
import type { LibrarianEvent } from '../api';
import { Library } from '../data/library';
import type { Id, Item, Snapshot } from '../data/types';
import { keep } from '../lib/keep';
import loanMarks from '../../../backend/tests/ai/loan_marks.json';
import type { Turn } from './claude';
import { ask, briefing, betweenUs, catalogue, Citations, closer, halfRead, perhapsHere, type Prompts } from './librarian';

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
  called, character: `You are ${called}.`, own, guest, agrees: 'with one word.', differs: 'at once.', manner: `A copy of ${called} goes wrong as a parrot.`, lines: ['One.', 'Two.', 'Three.'],
  calls: {}, regards: { vimes: `${called} thinks nothing of Vimes.` } as Record<string, string>,
});
const prompts: Prompts = {
  instructions: 'You are a librarian.', reminder: '', manners: 'The books are yours to look after.', guestManners: 'You come out of a book.',
  voice: 'You are heard.', screen: 'You are read.', room: 'Here are {names}, as in "{example}: No."', roomVoice: 'All of you are heard.', roomScreen: 'All of you are read.',
  personas: { nell: character('Nell'), vimes: character('Vimes', true, ['He walks.', 'He counts.', 'He reads aloud.', 'He waits.']), granny: character('Granny', true) },
  lens: '', reader: '', colours: {}, overheard: ['They: So?\nNell: No.', 'They: So?\nJo: Yes.'], overheardBefore: 'Before:\n{talks}',
  between: {
    moves: { flat: '{to} is wrong, says {who}.', backs: '{to} is right, says {who}.', sides: '{who} is for {third}.' }, agreeing: ['backs'], neither: [], short: ', briefly',
    answers: '{who} answers.{way}', ways: [''], heard: '{who} sounds like: {lines}', lines: 2, round: '(Between us\n{turns}\n{first} first)', vote: '(Between us: {names} vote)', knows: '(Between us\n{lines})', noOpinion: 'No opinion.',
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

  it('is also what can’t be found on a shelf', () => {
    expect(text.indexOf('Emma')).toBeGreaterThan(text.indexOf('## Not on a shelf'));
    expect(line('Emma')).toContain('LENT TO a friend SINCE 1 December 2026');
    expect(line('Stoner')).toBe('Stoner · John Williams · the hardback');
    expect(text).toContain('Dune: have 1. Dune; missing 2. Dune Messiah');
    expect(text).toMatch(/^3 titles read so far; 1 more books stand on the shelves/);
    expect(text).toContain('## Study, bottom shelf (and 1 not read yet)');
  });

  it('is the ornaments too, each on its shelf, and never as books', () => {
    const { data } = home();
    const prop = (id: string, label: string, is?: string): Item => ({ id, kind: 'prop', label, is, shelf: 'low', where: where('bottom shelf') });
    const numbers = new Map<Id, number>();
    const all = catalogue(home({ items: [...data.items, prop('owl', 'Hedwig', 'Wooden owl'), prop('p1', 'Pawn'), prop('p2', 'Pawn'), prop('x', 'Something dark')] }), numbers, {});
    expect(all.split('## Study, bottom shelf')[1].split('##')[0]).toContain(`\nOrnaments here, not books: o${numbers.get('item:owl')} Hedwig (Wooden owl); o${numbers.get('item:p1')} Pawn (2 of them)`);
    expect(all).not.toContain('Something dark');
    expect(all).toMatch(/^3 titles read so far; 1 more books/);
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

  it('can be a room of them, each once, and not always the same one first', () => {
    const rooms = [0, 1, 2, 3].map((turn) => briefing(prompts, 'nell,vimes,granny,vimes', turn));
    for (const room of rooms) for (const name of ['Nell', 'Vimes', 'Granny']) expect(room.split(`You are ${name}.`)).toHaveLength(2);
    expect(rooms[0]).toContain('Here are Nell, Vimes, Granny, as in "Granny: No."');
    expect(new Set(rooms.map((room) => /Here are (\w+)/.exec(room)![1]))).toEqual(new Set(['Nell', 'Vimes', 'Granny']));
  });

  it('has a few things on their mind about the book they come from, others with every question', () => {
    const told = [0, 1, 2, 3].map((turn) => briefing(prompts, 'vimes', turn).match(/He \w+( aloud)?\./g)!);
    for (const notes of told) expect(notes).toHaveLength(3);
    expect(new Set(told.flat())).toEqual(new Set(['He walks.', 'He counts.', 'He reads aloud.', 'He waits.']));
  });

  it('stands closest to the question, after the manners', () => {
    for (const who of ['granny', 'nell,granny']) {
      const text = briefing(prompts, who);
      expect(text.indexOf('You are Granny.')).toBeGreaterThan(text.indexOf(prompts.guestManners));
    }
  });
});

describe('who answers whom', () => {
  it('is told in words, with what those two make of each other', () => {
    expect(betweenUs(prompts, 'nell,vimes:flat:nell:short,granny:sides:vimes', 'nell,vimes,granny')).toBe(
      [
        '(Between us', '- Nell answers.',
        '- Vimes to Nell, briefly: Nell is wrong, says Vimes. Disagrees at once. (Vimes on Nell: No opinion.)',
        '- Granny to Vimes: Granny is for Nell. Disagrees at once. (Granny on Vimes: Granny thinks nothing of Vimes.)',
        ...['Nell', 'Vimes', 'Granny'].map((who) => `A copy of ${who} goes wrong as a parrot. ${who} sounds like: Three. / One.`), 'Nell first)',
      ].join('\n'),
    );
  });
  it('leaves out who is not there, and says nothing when there is nothing to say', () => {
    expect(betweenUs(prompts, 'nell,granny:flat:nell', 'nell,vimes')).not.toContain('Granny');
    expect(betweenUs({ ...prompts, between: { ...prompts.between, moves: { past: '{who} says something else.' } } }, 'nell,vimes:past:nell', 'nell,vimes')).toContain('\n- Vimes: Vimes says something else.\n');
    for (const cue of [undefined, '', 'nell', 'vimes:knows:nell', 'x:y:z']) expect(betweenUs(prompts, cue, 'nell')).toBe('');
  });
  it('can be a vote, or what one alone makes of another', () => {
    expect(betweenUs(prompts, 'nell:votes,vimes:votes', 'nell,vimes')).toBe('(Between us: Nell, Vimes vote)');
    expect(betweenUs(prompts, 'granny:knows:vimes', 'granny')).toContain('Granny thinks nothing of Vimes.');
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
        else books.push(`${part.wish.put ? '!' : part.wish.off ? '-' : ''}${part.wish.title}/${part.wish.author}@${text.length}`);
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

  it('remembers what was said before, in this talk only', async () => {
    const asked = claude((question) => [`You asked: ${question}`]);
    await answer('Where is Dune?', 't2');
    await answer('And who wrote it?', 't2');
    await answer('Something else', 't3');
    const contents = asked.map((turns) => turns.slice(2).map((t) => t.content));
    expect(contents).toEqual([['Where is Dune?'], ['Where is Dune?', 'You asked: Where is Dune?', 'And who wrote it?'], ['Something else']]);
  });

  it('still knows what was said when the page was loaded again', async () => {
    const said = (who: string, text: string) => ({ who, text, books: [] });
    keep.set('talk', JSON.stringify({ id: 't7', at: 0, past: [{ heard: 'Is Emma any good?', said: [said('vimes', 'No.'), said('granny', 'Yes.')] }, { heard: 'Hello?', said: [], trouble: 'No connection' }] }));
    const asked = claude(() => ['Jane Austen.']);
    await answer('And who wrote it?', 't7');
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
    keep.set('talk', JSON.stringify({ id: 't11', at: 0, past: [{ heard: 'Did you like this?', about: 'book:dune', said: [{ who: 'nell', text: 'Yes.', books: [] }] }] }));
    const asked = claude(() => ['Frank Herbert.']);
    await answer('Who wrote it?', 't11');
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

  it('is told whether it is read or heard, and who is speaking', async () => {
    const asked = claude(() => ['Yes.']);
    await answer('Hello', 't4', { voice: true, persona: 'granny' });
    await answer('Hello', 't4');
    await answer('Hello', 't4', { persona: 'nell,vimes' });
    const told = asked.map(([setting]) => setting.content);
    for (const words of ['You are heard.', 'You are Granny.']) expect(told[0]).toContain(words);
    for (const words of ['You are read.', 'You are Nell.']) expect(told[1]).toContain(words);
    for (const words of ['All of you are read.', 'You are Nell.', 'You are Vimes.']) expect(told[2]).toContain(words);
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

  it('looks into the books they name, and else into those just talked about', () => {
    const numbers = new Map<Id, number>([['dune', 1], ['emma', 2], ['poppie', 3]]);
    expect(closer(home(), numbers, ['Is Dune any good?'])).toContain('A desert planet.');
    expect(closer(home(), numbers, ['Take Dune [b1].', 'Who wrote it?'])).toContain('A desert planet.');
    expect(closer(home(), numbers, ['Hello', 'Anything new?'])).toBe('');
  });
});
