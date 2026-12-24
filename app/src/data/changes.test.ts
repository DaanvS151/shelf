import { describe, expect, it } from 'vitest';
import { sizeOf } from '../lib/geometry';
import { apply, now, refusal } from './changes';
import type { Change, Item, Snapshot } from './types';

const where = (label: string, shelf: string): Item['where'] => ({ room: 'Study', unit: 'White bookcase', shelf, spot: 'left half', label });

/** Two people, one bookcase with two shelves: Dune and Emma on the top one, Stoner below. */
const home: Snapshot = {
  format: 1, revision: 1, generated: '', library: { id: 'l', name: 'Home' }, me: 'me',
  people: [{ id: 'me', name: 'One', role: 'owner' }, { id: 'you', name: 'Two', role: 'member' }],
  rooms: [{ id: 'r', name: 'Study' }],
  units: [
    {
      id: 'u', room: 'r', label: 'A', name: 'White bookcase', kind: 'bookcase', width: 800, height: 660, depth: 280,
      compartments: [
        { id: 'top', label: 'A-1', name: 'top shelf', polygon: [[0, 0], [800, 0], [800, 330], [0, 330]] },
        { id: 'low', label: 'A-2', name: 'bottom shelf', polygon: [[0, 330], [800, 330], [800, 660], [0, 660]] },
      ],
    },
  ],
  authors: [],
  works: [{ id: 'dune', title: 'Dune' }, { id: 'emma', title: 'Emma' }, { id: 'stoner', title: 'Stoner' }],
  series: [],
  copies: [
    { id: 'c-dune', work: 'dune', status: 'on_shelf', spine: 'spines/dune.jpg' },
    { id: 'c-emma', work: 'emma', status: 'lent', loan: { to: 'the neighbours', since: '2026-11-02' }, notes: 'a present' },
    { id: 'c-stoner', work: 'stoner', status: 'on_shelf' },
  ],
  items: [
    { id: 'i-dune', copy: 'c-dune', kind: 'book', shelf: 'top', order: 0, box: [10, 100, 40, 320], image: 'spines/dune.jpg', colour: '#aa5522', where: where('A-1', 'top shelf') },
    { id: 'i-stoner', copy: 'c-stoner', kind: 'book', shelf: 'low', order: 4, box: [10, 430, 30, 650], where: where('A-2', 'bottom shelf') },
  ],
  states: [{ user: 'me', work: 'dune', status: 'reading', rating: 4, notes: 'slow start' }, { user: 'you', work: 'dune', rating: 2 }],
  wishlist: [{ id: 'w1', title: 'Persuasion' }],
};

const after = (...changes: Change[]) =>
  changes.reduce((data, change, n) => apply(data, { ...change, id: `op${n}`, at: '2026-12-22T21:15:00.000Z' }), home);
const copy = (data: Snapshot, id: string) => data.copies.find((c) => c.id === id);
const spot = (data: Snapshot, id: string) => data.items.find((i) => i.copy === id);

