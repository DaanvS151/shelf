import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { GAMES, lastWords, MEN } from './games';
import { Men, pose } from './men';

const STEP = 1 / 60;
/** Two rows on the shelves, a good way from the table. */
const homes = MEN.map(({ white }, n) => ({ at: new Vector3((n % 16) * 0.027 - 0.32, white ? 0.09 : 0.41, -1.04), turn: n }));

function company(places: (typeof homes)[number][] | undefined[] = homes) {
  const said: (string | undefined)[] = [];
  const men = new Men(places, 0.296, { say: (text) => said.push(text), knock: () => {} });
  const matrix = new Matrix4();
  /** Runs on until everybody stands, or for so many seconds; says how long that took. */
  const run = (most = 60) => {
    let [time, broken] = [0, false];
    for (; time < most; time += STEP) {
      const moving = men.step(STEP);
      broken ||= men.all.some((man) => !pose(man, matrix).elements.every(Number.isFinite));
      if (!moving) break;
    }
    expect(broken).toBe(false);
    return time;
  };
  const rest = JSON.stringify(men.all);
  return { men, said, run, home: () => expect(JSON.stringify(men.all)).toBe(rest) };
}

describe('the chess men', () => {
  it.each(GAMES)('play $who and stand exactly where they stood', (game) => {
    for (const places of [homes, MEN.map(() => undefined)]) {
      const { men, said, run, home } = company(places);
      men.play(game);
      const time = run();
      expect(time).toBeGreaterThan(18);
      expect(time).toBeLessThan(45);
      expect(said[0]).toBe(game.who);
      expect(said.slice(-2)).toEqual([lastWords(game), undefined]);
      home();
      expect(men.step(STEP)).toBe(false);
    }
  });

  it('go straight to the end at a second tap, and home at a third', () => {
    for (const when of [0.1, 0.9, 2.5, 6, 15]) {
      const { men, said, run, home } = company();
      men.play(GAMES[0]);
      run(when);
      men.play(GAMES[1]);
      run(2.2);
      expect(said.at(-1)).toBe(lastWords(GAMES[0]));
      men.play(GAMES[1]);
      expect(run()).toBeLessThan(3.5);
      home();
    }
  });

  it('are home within a second when somebody turns away', () => {
    for (const when of [0.3, 1.7, 5, 12, 26, 29]) {
      const { men, run, home } = company();
      men.play(GAMES[0]);
      run(when);
      men.stop();
      run(0.8);
      expect(men.all.every(({ at, home: place }) => at.equals(place.at))).toBe(true);
      expect(run()).toBeLessThan(0.6); // the last of them still rock a little on their feet
      home();
    }
  });

  it('turn round in the air for another game', () => {
    const { men, said, run, home } = company();
    men.play(GAMES[0]);
    run(6);
    men.stop();
    run(0.3);
    men.play(GAMES[1]);
    run();
    expect(said.slice(-2)).toEqual([lastWords(GAMES[1]), undefined]);
    home();
  });
});
