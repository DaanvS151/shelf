import { describe, expect, it } from 'vitest';
import { lettering, Library, names, type Hit } from './library';
import { runOf, type Art, type Item, type Snapshot, type Unit } from './types';
import { sizeOf } from '../lib/geometry';

/** The upright box around a rectangle that was turned about its middle. */
function rotated(x: number, y: number, w: number, h: number, degrees: number): [number, number, number, number] {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  const [halfW, halfH] = [(w * c + h * s) / 2, (h * c + w * s) / 2];
  return [x - halfW, y - halfH, x + halfW, y + halfH];
}

/** A library with only what a test is about. */
const library = (parts: Partial<Snapshot>) =>
  new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me', people: [],
    rooms: [], units: [], authors: [], works: [], series: [], copies: [], items: [], states: [], wishlist: [],
    ...parts,
  });

/** One copy of each book. A title is its own id here, and so is an author's name. */
function books(...list: [title: string, author?: string][]): Partial<Snapshot> {
  const authors = [...new Set(list.flatMap(([, author]) => author ?? []))];
  return {
    authors: authors.map((name) => ({ id: name, name })),
    works: list.map(([title, author]) => ({ id: title, title, authors: author ? [author] : [] })),
    copies: list.map(([title]) => ({ id: `copy of ${title}`, work: title, status: 'on_shelf' })),
  };
}

const where: Item['where'] = { room: 'Study', unit: 'White bookcase', shelf: 'top shelf', spot: '', label: 'A-1' };

