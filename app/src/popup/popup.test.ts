import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { compose, PEOPLE, personOf, THINGS, thingOf } from './compose';
import { cut } from './cut';
import { fold } from './fold';
import { TIMES, WEATHERS } from './mood';
import { MOST_PARTS, MOST_SHEETS } from './paper';
import { PLACES } from './places';
import { recipeIn } from './recipe';
import { WORDS } from './words';

const PI = Math.PI;
const isPlace = (name: string) => name in PLACES;

describe('a fold', () => {
  const corner = (m: Matrix4, x: number, y: number) => new Vector3(x, y, 0).applyMatrix4(m);
  const sheet = { z: 0.1, wing: (78 * PI) / 180, way: 1 as const };
  it('stands up when the book is flat open, and lies between the pages when it is shut', () => {
    const open = fold(sheet, PI, 0);
    expect(corner(open.right, 0, 1).y).toBeGreaterThan(0.9);
    const shut = fold(sheet, 0, 0);
    for (const half of [shut.left, shut.right]) for (const x of [0.2, 0.9]) expect(Math.abs(corner(half, half === shut.left ? -x : x, 0.8).y)).toBeLessThan(0.02);
  });
  it('stays glued to both pages and whole at the crease, however far the book is open', () => {
    for (const half of [0.2, 0.7, 1.2, PI / 2]) {
      const { left, right } = fold(sheet, PI / 2 + half, PI / 2 - half);
      for (const y of [0, 0.5, 1]) expect(corner(left, 0, y).distanceTo(corner(right, 0, y))).toBeLessThan(1e-6);
      const foot = corner(right, 0.8, 0);
      expect(Math.atan2(foot.y, foot.x)).toBeCloseTo(PI / 2 - half, 5);
    }
  });
});

describe('cutting', () => {
  it('goes over the crease in two halves, each on its own side', () => {
    const { left, right } = cut([{ ring: [[-0.5, 0], [0.5, 0], [0.5, 0.4], [-0.5, 0.4]] }]);
    expect(left.length).toBeGreaterThan(0);
    expect(left.length).toBe(right.length);
    for (let n = 0; n < left.length; n += 6) expect(left[n]).toBeLessThan(1e-6);
    for (let n = 0; n < right.length; n += 6) expect(right[n]).toBeGreaterThan(-1e-6);
  });
});

describe('every place', () => {
  const things = Object.keys(THINGS);
  const people = Object.keys(PEOPLE);
  it.each(Object.keys(PLACES))('%s: at any time, in any weather, with whatever is in it, it can be cut and stays in the book', (place) => {
    let n = 0;
    for (const time of TIMES)
      for (const weather of WEATHERS) {
        const some = <T>(all: T[], most: number) => Array.from({ length: Math.min(most, all.length) }, () => all[(n++ * 7) % all.length]);
        const scene = compose({ place, time, weather, things: some(things, 4).map((what) => ({ what })), people: some(people, 3).map((what) => ({ what })), say: '' }, `${n}`);
        expect(scene.layers.length * 2).toBeLessThanOrEqual(MOST_SHEETS);
        expect(new Set(scene.layers.flatMap((l) => l.cards.map((c) => c.part))).size).toBeLessThanOrEqual(MOST_PARTS);
        for (const { cards, z } of scene.layers) {
          expect(Math.abs(z)).toBeLessThan(0.75);
          for (const { shapes } of cards)
            for (const { ring } of shapes)
              for (const [x, y] of ring) {
                expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
                expect(Math.abs(x)).toBeLessThanOrEqual(1.02);
                expect(y).toBeLessThanOrEqual(1.6);
              }
        }
      }
  });
  it('is the same again for the same book', () => {
    const make = (seed: string) => JSON.stringify(compose({ place: 'sea', time: 'dusk', things: [{ what: 'ship' }], say: '' }, seed).layers);
    expect(make('a')).toBe(make('a'));
    expect(make('a')).not.toBe(make('b'));
  });
});

describe('words', () => {
  it('are found also when they are written a little differently', () => {
    const [one] = Object.keys(THINGS);
    expect(thingOf(`Red ${one}`)).toBe(one);
    expect(thingOf('something nobody ever drew xyz')).toBeUndefined();
    expect(personOf(Object.keys(PEOPLE)[0].toUpperCase())).toBe(Object.keys(PEOPLE)[0]);
  });
  it('are the ones the server chooses from (with -u they are written there)', async () => {
    await expect(`${JSON.stringify(WORDS, undefined, 1)}\n`).toMatchFileSnapshot('../../../backend/src/shelf/ai/popup_words.json');
  });
});

describe('a recipe', () => {
  const say = 'Jim helps his mother in an inn by the sea.';
  it('loses only what is wrong with it', () => {
    const told = { openings: [{ place: 'Sea', time: 'noon', weather: 'Rain', things: [{ what: 'ship', at: 'left', colour: 'crimson' }, 'chest', { at: 'left' }], people: 'nobody', say: ` ${say}\n` }, { place: 'forest', say }, { place: 'the moon', say }] };
    expect(recipeIn(told, isPlace)).toEqual({
      openings: [
        { place: 'sea', time: undefined, weather: 'rain', things: [{ what: 'ship', at: 'left' }], people: [], say },
        { place: 'forest', things: [], people: [], say },
      ],
    });
  });
  it('is none when too little of it can be used, and empty when they say they don’t know the book', () => {
    expect(recipeIn({ openings: [{ place: 'sea', say }] }, isPlace)).toBeUndefined();
    expect(recipeIn('no', isPlace)).toBeUndefined();
    expect(recipeIn({ openings: [] }, isPlace)).toEqual({ openings: [] });
  });
});