describe('a copy', () => {
  it('that is taken out is off the shelf, but its place is kept', () => {
    const data = after({ kind: 'take_out', copy: 'c-dune' });
    expect(copy(data, 'c-dune')?.status).toBe('out');
    expect(spot(data, 'c-dune')?.shelf).toBe('top');
    expect(copy(data, 'c-stoner')?.status).toBe('on_shelf');
  });

  it('that is lent says to whom, since today, and until when', () => {
    expect(copy(after({ kind: 'lend', copy: 'c-dune', to: 'a friend', due: '2027-01-31' }), 'c-dune')).toMatchObject({
      status: 'lent',
      loan: { to: 'a friend', since: '2026-12-22', due: '2027-01-31' },
    });
  });

  it('that comes back is no longer lent, and stands where it is put', () => {
    const back = after({ kind: 'put_back', copy: 'c-emma' });
    expect(copy(back, 'c-emma')).toEqual({ id: 'c-emma', work: 'emma', status: 'on_shelf', notes: 'a present' });
    expect(spot(back, 'c-emma')).toBeUndefined();
    expect(spot(after({ kind: 'put_back', copy: 'c-emma', shelf: 'low' }), 'c-emma')).toMatchObject({ shelf: 'low', where: { shelf: 'bottom shelf' } });
  });

  it('a lent book that gets another place is still with whoever has it', () => {
    const lent = after({ kind: 'lend', copy: 'c-dune', to: 'a friend', since: '2025-11-02' });
    const moved = apply(lent, { kind: 'move', copy: 'c-dune', shelf: 'low', id: 'x', at: '2026-01-01T00:00:00Z' });
    expect(copy(moved, 'c-dune')).toMatchObject({ status: 'lent', loan: { to: 'a friend', since: '2025-11-02' } });
    expect(spot(moved, 'c-dune')?.shelf).toBe('low');
  });

  it('that moves goes to the end of the other shelf, with its own spine', () => {
    const data = after({ kind: 'move', copy: 'c-dune', shelf: 'low' });
    expect(data.items).toHaveLength(2);
    const moved = spot(data, 'c-dune')!;
    expect(moved).toMatchObject({ shelf: 'low', image: 'spines/dune.jpg', colour: '#aa5522', where: { room: 'Study', unit: 'White bookcase', shelf: 'bottom shelf', label: 'A-2' } });
    expect(moved.where.spot).toBe('');
    expect(moved.box).toBeUndefined(); // the old measurements say nothing about the new shelf
    expect(moved.order).toBeGreaterThan(spot(data, 'c-stoner')!.order!);
    expect(moved.size).toEqual(sizeOf(spot(home, 'c-dune')!).map(Math.round)); // but it is as thick and as tall as it was
    const again = spot(apply(data, { kind: 'move', copy: 'c-dune', shelf: 'top', id: 'x', at: '2026-01-01T00:00:00Z' }), 'c-dune')!;
    expect(again.size).toEqual(moved.size);
  });

  it('that lay on its side and moves is still as thick, and one that showed its cover is not as thick as that is wide', () => {
    const moved = (as: Partial<Item>) => {
      const items = home.items.map((i) => (i.copy === 'c-dune' ? { ...i, box: [0, 100, 210, 130] as Item['box'], ...as } : i));
      return spot(apply({ ...home, items }, { kind: 'move', copy: 'c-dune', shelf: 'low', id: 'x', at: '2026-01-01T00:00:00Z' }), 'c-dune')!;
    };
    expect(moved({ flat: true })).toMatchObject({ size: [30, 210], flat: true });
    expect(moved({ front: true }).size).toBeUndefined();
  });

  it('that moves to a shelf nobody knows, or the one it is on, stays exactly where it is', () => {
    expect(spot(after({ kind: 'move', copy: 'c-dune', shelf: 'no such shelf' }), 'c-dune')).toEqual(spot(home, 'c-dune'));
    expect(spot(after({ kind: 'move', copy: 'c-dune', shelf: 'top' }), 'c-dune')).toEqual(spot(home, 'c-dune'));
  });

  it('that is removed leaves an empty space', () => {
    const data = after({ kind: 'remove', copy: 'c-dune' });
    expect(data.copies.map((c) => c.id)).toEqual(['c-emma', 'c-stoner']);
    expect(data.items.map((i) => i.id)).toEqual(['i-stoner']);
  });

  it('can have its note changed and wiped', () => {
    expect(copy(after({ kind: 'copy_notes', copy: 'c-emma', notes: 'signed' }), 'c-emma')?.notes).toBe('signed');
    expect(copy(after({ kind: 'copy_notes', copy: 'c-emma', notes: '' }), 'c-emma')).not.toHaveProperty('notes', 'a present');
    expect(copy(after({ kind: 'copy_notes', copy: 'c-emma', notes: '' }), 'c-emma')?.notes).toBeUndefined();
  });
});