describe('search', () => {
  const home = library({
    ...books(
      ['The Hobbit', 'J. R. R. Tolkien'],
      ['The Silmarillion', 'J. R. R. Tolkien'],
      ["L'Étranger", 'Albert Camus'],
      ['Wuthering Heights', 'Emily Brontë'],
      ['Fiela se Kind', 'Dalene Matthee'],
      ['Kringe in ’n bos', 'Dalene Matthee'],
      ['Die Swerfjare van Poppie Nongena', 'Elsa Joubert'],
      ['The Eye of the World', 'Robert Jordan'],
      ['Jonathan Strange & Mr Norrell', 'Susanna Clarke'],
      ['The Lord of the Rings', 'J. R. R. Tolkien'],
      ['Blithe Spirit', 'Noël Coward'],
      ['Smilla’s Sense of Snow', 'Peter Høeg'],
    ),
    series: [
      {
        id: 'wot',
        name: 'The Wheel of Time',
        volumes: [
          { title: 'The Eye of the World', number: 1, work: 'The Eye of the World' },
          { title: 'The Great Hunt', number: 2 },
        ],
      },
      { id: 'lotr', name: 'The Lord of the Rings', volumes: [{ title: 'The Two Towers', number: 2, inside: 'The Lord of the Rings' }] },
    ],
    wishlist: [{ id: 'w1', title: 'Stoner', authors: ['John Williams'] }],
    items: [
      { id: 'i1', kind: 'book', label: 'Treasury of World Masterpieces', shelf: 's', where },
      { id: 'i2', kind: 'book', shelf: 's', where },
      { id: 'i3', kind: 'book', label: 'Jane Austen: Four Novels', text: 'Pride and Prejudice, Sense and Sensibility, Emma, Persuasion', shelf: 's', where },
      { id: 'i4', kind: 'prop', label: 'Hedwig', is: 'Owl', shelf: 's', where },
    ],
  });
  const said = (hit: Hit) => {
    if (hit.kind === 'book') return hit.book.work.title;
    if (hit.kind === 'missing') return `not here: ${hit.volume.title}`;
    return hit.kind === 'wish' ? `wish: ${hit.wish.title}` : `unsure: ${hit.item.label}`;
  };
  const found = (typed: string) => home.search(typed).map(said);

  it.each([
    ['without the article', 'hobbit', 'The Hobbit'],
    ['with the article', 'the hobbit', 'The Hobbit'],
    ['without accents', 'letranger', "L'Étranger"],
    ['with an accent and a typographic apostrophe', 'L’ÉTRANGER', "L'Étranger"],
    ['an accent in the name', 'bronte', 'Wuthering Heights'],
    ['an accent in a short name', 'noel', 'Blithe Spirit'],
    ['a half-typed last word', 'wuthering he', 'Wuthering Heights'],
    ['a typo', 'wuthring heights', 'Wuthering Heights'],
    ['a typo in a name', 'joubart', 'Die Swerfjare van Poppie Nongena'],
    ['surname and title, in any order', 'matthee fiela', 'Fiela se Kind'],
    ['an Afrikaans title', 'fiela se kind', 'Fiela se Kind'],
    ["Afrikaans, 'n as the phone types it", "kringe in 'n bos", 'Kringe in ’n bos'],
    ['Afrikaans, without the apostrophe', 'kringe in n bos', 'Kringe in ’n bos'],
    ['an Afrikaans title without its article', 'swerfjare', 'Die Swerfjare van Poppie Nongena'],
  ])('%s: "%s"', (_what, typed, title) => {
    expect(found(typed)).toEqual([title]);
  });

  it('gives every book by an author for the surname', () => {
    expect(found('matthee').sort()).toEqual(['Fiela se Kind', 'Kringe in ’n bos']);
  });

  it('gives a series by its name, our own volumes before the ones that are not here', () => {
    expect(found('wheel of time')).toEqual(['The Eye of the World', 'not here: The Great Hunt']);
    expect(home.search('great hunt')).toMatchObject([{ kind: 'missing', series: { id: 'wot' }, volume: { number: 2 } }]);
  });

  it('finds a volume that is not here by its author and title together', () => {
    expect(found('jordan great hunt')).toEqual(['not here: The Great Hunt']);
  });

  it('finds a book that nobody confirmed yet by whatever is printed on it, and an ornament by what it is', () => {
    expect(found('persuasion')).toEqual(['unsure: Jane Austen: Four Novels']);
    expect(home.reads('Persuasion', ['Jane Austen'])?.id).toBe('i3');
    expect(home.reads('Persuasion', ['Arlene Dickinson'])).toBeUndefined();
    expect(home.reads('Pride', ['Jane Austen'])).toBeUndefined();
    expect(found('owl')).toEqual(['unsure: Hedwig']);
  });

  it('gives our own volumes of a series in the order they are read', () => {
    const nights = library({
      ...books(['The Third Night'], ['The First Night'], ['The Second Night'], ['Night']),
      series: [{ id: 'n', name: 'Nights', volumes: ['The First Night', 'The Second Night', 'The Third Night'].map((title, n) => ({ title, work: title, number: n + 1 })) }],
    });
    expect(nights.search('night').map((h) => h.kind === 'book' && h.book.work.title)).toEqual(['Night', 'The First Night', 'The Second Night', 'The Third Night']);
  });

  it('puts the title somebody typed in full on top, and leaves out what only looks like it', () => {
    const shelf = library(books(['The Little Prince'], ['The Prince and the Pauper'], ['The Prince'], ['Prints of Paris']));
    expect(shelf.search('the prince').map((h) => h.kind === 'book' && h.book.work.title)[0]).toBe('The Prince');
    expect(shelf.search('prince').map((h) => h.kind === 'book' && h.book.work.title)).not.toContain('Prints of Paris');
  });

  it('gives missing volumes in their order, and not one that seems to stand here', () => {
    const shelf = library({
      ...books(['Going Postal', 'Terry Pratchett']),
      series: [{ id: 'd', name: 'Discworld', volumes: [{ title: 'Mort', number: 4 }, { title: 'Thud!', number: 34 }, { title: 'Going Postal', number: 33, work: 'Going Postal' }, { title: 'Sourcery', number: 5 }, { title: 'Eric', number: 9 }] }],
      items: [{ id: 'i', shelf: 's', kind: 'book', label: 'Thud!', where } as Item],
    });
    const said = (q: string) => shelf.search(q).map((h) => `${h.kind} ${h.kind === 'book' ? h.book.work.title : h.kind === 'missing' ? h.volume.title : h.kind === 'unknown' ? h.item.label : ''}`);
    expect(said('discworld')).toEqual(['book Going Postal', 'unknown Thud!', 'missing Mort', 'missing Sourcery', 'missing Eric']);
    expect(said('thud')).toEqual(['unknown Thud!']);
  });

  it('does not call a book missing that is here and has no series yet', () => {
    const shelf = library({
      ...books(['Going Postal', 'Terry Pratchett'], ['Mort', 'Terry Pratchett']),
      series: [{ id: 'd', name: 'Discworld', volumes: [{ title: 'Mort', number: 4 }, { title: 'Going Postal', number: 33, work: 'Going Postal' }] }],
    });
    expect(shelf.search('mort').map((h) => h.kind)).toEqual(['book']);
  });

  it('gives a side story only for its own name, and a volume of two series once', () => {
    const volumes = [{ title: 'Mort', number: 4 }, { title: 'Troll Bridge', extra: true }];
    const set = library({ series: [{ id: 'd', name: 'Discworld', volumes }, { id: 'death', name: 'Discworld: Death', volumes: [volumes[0]] }] });
    const titles = (query: string) => set.search(query).map((h) => h.kind === 'missing' && h.volume.title);
    expect(titles('discworld')).toEqual(['Mort']);
    expect(titles('troll bridge')).toEqual(['Troll Bridge']);
  });

  it('puts what is on the shelves before the books about a series', () => {
    const { works, copies } = books(['Going Postal']);
    const shelf = library({ works, copies, series: [{ id: 'd', name: 'Discworld', volumes: [{ title: 'Mort', number: 4 }, { title: 'Going Postal', number: 33, work: works![0].id }, { title: 'The Discworld Companion', extra: true }] }] });
    expect(shelf.search('discworld').map(said)).toEqual(['Going Postal', 'not here: Mort', 'not here: The Discworld Companion']);
    expect(shelf.search('discworld companion').map(said)).toEqual(['not here: The Discworld Companion']);
  });

  it('finds wishes, and books on a shelf that nobody has confirmed', () => {
    expect(found('stoner')).toEqual(['wish: Stoner']);
    expect(found('john williams')).toEqual(['wish: Stoner']);
    expect(found('masterpieces')).toEqual(['unsure: Treasury of World Masterpieces']);
  });

  it('gives the pieces of a chess set on one shelf as one find', () => {
    const piece = (id: string, label: string, shelf: string): Item => ({ id, label, shelf, kind: 'prop', order: 0, where: { room: '', unit: '', shelf: '', spot: '', label: '' } });
    const set = library({ items: [piece('1', 'Chess pawn', 'a'), piece('2', 'Chess king', 'a'), piece('3', 'Chess queen', 'a'), piece('4', 'Chess pawn', 'b'), piece('5', 'Owl', 'a')] });
    expect(set.search('chess').map((h) => h.kind === 'unknown' && [h.item.shelf, h.more])).toEqual(expect.arrayContaining([['a', 2], ['b', 0]]));
    expect(set.search('chess')).toHaveLength(2);
    expect(set.search('owl')).toHaveLength(1);
  });

  it('puts a title that begins with what was typed first, whatever it is', () => {
    const shelf = library({
      ...books(['Towers of Midnight', 'Robert Jordan'], ['Midnight’s Children', 'Salman Rushdie'], ['The Robert Jordan Companion']),
      series: [{ id: 'm', name: 'Malazan', volumes: [{ title: 'Midnight Tides', number: 5 }] }],
      items: [{ id: 'i', kind: 'book', label: 'Robert Jordan', shelf: 's', where }, { id: 'j', kind: 'book', label: 'At Midnight', shelf: 's', where }],
      wishlist: [{ id: 'w', title: 'The Midnight Library' }],
    });
    const all = (typed: string) => shelf.search(typed).map(said);
    expect(all('midnight ti')).toEqual(['not here: Midnight Tides', 'Towers of Midnight'].slice(0, all('midnight ti').length));
    expect(all('midnight')).toEqual(['Midnight’s Children', 'wish: The Midnight Library', 'not here: Midnight Tides', 'Towers of Midnight', 'unsure: At Midnight']);
    expect(all('the midnight li')).toEqual(['wish: The Midnight Library']);
    expect(all('robert jordan')).toEqual(['The Robert Jordan Companion', 'Towers of Midnight', 'unsure: Robert Jordan']); // a name on a spine is no title
  });

  it('puts the book itself before the volume it is in, also with its writer beside it', () => {
    const { works, authors, copies } = books(['Jane Austen’s Four Novels', 'Jane Austen'], ['Emma', 'Jane Austen']);
    const shelf = library({ works, authors, copies: [{ ...copies![0], contents: ['Emma'] }, copies![1]] });
    const both = ['Emma', 'Jane Austen’s Four Novels'];
    expect(shelf.search('emma jane austen').map(said)).toEqual(both);
    expect(shelf.search('jane austen emma').map(said)).toEqual(both);
    expect(shelf.search('jane austen four').map(said)).toEqual(['Jane Austen’s Four Novels']);
    expect(shelf.search('jane austen').map(said)).toEqual([...both].reverse());
  });

  it('knows a volume by its spine, also when the name of the series is printed there', () => {
    const shelf = library({
      ...books(['The Great Hunt', 'Robert Jordan']),
      series: [{ id: 'w', name: 'The Wheel of Time', volumes: [{ title: 'The Great Hunt', number: 2, work: 'The Great Hunt' }, { title: 'A Crown of Swords', number: 7 }] }],
      items: [{ id: 'i', kind: 'book', label: 'A Crown of Swords (The Wheel of Time, Book 7)', shelf: 's', where }],
    });
    expect(shelf.search('crown of swords').map(said)).toEqual(['unsure: A Crown of Swords (The Wheel of Time, Book 7)']);
    expect(shelf.reads('A Crown of Swords', ['Robert Jordan'])?.id).toBe('i');
    expect(shelf.reads('The Wheel of Time', ['Robert Jordan'])).toBeUndefined();
    expect(shelf.volumeOn(shelf.items.get('i')!)).toEqual({
      title: 'A Crown of Swords',
      authors: ['Robert Jordan'],
      raw: { source: 'catalog', title: 'A Crown of Swords', authors: ['Robert Jordan'], series: [{ name: 'The Wheel of Time', position: '7' }] },
    });
    expect(shelf.volumeOn({ ...shelf.items.get('i')!, id: 'other' })).toBeUndefined();
  });

  it('doesn’t take half a topic for the title that was typed', () => {
    const two = books(['Mort', 'Terry Pratchett'], ['Romeo and Juliet', 'William Shakespeare']);
    const shelf = library({ ...two, works: [two.works![0], { ...two.works![1], subjects: ['Mortal enemies', 'Drama'] }] });
    const titles = (typed: string) => shelf.search(typed).map((hit) => hit.kind === 'book' && hit.book.work.title);
    expect(titles('mort')).toEqual(['Mort']);
    expect(titles('mortal')).toEqual(['Romeo and Juliet']);
    expect(titles('morta')).toEqual(['Romeo and Juliet']); // nothing goes by that name
    expect(titles('dram')).toEqual(['Romeo and Juliet']);
  });

  it('says why something was found when its title doesn’t show it', () => {
    const { works, authors, copies } = books(['The Iliad and the Odyssey', 'Homer'], ['The Odyssey', 'Homer'], ['Mort', 'Terry Pratchett']);
    const shelf = library({
      authors,
      works: [works![0], works![1], { ...works![2], subtitle: 'A Novel of Death', subjects: ['Fantasy fiction', 'Apprentices'] }],
      copies: [{ ...copies![0], contents: ['The Odyssey'] }, { ...copies![2], publisher: 'Corgi' }],
      series: [{ id: 'd', name: 'Discworld', volumes: [{ title: 'Mort', number: 4, work: 'Mort' }] }],
      items: [
        ...home.data.items,
        { id: 'm', kind: 'book', label: 'Herman Melville: Treasury', text: 'Octopus', shelf: 's', where, question: { candidate: { title: 'Herman Melville: Treasury', authors: ['Herman Melville'], contents: ['Moby Dick'], raw: {} } } },
        { id: 't', kind: 'book', label: 'Thud!', text: 'Terry Pratchett, Corgi', shelf: 's', where },
      ],
    });
    // What is printed on the volume says nothing about the other novels in it.
    const four = books(['Four Novels', 'Jane Austen'], ['Emma', 'Jane Austen'], ['Northanger Abbey', 'Jane Austen']);
    const austen = library({ ...four, copies: [{ ...four.copies![0], text: 'Four Novels, Emma, Northanger Abbey', contents: ['Emma', 'Northanger Abbey'] }] });
    const why = (typed: string) => shelf.search(typed).map((hit) => (hit.kind === 'book' || hit.kind === 'unknown') && hit.why);
    expect(why('odyssey')).toEqual(['In The Iliad and the Odyssey', undefined]);
    expect(why('homer iliad')).toEqual([undefined]);
    expect(austen.search('emma').map((hit) => hit.kind === 'book' && [hit.book.work.title, hit.why])).toEqual([['Emma', 'In Four Novels'], ['Four Novels', 'With Emma in it']]);
    const hobbit = books(['The Hobbit', 'J. R. R. Tolkien']);
    expect(library({ ...hobbit, copies: [{ ...hobbit.copies![0], text: 'JRR TOLKIEN | THE HOBBIT' }] }).search('jrr tolkien')[0]).not.toHaveProperty('why'); // the name shows it
    expect(why('persuasion')).toEqual(['With Persuasion in it']);
    expect(why('austen sense')).toEqual(['With Sense and Sensibility in it']);
    expect(why('moby')).toEqual(['With Moby Dick in it']);
    expect(why('discworld')).toEqual(['Part of Discworld']);
    expect(why('apprentice')).toEqual(['About: Apprentices']);
    expect(why('corgi')).toEqual(['On the spine: Corgi', 'On the spine: Corgi']);
    expect(why('owl')).toEqual(['Owl']);
    expect(home.search('two towers')).toMatchObject([{ why: 'With The Two Towers in it' }]);
    const dim = library({ items: [{ id: 'i', kind: 'book', label: 'A Trip', text: 'A Trip | ???? ?? Bush', shelf: 's', where }] });
    expect(dim.search('bush')).toMatchObject([{ why: 'On the spine: … Bush' }]);
  });

  it.each([
    ['one letter instead of two', 'hobit', 'The Hobbit'],
    ['a letter too many', 'cammus', "L'Étranger"],
    ['a sound written another way', 'nongenna', 'Die Swerfjare van Poppie Nongena'],
    ['two half words', 'poppi swerf', 'Die Swerfjare van Poppie Nongena'],
    ['two letters the wrong way round', 'tolkein hobbit', 'The Hobbit'],
  ])('knows what is meant by %s: "%s"', (_what, typed, title) => {
    expect(home.find(typed)).toMatchObject({ hits: [{ book: { work: { title } } }], perhaps: false });
  });

  it('knows a name in the spelling of another language, also by half', () => {
    const shelf = library(books(['The Idiot', 'Fyodor Dostoevsky'], ['Christy', 'Catherine Marshall'], ['Nemesis', 'Agatha Christie'], ['Night Circus', 'Erin Morgenstern']));
    const all = (typed: string) => shelf.search(typed).map(said);
    for (const typed of ['Dostojevski', 'dostoyevsky', 'Dostojewski', 'dostojew']) expect(all(typed)).toEqual(['The Idiot']);
    expect(all('agatha cristie')).toEqual(['Nemesis']); // and not only Christy, who sounds the same
    expect(all('circe')).toEqual([]);
  });

  it('says so when it only comes close', () => {
    expect(home.find('hobbet').perhaps).toBe(true);
    expect(home.find('apprantice').hits).toEqual([]); // of all the words there are about books, one always comes close
    expect(home.find('hobb').perhaps).toBe(false);
  });

  describe('in somebody’s own words', () => {
    const filler = Array.from({ length: 40 }, (_, n): [string] => [`Volume ${n}`]);
    const { works, copies } = books(['The Curious Incident'], ['To Kill a Mockingbird'], ['Long Titles'], ...filler);
    const told: Record<string, object> = {
      'The Curious Incident': { about: 'This is a mystery story. Christopher does not like strangers. When he decides to find out who killed the dog of the neighbours, his story becomes far more complicated than he could ever have predicted.', subjects: ['Autism'] },
      'Long Titles': { about: 'A life in letters, about the war and what came after.' },
    };
    const shelf = library({ works: works!.map((work, n) => ({ ...work, ...(told[work.title] ?? { about: n % 2 ? 'War at sea.' : 'A life on land.' }) })), copies });
    const found = (typed: string) => shelf.find(typed);

    it('finds the book that most of the words are about, and shows where it says so', () => {
      expect(found('dogs autism')).toMatchObject({ perhaps: true, hits: [{ book: { work: { title: 'The Curious Incident' } }, why: '… who killed the dog of the neighbours, his story becomes far more …' }] });
      expect(found('that book about a boy with autism and the dog').hits).toHaveLength(1);
      expect(found('mock bird').hits).toMatchObject([{ book: { work: { title: 'To Kill a Mockingbird' } } }]);
    });

    it('finds somebody who is in a story by one word', () => {
      expect(found('christopher')).toMatchObject({ perhaps: true, hits: [{ why: '… a mystery story. Christopher does not like strangers. When he decides to …' }] });
    });

    it('says nothing when the words stand in many books', () => {
      expect(found('war').hits).toEqual([]);
      expect(found('war and life').hits).toEqual([]);
      expect(found('autism submarine').hits).toEqual([]);
    });

    it('leaves it at that when a title has the words', () => {
      expect(found('curious')).toMatchObject({ perhaps: false, hits: [{ kind: 'book' }] });
      expect(shelf.search('dogs autism')).toEqual([]);
    });
  });

  it('says nothing for nothing, and for what is not there', () => {
    expect(found('')).toEqual([]);
    expect(found('  ')).toEqual([]);
    expect(found('?!')).toEqual([]);
    expect(found('hobbit camus')).toEqual([]);
  });

  it('takes the letters of an ordinary keyboard for ø, æ and ß', () => {
    expect(found('hoeg')).toEqual(['Smilla’s Sense of Snow']);
  });

  it('takes "and" for "&"', () => {
    expect(found('jonathan strange and mr norrell')).toEqual(['Jonathan Strange & Mr Norrell']);
  });

  it('takes initials typed as one word', () => {
    expect(found('jrr tolkien')).toHaveLength(3);
  });

  it('finds a volume by its title inside our one-volume edition', () => {
    expect(found('two towers')).toEqual(['The Lord of the Rings']);
  });
});

