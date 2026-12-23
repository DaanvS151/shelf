import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import type { Item, Unit } from '../data/types';
import { PlacePhoto } from './PlacePhoto';

vi.mock('../api', () => ({ picture: (name: string) => name })); // these need a browser
vi.mock('../lib/router', () => ({ reducedMotion: () => true }));
vi.mock('../lib/hooks', () => ({ useSize: () => [null, { width: 300, height: 400 }] }));

const unit = { id: 'u', compartments: [], photo: { image: 'case.jpg', width: 2000, height: 1000, fromFace: [[2, 0, 0], [0, 2, 0], [0, 0, 1]] } } as unknown as Unit;
const drawn = (item: Partial<Item>) => {
  const html = renderToStaticMarkup(createElement(PlacePhoto, { item: { id: 'i', shelf: 's', ...item } as Item, unit, alt: '' }));
  return /class="place__line" d="M([^Z]*)Z/.exec(html)![1].split('L').map((p) => p.split(' ').map((v) => Math.round(Number(v))));
};

it('points out a book on the photo of its bookcase, along its slant', () => {
  expect(drawn({ box: [100, 50, 130, 250] })).toEqual([[200, 100], [260, 100], [260, 500], [200, 500]]);
  // 30 by 200 mm at 45 degrees, its top to the right: the outline of the book, not of the box around it.
  const half = (230 * Math.SQRT1_2) / 2;
  const [tl, tr, br, bl] = drawn({ box: [200 - half, 200 - half, 200 + half, 200 + half], lean: 45, size: [30, 200] });
  expect([Math.hypot(tr[0] - tl[0], tr[1] - tl[1]), Math.hypot(bl[0] - tl[0], bl[1] - tl[1])].map((v) => Math.round(v / 5) * 5)).toEqual([60, 400]);
  expect(tr[0]).toBe(Math.round(2 * (200 + half)));
  expect(bl[1]).toBeLessThan(br[1]);
});
