import { describe, expect, it, vi } from 'vitest';
import type { Verdict } from '../api';
import { Library } from '../data/library';
import type { Copy, Item } from '../data/types';
import { inGroups, inOrder, renew, seenThroughLens, summary, tell, tellAll } from './verdict';

// The pieces that write a place also draw links; nobody taps one here.
vi.mock('./router', () => ({ go: () => {}, goBack: () => {}, carriedAs: () => 'spine', reducedMotion: () => true }));

const onShelf = (copy: string, where: Partial<Item['where']> = {}): Item => ({
  id: `item of ${copy}`, copy, kind: 'book', shelf: 's',
  where: { room: 'Study', unit: 'White bookcase', shelf: 'middle section, third shelf from the top', spot: '', label: 'A-1', ...where },
});

function library(copies: Copy[], items: Item[]) {
  return new Library({
    format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], authors: [],
    works: [{ id: 'dune', title: 'Dune' }, { id: 'novels', title: 'The Complete Novels' }, { id: 'emma', title: 'Emma' }],
    series: [], states: [], wishlist: [], copies, items,
  });
}
const dune = (more: Partial<Copy> = {}): Copy => ({ id: 'c1', work: 'dune', status: 'on_shelf', ...more });
const seen = (verdict: Verdict['verdict'], more: Partial<Verdict> = {}): Verdict => ({ title: 'Dune', authors: ['Frank Herbert'], confidence: 0.9, verdict, ...more });
const said = (text: string) => text.replace(/\s+/g, ' ').trim();
const none = library([], []);