describe('the list of titles', () => {
  const sorted = (...titles: string[]) => library(books(...titles.map((t) => [t] as [string]))).owned.map((b) => b.work.title);

  it('goes by the first real word, whatever the language or the accents', () => {
    expect(
      sorted('The Hobbit', 'Die Swerfjare van Poppie Nongena', "'n Droë wit seisoen", 'A Memory of Light', 'Émile', 'Het Achterhuis', 'Dune', 'Anathem', '’n Vurk in die pad'),
    ).toEqual(['Het Achterhuis', 'Anathem', "'n Droë wit seisoen", 'Dune', 'Émile', 'The Hobbit', 'A Memory of Light', 'Die Swerfjare van Poppie Nongena', '’n Vurk in die pad']);
  });

  it('knows ‘n with the wrong quote', () => {
    expect(sorted('Dune', '‘n Droë wit seisoen', 'Anathem')).toEqual(['Anathem', '‘n Droë wit seisoen', 'Dune']);
  });

  it('has a book once, however many copies there are, and leaves out what we only wish for', () => {
    const { works, copies } = books(['Dune'], ['Stoner']);
    const home = library({ works, copies: [copies![0], { ...copies![0], id: 'second' }] });
    expect(home.owned.map((b) => [b.work.title, b.copies.length])).toEqual([['Dune', 2]]);
  });
});

