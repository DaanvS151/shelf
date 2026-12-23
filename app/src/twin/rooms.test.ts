/** The descriptions of the rooms: they are made by hand, so they are looked over here. */
import { describe, expect, it } from 'vitest';
import { canMake } from './decor';
import type { RoomFile } from './room';

const ROOMS = import.meta.glob<RoomFile>('../../public/rooms/*/room.json', { eager: true, import: 'default' });
const SHAPES = import.meta.glob<{ blocks: number[][] }>('../../public/rooms/things/*.json', { eager: true, import: 'default' });

describe.each(Object.entries(ROOMS))('%s', (_, { format, box, window, things }) => {
  const ids = things.map((t) => t.id);

  it('has a room of a sensible size, in a format we know', () => {
    expect(format).toBe(2);
    expect(box.right).toBeGreaterThan(box.left + 1);
    expect(box.ceiling - box.slope * box.right).toBeGreaterThan(1.2);
  });

  it('has things that each stand on the floor, on the wall or on one another', () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of things) {
      expect(t.at).toHaveLength(3);
      if (t.on) expect(ids.indexOf(t.on), `${t.id} stands on ${t.on}, which has to come first`).toBeLessThan(ids.indexOf(t.id));
      if (t.on) expect(ids).toContain(t.on);
      if (t.light) expect(t.light.watts).toBeGreaterThan(0);
    }
  });

  it('has only things that somebody made', () => {
    for (const { kind } of things) {
      if (canMake(kind)) continue;
      const shape = SHAPES[`../../public/rooms/things/${kind}.json`];
      expect(shape, kind).toBeDefined();
      expect(shape.blocks.length).toBeLessThanOrEqual(8);
    }
  });

  it('has a window that looks into the room, and a sun that goes by it', () => {
    if (!window) return;
    const [a, b] = [window.across, window.up];
    const inwards = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const middle = [(box.left + box.right) / 2, 1, box.back / 2];
    expect(inwards.reduce((s, v, n) => s + v * (middle[n] - window.at[n]), 0)).toBeGreaterThan(0);
    const hours = window.lands.map(([h]) => h);
    expect([...hours].sort((x, y) => x - y)).toEqual(hours);
  });
});