describe('a book we have', () => {
  it('is somewhere: short on the screen, whole aloud', () => {
    const told = tell(seen('have', { copies: ['c1'] }), library([dune()], [onShelf('c1')]));
    expect(told).toMatchObject({ head: 'You have it', line: 'Study · middle, 3rd shelf', tone: 'have' });
    expect(said(told.say)).toBe("You have Dune. It's in the study, middle section, third shelf from the top.");
  });

  it.each([
    ["Grandma's room", "It's in Grandma's room,"],
    ['The attic', "It's in The attic,"],
    ['My study', "It's in My study,"],
    ['Hall', "It's in the hall,"],
  ])('stands in a room with a name of its own: %s', (room, words) => {
    expect(tell(seen('have', { copies: ['c1'] }), library([dune()], [onShelf('c1', { room })])).say).toContain(words);
  });

  it('twice is worth knowing in a shop', () => {
    const told = tell(seen('have', { copies: ['c1', 'c2'] }), library([dune(), dune({ id: 'c2' })], [onShelf('c1')]));
    expect(told.head).toBe('You have 2 copies');
    expect(said(told.say)).toMatch(/^You have Dune\. You have 2 copies\. It's in the study/);
  });

  it('is another edition when both have a number, and the numbers differ', () => {
    const line = (isbn: string | undefined, book: Verdict['book']) => tell(seen('have', { copies: ['c1'], book }), library([dune({ isbn })], [onShelf('c1')])).line;
    expect(line('9780441172719', { isbn: '9780441013593' })).toBe('Yours is another edition · Study · middle, 3rd shelf');
    expect(line('9780441172719', { isbn: '0-441-17271-7' })).toBe('Study · middle, 3rd shelf');
    expect(line(undefined, { isbn: '9780441013593' })).toBe('Study · middle, 3rd shelf');
    expect(line('9780441172719', undefined)).toBe('Study · middle, 3rd shelf');
  });

  it('that has no place is still ours', () => {
    expect(said(tell(seen('have', { copies: ['c1'] }), library([dune()], [])).say)).toBe('You have Dune.');
  });

  it('inside a collection is named with the collection', () => {
    const told = tell(seen('inside', { title: 'Emma', copies: ['c1'] }), library([dune({ work: 'novels', contents: ['emma'] })], [onShelf('c1')]));
    expect(told).toMatchObject({ head: 'You have it in a collection', line: 'The Complete Novels · Study · middle, 3rd shelf', tone: 'have' });
    expect(said(told.say)).toBe("You already have this, inside The Complete Novels. It's in the study, middle section, third shelf from the top.");
  });

  it('that is lent, and lost its place, is with somebody', () => {
    const lent = dune({ status: 'lent', loan: { to: 'the neighbours', since: '2024-03-03' } });
    expect(said(tell(seen('have', { copies: ['c1'] }), library([lent], [])).say)).toBe("You have Dune. It's lent to the neighbours, 3 Mar 2024.");
  });

  it('that is lent is with somebody, not on the shelf it came from', () => {
    const lent = dune({ status: 'lent', loan: { to: 'the neighbours', since: '2024-03-03' } });
    const told = tell(seen('have', { copies: ['c1'] }), library([lent], [onShelf('c1')]));
    expect(told.line).toBe('Lent to the neighbours, 3 Mar 2024');
    expect(said(told.say)).toBe("You have Dune. It's lent to the neighbours, 3 Mar 2024.");
  });

  it('in a place with only one shelf is in that place', () => {
    const told = tell(seen('have', { copies: ['c1'] }), library([dune()], [onShelf('c1', { unit: 'Bedside table', shelf: '' })]));
    expect(told.line).toBe('Study · Bedside table');
    expect(said(told.say)).toBe("You have Dune. It's in the study, Bedside table.");
  });
});

describe('a book we do not have', () => {
  const series = { name: 'Dune', number: 3, have: [1, 2], missing: [3], of: 6 };

  it('may fill a gap', () => {
    const told = tell(seen('missing', { title: 'Children of Dune', series }), none);
    expect(told).toMatchObject({ head: 'Fills a gap in a series', line: 'No. 3 of Dune. You have numbers 1 and 2', tone: 'gap' });
    expect(said(told.say)).toBe("You don't have this one, and it fills a gap in a series. It's number 3 of Dune. You have numbers 1 and 2.");
  });

  it('may be half a volume, or have none', () => {
    expect(tell(seen('missing', { series: { ...series, number: 2.5 } }), none).line).toBe('No. 2.5 of Dune. You have numbers 1 and 2');
    expect(tell(seen('new', { series: { name: 'Dune', have: [null] } }), none).line).toBe('Part of Dune');
    expect(tell(seen('new', { series: { name: 'Dune', number: null, position: '4', have: [] } }), none).line).toBe('No. 4 of Dune');
    expect(tell(seen('missing', { series: { ...series, have: [null, 1] } }), none).line).toBe('No. 3 of Dune. You have number 1');
  });

  it('may be on the wish list', () => {
    expect(tell(seen('wished'), none)).toMatchObject({ head: 'On your wish list', tone: 'wish', say: "Dune is on your wish list. You don't have it yet." });
  });

  it('may just be new', () => {
    expect(tell(seen('new'), none)).toEqual({ head: 'Not in your library', line: undefined, tone: 'new', say: "You don't have Dune." });
    expect(said(tell(seen('new', { title: 'Dune Messiah', series: { ...series, number: 2 } }), none).say)).toBe("You don't have Dune Messiah. It's number 2 of Dune.");
  });
});

describe('a whole shelf in a shop', () => {
  const ours = library([dune()], [onShelf('c1')]);
  const have = seen('have', { copies: ['c1'] });
  const gap = (title: string) => seen('missing', { title });

  it('starts with what somebody would want to buy', () => {
    const books = [have, seen('new', { title: 'A' }), seen('wished', { title: 'B' }), gap('C'), seen('new', { title: 'D' })];
    expect(inOrder(books, ours).map((b) => b.verdict.title)).toEqual(['C', 'B', 'A', 'D', 'Dune']);
    expect(inGroups(books, ours)).toEqual({ first: [3, 2, 1, 4], ours: [0] });
  });

  it('is told in a few sentences', () => {
    expect(tellAll([have, seen('new', { title: 'A' }), seen('wished', { title: 'Stoner' }), gap('Mort')], ours)).toBe(
      'I see 4 books. Mort would fill a gap in a series. Stoner is on your wish list. You don\'t have A. You have Dune.',
    );
    expect(tellAll([gap('Mort'), gap('Sourcery'), seen('new', { title: 'A' })], ours)).toBe("I see 3 books. Mort and Sourcery would fill gaps in your series. You don't have any of them.");
    expect(tellAll([have, have, seen('new', { title: 'A' })], ours)).toBe("I see 3 books. You don't have A. You have the other 2.");
    expect(tellAll([have, have], ours)).toBe('I see 2 books. You have them all.');
  });

  it('is not read out title by title', () => {
    expect(tellAll(['Mort', 'Sourcery', 'Equal Rites', 'Wyrd Sisters', 'Pyramids'].map(gap), ours)).toContain('Mort, Sourcery, Equal Rites and 2 more would fill gaps in your series.');
  });

  it('of one book is that book', () => {
    expect(tellAll([gap('Mort')], ours)).toBe(tell(gap('Mort'), ours).say);
  });
});

/** A spine that nobody has recognised. */
const unread = (id: string, label?: string, more: Partial<Item> = {}): Item => ({ ...onShelf(id, { room: 'Loft', shelf: 'top shelf' }), id, copy: undefined, label, ...more });

describe('a book that may be ours after all', () => {
  const other = seen('new', { title: 'Emma', authors: ['Jane Austen'] });

  it('is, when a spine reads like it, in whatever order', () => {
    const ours = library([], [unread('i1', 'Herman Melville: Treasury of World Masterpieces')]);
    expect(tell(seen('new', { title: 'Treasury of World Masterpieces: Herman Melville', authors: ['Herman Melville'] }), ours)).toMatchObject({ head: 'You probably have it', item: 'i1' });
  });

  it('is, when it stands on the spine or inside a book we call something else', () => {
    const ours = library([dune({ work: 'novels', text: 'JANE AUSTEN | Emma and Other Stories', contents: ['dune'] })], [onShelf('c1')]);
    for (const title of ['Emma and Other Novels', 'Emma', 'Dune']) expect(tell(seen('new', { title, authors: [] }), ours), title).toMatchObject({ head: 'You probably have it', line: 'Yours is called The Complete Novels · Study · middle, 3rd shelf', copy: { id: 'c1' } });
  });

  it('is never said not to be here while a spine gives only the name of its writer', () => {
    const told = tell(other, library([], [unread('i1', 'JANE AUSTEN')]));
    expect(told).toMatchObject({ head: 'Not found in your library', hint: 'i1', doubt: 'But a spine at home says only “JANE AUSTEN”: Loft · top shelf' });
    expect(told.say).toContain('As far as I know');
  });

  it.each([
    ['Fairy Tales', 'Hans Christian Andersen', 'The Complete Brothers Grimm Fairy Tales'],
    ['Oscar Wilde', 'Richard Ellmann', 'Oscar Wilde: Collected Works'],
    ['The Hunting Party', 'Lucy Foley', 'Elie Wiesel | The Hunting Party'],
  ])('%s by %s is not said to be “%s”, but that spine is pointed out', (title, author, spine) => {
    const told = tell(seen('new', { title, authors: [author] }), library([], [unread('i1', spine)]));
    expect(told).toMatchObject({ head: 'Not found in your library', tone: 'new', hint: 'i1', doubt: `But a spine at home says “${spine}”: Loft · top shelf` });
  });

  it('is not the collected work of just anybody', () => {
    const ours = library([], [unread('i1', 'Collected works: Brent Weeks'), unread('i2', 'The Collected Works')]);
    for (const authors of [['Flannery O’Connor'], ['Kahlil Gibran'], []]) {
      const told = tell(seen('new', { title: 'The Collected Works', authors }), ours);
      expect(told.head, authors[0]).toBe('Not found in your library');
      expect(told.hint).toBeUndefined();
    }
    expect(tell(seen('new', { title: 'Collected Works', authors: ['Brent Weeks'] }), ours)).toMatchObject({ head: 'You probably have it', item: 'i1' });
  });

  it('is not known by the name of its writer alone', () => {
    const told = tell(seen('new', { title: 'Stephen King', authors: ['Stephen King'] }), library([], [unread('i1', 'STEPHEN KING')]));
    expect(told).toMatchObject({ head: 'Not found in your library', doubt: 'But a spine at home says only “STEPHEN KING”: Loft · top shelf' });
  });

  it('is a volume of somebody’s work when only the writer could be read', () => {
    const orwell = seen('new', { title: 'George Orwell', authors: ['George Orwell'] });
    expect(tell(orwell, library([], [unread('i1', 'George Orwell: Novels')]))).toMatchObject({ head: 'You probably have it', item: 'i1' });
  });

  it('may be about a writer, or be by them', () => {
    const { data } = library([], [unread('i1', 'OSCAR WILDE')]);
    const told = tell(seen('new', { title: 'Oscar Wilde', authors: ['Richard Ellmann'] }), new Library({ ...data, authors: [{ id: 'a', name: 'Oscar Wilde' }] }));
    expect(told).toMatchObject({ head: 'Not found in your library', hint: 'i1', doubt: 'But a spine at home says “OSCAR WILDE”: Loft · top shelf' });
  });

  it('is called by a number, and its spine says so', () => {
    expect(tell(seen('new', { title: 'Eleven', authors: ['Mark Watson'] }), library([], [unread('i1', 'ELEVEN')]))).toMatchObject({ head: 'You probably have it', item: 'i1' });
  });

  it('is when more stands on the spine, if its writer does too', () => {
    const ours = library([], [unread('i1', 'George Orwell | Animal Farm | Penguin Modern Classics')]);
    expect(tell(seen('new', { title: 'Animal Farm', authors: ['George Orwell'] }), ours)).toMatchObject({ head: 'You probably have it', item: 'i1' });
    expect(tell(seen('new', { title: 'Animal Farm', authors: [] }), ours)).toMatchObject({ head: 'You probably have it', item: 'i1' });
  });

  it.each([
    ['DUNE | Frank Herbert', 'Dune', 'Frank Herbert'],
    ['Dover 0-486-27278-8, Hamlet, Shakespeare', 'Hamlet', 'William Shakespeare'],
    ['SPECIAL ILLUSTRATED EDITION | BILL BRYSON AT HOME | DOUBLEDAY', 'At Home', 'Bill Bryson'],
    ['Jane Austen: Emma, Persuasion', 'Emma', 'Jane Austen'],
    ['GUNS, GERMS, AND STEEL | Diamond', 'Guns, Germs and Steel', 'Jared Diamond'],
    ['1984 | George Orwell', 'Nineteen Eighty-Four', 'George Orwell'],
  ])('“%s” is %s by %s, however short that title is', (spine, title, author) => {
    expect(tell(seen('new', { title, authors: [author] }), library([], [unread('i1', spine)]))).toMatchObject({ head: 'You probably have it', item: 'i1' });
  });

  it.each([
    ['Emma | Alexander McCall Smith', 'Emma', 'Jane Austen'],
    ['FOUNDATION AND EMPIRE | Isaac Asimov', 'Foundation', 'Isaac Asimov'],
  ])('“%s” is not %s by %s, but it is pointed out', (spine, title, author) => {
    expect(tell(seen('new', { title, authors: [author] }), library([], [unread('i1', spine)]))).toMatchObject({ head: 'Not found in your library', hint: 'i1' });
  });

  it('is not what a spine may be, when that is by somebody else', () => {
    const asked = (authors: string[]) => library([], [unread('i1', undefined, { question: { candidate: { title: 'The Institute', authors, raw: {} } } })]);
    const read = seen('new', { title: 'The Institute', authors: ['Vincent Bijlo'] });
    expect(tell(read, asked(['Stephen King'])).item).toBeUndefined();
    expect(tell(read, asked(['Vincent Bijlo']))).toMatchObject({ item: 'i1' });
    expect(tell(read, asked([]))).toMatchObject({ item: 'i1' });
  });

  it('may be one of those that nobody has recognised', () => {
    expect(tell(other, library([], [unread('i1'), unread('i2')])).doubt).toBe('2 of your books aren’t recognised yet, so it may be one of those');
    expect(tell(other, library([], [unread('i1')])).doubt).toBe('1 of your books isn’t recognised yet, so it may be that one');
    expect(tell(other, none)).toMatchObject({ head: 'Not in your library' });
  });
});

describe('what the lens saw, in the library as it is now', () => {
  const messiah = seen('missing', { title: 'Dune Messiah', series: { id: 's', name: 'Dune', number: 2, have: [1], missing: [2], of: 2 } });
  const now = (work?: string, wished = false) => {
    const { data } = library([dune(), dune({ id: 'c2', work: 'messiah' })].slice(0, work ? 2 : 1), []);
    return new Library({
      ...data,
      works: [...data.works, { id: 'messiah', title: 'Dune Messiah' }],
      series: [{ id: 's', name: 'Dune', volumes: [{ title: 'Dune', number: 1, work: 'dune' }, { title: 'Dune Messiah', number: 2, work }] }],
      wishlist: wished ? [{ id: 'w', title: 'Dune Messiah' }] : [],
    });
  };

  it('a book that was bought is ours, and its gap is filled', () => {
    expect(renew(messiah, now('messiah'))).toMatchObject({ verdict: 'have', work: 'messiah', copies: ['c2'], series: { have: [1, 2], missing: [] } });
    expect(renew(messiah, now())).toMatchObject({ verdict: 'missing', series: { have: [1] } });
  });

  it('a volume that was bought under a longer title fills its gap', () => {
    const { data } = now('messiah');
    const longer = new Library({ ...data, works: data.works.map((w) => (w.id === 'messiah' ? { ...w, title: 'Dune Messiah: A Novel' } : w)) });
    expect(renew(messiah, longer)).toMatchObject({ verdict: 'have', work: 'messiah', copies: ['c2'], series: { have: [1, 2] } });
    const nameless = { ...messiah, series: { ...messiah.series!, number: null } };
    const unnumbered = new Library({ ...longer.data, series: data.series.map((s) => ({ ...s, volumes: s.volumes.map(({ number: _, ...v }) => v) })) });
    expect(renew(nameless, unnumbered)).toMatchObject({ verdict: 'have', work: 'messiah' });
  });

  it('the other half of a book with one number, or a companion to it, is not the one we have', () => {
    const { data } = library([dune({ id: 'c4', work: 'one' })], []);
    const halves = (second?: string) =>
      new Library({
        ...data,
        works: [...data.works, { id: 'one', title: 'Storm: Steel' }],
        series: [{ id: 's', name: 'Dune', volumes: [{ title: 'Storm: Steel', number: 3, work: 'one' }, { title: 'Storm: Blood', number: 3, work: second }, { title: 'The Road', number: 3, extra: true }] }],
      });
    const read = (title: string): Verdict => ({ ...messiah, title, series: { ...messiah.series!, number: 3 } });
    expect(renew(read('Storm: Blood'), halves()).verdict).toBe('missing');
    expect(renew(read('Dune Book Three: Storm: Blood'), halves()).verdict).toBe('missing');
    expect(renew(read('Storm: Blood'), halves('one')).verdict).toBe('have');
    expect(renew({ ...read('The Road'), verdict: 'new' }, halves()).verdict).toBe('new');
  });

  it('a volume that is now here inside a collection is in that collection', () => {
    const { data } = library([dune({ id: 'c3', work: 'novels' })], []);
    const whole = new Library({ ...data, series: [{ id: 's', name: 'Dune', volumes: [{ title: 'Dune Messiah', number: 2, inside: 'novels' }] }] });
    expect(renew(messiah, whole)).toMatchObject({ verdict: 'inside', copies: ['c3'] });
  });

  it('a book that was bought under the title it was read with is ours', () => {
    const read = seen('new', { title: 'Emma', authors: ['Jane Austen'], book: { title: 'Emma (Penguin Classics)' } });
    const { data } = library([dune({ work: 'emma' })], []);
    const ours = new Library({ ...data, works: [{ id: 'emma', title: 'Emma (Penguin Classics)' }] });
    expect(renew(read, ours)).toMatchObject({ verdict: 'have', work: 'emma' });
  });

  describe('a wish', () => {
    const institute = (verdict: Verdict['verdict'], author: string, more: Partial<Verdict> = {}) => seen(verdict, { title: 'The Institute', authors: [author], ...more });
    const list = (...wishlist: { id: string; title: string; authors?: string[]; work?: string }[]) => new Library({ ...none.data, wishlist });
    const king = { id: 'w', title: 'The Institute', authors: ['Stephen King'] };

    it('is for the book of that writer', () => {
      expect(renew(institute('new', 'Stephen King'), list(king)).verdict).toBe('wished');
      expect(renew(institute('new', 'King'), list(king)).verdict).toBe('wished');
      expect(renew(institute('new', 'Vincent Bijlo'), list(king)).verdict).toBe('new');
      expect(renew(institute('new', 'Vincent Bijlo'), list({ ...king, authors: undefined })).verdict).toBe('wished');
    });

    it('is one for as long as it is on the list', () => {
      expect(renew(institute('wished', 'Stephen King'), list(king)).verdict).toBe('wished');
      expect(renew(institute('wished', 'Stephen King'), list()).verdict).toBe('new');
    });

    it('is recognised under another title when the server did so', () => {
      expect(renew(institute('wished', 'Stephen King'), list({ ...king, title: 'The Institute: A Novel' })).verdict).toBe('wished');
      expect(renew(institute('wished', 'Stephen King', { work: 'x' }), list({ id: 'w', title: 'Het Instituut', work: 'x' })).verdict).toBe('wished');
    });

    it('that is no wish any more still fills its gap', () => {
      expect(renew({ ...messiah, verdict: 'wished' }, now()).verdict).toBe('missing');
    });
  });

  it('a wish is one, and still says which gap it fills', () => {
    const wish = renew(messiah, now(undefined, true));
    expect(tell(wish, now(undefined, true))).toMatchObject({ head: 'On your wish list', line: 'No. 2 of Dune. You have number 1' });
  });

  it('a book that has gone isn’t ours any more', () => {
    expect(renew(seen('have', { work: 'dune', copies: ['c1'] }), none)).toMatchObject({ verdict: 'new', copies: undefined });
  });
});

describe('a photo of many books', () => {
  const row = (count: number, wide: number) => Array.from({ length: count }, (_, n) => seen('new', { title: `Book ${n}`, box: [n * wide, 100, (n + 1) * wide, 700] }));

  it('from far away isn’t the whole of it', () => {
    expect(summary(row(6, 60), none)).toEqual({ head: '6 books, you have none of them', line: undefined });
    expect(summary(row(6, 12), none)).toEqual({ head: 'I could read 6 books, you have none of them', line: 'I couldn’t read them all. Come closer, one shelf at a time.' });
    const few = [0, 300, 600].map((x) => seen('new', { box: [x, 100, x + 30, 190] })); // only the thick ones could be read
    expect(summary(few, none).line).toContain('Come closer');
    expect(summary(row(15, 60), none).line).toContain('15 at most from one photo');
  });

  it('says how many we don’t have', () => {
    const have = seen('have', { copies: ['c1'] });
    const ours = library([dune()], [onShelf('c1'), unread('i1'), unread('i2')]);
    expect(summary([have, have], ours)).toEqual({ head: '2 books, you have them all', line: undefined });
    expect(summary([have, seen('new', { title: 'A' }), seen('wished', { title: 'B' })], ours)).toEqual({ head: '3 books, 2 you don’t have', line: 'I can’t be sure: 2 of your books aren’t recognised yet.' });
  });

  it('is told to the librarian as it stands there', () => {
    const at = (title: string, box: Verdict['box']) => seen('new', { title, authors: [], box });
    const shelf = [at('Right', [600, 120, 660, 700]), at('Left', [100, 180, 160, 700]), at('Middle', [300, 100, 360, 700])];
    expect(seenThroughLens(none, shelf, 1)).toBe(
      'In the photo they have tapped the book Left (not in the house as far as we know). "This one" is that book.\nIn the photo, from left to right, and what lies in a pile from the top: 1. Left (not in the house as far as we know); 2. Middle (not in the house as far as we know); 3. Right (not in the house as far as we know).',
    );
    const pile = [at('Bottom', [100, 500, 800, 600]), at('Top', [150, 300, 700, 400]), at('Between', [90, 400, 800, 500])];
    expect(seenThroughLens(none, pile)).toMatch(/1\. Top .*2\. Between .*3\. Bottom /);
    expect(seenThroughLens(library([], [unread('i1', 'Emma')]), [seen('new', { title: 'Emma', authors: [] })])).toContain('probably theirs: a spine that reads like it, not confirmed yet, stands in Loft · top shelf');
  });
});