it('sorts the titles once, however often they are asked for', () => {
  const home = library(books(['The Hobbit'], ['Emma']));
  expect(home.owned).toBe(home.owned);
});

it('takes all volumes for the run of a series nobody numbered', () => {
  const [loose, first] = [{ title: 'The Iliad', extra: true }, { title: 'Dune', number: 1 }];
  expect(runOf({ id: 's', name: 'Epic Cycle', volumes: [loose] })).toEqual([loose]);
  expect(runOf({ id: 's', name: 'Dune', volumes: [loose, first] })).toEqual([first]);
});

it('writes the names under a title', () => {
  expect(names([])).toBe('');
  expect(names(['Terry Pratchett'])).toBe('Terry Pratchett');
  expect(names(['Terry Pratchett', 'Neil Gaiman'])).toBe('Terry Pratchett & Neil Gaiman');
  expect(names(['Homer', 'Virgil', 'Ovid'])).toBe('Homer and 2 others');
});

describe('the list of writers', () => {
  it('goes by surname, with their books, and the books without a name apart', () => {
    const { known, nameless } = library(books(['Emma', 'Jane Austen'], ['Strength to Love', 'Martin Luther King Jr.'], ['Persuasion', 'Jane Austen'], ['The Hobbit', 'J. R. R. Tolkien'], ['Beowulf'])).writers;
    expect(known.map((w) => [w.author.name, w.books.length])).toEqual([['Jane Austen', 2], ['Martin Luther King Jr.', 1], ['J. R. R. Tolkien', 1]]);
    expect(nameless.map((b) => b.work.title)).toEqual(['Beowulf']);
  });
});

