import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import { forgetBonds, mindsOf } from './bonds';
import { forgetPerson } from './keep';
import { backwards, begin, canTour, choices, end, further, goOn, guides, planned, shown, tourNow, wait } from './tour';
import { persona, personaOf } from './persona';

type Asked = Parameters<typeof api.club>[0];
const TITLES = ['Dune', 'Emma', 'Kim', 'Persuasion', 'Middlemarch', 'Dracula', 'Kidnapped', 'Ulysses', 'Jaws', 'It', 'Walden', 'Hamlet', 'Night Watch', 'Lent out'];
const where = { room: 'Study', unit: 'Case', shelf: 'top shelf', spot: '', label: 'A' };
const home = () =>
  new Library({
    format: 1, revision: 1, generated: '2026-12-25T00:00:00Z', library: { id: 'l', name: 'Home' }, me: 'u1', people: [], rooms: [{ id: 'r', name: 'Study', order: 0 }],
    units: [{ id: 'unit', room: 'r', name: 'Case', order: 0, width: 1000, height: 1000, depth: 300, compartments: [{ id: 's1', name: 'top shelf', code: 'A', row: 0, column: 0, x: 0, y: 0, width: 1, height: 1 }] }],
    authors: [{ id: 'a', name: 'Terry Pratchett' }],
    works: TITLES.map((title, n) => ({ id: `w${n}`, title, authors: title === 'Night Watch' ? ['a'] : [], subjects: [] })),
    series: [], copies: TITLES.map((title, n) => ({ id: `c${n}`, work: `w${n}`, status: title === 'Lent out' ? 'lent' : 'on_shelf' })),
    items: TITLES.map((_, n) => ({ id: `i${n}`, kind: 'book', copy: `c${n}`, shelf: 's1', order: n, box: [n * 10, 0, n * 10 + 9, 100], where })),
    states: [{ user: 'u1', work: 'w0', status: 'read' }], wishlist: [], memories: [], slips: [],
  } as unknown as Snapshot);
const library = home();
const unit = library.data.units[0];
const two: [string, string] = ['vimes', 'granny'];
const quarrel = (n: number, title: string, first = 'Granny') => ({ n, title, first, Vimes: ['loves', 'the boots'], Granny: ['dislikes', 'the fuss'] });

let asked: Asked[] = [];
const WORDS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const played = (by: (asked: Asked) => Record<string, unknown> | Error | undefined) =>
  vi.spyOn(api, 'club').mockImplementation(async (what) => {
    asked.push(what);
    const answer = by(what) ?? (what.what === 'plan' ? { stops: [quarrel(2, 'Emma'), quarrel(1, 'Dune')] } : what.what === 'after' ? { left: [] } : { say: `Line ${WORDS[asked.length]}.`, wants: 1 });
    if (answer instanceof Error) throw answer;
    return answer;
  });
const quiet = () => new Promise((done) => setTimeout(done, 5));
const line = () => shown(tourNow().tour!).turn?.text;

beforeEach(() => ((asked = []), forgetPerson(), void forgetBonds()));
afterEach(() => (wait(), vi.restoreAllMocks()));

describe('which books they stop at', () => {
  it('are on the shelf now, and not out of their own series', () => {
    expect(choices(library, unit, two).map(({ book }) => book.work.title)).toEqual(TITLES.slice(0, 12));
    expect(choices(library, unit, ['jo', 'poirot'])).toHaveLength(13);
    expect(canTour(library, unit)).toBe(true);
    expect(canTour(library, undefined)).toBe(false);
  });

  it('are found by their title, also when they are counted wrong', () => {
    const books = choices(library, unit, two);
    const stops = planned({ stops: [quarrel(7, 'dune'), quarrel(1, 'Dune'), quarrel(4, 'Moby Dick'), { n: 5, title: 'Middlemarch' }, null, { ...quarrel(4, ''), title: undefined }] }, two, books);
    expect(stops.map((s) => [s.work, s.first])).toEqual([['w0', 'granny'], ['w3', 'granny']]);
    expect(planned({ stops: 'none' }, two, books)).toEqual([]);
  });

  it('are no more than two that they quarrel over, some they both like, and some that one of them asks about', () => {
    const [both, asks, neither] = [{ ...quarrel(3, 'Kim'), Granny: ['enjoys', 'the horse'] }, { ...quarrel(5, 'Middlemarch'), Granny: ["hasn't read it", 'who Dorothea marries'] }, { ...quarrel(6, 'Dracula'), Vimes: ["hasn't read it", 'a'], Granny: ["hasn't read it", 'b'] }];
    const stops = planned({ stops: [quarrel(1, 'Dune'), quarrel(2, 'Emma'), quarrel(4, 'Persuasion'), both, asks, neither] }, two, choices(library, unit, two));
    expect(stops.map((s) => [s.work, s.first, s.quarrel])).toEqual([['w0', 'granny', true], ['w1', 'granny', true], ['w2', 'granny', undefined], ['w4', 'vimes', undefined]]);
    expect(stops[3].notes.granny).toBe("You haven't read this book. You would like to know: who Dorothea marries");
    expect(mindsOf('w4').granny).toBeUndefined(); // she may still read it
  });

  it('are remembered as what each makes of the book', () => {
    planned({ stops: [quarrel(1, 'Dune')] }, two, choices(library, unit, two));
    expect(mindsOf('w0').vimes.note).toBe('loves. Likes: the boots.');
    expect(mindsOf('w0').granny.note).toBe('dislikes. Minds: the fuss.');
  });
});

