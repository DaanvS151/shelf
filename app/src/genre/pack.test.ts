import { describe, expect, it } from 'vitest';
import { gridOf, open } from './pack';

const room = {
  key: 'fantasy',
  eye: [0, 1.5, 0],
  span: { lon: [-12, 12], lat: [-11, 10] },
  boards: [
    { at: [-1, 1, -3], to: [1, 1, -3], high: 0.3, deep: 0.2, rank: 1 },
    { at: [0, 1, -3], to: [0.01, 1, -3], high: 0.3, deep: 0.2, rank: 2 },
  ],
  stands: [{ at: [0, 1, -1.5], turn: 0, lean: 10, high: 0.3 }],
};

function packed(files: Record<string, Uint8Array>): ArrayBuffer {
  const index: Record<string, [number, number]> = {};
  let start = 0;
  for (const [name, f] of Object.entries(files)) (index[name] = [start, f.length]), (start += f.length);
  const head = new TextEncoder().encode(JSON.stringify(index));
  const all = new Uint8Array(4 + head.length + start);
  new DataView(all.buffer).setUint32(0, head.length, true);
  all.set(head, 4);
  let to = 4 + head.length;
  for (const f of Object.values(files)) all.set(f, to), (to += f.length);
  return all.buffer;
}
const text = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
const pictures = { 'room.webp': new Uint8Array(5), 'glow.webp': new Uint8Array(3), 'light.webp': new Uint8Array(4) };
const depths = (n: number) => {
  const d = new Uint16Array(n).fill(2500);
  d[1] = 65535;
  d[2] = 10;
  return new Uint8Array(d.buffer);
};

describe('the pack of a room', () => {
  it('is taken apart, with its depth as large as what the room spans', () => {
    const pack = open(packed({ ...pictures, 'depth.bin': depths(25 * 22), 'room.json': text(room) }));
    expect(pack.grid).toEqual([25, 22]);
    expect(pack.depth).toHaveLength(25 * 22);
    expect([...pack.depth.slice(0, 3)].map((v) => +v.toFixed(2))).toEqual([2.5, 30, 0.2]);
    expect(pack.picture.size).toBe(5);
    expect(pack.room.boards).toHaveLength(1); // one that is too short for a book is left out
    expect(pack.room).toMatchObject({ air: 'none', look: [0, 0] });
  });
  it('knows the size of the large rooms', () => expect(gridOf({ lon: [-62, 62], lat: [-42, 40] })).toEqual([125, 83]));
  it('is refused when it is not whole', () => {
    expect(() => open(new ArrayBuffer(2))).toThrow();
    expect(() => open(new TextEncoder().encode('<!doctype html><html>').buffer as ArrayBuffer)).toThrow();
    expect(() => open(packed({ ...pictures, 'depth.bin': depths(40), 'room.json': text(room) }))).toThrow(/cut off/);
    expect(() => open(packed({ ...pictures, 'depth.bin': depths(550), 'room.json': text({ ...room, boards: [] }) }))).toThrow(/too little/);
    expect(() => open(packed({ 'depth.bin': depths(550), 'room.json': text(room) }))).toThrow(/room.webp/);
  });
});