describe('one book', () => {
  const unit: Unit = {
    id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280,
    compartments: [{ id: 's', label: 'A-1', name: 'top shelf', polygon: [[0, 0], [800, 0], [800, 330], [0, 330]] }],
  };

  it('inside a collected volume is ours too, and stands where the volume stands', () => {
    const { authors, works } = books(['The Complete Novels', 'Jane Austen'], ['Emma', 'Jane Austen'], ['Persuasion', 'Jane Austen']);
    const home = library({
      authors,
      works,
      rooms: [{ id: 'r', name: 'Study' }],
      units: [unit],
      copies: [{ id: 'c', work: 'The Complete Novels', status: 'on_shelf', contents: ['Emma', 'Persuasion'] }],
      items: [{ id: 'i', copy: 'c', kind: 'book', shelf: 's', where }],
    });
    expect(home.book('Emma')).toMatchObject({ byline: 'Jane Austen', copies: [{ id: 'c' }], places: [{ id: 'i' }] });
    expect(home.booksBy('Jane Austen')).toHaveLength(3);
    expect(home.shelves.get('s')).toMatchObject({ room: { name: 'Study' }, unit: { name: 'White bookcase' } });
  });

  it('has one cover, that of our own copy on the shelf; a binding of a whole set is nobody’s, and another copy has its own', () => {
    const list = books(['Dune'], ['Emma'], ['Persuasion'], ['Ulysses']);
    const works = list.works!.map((w) => (w.id === 'Persuasion' ? w : { ...w, cover: `catalogue ${w.id}` }));
    const copy = (id: string, work: string, front?: string) => ({ id, work, front, status: 'on_shelf' as const });
    const home = library({
      works,
      rooms: [{ id: 'r', name: 'Study' }],
      units: [unit],
      copies: [copy('lent', 'Dune', 'old'), copy('here', 'Dune', 'new'), copy('e', 'Emma', 'set'), copy('p', 'Persuasion', 'set'), copy('u', 'Ulysses')],
      items: [{ id: 'i', copy: 'here', kind: 'book', shelf: 's', where }],
    });
    expect(home.book('Dune')).toMatchObject({ front: 'new', fronts: ['old', 'new'] });
    expect(['Emma', 'Persuasion', 'Ulysses'].map((id) => home.book(id)?.front)).toEqual(['catalogue Emma', undefined, 'catalogue Ulysses']);
    expect(home.book('Emma')?.fronts).toEqual([undefined]);
  });

  it('as it was printed is as wide as its spine, not as what the photo showed next to it', () => {
    const shown = (item: Partial<Item>, art: Partial<Art>) =>
      library({
        ...books(['Dune']),
        copies: [{ id: 'c', work: 'Dune', status: 'on_shelf', art: { spine: 'art/1.webp', finish: 'matt', ...art } }],
        items: [{ id: 'i', copy: 'c', kind: 'book', shelf: 's', where, ...item }],
      }).items.get('i')!;
    // The left half of what was measured is the spine.
    const half: Partial<Art> = { share: [0, 0.5] };
    expect(shown({ box: [100, 50, 160, 250] }, {}).box).toEqual([100, 50, 160, 250]);
    expect(shown({ box: [100, 50, 160, 250] }, half).box).toEqual([100, 50, 130, 250]);
    expect(shown({ box: [100, 50, 160, 250], front: true }, half)).toMatchObject({ box: [100, 50, 130, 250], front: undefined });
    expect(shown({ box: [100, 190, 300, 250], flat: true }, half).box).toEqual([100, 220, 300, 250]);

    const leaning = shown({ box: rotated(130, 150, 60, 200, 20), lean: 20 }, half);
    rotated(130 - 15 * Math.cos(Math.PI / 9), 150 - 15 * Math.sin(Math.PI / 9), 30, 200, 20).forEach((at, n) => expect(leaning.box![n]).toBeCloseTo(at, 6));
    expect(sizeOf(leaning)[0]).toBeCloseTo(30, 6);
    expect(sizeOf(leaning)[1]).toBeCloseTo(200, 6);
  });

  it('has a reading for each person', () => {
    const states = [
      { user: 'me', work: 'Dune', rating: 5 },
      { user: 'you', work: 'Dune', rating: 2 },
    ];
    const home = library({ ...books(['Dune']), states });
    expect(home.reading('Dune')?.rating).toBe(5);
    expect(home.reading('Dune', 'you')?.rating).toBe(2);
    expect(home.reading('Emma')).toBeUndefined();
  });
});

