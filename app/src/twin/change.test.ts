/** Moving, taking away or adding something is a change of data: nothing of it may stay behind. On the real rooms. */
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { canMake } from './decor';
import type { Block } from './glow';
import { lampsOf, placeOf, type RoomFile, type RoomModel, type ThingAt } from './room';
import { FLAT, Things } from './things';

const ROOMS = import.meta.glob<RoomFile>('../../public/rooms/*/room.json', { eager: true, import: 'default' });
const SHAPES = import.meta.glob<{ blocks: number[][]; rods?: number[][] }>('../../public/rooms/things/*.json', { eager: true, import: 'default' });

/** The room as the stage has it, without anything that needs a graphics chip. */
function furnished(file: RoomFile) {
  const light = { blocks: [] as Block[], stirred: vi.fn() };
  const room = { things: file.things, lamps: lampsOf(file.things), light } as unknown as RoomModel;
  const all = new Things(room, new AbortController().signal);
  const shape = () => ({ visible: true, matrix: placeOf(file.things[0], file.things), updateMatrixWorld: () => {} });
  const made = file.things.filter((t) => !canMake(t.kind)).map((t) => [t.id, { group: shape(), ...SHAPES[`../../public/rooms/things/${t.kind}.json`] }]);
  Object.assign(all, { made: new Map(made as [string, never][]) });
  const now = (things: ThingAt[]) => {
    room.things = things;
    all.place();
    const middles = light.blocks.map((b) => new Vector3().applyMatrix4(b.to.clone().invert()).toArray().map((v) => +v.toFixed(3)).join());
    return { middles, lamps: room.lamps.filter((l) => l.there).map((l) => [l.id, ...l.at.toArray().map((v) => +v.toFixed(3))].join()) };
  };
  return { now, first: now(file.things), light };
}

/** A thing and all that stands on it. */
function carried(id: string, things: ThingAt[]) {
  const ids = new Set([id]);
  for (const t of things) if (t.on && ids.has(t.on)) ids.add(t.id);
  return ids;
}

describe.each(Object.entries(ROOMS))('%s', (_, file) => {
  const { things } = file;
  const loose = things.filter((t) => !t.on && !canMake(t.kind) && SHAPES[`../../public/rooms/things/${t.kind}.json`].blocks.some((b) => b[4] - b[1] >= FLAT));

  it.each(loose.map((t) => t.id))('%s: its shade, and what stands on it, go along when it is pushed and turned', (id) => {
    const { now, first, light } = furnished(file);
    const pushed = now(things.map((t) => (t.id === id ? { ...t, at: [t.at[0] + 1, t.at[1], t.at[2] + 0.3], turn: (t.turn ?? 0) + 40 } : t)));
    const stays = now(things.filter((t) => !carried(id, things).has(t.id)));
    const gone = first.middles.filter((m) => !stays.middles.includes(m));
    expect(gone.length).toBeGreaterThan(0);
    expect(pushed.middles.filter((m) => gone.includes(m))).toEqual([]);
    expect(pushed.middles).toHaveLength(first.middles.length);
    expect(pushed.middles).toEqual(expect.arrayContaining(stays.middles)); // and nothing else has moved
    expect(pushed.lamps.filter((l) => !first.lamps.includes(l))).toHaveLength(lampsOf(things).filter((l) => carried(id, things).has(l.id)).length);
    expect(now(things)).toEqual(first); // put back, it is as it was
    expect(light.stirred).toHaveBeenCalledTimes(4);
  });

  it('a lamp that is taken away gives no more light, and a new one does', () => {
    const { now, first } = furnished(file);
    const lamp = things.find((t) => t.light)!;
    expect(now(things.filter((t) => t !== lamp)).lamps).toHaveLength(first.lamps.length - 1);
    const more = now([...things, { ...lamp, id: 'another', on: undefined, at: [1, 0, 1] }]);
    expect(more.lamps).toHaveLength(first.lamps.length + 1);
  });
});