describe('what I think of a book', () => {
  const mine = (data: Snapshot, work = 'dune') => data.states.filter((s) => s.user === 'me' && s.work === work);

  it('changes one thing and leaves the rest, and leaves the other reader alone', () => {
    const data = after({ kind: 'reading', work: 'dune', status: 'read' });
    expect(mine(data)).toEqual([{ user: 'me', work: 'dune', status: 'read', rating: 4, notes: 'slow start' }]);
    expect(data.states.find((s) => s.user === 'you')).toEqual({ user: 'you', work: 'dune', rating: 2 });
  });

  it('starts for a book I never said anything about', () => {
    expect(mine(after({ kind: 'reading', work: 'emma', rating: 5 }), 'emma')).toEqual([{ user: 'me', work: 'emma', rating: 5 }]);
  });

  it('takes stars and notes away again', () => {
    const [state] = mine(after({ kind: 'reading', work: 'dune', rating: 0 }, { kind: 'reading', work: 'dune', notes: '' }));
    expect(state.rating).toBeUndefined();
    expect(state.notes).toBeUndefined();
    expect(state.status).toBe('reading');
  });
});

describe('what the librarians know about me', () => {
  const fact = { kind: 'remember', memory: 'm', text: 'Likes dystopian science fiction', by: 'nell' } as const;
  const texts = (data: Snapshot) => (data.memories ?? []).map((m) => m.text);

  it('is noted, said in other words, forgotten and brought back, also in a library from before there were memories', () => {
    expect(home.memories).toBeUndefined();
    expect(after({ kind: 'forget', memory: 'm' })).toEqual(home);
    expect(after({ ...fact, text: ' Likes  dystopian science fiction\n' }).memories).toEqual([{ id: 'm', text: fact.text, by: 'nell', at: expect.any(String) as string }]);
    const reworded = after(fact, { kind: 'remember', memory: 'm', text: 'Loves it' });
    expect(reworded.memories).toEqual([{ id: 'm', text: 'Loves it', at: after(fact).memories![0].at }]);
    expect(texts(after(fact, { kind: 'forget', memory: 'm' }))).toEqual([]);
    expect(texts(after(fact, { kind: 'forget', memory: 'm' }, fact))).toEqual([fact.text]);
  });

  it('is there once, however it is written', () => {
    expect(texts(after(fact, { ...fact, memory: 'n', text: 'likes dystopian, science-fiction!' }))).toEqual([fact.text]);
    expect(texts(after(fact, { ...fact, memory: 'n', text: 'Reads in bed' }, { ...fact, memory: 'n', text: fact.text.toUpperCase() }))).toEqual([fact.text]);
    expect(texts(after({ ...fact, text: '♥' }, { ...fact, memory: 'n', text: '!!' }))).toEqual(['♥', '!!']);
  });

  it('has a hundred at most, of two hundred characters, and the oldest stay', () => {
    const memories = Array.from({ length: 100 }, (_, n) => ({ id: `m${n}`, text: `Fact ${n}`, at: '2026-12-01T10:00:00Z' }));
    const full = { ...home, memories };
    const say = (data: Snapshot, memory: string, text: string) => apply(data, { kind: 'remember', memory, text, id: 'x', at: '2026-12-22T10:00:00Z' });
    expect(say(full, 'new', 'One more')).toBe(full);
    expect(refusal(full, { memory: 'new', text: 'One more' })).toContain('Remove one to add another');
    expect(refusal(full, { memory: 'new', text: 'fact 7' })).toBeUndefined(); // known already
    expect(texts(say(full, 'm0', 'Other words'))[0]).toBe('Other words');
    expect(refusal(home, { memory: 'new', text: '😀'.repeat(200) })).toBeUndefined();
    expect(refusal(home, { memory: 'new', text: 'x'.repeat(201) })).toContain('Keep it under 200 characters');
    expect(refusal(home, { memory: 'new', text: ' ' })).toContain('nothing to remember');
    expect(texts(say(home, 'new', 'x'.repeat(201)))).toEqual([]);
  });
});

describe('the wish list', () => {
  it('has the newest wish on top, from me, and loses the one that is crossed off', () => {
    const data = after({ kind: 'wish', title: 'The Dispossessed', authors: ['Ursula K. Le Guin'], note: 'second-hand' }, { kind: 'unwish', wish: 'w1' });
    expect(data.wishlist).toMatchObject([{ title: 'The Dispossessed', authors: ['Ursula K. Le Guin'], note: 'second-hand', by: 'me', added: '2026-12-22' }]);
  });

  it('can be cleared of a wish made just now', () => {
    const wished = after({ kind: 'wish', title: 'The Dispossessed' });
    expect(after({ kind: 'wish', title: 'The Dispossessed' }, { kind: 'unwish', wish: wished.wishlist[0].id }).wishlist).toEqual(home.wishlist);
  });
});