it('knows on which shelf most of a series stands', () => {
  const parts = books(['One'], ['Two'], ['Three']);
  const home = library({
    ...parts,
    series: [{ id: 'trio', name: 'Trio', volumes: ['One', 'Two', 'Three', 'Four'].map((title, n) => ({ title, number: n + 1, work: n < 3 ? title : undefined })) }],
    items: ['One', 'Two', 'Three'].map((title, n) => ({ id: title, kind: 'book', shelf: n ? 'low' : 'high', where, copy: `copy of ${title}` })),
  });
  expect(home.besides('trio')).toMatchObject({ shelf: 'low', volumes: [{ number: 2 }, { number: 3 }] });
  expect(home.besides('another')).toBeUndefined();
});

describe('what needs doing', () => {
  it('names the books that are away or have no place yet, those without a place first', () => {
    const parts = books(['Dune'], ['Emma'], ['Kim'], ['Ulysses'], ['Hamlet']);
    const status = ['on_shelf', 'out', 'lent', 'on_shelf', 'missing'] as const;
    const home = library({
      ...parts,
      copies: parts.copies!.map((copy, n) => ({ ...copy, status: status[n] })),
      items: [{ id: 'i', kind: 'book', shelf: 's', where, copy: 'copy of Dune' }],
    });
    expect(home.aside.map((c) => c.work)).toEqual(['Ulysses', 'Kim', 'Emma']);
  });

  it('knows what I am in the middle of and what comes next, and leaves out what others read or what is gone', () => {
    const home = library({
      ...books(['Dune'], ['Emma'], ['Saturday']),
      states: [
        { user: 'me', work: 'Dune', status: 'reading' },
        { user: 'me', work: 'Emma', status: 'want' },
        { user: 'somebody', work: 'Saturday', status: 'reading' },
        { user: 'me', work: 'Given away', status: 'reading' },
      ],
    });
    expect(home.underway.map((b) => b.work.title)).toEqual(['Dune']);
    expect(home.wanted.map((b) => b.work.title)).toEqual(['Emma']);
  });

  it('keeps open questions, unread spines and ornaments apart', () => {
    const home = library({
      ...books(['Dune']),
      items: [
        { id: 'known', copy: 'copy of Dune', kind: 'book', shelf: 's', where },
        { id: 'asked', label: 'Emma?', kind: 'book', shelf: 's', where, question: { confidence: 0.6 } },
        { id: 'blank', kind: 'book', shelf: 's', where },
        { id: 'owl', kind: 'prop', shelf: 's', where },
      ],
    });
    expect(home.questions.map((i) => i.id)).toEqual(['asked']);
    expect(home.unread.map((i) => i.id)).toEqual(['asked', 'blank']); // with a question it has no name yet either
    expect(home.itemsOn('s').map((i) => home.titleOf(i))).toEqual(['Dune', 'Emma?', 'Not recognised yet', 'Ornament']);
  });

  it('knows what is lent out', () => {
    const { works, copies } = books(['Dune'], ['Emma']);
    const home = library({ works, copies: [copies![0], { ...copies![1], status: 'lent', loan: { to: 'the neighbours', since: '2026-12-01' } }] });
    expect(home.lent.map(({ book, copy }) => [book.work.title, copy.loan?.to])).toEqual([['Emma', 'the neighbours']]);
  });

  it('lists series with gaps, nearly complete ones first; side stories are no gap', () => {
    const volumes = (have: number, of: number, extra?: string) => [
      ...Array.from({ length: of }, (_, n) => ({ title: `Part ${n + 1}`, number: n + 1, work: n < have ? 'Dune' : undefined })),
      ...(extra ? [{ title: extra, extra: true }] : []),
    ];
    const home = library({
      ...books(['Dune']),
      series: [
        { id: 'begun', name: 'Begun', volumes: volumes(1, 9) },
        { id: 'nearly', name: 'Nearly', volumes: volumes(4, 5, 'A map') },
        { id: 'whole', name: 'Whole', volumes: volumes(3, 3, 'A short story') },
        { id: 'none', name: 'None', volumes: volumes(0, 3) },
      ],
    });
    expect(home.gaps.map((g) => [g.series.id, g.have, g.missing.map((v) => v.title)])).toEqual([
      ['nearly', 4, ['Part 5']],
      ['begun', 1, ['Part 2', 'Part 3', 'Part 4', 'Part 5', 'Part 6', 'Part 7', 'Part 8', 'Part 9']],
    ]);
  });
});

