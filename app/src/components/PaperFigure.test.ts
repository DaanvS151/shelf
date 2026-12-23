import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import cast from '../../public/people/figures/cast.json';
import { handOf } from '../lib/hands';
import { PERSONAS } from '../lib/persona';
import type { Pose } from '../lib/figures';
import { PaperFigure, sits } from './PaperFigure';

const drawn = (who: string, pose: Pose, facing?: 'left' | 'right') => renderToStaticMarkup(createElement(PaperFigure, { who, pose, height: 160, facing }));

describe('a paper figure', () => {
  it('is there for everybody, in every pose, and whoever cannot sit stays on their feet', () => {
    for (const { key } of PERSONAS) {
      for (const pose of ['rest', 'show', 'read', 'sit'] as const) expect(drawn(key, pose), `${key} ${pose}`).toContain(`figures/${key}.webp`);
    }
    expect([sits('vimes'), sits('plain')]).toEqual([true, false]);
    expect(drawn('plain', 'sit')).toBe(drawn('plain', 'rest'));
    expect(drawn('somebody who left', 'rest')).toBe('');
  });

  it('is cut out of the picture at the size that was asked for, also the other way round', () => {
    const [x, y, w] = cast.vimes.show;
    const html = drawn('vimes', 'show', 'left');
    expect(html).toContain(`width:${w / 4}px`);
    expect(html).toContain(`background-position:${-x / 4}px ${-y / 4}px`);
    expect(html).toContain('scale:-1 1');
  });
});

it('everybody writes in their own hand', () => {
  const hands = PERSONAS.map(({ key }) => JSON.stringify(handOf(key)));
  expect(new Set(hands).size).toBe(PERSONAS.length);
});