describe('a new name for a room and a bookcase', () => {
  const data = after({ kind: 'rename_room', room: 'r', name: 'Library' }, { kind: 'rename_unit', unit: 'u', name: 'Tall bookcase' });

  it('is theirs from now on', () => {
    expect(data.rooms).toEqual([{ id: 'r', name: 'Library' }]);
    expect(data.units.map((u) => u.name)).toEqual(['Tall bookcase']);
  });

  it('is also where their books are said to stand', () => {
    expect(spot(data, 'c-dune')?.where).toMatchObject({ room: 'Library', unit: 'Tall bookcase' });
  });
});

it('what only the server can work out is left as it is', () => {
  const book = { title: 'Dune' };
  expect(
    after({ kind: 'correct', copy: 'c-dune', book }, { kind: 'add_book', book }, { kind: 'measure_unit', unit: 'u', width_mm: 900 }, { kind: 'restore', copy: 'c-dune' }),
  ).toEqual(home);
});

it('a removed book is listed, the last one first, until it is put back', () => {
  const { removed } = after({ kind: 'remove', copy: 'c-dune' }, { kind: 'remove', copy: 'c-emma' }, { kind: 'remove', copy: 'never here' });
  expect(removed).toMatchObject([{ id: 'c-emma', title: 'Emma' }, { id: 'c-dune', title: 'Dune', at: '2026-12-22T21:15:00.000Z' }]);
  expect(after({ kind: 'remove', copy: 'c-dune' }, { kind: 'restore', copy: 'c-dune' }).removed).toEqual([]);
});

it('a date of reading, and how far they are, is known, changed and forgotten without touching the rest', () => {
  const mine = (...changes: Change[]) => after(...changes).states.find((s) => s.user === 'me');
  const finished = (date: string): Change => ({ kind: 'reading', work: 'dune', finished: date });
  expect(mine(finished('2019-05'))).toEqual({ ...home.states[0], finished: '2019-05' });
  expect(mine(finished('2019-05'), finished(''))).toEqual(home.states[0]);
  const reached = (reached: string): Change => ({ kind: 'reading', work: 'dune', reached });
  expect(mine(reached('chapter 3'), reached('chapter 4'))).toEqual({ ...home.states[0], reached: 'chapter 4' });
  expect(mine(reached('chapter 3'), reached(''))).toEqual(home.states[0]);
});

it('only the one who uses this phone gets another name', () => {
  expect(after({ kind: 'my_name', name: 'Anna' }).people.map((p) => p.name)).toEqual(['Anna', 'Two']);
});

it('the library underneath is never touched, because waiting changes are shown on top of it again and again', () => {
  const before = structuredClone(home);
  after(
    { kind: 'take_out', copy: 'c-dune' },
    { kind: 'lend', copy: 'c-dune', to: 'a friend' },
    { kind: 'put_back', copy: 'c-dune', shelf: 'low' },
    { kind: 'move', copy: 'c-stoner', shelf: 'top' },
    { kind: 'copy_notes', copy: 'c-emma', notes: 'signed' },
    { kind: 'reading', work: 'dune', rating: 1 },
    { kind: 'wish', title: 'The Dispossessed' },
    { kind: 'unwish', wish: 'w1' },
    { kind: 'remember', memory: 'm', text: 'Reads in bed' },
    { kind: 'forget', memory: 'm' },
    { kind: 'rename_room', room: 'r', name: 'Library' },
    { kind: 'rename_unit', unit: 'u', name: 'Tall bookcase' },
    { kind: 'my_name', name: 'Anna' },
    { kind: 'remove', copy: 'c-dune' },
    { kind: 'restore', copy: 'c-dune' },
  );
  expect(home).toEqual(before);
});