describe('a bookcase that is only half known', () => {
  const shelf = (id: string) => ({ id, label: id, name: id, polygon: [] });
  const unit: Unit = { id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 990, depth: 280, compartments: ['known', 'few', 'many', 'empty', 'guessed', 'things'].map(shelf) };
  const spines = (on: string, count: number, more: Partial<Item> = {}): Item[] => Array.from({ length: count }, (_, n) => ({ id: `${on}-${n}-${more.kind ?? ''}${more.copy ?? ''}`, kind: 'book', shelf: on, where, ...more }));
  const named = books(['Dune'], ['Emma']);
  const home = library({
    ...named,
    copies: [{ ...named.copies![0], sure: 1 }, { ...named.copies![1], sure: 0.7 }],
    units: [unit],
    items: [
      ...spines('known', 1, { copy: 'copy of Dune', far: true }),
      ...spines('few', 2),
      ...spines('many', 3, { far: true }), ...spines('many', 1, { question: { why: 'It says so' } }), ...spines('many', 4, { kind: 'prop' }),
      ...spines('guessed', 1, { copy: 'copy of Emma', far: true }), ...spines('guessed', 1, { far: true }),
      ...spines('things', 1, { far: true, kind: 'prop' }),
    ],
  });

  it('says where a photo from a distance has nothing to spoil', () => {
    expect(unit.compartments.filter((c) => home.isGuess(c.id)).map((c) => c.id)).toEqual(['empty', 'guessed']);
  });
});