describe('going round', () => {
  it('goes along the shelf, and at each book one tells and the other answers', async () => {
    played((what) => (what.what === 'reply' && what.talk!.split('\n').length < 4 ? { say: `No, ${WORDS[asked.length]}.`, wants: 4 } : undefined));
    await begin(library, unit, two);
    await quiet();
    const { tour } = tourNow();
    expect(tour!.stops.map((s) => s.work)).toEqual(['w0', 'w1']); // as they stand
    expect(asked[0].books).toContain('1. Dune (they have read it)');
    expect(asked[1]).toMatchObject({ what: 'stop', who: 'granny', others: 'vimes', book: '"Dune"', thought: "You don't like it. What you mind: the fuss." });
    expect(asked[2]).toMatchObject({ what: 'reply', who: 'vimes', floor: 'round', last: 'Granny' });
    expect(tour!.stops[0].said.map((t) => t.who)).toEqual(['granny', 'vimes', 'granny']);
    expect(tour!.stops[1].whole).toBe(true); // the next one is ready before you get there
  });

  it('answers at least once, and stops when nobody wants to go on', async () => {
    played(() => undefined); // nobody wants anything much
    await begin(library, unit, two);
    await quiet();
    expect(tourNow().tour!.stops[0].said).toHaveLength(2);
  });

  it('is walked line by line, there and back, to the end, and the same books don’t come again soon', async () => {
    played(() => undefined);
    await begin(library, unit, two);
    await quiet();
    const first = line();
    expect(further(library)).toBe(true);
    expect(line()).not.toBe(first);
    further(library);
    expect(tourNow().tour!.at).toBe(1);
    backwards();
    expect([tourNow().tour!.at, tourNow().tour!.line]).toEqual([0, 1]);
    for (let n = 0; n < 6 && !tourNow().tour!.over; n++) further(library), await quiet();
    expect(tourNow().tour!.over).toBe(true);
    expect(asked.at(-1)!.what).toBe('after');
    end();
    expect(tourNow().tour).toBeUndefined();
    vi.restoreAllMocks();
    asked = [];
    played(() => ({ stops: [] }));
    const few = new Library({ ...library.data, items: [...library.data.items, ...[20, 21].map((n) => ({ ...library.data.items[0], id: `i${n}`, copy: `c${n}` }))], copies: [...library.data.copies, ...[20, 21].map((n) => ({ ...library.data.copies[0], id: `c${n}`, work: `w${n}` }))], works: [...library.data.works, ...[20, 21].map((n) => ({ ...library.data.works[0], id: `w${n}`, title: `New ${n}` }))] });
    await begin(few, unit, two);
    expect(asked[0].books).not.toMatch(/Dune|Emma/);
    expect(tourNow().trouble).toContain('They couldn’t choose');
  });

  it('says so when they don’t answer, and goes on from there', async () => {
    let down = true;
    played((what) => (down && what.what === 'reply' ? new Error('No connection') : undefined));
    await begin(library, unit, two);
    await quiet();
    expect(tourNow().trouble).toBe('No connection');
    expect(tourNow().tour!.stops[0].said).toHaveLength(1);
    down = false;
    await goOn(library);
    expect(tourNow().trouble).toBeUndefined();
    expect(tourNow().tour!.stops[0].said).toHaveLength(2);
    expect(asked.filter((a) => a.what === 'stop' && a.book === '"Dune"')).toHaveLength(1);
  });

  it('keeps quiet about trouble at the next book until you are there', async () => {
    let down = true;
    played((what) => (down && what.what === 'stop' && what.book === '"Emma"' ? new Error('No connection') : undefined));
    await begin(library, unit, two);
    await quiet();
    expect(tourNow().trouble).toBeUndefined();
    further(library), further(library);
    await quiet();
    expect(tourNow().trouble).toBe('No connection');
    down = false;
    await goOn(library);
    expect(line()).toBeTruthy();
  });

  it('leaves out who talks of themselves by name, or says again what was said', async () => {
    let n = 0;
    played((what) => (what.what === 'stop' && !n++ ? { say: 'Granny likes that.' } : undefined));
    await begin(library, unit, two);
    await quiet();
    expect(tourNow().tour!.stops[0].said[0].text).not.toContain('Granny');
  });
});

it('is given by two of the book club, and by others the next time', async () => {
  persona.choose('vimes', 'granny', 'poirot');
  const pair = guides();
  const [one, other] = pair.map((key) => personaOf(key).called);
  played((what) => (what.what === 'plan' ? { stops: [{ n: 2, title: 'Emma', first: one, [one]: ['loves', 'Miss Bates'], [other]: ['dislikes', 'the picnic'] }] } : undefined));
  await begin(library, unit, pair);
  await quiet();
  expect(guides()).not.toEqual(pair);
  persona.choose('plain', 'nell');
  expect(guides()).not.toContain('plain');
});