describe('the time of a change', () => {
  const at = (minutes: number) => {
    const date = new Date('2026-12-21T22:30:00Z');
    date.getTimezoneOffset = () => -minutes;
    return now(date);
  };
  it('has the date at home, and is still the same moment', () => {
    expect(at(120)).toBe('2026-12-22T00:30:00.000+02:00');
    expect(at(-210)).toBe('2026-12-21T19:00:00.000-03:30');
    expect(at(0)).toBe('2026-12-21T22:30:00.000+00:00');
    for (const minutes of [120, -210, 0, 345]) expect(Date.parse(at(minutes))).toBe(Date.parse('2026-12-21T22:30:00Z'));
  });
});

it('shows an ornament with its new name, and as a book when it is one after all', () => {
  const owl: Item = { id: 'owl', kind: 'prop', label: 'Owl', shelf: 'low', where: where('A-2', 'bottom shelf') };
  const act = (data: Snapshot, change: Change) => apply(data, { ...change, id: 'x', at: '' });
  const named = act({ ...home, items: [...home.items, owl] }, { kind: 'name_item', item: 'owl', label: 'Hedwig', is: 'Owl' });
  expect(named.items.at(-1)).toMatchObject({ kind: 'prop', label: 'Hedwig', is: 'Owl' });
  expect(act(named, { kind: 'reopen', item: 'owl' }).items.at(-1)).toMatchObject({ kind: 'book', is: undefined });
  expect(act(home, { kind: 'name_item', item: home.items[0].id, label: 'Hedwig' }).items[0].label).toBe(home.items[0].label); // a book has a title
});

describe('a slip of paper in a book', () => {
  const slip = (id: string, state: 'waiting' | 'out' = 'waiting') => ({ id, copy: 'c-dune', who: 'vimes', text: 'Sand.', state });
  const day = (data: Snapshot, at: string, change: Change) => apply(data, { ...change, id: at, at: `${at}T21:15:00.000Z` });
  const out = (id: string): Change => ({ kind: 'slip', slip: id, state: 'out' });

  it('comes out one a day, and three at most', () => {
    let data: Snapshot = { ...home, slips: ['a', 'b', 'c', 'd'].map((id) => slip(id)) };
    const states = () => data.slips!.map((s) => s.state).join(' ');
    data = day(data, '2026-12-01', out('a'));
    data = day(data, '2026-12-01', out('b'));
    expect(states()).toBe('out waiting waiting waiting');
    data = day(data, '2026-12-02', out('b'));
    data = day(data, '2026-12-03', out('c'));
    data = day(data, '2026-12-04', out('d'));
    expect(states()).toBe('out out out waiting');
    data = day(data, '2026-12-04', { kind: 'slip', slip: 'a', state: 'away' });
    data = day(data, '2026-12-04', out('d'));
    expect(states()).toBe('away out out out');
  });

  it('leaves room when its book has gone, and stays inside once it was read', () => {
    let data: Snapshot = { ...home, slips: ['a', 'b', 'c', 'd'].map((id) => slip(id)) };
    data.slips = data.slips!.map((s) => (s.id === 'd' ? s : { ...s, copy: 'c-gone', state: 'out', out: '2026-12-04' }));
    data = day(data, '2026-12-04', out('d'));
    expect(data.slips!.at(-1)!.state).toBe('out');
    data = day(data, '2026-12-05', { kind: 'slip', slip: 'd', state: 'read' });
    expect(day(data, '2026-12-06', out('d')).slips!.at(-1)!.state).toBe('read');
  });

  it('says what they talked about last, and there is one of those in a book', () => {
    const talk = (text: string): Change => ({ kind: 'keep_talk', copy: 'c-dune', who: 'nell', text, talk: [{ heard: 'Why?', said: [{ who: 'nell', text }] }] });
    const data = after(talk('Sand.'), talk('Worms.'));
    expect(data.slips).toMatchObject([{ copy: 'c-dune', who: 'nell', text: 'Worms.', state: 'read' }]);
    const again = apply(apply(data, { kind: 'slip', slip: data.slips![0].id, state: 'away', id: 'x', at: '2026-12-23T10:00:00Z' }), { ...talk('Spice.'), id: 'y', at: '2026-12-23T10:01:00Z' });
    expect(again.slips!.map((s) => s.state)).toEqual(['away', 'read']);
  });
});