describe('a series', () => {
  const jordan = ['Robert Jordan'];
  const wheel = library({
    ...books(['The Eye of the World', 'Robert Jordan'], ['The Great Hunt', 'Robert Jordan'], ['The Hollow / The Moving Finger / Three Act Tragedy', 'Agatha Christie'], ['Nemesis', 'Agatha Christie']),
    works: [
      ...books(['The Eye of the World', 'Robert Jordan'], ['The Great Hunt', 'Robert Jordan'], ['The Hollow / The Moving Finger / Three Act Tragedy', 'Agatha Christie'], ['Nemesis', 'Agatha Christie']).works!,
      { id: 'light', title: 'A Memory of Light', authors: ['Robert Jordan', 'Brandon Sanderson'] },
    ],
    authors: ['Robert Jordan', 'Brandon Sanderson', 'Agatha Christie'].map((name) => ({ id: name, name })),
    copies: [
      { id: 'c1', work: 'The Eye of the World', status: 'lent', loan: { to: 'Anna', since: '2026-01-01' } },
      { id: 'c2', work: 'The Great Hunt', status: 'on_shelf', language: 'af' },
      { id: 'c3', work: 'The Hollow / The Moving Finger / Three Act Tragedy', status: 'on_shelf' },
      { id: 'c4', work: 'Nemesis', status: 'on_shelf' },
      { id: 'c5', work: 'light', status: 'on_shelf' },
    ],
    states: [{ user: 'me', work: 'Nemesis', notes: 'Read this one in the garden' }],
    items: [{ id: 'crown', kind: 'book', shelf: 's', where, label: 'A Crown of Swords (The Wheel of Time, Book 7)' }],
    series: [
      {
        id: 'wot',
        name: 'The Wheel of Time',
        volumes: [
          { title: 'The Eye of the World', number: 1, work: 'The Eye of the World' },
          { title: 'The Great Hunt', number: 2, work: 'The Great Hunt' },
          { title: 'Lord of Chaos', number: 6 },
          { title: 'A Crown of Swords', number: 7 },
          { title: 'The Gathering Storm', number: 12, authors: ['Robert Jordan', 'Brandon Sanderson'] },
          { title: 'A Memory of Light', number: 14, work: 'light' },
          { title: 'The World of the Wheel', extra: true },
        ],
      },
      { id: 'marple', name: 'Miss Marple', volumes: [{ title: 'The Moving Finger', number: 3 }, { title: 'A Murder Is Announced', number: 4 }, { title: 'Nemesis', number: 11, work: 'Nemesis' }] },
    ],
  });
  const [wot, marple] = wheel.data.series;

  it('misses nothing that is probably at home, on a spine or in a volume', () => {
    expect(wheel.gaps.map(({ series, have, missing }) => [series.id, have, missing.map((v) => v.number)])).toEqual([['wot', 3, [6, 12]], ['marple', 1, [4]]]);
    expect([...wheel.stock(wot).probably].map(([v, sign]) => [v.number, sign.item?.id])).toEqual([[7, 'crown']]);
    expect([...wheel.stock(marple).probably].map(([v, sign]) => [v.number, sign.copy?.id])).toEqual([[3, 'c3']]);
  });

  it('never misses a title that is a part of a title of ours', () => {
    const parts = wheel.owned.flatMap((b) => b.work.title.split(' / '));
    expect(wheel.gaps.flatMap((g) => g.missing).filter((v) => parts.includes(v.title))).toEqual([]);
  });

  it('is by whoever wrote all we have of it, unless a volume says otherwise', () => {
    expect(wheel.writersOf(wot)).toEqual(jordan);
    expect(wheel.writersOf(wot, wot.volumes[2])).toEqual(jordan);
    expect(wheel.writersOf(wot, wot.volumes[4])).toEqual(['Robert Jordan', 'Brandon Sanderson']);
  });

  it.each(['wheel of time 6', 'Wheel of Time, book 6', 'the wheel of time #6', 'deel 6 van wheel of time', 'book 6 of the wheel of time'])('gives the volume for "%s"', (typed) => {
    expect(wheel.find(typed)).toMatchObject({ certain: true, hits: [{ kind: 'missing', volume: { title: 'Lord of Chaos' } }] });
  });

  it('gives a volume by its number too when it is ours, or may be', () => {
    expect(wheel.find('wheel of time 2').hits).toMatchObject([{ kind: 'book', book: { work: { title: 'The Great Hunt' } }, why: 'Number 2 of The Wheel of Time' }]);
    expect(wheel.find('wheel of time 7').hits).toMatchObject([{ kind: 'unknown', item: { id: 'crown' } }]);
    expect(wheel.find('miss marple 3').hits).toMatchObject([{ kind: 'book', why: 'Probably with The Moving Finger in it', holds: { volume: { number: 3 } } }]);
    expect(wheel.find('wheel of time 99').certain).toBeUndefined();
  });

  it('is known when only its name was typed, not when a word of it was', () => {
    expect(wheel.find('wheel of ti').series?.id).toBe('wot');
    expect(wheel.find('miss marple').series?.id).toBe('marple');
    expect(wheel.find('world').series).toBeUndefined();
  });

  it.each([
    ['afrikaans', 'The Great Hunt', 'In Afrikaans'],
    ['anna', 'The Eye of the World', 'Lent to Anna'],
    ['lent to anna', 'The Eye of the World', 'Lent to Anna'],
    ['garden', 'Nemesis', 'Your note: Read this one in the garden'],
  ])('finds "%s" in what is known of our own books', (typed, title, why) => {
    expect(wheel.search(typed)).toMatchObject([{ kind: 'book', book: { work: { title } }, why }]);
  });

  it('is known by its first letters, and by its name when there is no such number', () => {
    expect(wheel.find('wot').series?.id).toBe('wot');
    expect(wheel.find('wheel of time 99').series?.id).toBe('wot');
    expect(wheel.find('catch 22').hits).toEqual([]);
  });

  it('is not taken from the first letters of a word', () => {
    const chronicle = library({ ...books(['The Name of the Wind', 'Patrick Rothfuss'], ['King Lear', 'William Shakespeare']), series: [{ id: 'kk', name: 'The Kingkiller Chronicle', volumes: [{ title: 'The Name of the Wind', number: 1, work: 'The Name of the Wind' }] }] });
    expect(chronicle.find('king').series).toBeUndefined();
    expect(chronicle.find('k').series).toBeUndefined();
    expect(chronicle.find('kingk').hits).toHaveLength(1);
    expect(chronicle.find('kingkiller').series?.id).toBe('kk');
  });
});

describe('what a spine says', () => {
  it('is what is printed on it, not what was told about it', () => {
    expect(lettering("NA 'N PLAAS | second, smaller line under it | dark logo right")).toEqual(["NA 'N PLAAS"]);
    expect(lettering('BRENT WEEKS | Orbit logo | small teal square picture')).toEqual(['BRENT WEEKS', 'Orbit']);
    expect(lettering('orange title of four lines; Robert Jordan in white; grey armour')).toEqual(['Robert Jordan']);
    expect(lettering('two spaced capital words of 5 + 5 letters | paradiso')).toEqual(['paradiso']);
    expect(lettering('signpost and yellow globe on teal | VINTAGE at the foot | BRENT WEEKS white on black')).toEqual(['VINTAGE', 'BRENT WEEKS']);
    expect(lettering('The Woman in White')).toEqual(['The Woman in White']);
  });

  it('is not searched for one letter, and words that were joined are found', () => {
    const { copies, ...rest } = books(['The Da Vinci Code', 'Dan Brown']);
    const home = library({ ...rest, copies: copies!.map((c) => ({ ...c, text: 'Corgi 0-552-14951-X' })) });
    expect(home.search('x')).toEqual([]);
    expect(home.search('corgi')).toHaveLength(1);
    expect(home.search('davinci code')).toHaveLength(1);
  });
});
