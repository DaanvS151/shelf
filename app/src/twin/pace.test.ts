import { describe, expect, it } from 'vitest';
import { Pace } from './pace';

const LEAST = 1 / 2.5;

/** What a picture costs: `chip` for all its pixels, `script` whatever is drawn, `floor` for what that mirrors. */
interface Phone {
  chip: number;
  script: number;
  floor?: number;
  screen?: number; // pictures a second
}

/** Moves the room so many times and lets it rest after each. Tells the share during each movement, and how long its pictures took. */
function use(pace: Pace, phone: (n: number) => Phone, times: number) {
  let late = 0;
  return Array.from({ length: times }, (_, n) => {
    const { chip, script, floor = 0, screen = 60 } = phone(n);
    const shown: number[] = [];
    for (let k = 0; k < 90; k++) {
      const shines = pace.out.has('shine') ? 0 : pace.out.has('floor') ? 0.5 : 1;
      // Drawing and script go side by side, and a screen shows a picture only at its own beat.
      late += Math.max(chip * pace.share ** 2, script + floor * shines);
      const beats = Math.max(1, Math.round((late * screen) / 1000));
      const ms = (beats * 1000) / screen;
      late = Math.max(-1000 / screen, Math.min(0, late - ms));
      shown.push(ms);
      pace.took(k === 40 ? ms + 200 : ms, LEAST); // now and then something else keeps it busy
    }
    const share = pace.share;
    pace.weigh(LEAST);
    return { share, ms: shown.reduce((a, b) => a + b) / shown.length };
  });
}
const changes = (all: number[]) => all.filter((v, n) => n && v !== all[n - 1]).length;

describe('a phone', () => {
  it('with too many pixels draws fewer, and stays there', () => {
    const pace = new Pace();
    const seen = use(pace, () => ({ chip: 34, script: 6 }), 120);
    const after = seen.slice(8);
    expect(after.reduce((sum, { ms }) => sum + ms, 0) / after.length).toBeLessThan(20);
    for (const { share } of after) expect(share).toBeGreaterThan(0.6), expect(share).toBeLessThan(0.86);
    expect(changes(seen.slice(60).map((s) => s.share))).toBeLessThan(12); // now and then a little more, and back
    expect(pace.out.size).toBe(0);
  });

  it('that is held back by its processor stays sharp', () => {
    const pace = new Pace();
    const seen = use(pace, () => ({ chip: 9, script: 31 }), 200);
    expect(seen.filter(({ share }) => share < 1).length).toBeLessThan(8);
    expect(seen.slice(-60).filter(({ share }) => share < 1).length).toBeLessThan(2);
    expect(pace.out.size).toBe(0); // the floor and the air have nothing to do with it either
    expect(pace.spent).toBe(false);
  });

  it('that is held back by its processor misses nothing that you would see', () => {
    for (const [script, most] of [[31, 0], [55, 2]]) {
      const pace = new Pace();
      let without = 0;
      for (let n = 0; n < 90; n++) {
        use(pace, () => ({ chip: 9, script }), 1);
        without += Number(pace.out.has('shine') || pace.out.has('air'));
      }
      expect(without).toBeLessThanOrEqual(most); // very slow: each is tried once
    }
  });

  it('that is slow for a few movements keeps its sunbeam, its shining floor and its sharpness at rest', () => {
    const pace = new Pace();
    for (let n = 0; n < 5; n++) {
      use(pace, () => ({ chip: 260, script: 60 }), 1);
      expect([...pace.out].filter((part) => part !== 'floor')).toEqual([]);
      expect(pace.spent).toBe(false);
    }
  });

  it('that is held back by its processor leaves out what does help', () => {
    const pace = new Pace();
    const seen = use(pace, () => ({ chip: 9, script: 17, floor: 13 }), 60);
    expect(pace.out).toEqual(new Set(['floor']));
    expect(seen.at(-1)!.share).toBe(1);
  });

  it('gets its pixels back when fewer of them no longer help', () => {
    const pace = new Pace();
    expect(use(pace, () => ({ chip: 50, script: 6 }), 6).at(-1)!.share).toBeLessThan(0.75);
    const seen = use(pace, () => ({ chip: 15, script: 32 }), 12); // now its battery is spared
    expect(seen.slice(4).filter(({ share }) => share < 1).length).toBeLessThan(2); // tried once more
  });

  it('with every picture on time is not slow, on a screen of 60 or of 120 a second', () => {
    for (const screen of [60, 120]) {
      const pace = new Pace();
      const seen = use(pace, () => ({ chip: 7, script: 5, screen }), 50);
      expect(seen.every(({ share }) => share === 1)).toBe(true);
      expect(pace.out.size).toBe(0);
    }
  });

  it('that is hot for a while is sharp again after it', () => {
    const pace = new Pace();
    const seen = use(pace, (n) => ({ chip: n < 20 ? 60 : 12, script: 6 }), 70);
    expect(seen[15].share).toBeLessThan(0.7);
    expect(seen[45].share).toBe(1);
    expect(changes(seen.slice(45).map((s) => s.share))).toBe(0);
  });

  it('that gets hotter after a long time draws fewer pixels still', () => {
    const pace = new Pace();
    const seen = use(pace, (n) => ({ chip: n < 100 ? 34 : 80, script: 6 }), 120).slice(103);
    expect(seen.reduce((sum, { ms }) => sum + ms, 0) / seen.length).toBeLessThan(20);
  });

  it('isn’t judged wrongly for long when one movement shows much more than another', () => {
    const more = (n: number) => 0.7 + 0.6 * ((Math.abs(Math.sin(n * 127.1)) * 43758.5453) % 1);
    const each = Array.from({ length: 10 }, (_, k) => k * 1000);
    const held = each.map((k) => use(new Pace(), (n) => ({ chip: 9 * more(k + n), script: 31 * more(k + n) }), 100).map(({ share }) => share < 1)).flat();
    expect(held.filter(Boolean).length / held.length).toBeLessThan(0.2);
    expect(Math.max(...held.join('').split('false').map((row) => row.length / 4))).toBeLessThan(25); // movements in a row
    const full = each.map((k) => use(new Pace(), (n) => ({ chip: 50 * more(k + n), script: 6 }), 100)).flat();
    expect(full.reduce((sum, { ms }) => sum + ms, 0) / full.length).toBeLessThan(20);
  });

  it('that crawls doesn’t wait for a rest', () => {
    const pace = new Pace();
    for (let n = 0; n < 12; n++) pace.took(90, LEAST);
    expect(pace.share).toBeLessThan(0.8);
  });

  it('that is much too slow for all its pixels never has to draw them for a whole movement again', () => {
    const pace = new Pace();
    const seen = use(pace, () => ({ chip: 150, script: 30 }), 80).slice(3); // even the fewest don't make it quick
    expect(Math.max(...seen.map(({ ms }) => ms))).toBeLessThan(60);
  });

  it('is not judged by a hiccup, nor by a few pictures', () => {
    const pace = new Pace();
    for (let n = 0; n < 20; n++) pace.took(n === 9 ? 900 : 16.7, LEAST);
    expect(pace.weigh(LEAST)).toBe(false);
    for (let n = 0; n < 5; n++) pace.took(40, LEAST);
    expect(pace.weigh(LEAST)).toBe(false);
  });
});
