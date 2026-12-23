import { beforeEach, describe, expect, it } from 'vitest';
import { ago, between, forgetBonds, happened, madeUp, mindsOf } from './bonds';
import { keep } from './keep';

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 20, 12);
beforeEach(() => void forgetBonds());

describe('what they remember', () => {
  it('is told to those who were part of it, the latest first', () => {
    happened([{ who: ['vimes', 'granny'], what: 'She laughed.' }], 'Dune', now - 3 * DAY);
    happened([{ who: ['poirot', 'granny'], what: 'He gave in.' }], undefined, now - DAY);
    expect(between(['vimes', 'granny', 'poirot'], undefined, now)).toBe('- Poirot and Granny, yesterday: He gave in.\n- Vimes and Granny, 3 days ago, over "Dune": She laughed.');
    expect(between(['vimes', 'granny', 'poirot'], 'vimes', now)).not.toContain('He gave in');
    expect(between(['vimes', 'poirot'], undefined, now)).toBe('');
  });
  it('is only the last few things of each pair', () => {
    for (let n = 0; n < 9; n++) happened([{ who: n % 2 ? ['vimes', 'granny'] : ['granny', 'vimes'], what: `${n}` }], undefined, now + n);
    expect(between(['vimes', 'granny'], undefined, now).match(/: \d/g)).toEqual([': 8', ': 7', ': 6', ': 5', ': 4']);
  });
  it('can be forgotten, and that can be undone', () => {
    happened([{ who: ['vimes', 'granny'], what: 'She laughed.' }]);
    madeUp('dune', 'vimes', { note: 'loves.', cares: 5 });
    const back = forgetBonds();
    expect([between(['vimes', 'granny']), mindsOf('dune')]).toEqual(['', {}]);
    back();
    expect(between(['vimes', 'granny'])).toContain('She laughed.');
    expect(mindsOf('dune')).toEqual({ vimes: { note: 'loves.', cares: 5 } });
  });
  it('stays small, and survives what it can’t read', () => {
    for (let n = 0; n < 60; n++) madeUp(`w${n}`, 'vimes', { note: 'x', cares: 1 }, now + n);
    expect(mindsOf('w0')).toEqual({});
    expect(mindsOf('w59')).toHaveProperty('vimes');
    keep.set('bonds', '{');
    expect(mindsOf('w59')).toEqual({});
  });
  it('says how long ago in words', () => {
    expect([0, 1, 5, 30].map((days) => ago(now - days * DAY, now))).toEqual(['today', 'yesterday', '5 days ago', '4 weeks ago']);
  });
});
