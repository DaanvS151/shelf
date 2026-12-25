/** Places out of doors that the first ones left out: towns in other countries, a stream, an open sky, a yard, a wall with a window. */
import { arch, between, box, circle, hills, line, star, type Dice } from '../draw';
import { blend, shift } from '../colour';
import { THICK, type Outline, type Ring } from '../cut';
import kit from '../kit.json';
import type { Tone } from '../paper';
import type { Card, Flat, Layer, Motion } from '../scene';
import { HALF, heaven, heap, mist, sheet, sunIn, type Making, type Place } from './common';
import { blades, bloom, bush as scrub, card, corner, crown, drift, earth, glitter, inSnow, oak, patches, ripples, round, snowy, soft, stones, strewn, strip, sunny, swell, sway, trail, treeline, tuft, upright, water as wet, horizon, birch, type Point } from './land';
import { bank, tower } from './other';
import * as wild from './nature';
import {
  awning, beam, blocks, bush, cat, count, cypress, goat, dome, GLASS, glass, glow, ground, IRON, lamps, lathe, letterbox, mix, ogive, palm, pavements, pigeons, Pile, pools, pot, range, rope, rows, sag, shrub, side, SNOW, street, swoop, thin, tree, washing, water,
  type Spot, type Style,
} from './town';

/* ---- What several of them need ---- */

const DRAWN = kit as unknown as Record<string, { wide: number; art: [string, number[][][]][] }>;
interface Prop {
  way?: number;
  level?: number;
  /** Turned over to one side, in radians, about its foot. */
  lean?: number;
  colour?: string;
  move?: Motion;
  /** Leave out these sheets of the drawing. */
  without?: readonly number[];
  /** These sheets have a lamp behind them at night. */
  lamps?: readonly number[];
}
/** One of the things that are drawn already, as a part of the place: it stands on (x, y) and looks to the right, or with way -1 to the left. */
export function prop(p: Pile, name: string, x: number, y: number, high: number, { way = 1, level = 4, lean = 0, colour, move, without = [], lamps = [] }: Prop = {}) {
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  DRAWN[name].art.forEach(([paper, shapes], k) => {
    if (without.includes(k)) return;
    const rings = shapes.map((sheet) => sheet.map((steps): Ring => {
      let [a, b] = [0, 0];
      return count(steps.length / 2, (n) => {
        a += steps[n * 2];
        b += steps[n * 2 + 1];
        const [u, v] = [(way * a * high) / 1000, (b * high) / 1000];
        return [x + u * c + v * s, Math.max(0, y - u * s + v * c)] as const;
      });
    }));
    if (p.night && lamps.includes(k)) p.lit(rings.map(([ring, ...holes]) => ({ ring, holes })), level + k * 0.26, '#ffd27d', { thick: 0.0015 });
    else p.put(level + k * 0.26, paper[0] === '*' && colour ? blend(paper.slice(1), colour, 0.8) : paper.replace('*', ''), rings.map(([ring, ...holes]) => ({ ring, holes })), { part: name, thick: k ? 0.0015 : 0.004, move });
  });
}
/** Uprights with a rail on top: so thin that they need no edge. */
export function railing(p: Pile, from: number, to: number, y: number, high: number, step: number, level: number, colour = IRON, wide = 0.0035) {
  const n = Math.max(2, Math.round((to - from) / step));
  p.put(level, colour, [...count(n + 1, (k) => box(mix(from, to, k / n), y, wide, high)), box((from + to) / 2, y + high - wide, to - from + wide, wide * 1.8), box((from + to) / 2, y + high * 0.12, to - from, wide * 1.2)], { thick: 0.0015 });
}
const both = [-1, 1] as const;
const paper = ({ mood }: Making, colour: string, far = 0.06) => mood.tone(mood.weather === 'snow' ? blend(colour, SNOW, 0.75) : colour, far).top;

/* ---- London ---- */

const LONDON: Style = { walls: ['#b8925e', '#94503e', '#eadfc8', '#a87a52'], roofs: ['#4b5262'], trim: '#f5ecd8', doors: ['#27323f', '#7a2a2e', '#2b4a40', '#26262e'], tops: ['flat', 'mansard', 'flat'], pane: 'sash', bricks: 6, flowers: 0.3 };
/** A plane tree in town: a pale trunk with patches, and an airy crown with little balls hanging from it. */
export function plane(p: Pile, x: number, high: number, green: string, level = 3) {
  tree(p, x, 0, high, green, level);
  const { d } = p;
  p.put(level + 0.4, '#b5a07e', count(6, (n) => { const [a, b] = [x + (n % 2 ? 0.006 : -0.006), high * (0.05 + n * 0.055)]; return [[a - 0.006, b], [a + 0.005, b + 0.004], [a + 0.006, b + 0.02], [a - 0.004, b + 0.024]] as Spot[]; }), { thick: 0.003 });
  if (p.mood.weather !== 'snow') p.put(level + 3.8, '#8a7a45', count(7, (n) => circle(x + (n - 3) * high * 0.07, high * between(d, 0.5, 0.62), high * 0.011, 7)), { thick: 0.003 });
}
const london: Place = {
  when: 'London at any time from 1700 to today: terraces, the clock tower of Westminster by a misty river, gas lamps, a plane tree, a red pillar box; no cars, so it serves Dickens as well as now',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const river = '#6f8f94';
    // The far bank in the haze: St Paul's, spires, chimneys, and Westminster with its clock.
    const city = new Pile(making, 0.72);
    const px = -way * 0.27;
    city.put(2, '#8fa0a4', [...count(19, (n) => { const x = -0.88 + n * 0.098; return box(x, 0.12, between(d, 0.07, 0.11), between(d, 0.1, 0.2)); }), box(px, 0.12, 0.3, 0.19), box(px, 0.3, 0.11, 0.085), ...both.map((k) => lathe(px + k * 0.125, 0.3, [[0.026, 0], [0.026, 0.1], [0.018, 0.12], [0, 0.17]]))]);
    city.put(1, '#8fa0a4', [-0.8, -0.62, 0.58, 0.79].map((x) => lathe(way * x, 0.2, [[0.022, 0], [0.022, 0.14], [0.012, 0.16], [0, 0.32]])));
    dome(city, px, 0.37, 0.075, '#7d96a4', 3, 0.02);
    const west = new Pile(making, 0.36);
    const [cx, stone] = [way * 0.11, '#d2ae72'];
    const [from, to] = way > 0 ? [cx + 0.06, 0.62] : [-0.62, cx - 0.06];
    // The long front of the parliament: bays with tall windows, and a pinnacle on every pier.
    const bays = 11;
    const bay = (to - from) / bays;
    const panes = count(bays, (n) => n).flatMap((n) => [0.15, 0.245].map((y) => ogive(from + (n + 0.5) * bay, y, bay * 0.42, 0.07)));
    west.put(0, GLASS, [box((from + to) / 2, 0.1, to - from - 0.01, 0.22)]).lit(panes.filter(() => west.home(0.7)).map((r) => box((r[0][0] + r[1][0]) / 2, r[0][1] - 0.003, bay * 0.5, 0.078)));
    west.put(2, stone, [{ ring: box((from + to) / 2, 0.1, to - from, 0.24), holes: panes }]).put(3, shift(stone, 0.06), [...count(bays + 1, (n) => lathe(from + n * bay, 0.1, [[0.007, 0], [0.007, 0.26], [0.01, 0.265], [0, 0.31]])), box((from + to) / 2, 0.232, to - from, 0.006), box((from + to) / 2, 0.335, to - from, 0.01)]);
    west.put(1, '#5a6470', [[[from, 0.34], [to, 0.34], [to - way * 0.02, 0.385], [from + 0.02, 0.385]]]);
    prop(west, 'clock tower', cx, 0.1, 0.92, { level: 4, lamps: [8] });
    if (west.night) west.lit([circle(cx, 0.562, 0.005, 12)], 8.6, '#ffe6a0', { part: 'face', thick: 0.0015, shine: { at: [cx, 0.562], wide: 0.7, much: 0.5, colour: '#ffdf9a' } });
    // The bridge of Westminster, low over the water.
    const span = new Pile(making, 0.3);
    const [bx, wide] = [-way * 0.24, 0.62];
    const arches = count(4, (n) => arch(bx + (n - 1.5) * wide * 0.235, 0.03, wide * 0.19, 0.088, 14));
    span.put(3, '#7f9a80', [{ ring: [[bx - wide / 2, 0], [bx + wide / 2, 0], ...line(14, (t) => [bx + (0.5 - t) * wide, 0.142 + 0.016 * Math.sin(Math.PI * t)] as [number, number])], holes: arches }]).put(4, '#a5b89a', [rope(line(14, (t) => [bx + (t - 0.5) * wide, 0.148 + 0.016 * Math.sin(Math.PI * t)] as [number, number]), 0.01), ...count(5, (n) => lathe(bx + (n - 2) * wide * 0.235, 0, [[0.014, 0], [0.011, 0.16]]))]);
    lamps(span, count(4, (n) => bx + (n - 1.5) * wide * 0.235), 0.1, 0.16);
    prop(span, 'sailing boat', way * 0.27, 0.02, 0.17, { way: -way, level: 3 });
    // The embankment, with its wall and its lamps.
    const wall = new Pile(making, 0.17);
    blocks(wall, -0.5, 0.5, 0.075, '#b5a88f');
    wall.put(4, '#cfc3aa', [box(0, 0.072, 1.0, 0.016)]);
    lamps(wall, [-0.24, 0.235], 0.3, 0.02, 5);
    pigeons(wall, [[way * 0.06, 0.086, 1], [way * 0.13, 0.086, -1]], 0.034, '#6f7884', 6);
    const main = new Pile(making, 0.13);
    const homes = { floors: [3, 4], floor: 0.178, wide: [0.19, 0.22], shop: false } as const;
    for (const k of both) street(main, LONDON, k > 0 ? 0.4 : -0.92, k > 0 ? 0.92 : -0.4, homes);
    for (const k of both) railing(main, k > 0 ? 0.42 : -0.9, k > 0 ? 0.9 : -0.42, 0, 0.07, 0.016, 8.4);
    main.smoke(3, 1, '#d9d2c8');
    const near = new Pile(making, 0.05);
    plane(near, -way * 0.8, 0.72, pickGreen(d), 3);
    lamps(near, [way * 0.84], 0.52);
    const edge = new Pile(making, 0);
    letterbox(edge, way * 0.68, 0.25);
    for (const k of both) edge.put(2, IRON, [box(k * 0.82, 0.1, 0.18, 0.007), box(k * 0.82, 0.028, 0.18, 0.007), ...count(7, (n) => lathe(k * 0.82 - 0.09 + n * 0.03, 0, [[0.003, 0], [0.003, 0.11], [0.007, 0.122], [0, 0.145]]))]);
    shrub(edge, -way * 0.72, 0.03, 0.06, '#4f7048', 0);
    shrub(edge, -way * 0.88, 0.03, 0.05, '#4f7048', 0);
    pigeons(edge, [[-way * 0.6, 0, 1], [-way * 0.52, 0, -1]], 0.06, '#7f8791', 4);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4 }), city.layer(-0.54), west.layer(-0.47, 82), water(making, -0.41, 0.075, river, 0.34, 0), span.layer(-0.33, 81, -1), water(making, -0.28, 0.045, shift(river, 0.02), 0.2, 1.4), wall.layer(-0.22, 81, -1), main.layer(-0.16, 76, -1), near.layer(0.06), edge.layer(0.53)].map((l, n) => (n === 2 ? { ...l, cards: [...l.cards, mist(making, 0.19, 0.1, n, 0.045)] } : l)),
      ground: ground(mood, '#9a9184', '#6f7f80', 0.35, 'stones', false, [...pavements(mood, [-0.36, 0.36], [-0.56, 0.56], -0.18, '#c9bfab'), ...pools(mood, [[way * 0.84, 0.1], [-0.24, -0.12], [0.235, -0.12]], 0.24)]),
      rows: rows({ back: { z: -0.12 }, middle: { z: -0.02 }, air: { on: () => 0.9 } }),
      fire: glow(mood, 0, 0.42, 0.1, 0.42),
    };
  },
};
const pickGreen = (d: Dice) => (d() < 0.25 ? '#b8933f' : d() < 0.5 ? '#6f8f45' : '#5f8a4c');

/* ---- Paris ---- */

const PARIS: Style = { walls: ['#ead9b6', '#e0c9a0', '#f0e4c8'], roofs: ['#75879a'], trim: '#fbf3df', doors: ['#8fa3a8', '#7d9488', '#a8a090'], tops: ['flat'], pane: 'sash', bricks: 0 };
/** A tall house of cream stone: shops or a gate below, windows down to the floor with iron before them, and a roof of zinc full of attic windows. */
function immeuble(p: Pile, x: number, wide: number, floors: number, floor: number, { cafe = '', shut = 0.8 }: { cafe?: string; shut?: number } = {}) {
  const { d } = p;
  const s = p.style(PARIS);
  const wall = p.other(PARIS.walls);
  const w = wide / 2;
  const base = floor * 1.12;
  const cols = Math.max(2, Math.round(wide / 0.078));
  const step = wide / cols;
  const [pw, ph] = [step * 0.44, floor * 0.68];
  const eaves = base + (floors - 1) * floor;
  const holes: Ring[] = [];
  p.put(0, GLASS, [box(x, 0, wide - 0.02, eaves - 0.01)]);
  for (let f = 1; f < floors; f++) {
    const y = base + (f - 1) * floor;
    for (let c = 0; c < cols; c++) holes.push(...glass(p, s, x - w + step * (c + 0.5), y + floor * 0.09, pw, ph, true, d() < shut ? s.doors[0] : '', 0.6));
    // The second floor and the top one have a balcony all along, the others a rail to each window.
    const along = f === 1 || f === floors - 1;
    if (along) {
      p.put(6, shift(wall, -0.06), [box(x, y - 0.002, wide * 0.97, 0.011), ...count(cols + 1, (c) => box(x - w + 0.02 + (c * (wide - 0.04)) / cols, y - 0.018, 0.01, 0.018))]);
      railing(p, x - w * 0.96, x + w * 0.96, y + 0.008, floor * 0.3, 0.0135, 7);
    } else for (let c = 0; c < cols; c++) railing(p, x - w + step * (c + 0.5) - pw * 0.72, x - w + step * (c + 0.5) + pw * 0.72, y + floor * 0.05, floor * 0.26, 0.0135, 7);
  }
  if (cafe) {
    const h = base * 0.72;
    const bays = 4;
    const bay = (wide * 0.94) / bays;
    const panes = count(bays, (n) => box(x - wide * 0.47 + (n + 0.5) * bay, n === 1 ? 0.008 : base * 0.18, bay * 0.8, n === 1 ? h * 0.92 : h * 0.72));
    holes.push(...panes);
    p.lit([box(x, 0.004, wide * 0.92, h)], 1, '#ffd08a').put(1.4, '#6d4636', [box(x, base * 0.3, wide * 0.9, 0.005), ...count(13, (n) => lathe(x - wide * 0.42 + n * wide * 0.07, base * 0.32, [[0.004, 0], [0.004, 0.02], [0.0016, 0.026], [0.0016, 0.036]]))], { thick: 0.003 });
    p.put(3, cafe, [{ ring: box(x, 0, wide * 0.98, base * 0.94), holes: panes }]).put(4, shift(cafe, 0.08), count(bays, (n) => n).filter((n) => n !== 1).map((n) => box(x - wide * 0.47 + (n + 0.5) * bay, base * 0.04, bay * 0.72, base * 0.1)), { thick: 0.003 });
    p.put(4, '#f6e6bc', count(9, (n) => box(x + (n - 4) * wide * 0.082, base * 0.83, wide * (n % 3 === 1 ? 0.034 : 0.058), base * 0.055)), { thick: 0.003 });
    awning(p, x, base * 0.62, wide * 1.04, base * 0.3, cafe, 8);
  } else {
    const gate = Math.floor(cols / 2);
    count(cols, (c) => {
      const cx = x - w + step * (c + 0.5);
      if (c === gate) p.put(3, s.trim, [arch(cx, 0, step * 0.94, base * 0.86, 10)]).put(4, '#3f5a56', [arch(cx, 0, step * 0.74, base * 0.78, 10)]).put(5, '#577570', both.flatMap((k) => [box(cx + k * step * 0.17, base * 0.05, step * 0.24, base * 0.2), box(cx + k * step * 0.17, base * 0.29, step * 0.24, base * 0.22)]), { thick: 0.003 });
      else holes.push(...glass(p, s, cx, base * 0.2, pw * 1.1, base * 0.5, true, '', 0.6));
    });
    // Dressed stone: long joints from side to side.
    p.put(2.5, shift(wall, -0.06), count(5, (n) => box(x, base * (0.12 + n * 0.17), wide, 0.0035)), { thick: 0.0015 });
  }
  p.put(2, wall, [{ ring: box(x, 0, wide, eaves), holes }]).put(3, s.trim, [box(x, eaves - 0.012, wide + 0.018, 0.017), box(x, base - 0.02, wide + 0.006, 0.01), ...count(Math.round(wide / 0.02), (n) => box(x - w + (n + 0.5) * (wide / Math.round(wide / 0.02)), eaves - 0.021, 0.008, 0.01))]);
  const [zinc, steep] = [p.open('#75879a'), floor * 0.92];
  p.put(4, zinc, [[[x - w - 0.006, eaves + 0.004], [x + w + 0.006, eaves + 0.004], [x + w * 0.9, eaves + steep], [x - w * 0.9, eaves + steep]]]).put(5, shift(zinc, -0.06), count(cols * 3, (n) => { const u = ((n + 0.5) / (cols * 3)) * 2 - 1; return beam([x + u * w, eaves + 0.008], [x + u * w * 0.9, eaves + steep], 0.0032); }), { thick: 0.0015 });
  p.put(5, shift(zinc, 0.08), [[[x - w * 0.93, eaves + steep - 0.005], [x + w * 0.93, eaves + steep - 0.005], [x + w * 0.7, eaves + steep + floor * 0.2], [x - w * 0.7, eaves + steep + floor * 0.2]]]);
  for (let c = 0; c < cols; c++) {
    const [cx, cy, r] = [x - w * 0.93 + (wide * 0.93 * (c + 0.5)) / cols, eaves + floor * 0.12, step * 0.2];
    p.put(6, s.trim, [{ ring: [...lathe(cx, cy, [[r * 1.35, 0], [r * 1.35, floor * 0.46], [r * 0.8, floor * 0.58], [0, floor * 0.62]])], holes: [box(cx - r * 0.5, cy + 0.008, r * 0.84, floor * 0.38), box(cx + r * 0.5, cy + 0.008, r * 0.84, floor * 0.38)] }]).put(5.4, GLASS, [box(cx, cy, r * 2, floor * 0.42)]);
    if (p.home(0.7)) p.lit([box(cx, cy, r * 2, floor * 0.42)], 5.6);
  }
  // Chimneys as broad as a wall, with a row of clay pots.
  for (const k of d() < 0.5 ? [-0.62] : [0.6, -0.2]) {
    const [cx, cy, cw] = [x + k * w, eaves + steep + floor * 0.12, wide * 0.24];
    p.put(1, '#cdb58c', [box(cx, eaves + steep * 0.5, cw, cy - eaves - steep * 0.5 + 0.055)]).put(1.5, '#a98a62', [box(cx, cy + 0.048, cw * 1.12, 0.01)]).put(1, '#c0704a', count(5, (n) => lathe(cx + (n - 2) * cw * 0.2, cy + 0.056, [[0.0055, 0], [0.0045, 0.022 + (n % 2) * 0.008]])));
    p.chimneys.push([cx, cy + 0.08]);
  }
  return eaves + steep;
}
/** A little round table and a chair of cane, for on the pavement. */
export function terrace(p: Pile, x: number, high: number, way: number, colour: string, level = 4) {
  const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + way * u * high, v * high]);
  p.put(level, IRON, [lathe(x, 0, [[high * 0.2, 0], [high * 0.2, high * 0.03], [high * 0.03, high * 0.08], [high * 0.03, high * 0.7]])]).put(level + 0.4, '#e9dfc8', [box(x, high * 0.69, high * 0.72, high * 0.05)]);
  p.put(level + 0.8, '#f8f1e0', [at([[-0.2, 0.74], [-0.06, 0.74], [-0.03, 0.86], [-0.23, 0.86]]), at([[-0.27, 0.735], [0.01, 0.735], [0.01, 0.752], [-0.27, 0.752]])]).put(level + 0.8, '#5f7f4c', [at([[0.09, 0.74], [0.21, 0.74], [0.21, 0.98], [0.17, 1.04], [0.17, 1.14], [0.13, 1.14], [0.13, 1.04], [0.09, 0.98]])]);
  p.put(level + 0.2, '#b98a50', [at([[0.52, 0], [0.57, 0], [0.62, 0.44], [0.55, 0.44]]), at([[0.93, 0], [0.98, 0], [1.02, 0.46], [1.13, 1.0], [1.06, 1.02], [0.94, 0.46]]), at([[0.5, 0.42], [1.0, 0.42], [1.0, 0.49], [0.5, 0.49]])]).put(level + 0.6, colour, [at([[0.95, 0.52], [1.02, 0.52], [1.12, 0.97], [1.03, 0.99]]), at([[0.52, 0.44], [0.98, 0.44], [0.98, 0.47], [0.52, 0.47]])], { thick: 0.003 });
}
/** The round green column with its posters. */
function column(p: Pile, x: number, high: number) {
  const r = high * 0.13;
  const green = '#2f5b4a';
  p.put(3, green, [lathe(x, 0, [[r * 1.2, 0], [r * 1.2, high * 0.06], [r, high * 0.08], [r, high * 0.74]])]).put(5, green, [lathe(x, high * 0.72, [[r * 1.28, 0], [r * 1.36, high * 0.03], [r * 1.2, high * 0.06]]), lathe(x, high * 0.78, [[r * 1.1, 0], [r * 0.96, high * 0.07], [r * 0.45, high * 0.13], [r * 0.12, high * 0.15], [r * 0.1, high * 0.19], [0, high * 0.22]])]);
  p.put(6, shift(green, 0.1), [box(x, high * 0.745, r * 2.5, 0.005), ...count(7, (n) => circle(x + (n - 3) * r * 0.36, high * 0.768, r * 0.1, 8))], { thick: 0.003 });
  const posters: [number, number, number, number, string][] = [[-0.42, 0.42, 0.95, 0.27, '#d8553a'], [0.5, 0.46, 0.86, 0.23, '#e5b54a'], [-0.4, 0.13, 0.95, 0.26, '#3f7f8e'], [0.5, 0.13, 0.86, 0.3, '#efe0bd']];
  posters.forEach(([a, b, w, h, c], n) => { p.put(4, c, [box(x + a * r, high * b, w * r, high * h)]); p.put(4.5, n === 3 ? '#a8322d' : '#fbf0d4', n % 2 ? [star(x + a * r, high * (b + h * 0.6), r * 0.26, 5), box(x + a * r, high * (b + h * 0.16), w * r * 0.7, high * 0.018)] : [circle(x + a * r, high * (b + h * 0.62), r * 0.17, 12), [[x + (a - 0.2) * r, high * (b + h * 0.18)], [x + (a + 0.2) * r, high * (b + h * 0.18)], [x + a * r, high * (b + h * 0.56)]], box(x + a * r, high * (b + h * 0.08), w * r * 0.7, high * 0.014)], { thick: 0.003 }); });
}
const paris: Place = {
  when: 'Paris, or another great French town: tall cream houses with zinc roofs and iron balconies, a café with its awning, Notre-Dame far off; for the Eiffel tower add that as a thing (far)',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const [red, green] = [pickOf(d, ['#a8322d', '#2f5b4a', '#8a3a4a']), pickOf(d, ['#7d9a4c', '#6f9350', '#c39a45'])];
    // Roofs behind roofs, and the two towers of Notre-Dame.
    const roofs = new Pile(making, 0.66);
    roofs.put(3, '#a5b0b8', count(14, (n) => { const [x, w, h] = [-0.86 + n * 0.132, between(d, 0.12, 0.17), between(d, 0.3, 0.42)]; return [[x - w / 2, 0], [x + w / 2, 0], [x + w * 0.5, h], [x + w * 0.38, h + 0.05], [x - w * 0.38, h + 0.05], [x - w / 2, h]] as Spot[]; }).map((r) => r.map(([x, y]) => [Math.max(-0.92, Math.min(0.92, x)), y] as const)));
    roofs.put(1, '#c39a80', count(12, (n) => box(-0.8 + n * 0.145, 0.3, 0.03, between(d, 0.1, 0.17))));
    const lady = new Pile(making, 0.46);
    const [nx, stone] = [way * 0.06, '#e0c792'];
    const tall = both.flatMap((k) => [-1, 1].map((q) => ogive(nx + k * 0.082 + q * 0.021, 0.58, 0.026, 0.17)));
    const doors = [-0.082, 0, 0.082].map((k) => ogive(nx + k, 0.06, 0.05, 0.13));
    // The roof and the thin spire behind the towers, and the arches that prop the nave.
    const lead = '#7d8d98';
    lady.put(-1, lead, [[[nx - 0.05, 0.5], [nx + 0.05, 0.5], [nx, 0.665]], lathe(nx, 0.6, [[0.019, 0], [0.019, 0.05], [0.0125, 0.062], [0.0125, 0.105], [0.015, 0.11], [0.004, 0.24], [0.004, 0.36]]), star(nx, 0.955, 0.013, 4, 0.3), ...both.flatMap((k) => [0.03, 0.07].map((a) => [[nx + k * (0.013 + a * 0.2), 0.7 - a], [nx + k * 0.024, 0.725 - a], [nx + k * (0.009 + a * 0.1), 0.725 - a]] as Ring))])
      .put(-1, shift(stone, -0.12), [...both.flatMap((k) => [0.3, 0.42].map((y) => rope(line(8, (t) => [nx + k * (0.125 + 0.07 * t), y + 0.055 * Math.cos((t * Math.PI) / 2)] as [number, number]), 0.012))), ...both.flatMap((k) => [lathe(nx + k * 0.196, 0, [[0.013, 0], [0.013, 0.42], [0.009, 0.43], [0, 0.49]])])]);
    lady.put(0, '#4d4a52', [box(nx, 0.06, 0.25, 0.49), ...both.map((k) => box(nx + k * 0.082, 0.5, 0.08, 0.29))]).lit([...tall.filter(() => lady.home(0.5)), circle(nx, 0.44, 0.048, 24)], 1, '#ffbe62');
    const pairs = both.map((k) => nx + k * 0.083);
    const lancets = pairs.flatMap((x) => both.map((q) => ogive(x + q * 0.0125, 0.38, 0.019, 0.08)));
    // Doors of dark wood with iron on them; boards in the windows of the bells.
    lady.put(1.4, '#6d4436', doors.map((_, n) => box(nx + (n - 1) * 0.082, 0.06, 0.05, 0.075))).put(1.8, '#b98d4e', [...doors.flatMap((_, n) => both.map((q) => rope([[nx + (n - 1) * 0.082 + q * 0.004, 0.105], [nx + (n - 1) * 0.082 + q * 0.012, 0.116], [nx + (n - 1) * 0.082 + q * 0.021, 0.105]], 0.0028)))], { thick: 0.0015 }).put(1.4, '#8a7a68', tall.flatMap((_, n) => { const x = nx + both[Math.floor(n / 2)] * 0.082 + (n % 2 ? 1 : -1) * 0.021; return count(6, (r) => box(x, 0.592 + r * 0.021, 0.024, 0.0055)); }), { thick: 0.0015 });
    lady.put(2, stone, [{ ring: [[nx - 0.13, 0.05], [nx + 0.13, 0.05], [nx + 0.13, 0.8], [nx + 0.035, 0.8], [nx + 0.035, 0.56], [nx - 0.035, 0.56], [nx - 0.035, 0.8], [nx - 0.13, 0.8]], holes: [...tall, circle(nx, 0.44, 0.044, 26), ...doors, ...lancets, ...pairs.map((x) => circle(x, 0.4755, 0.0095, 12))] }]);
    // Buttresses, ledges, and three porches with an arch within an arch.
    lady.put(3, shift(stone, 0.09), [box(nx, 0.545, 0.275, 0.014), box(nx, 0.345, 0.275, 0.012), box(nx, 0.255, 0.275, 0.012), ...both.map((k) => box(nx + k * 0.083, 0.796, 0.105, 0.014)), ...[-0.128, -0.041, 0.041, 0.128].map((k) => lathe(nx + k, 0.05, [[0.0105, 0], [0.0105, 0.13], [0.008, 0.14], [0.008, 0.33], [0.0065, 0.34], [0.0065, 0.5]])), ...[-0.124, -0.0405, 0.0405, 0.124].map((k) => box(nx + k, 0.555, 0.008, 0.245)), ...doors.map((h, n) => ({ ring: ogive(nx + (n - 1) * 0.082, 0.06, 0.068, 0.148), holes: [h] }))]);
    lady.put(3.5, shift(stone, -0.1), doors.map((h, n) => ({ ring: ogive(nx + (n - 1) * 0.082, 0.06, 0.059, 0.14), holes: [h] })), { thick: 0.0015 }).put(1.6, shift(stone, -0.02), doors.map((_, n) => { const x = nx + (n - 1) * 0.082; return ogive(x, 0.135, 0.049, 0.053); })).put(2.4, shift(stone, 0.12), doors.flatMap((_, n) => { const x = nx + (n - 1) * 0.082; return [circle(x, 0.166, 0.0055, 9), ...[-0.012, -0.004, 0.004, 0.012].map((q) => box(x + q, 0.139, 0.0045, 0.011)), box(x, 0.06, 0.005, 0.075)]; }), { thick: 0.0015 });
    // The kings in their row, a hand's breadth above the doors, and the railings high up.
    lady.put(3, shift(stone, -0.2), [...count(15, (n) => arch(nx + (n - 7) * 0.0172, 0.275, 0.0125, 0.056, 6)), ...count(17, (n) => box(nx + (n - 8) * 0.0155, 0.572, 0.0035, 0.035))], { thick: 0.0015 }).put(3.4, shift(stone, 0.06), count(15, (n) => { const x = nx + (n - 7) * 0.0172; return lathe(x, 0.275, [[0.0048, 0], [0.0036, 0.02], [0.0046, 0.029], [0.0015, 0.0325], [0.0031, 0.037], [0.0024, 0.042], [0, 0.044]]); }), { thick: 0.0015 });
    lady.put(3.5, shift(stone, 0.05), [box(nx, 0.6, 0.262, 0.006), ...count(12, (n) => { const a = (n * Math.PI) / 6; return beam([nx + Math.cos(a) * 0.012, 0.44 + Math.sin(a) * 0.012], [nx + Math.cos(a) * 0.045, 0.44 + Math.sin(a) * 0.045], 0.003); }), { ring: circle(nx, 0.44, 0.052, 26), holes: [circle(nx, 0.44, 0.044, 26)] }, { ring: circle(nx, 0.44, 0.0265, 22), holes: [circle(nx, 0.44, 0.0235, 22)] }, { ring: circle(nx, 0.44, 0.011, 14), holes: [circle(nx, 0.44, 0.0065, 12)] }], { thick: 0.003 });
    lady.put(4, shift(stone, 0.13), [{ ring: circle(nx, 0.44, 0.0555, 28), holes: [circle(nx, 0.44, 0.0505, 28)] }, ...pairs.map((x) => ({ ring: ogive(x, 0.37, 0.056, 0.136), holes: [ogive(x, 0.378, 0.0465, 0.12)] })), ...pairs.flatMap((x) => [box(x, 0.838, 0.1, 0.005), ...count(9, (n) => box(x + (n - 4) * 0.0112, 0.81, 0.0034, 0.03)), ...both.map((q) => lathe(x + q * 0.047, 0.8, [[0.0062, 0], [0.0062, 0.035], [0.0025, 0.048], [0, 0.072]]))]), ...both.flatMap((k) => [0.79, 0.548].map((y) => [[nx + k * 0.128, y], [nx + k * 0.152, y + 0.007], [nx + k * 0.152, y + 0.012], [nx + k * 0.128, y + 0.011]] as Ring))], { thick: 0.003 });
    for (const x of [-0.2, -0.12, 0.1, 0.19]) lady.put(6, '#7f9560', [bush(d, nx + x, 0.09, between(d, 0.05, 0.07), 8)]);
    const rear = new Pile(making, 0.28);
    const row = (p: Pile, from: number, to: number, w: number, floors: number, floor: number, cafe = '') => { const n = Math.max(1, Math.round((to - from) / w)); count(n, (k) => immeuble(p, mix(from, to, (k + 0.5) / n), (to - from) / n - 0.003, floors, floor * between(d, 0.96, 1.04), { cafe })); };
    row(rear, -0.58, nx < 0 ? -0.27 : -0.19, 0.18, 4, 0.125);
    row(rear, nx > 0 ? 0.27 : 0.19, 0.58, 0.18, 4, 0.125);
    rear.smoke(2, 0.9, '#e3ddd2');
    const main = new Pile(making, 0.1);
    immeuble(main, way * 0.74, 0.36, 4, 0.163, { cafe: red });
    immeuble(main, -way * 0.75, 0.34, 4, 0.158);
    const walk = new Pile(making, 0.1);
    lamps(walk, [-way * 0.27], 0.36);
    for (const x of [way * 0.16, way * 0.31]) tree(walk, x, 0, 0.34, green, 3);
    const edge = new Pile(making, 0);
    column(edge, -way * 0.83, 0.46);
    terrace(edge, way * 0.68, 0.17, way, red);
    pigeons(edge, [[-way * 0.62, 0, 1], [-way * 0.54, 0, -1], [way * 0.52, 0, -1]], 0.058, '#7f8791', 4);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4 }), roofs.layer(-0.53), lady.layer(-0.47), rear.layer(-0.35, 81, -1), main.layer(-0.16, 76, -1), walk.layer(-0.1, 80, -1), edge.layer(0.52)],
      ground: ground(mood, '#b3a892', '#a39a8a', 0.4, 'stones', false, [...pavements(mood, [-0.2, 0.2], [-0.58, 0.58], -0.32, '#ddd0b2'), ...pools(mood, [[-way * 0.27, -0.06], [way * 0.7, 0.02]], 0.26)]),
      // What is tall and far, like the Eiffel tower, looks over the roofs beside Notre-Dame.
      rows: rows({ back: { z: -0.42, on: () => 0.34, tall: 0.3, taken: [[-1, -0.62], [nx - 0.24, nx + 0.24], [0.62, 1]] }, middle: { z: -0.02 }, air: { on: () => 0.95 } }),
      fire: glow(mood, 0, 0.42, 0.08, 0.44),
    };
  },
};
const pickOf = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];


/* ---- An Indian street ---- */

/** A line of writing that nobody can read: it hangs from a bar, as Hindi does. */
function script(d: Dice, x: number, y: number, wide: number, high: number): Ring[] {
  const n = Math.max(3, Math.round(wide / (high * 0.62)));
  const step = wide / n;
  return [box(x, y + high * 0.84, wide, high * 0.15), ...count(n, (k) => {
    const u = x - wide / 2 + (k + 0.5) * step;
    const kind = Math.floor(d() * 4);
    return [box(u + step * 0.26, y, step * 0.17, high * 0.86), ...(kind === 0 ? [rope([[u + step * 0.24, y + high * 0.42], [u - step * 0.1, y + high * 0.46], [u - step * 0.26, y + high * 0.3], [u - step * 0.1, y + high * 0.12]], step * 0.16)] : kind === 1 ? [circle(u - step * 0.1, y + high * 0.36, step * 0.2, 8)] : kind === 2 ? [rope([[u - step * 0.24, y + high * 0.84], [u - step * 0.24, y + high * 0.5], [u + step * 0.2, y + high * 0.4]], step * 0.16)] : [])];
  }).flat()];
}
/** An old house of a bazaar: a shop that is open to the street under its cloth, a balcony of wood, windows with pointed arches and shutters. */
function bazaar(p: Pile, x: number, wide: number, floors: number, floor: number, wall: string, wood: string, cloth: string, wares: readonly string[]) {
  const { d } = p;
  const w = wide / 2;
  const base = floor * 1.05;
  const top = base + (floors - 1) * floor;
  const trim = '#f6ead0';
  const holes: Ring[] = [];
  const open = box(x, 0.012, wide * 0.84, base * 0.7);
  holes.push(open);
  // Within: shelves with rolls of cloth and jars, under a lamp.
  p.lit([open], 0.6, '#ffc877').put(1.2, '#7a4f35', [0.3, 0.48].map((t) => box(x, base * t, wide * 0.8, 0.007)), { thick: 0.003 });
  wares.forEach((c, k) => p.put(1.6, c, count(6, (n) => (n + k) % wares.length === 0 ? box(x + (n - 2.5) * wide * 0.13, base * (0.3 + 0.18 * (k % 2)) + 0.006, wide * 0.1, base * 0.11) : box(x + (n - 2.5) * wide * 0.13, base * 0.1 + k * base * 0.045, wide * 0.115, base * 0.045)).filter((_, n) => (n + k) % 2 === 0), { thick: 0.003 }));
  const cols = Math.max(2, Math.round(wide / 0.11));
  const step = wide / cols;
  for (let f = 1; f < floors; f++) {
    const y = base + (f - 1) * floor;
    const balcony = f === 1;
    for (let c = 0; c < cols; c++) {
      const cx = x - w + (c + 0.5) * step;
      const [ww, wh] = [step * 0.46, floor * (balcony ? 0.72 : 0.58)];
      const wy = y + (balcony ? 0.012 : floor * 0.16);
      const o = ogive(cx, wy, ww, wh);
      holes.push(o);
      p.put(0, GLASS, [box(cx, wy, ww, wh)]);
      if (p.home(0.7)) p.lit([box(cx, wy, ww, wh)], 1);
      p.put(3, trim, [{ ring: ogive(cx, wy - 0.004, ww * 1.36, wh * 1.14), holes: [o] }]).put(1.6, wood, [box(cx, wy, 0.004, wh), box(cx, wy + wh * 0.58, ww, 0.004)], { thick: 0.003 });
      if ((c + f) % 2) p.put(3.6, wood, both.map((k) => box(cx + k * ww * 0.82, wy, ww * 0.44, wh * 0.72))).put(4.2, shift(wood, 0.1), both.flatMap((k) => count(5, (n) => box(cx + k * ww * 0.82, wy + wh * (0.05 + n * 0.135), ww * 0.32, wh * 0.05))), { thick: 0.003 });
    }
    if (balcony) {
      const rail = floor * 0.34;
      p.put(6, wood, [box(x, y - 0.012, wide * 1.0, 0.014), box(x, y + rail, wide * 1.0, 0.009), box(x, y + rail * 0.48, wide, 0.004), ...count(Math.round(wide / 0.017), (n) => box(x - w + (n + 0.5) * (wide / Math.round(wide / 0.017)), y, 0.0055, rail)), ...count(cols + 1, (n) => box(x + (n / cols - 0.5) * wide * 0.96, y, 0.009, floor * 0.86)), ...count(cols, (n) => { const a = x + ((n + 0.5) / cols - 0.5) * wide * 0.96; const r = (wide * 0.48) / cols; return [[a - r, y + floor * 0.88], [a - r, y + floor * 0.7], ...line(8, (t) => [a - r * Math.cos(t * Math.PI) * 0.94, y + floor * (0.7 + 0.12 * Math.sin(t * Math.PI))] as [number, number]), [a + r, y + floor * 0.7], [a + r, y + floor * 0.88]] as Ring; }), ...count(4, (n) => [[x - w + (n + 0.1) * wide * 0.25, y - 0.012], [x - w + (n + 0.5) * wide * 0.25, y - 0.012], [x - w + (n + 0.1) * wide * 0.25, y - 0.036]] as Ring)]);
      p.put(6.6, '#b5573a', [[[x - w * 1.03, y + floor * 0.86], [x + w * 1.03, y + floor * 0.86], [x + w * 0.97, y + floor * 0.98], [x - w * 0.97, y + floor * 0.98]]]).put(7, '#94432e', count(Math.round(wide / 0.022), (n) => box(x - w + (n + 0.5) * (wide / Math.round(wide / 0.022)), y + floor * 0.865, 0.004, floor * 0.108)), { thick: 0.0015 });
    }
  }
  // Damp that has crept up, and where the plaster fell off.
  p.put(2.5, shift(wall, -0.07), count(3, () => { const [a, b] = [x + between(d, -0.8, 0.8) * w, mix(base, top, d()) * 0.98]; return [[a - 0.014, b], [a + 0.004, b - 0.012], [a + 0.018, b + 0.004], [a + 0.006, b + 0.014], [a - 0.008, b + 0.012]] as Ring; }), { thick: 0.0015 });
  p.put(2, wall, [{ ring: box(x, 0, wide, top), holes }]).put(3, trim, [box(x, top - 0.014, wide + 0.014, 0.018), box(x, base - 0.008, wide, 0.008)]).put(2.6, wall, count(Math.round(wide / 0.035), (n) => arch(x - w + (n + 0.5) * (wide / Math.round(wide / 0.035)), top, 0.026, 0.036, 6)));
  const sign = base * 0.17;
  p.put(5, cloth, [box(x, base * 0.8, wide * 0.92, sign)]).put(5.6, '#fbeccb', script(d, x, base * 0.8 + sign * 0.2, wide * 0.72, sign * 0.6), { thick: 0.0015 });
  awning(p, x, base * 0.5, wide * 1.04, base * 0.28, cloth, 7);
  p.chimneys.push([x + w * 0.4, top]);
  return top;
}
/** A rickshaw on three wheels: the hood stands behind the seat, the driver's saddle in front. */
function rickshaw(p: Pile, x: number, high: number, way: number, hood: string, level = 3) {
  const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + way * u * high, v * high]);
  const wheel = (u: number, r: number) => {
    const [cx, cy] = [x + way * u * high, r * high];
    p.put(level + 0.6, '#2f2a30', [{ ring: circle(cx, cy, r * high, 26), holes: [circle(cx, cy, r * high * 0.84, 24)] }]).put(level + 0.4, '#c9b98f', [circle(cx, cy, r * high * 0.13, 10), ...count(7, (n) => { const a = (n * Math.PI) / 7; return beam([cx + Math.cos(a) * r * high * 0.88, cy + Math.sin(a) * r * high * 0.88], [cx - Math.cos(a) * r * high * 0.88, cy - Math.sin(a) * r * high * 0.88], high * 0.011); })], { thick: 0.0015 });
  };
  wheel(-0.32, 0.25);
  wheel(0.66, 0.23);
  // The frame, the chain, the saddle and the bars.
  p.put(level + 1, '#a8322d', [at([[-0.3, 0.24], [0.2, 0.26], [0.2, 0.3], [-0.3, 0.29]]), rope(at([[0.18, 0.28], [0.36, 0.56]]), high * 0.03), rope(at([[0.34, 0.5], [0.58, 0.56]]), high * 0.03), rope(at([[0.2, 0.28], [0.57, 0.55]]), high * 0.026), rope(at([[0.66, 0.23], [0.57, 0.56], [0.55, 0.68]]), high * 0.026)]);
  p.put(level + 1.3, '#3a2f30', [at([[0.26, 0.56], [0.42, 0.58], [0.42, 0.62], [0.26, 0.63]]), rope(at([[0.5, 0.72], [0.56, 0.68], [0.47, 0.66]]), high * 0.024), at([[0.18, 0.2], [0.26, 0.2], [0.26, 0.225], [0.18, 0.225]]), circle(x + way * 0.21 * high, 0.27 * high, high * 0.045, 12)]);
  // The box with its painted side, the seat, and the hood in folds.
  p.put(level + 1.6, '#2f6f7c', [at([[-0.6, 0.38], [0.02, 0.38], [0.1, 0.3], [0.22, 0.3], [0.22, 0.35], [0.1, 0.45], [0.06, 0.6], [-0.6, 0.62]])]).put(level + 1.9, '#e8b848', [at([[-0.56, 0.42], [0.02, 0.42], [0.02, 0.445], [-0.56, 0.445]]), at([[-0.56, 0.55], [0.02, 0.54], [0.02, 0.565], [-0.56, 0.575]]), ...[-0.44, -0.27, -0.1].map((u) => star(x + way * u * high, 0.495 * high, high * 0.042, 6, 0.5))], { thick: 0.0015 });
  p.put(level + 0.8, '#b4503c', [at([[-0.58, 0.6], [0.05, 0.6], [0.05, 0.67], [-0.42, 0.68], [-0.46, 0.92], [-0.6, 0.92]])]);
  const fold = (t: number, k = 1): [number, number] => { const a = Math.PI * (1.06 - t * 0.98); return [x + way * (-0.2 + 0.42 * k * Math.cos(a)) * high, (0.66 + 0.5 * k * Math.sin(a)) * high]; };
  p.put(level + 2.1, hood, [[...line(18, (t) => fold(t)), ...at([[0.12, 0.8], [-0.02, 0.86], [-0.16, 0.8], [-0.28, 0.6]])]]);
  p.put(level + 2.4, shift(hood, -0.12), [0.16, 0.34, 0.54, 0.76].map((t) => rope([at([[-0.24, 0.66]])[0] as [number, number], fold(t, 0.98)], high * 0.013)), { thick: 0.0015 });
  p.put(level + 2.4, '#e8b848', count(9, (n) => { return circle(...fold(0.12 + n * 0.108, 0.93), high * 0.02, 7); }), { thick: 0.0015 });
}
const indianStreet: Place = {
  when: 'a street in India, Pakistan or Bangladesh, a bazaar in Bombay, Calcutta or Delhi, a poor quarter there: shops under cloth, tangled wires, a cow, a rickshaw, spices, a temple tower far off; from colonial days until now',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    // The tower of the temple, tier upon tier, in the dust above the roofs; and a dome.
    const far = new Pile(making, 0.6);
    far.put(2, '#c79a7c', count(15, (n) => box(-0.86 + n * 0.123, 0, between(d, 0.1, 0.14), between(d, 0.2, 0.38))));
    dome(far, -way * 0.3, 0.4, 0.075, '#e8dcc0', 3, 0.3);
    for (const k of both) far.put(3, '#d9c4a0', [lathe(-way * 0.3 + k * 0.13, 0, [[0.016, 0], [0.013, 0.42], [0.022, 0.43], [0.022, 0.45], [0.012, 0.46], [0.012, 0.5], [0.015, 0.52], [0, 0.57]])]);
    const temple = new Pile(making, 0.36);
    const [tx, half, foot] = [way * 0.08, 0.165, 0.1];
    const tiers = 7;
    const edge = (n: number) => half * (1 - 0.6 * (n / tiers) ** 0.92);
    const paints = ['#d8745a', '#4f9a98', '#e2b04e', '#c9647a'];
    temple.put(2, '#e0b088', [[...count(tiers + 1, (n) => [tx - edge(n), foot + 0.16 + n * 0.09] as Spot), ...count(tiers + 1, (n) => [tx + edge(tiers - n), foot + 0.16 + (tiers - n) * 0.09] as Spot), [tx + half, 0], [tx - half, 0]]]);
    temple.lit([arch(tx, 0.06, 0.09, 0.2, 10)], 3.4, '#ffb95c').put(3, '#f0dcb0', [{ ring: arch(tx, 0.05, 0.125, 0.226, 10), holes: [arch(tx, 0.06, 0.09, 0.2, 10)] }]);
    count(tiers, (n) => {
      const [y, r] = [foot + 0.16 + n * 0.09, edge(n)];
      const many = Math.max(3, 9 - n);
      temple.put(4, '#f0dcb0', [box(tx, y - 0.006, r * 2.1, 0.013), box(tx, y + 0.066, r * 1.9, 0.006)]);
      // Niches with somebody in each: a head, shoulders and a bright cloth.
      temple.put(3.4, '#6f4a44', count(many, (k) => arch(tx + ((k + 0.5) / many - 0.5) * r * 1.8, y + 0.008, (r * 1.8) / many * 0.72, 0.056, 6)), { thick: 0.003 });
      temple.put(5, paints[n % 4], count(many, (k) => k).filter((k) => k % 2 === n % 2).map((k) => lathe(tx + ((k + 0.5) / many - 0.5) * r * 1.8, y + 0.008, [[0.0085, 0], [0.006, 0.02], [0.009, 0.03], [0.0045, 0.034], [0.006, 0.043], [0, 0.052]])));
      temple.put(5, paints[(n + 2) % 4], count(many, (k) => k).filter((k) => k % 2 !== n % 2).map((k) => lathe(tx + ((k + 0.5) / many - 0.5) * r * 1.8, y + 0.008, [[0.0085, 0], [0.006, 0.02], [0.009, 0.03], [0.0045, 0.034], [0.006, 0.043], [0, 0.052]])));
    });
    const crest = foot + 0.16 + tiers * 0.09;
    temple.put(4, '#c9647a', [lathe(tx, crest - 0.004, [[edge(tiers) * 1.05, 0], [edge(tiers) * 1.12, 0.03], [edge(tiers) * 0.7, 0.062], [0, 0.07]])]).put(5, '#dfae3d', count(5, (n) => lathe(tx + (n - 2) * edge(tiers) * 0.44, crest + 0.048 - Math.abs(n - 2) * 0.01, [[0.004, 0], [0.009, 0.012], [0.003, 0.024], [0, 0.042]])));
    temple.put(6, '#5f8450', [-0.2, -0.13, 0.14, 0.22].map((u) => bush(d, tx + u, 0.09, between(d, 0.05, 0.08), 8)));
    // Two rows of houses, with cloth of every colour over the shops.
    const back = new Pile(making, 0.26);
    const walls = ['#4f9c9c', '#e0a04c', '#d6806c', '#88a878', '#c98aa0'];
    const first = Math.floor(d() * 5);
    const cloths = ['#b8392f', '#dd9a2c', '#2f6f7c', '#6d4a7a'];
    const wares = ['#c4573a', '#dfae3d', '#5f8fae', '#7a9a55'];
    bazaar(back, -0.46, 0.26, 3, 0.15, walls[first], '#6f4a36', cloths[(first + 1) % 4], wares);
    bazaar(back, 0.46, 0.26, 3, 0.158, walls[(first + 1) % 5], '#4f6f62', cloths[(first + 2) % 4], wares);
    const main = new Pile(making, 0.12);
    bazaar(main, -way * 0.755, 0.34, 3, 0.2, walls[(first + 2) % 5], '#3f6a66', cloths[first % 4], wares);
    bazaar(main, way * 0.765, 0.33, 3, 0.19, walls[(first + 3) % 5], '#7a4b34', cloths[(first + 3) % 4], wares);
    // Poles with a tangle of wires across the street, washing, and crows on the line.
    const wires = new Pile(making, 0.1);
    const [pa, pb] = [-0.56, 0.57];
    for (const [k, x] of [pa, pb].entries()) {
      wires.put(3, '#5b4a42', [rope([[x, 0], [x + 0.004, 0.86]], 0.02, 0.014), box(x, 0.8, 0.13, 0.012), box(x, 0.73, 0.1, 0.011)]).put(5, '#f0e4c8', [-0.055, -0.03, 0.03, 0.055].map((u) => lathe(x + u, 0.812, [[0.004, 0], [0.007, 0.008], [0.004, 0.02]])), { thick: 0.003 });
      wires.put(5, '#6b7478', [box(x + (k ? -0.018 : 0.018), 0.6, 0.05, 0.075)]).put(4, IRON, [{ ring: circle(x + 0.012, 0.68, 0.034, 16), holes: [circle(x + 0.012, 0.68, 0.028, 14)] }, { ring: circle(x - 0.012, 0.69, 0.028, 16), holes: [circle(x - 0.012, 0.69, 0.023, 14)] }], { thick: 0.0015 });
    }
    const lines: [Spot, Spot, number][] = [[[pa, 0.82], [pb, 0.82], 0.075], [[pa, 0.81], [pb, 0.74], 0.12], [[pa, 0.74], [pb, 0.81], 0.05], [[pa, 0.73], [pb, 0.73], 0.1], [[pa, 0.81], [-0.92, 0.7], 0.03], [[pa, 0.74], [-0.92, 0.77], 0.04], [[pb, 0.81], [0.92, 0.72], 0.03], [[pb, 0.73], [0.92, 0.77], 0.04], [[pa, 0.8], [-0.92, 0.5], 0.05], [[pb, 0.8], [0.92, 0.5], 0.05]];
    wires.put(2, '#3a3238', lines.map(([a, b, deep]) => rope(sag(a, b, deep, 16), 0.0034)), { thick: 0.0015 });
    wires.put(4, '#39343c', [-0.2, -0.13, 0.24].map((x, n) => { const y = 0.82 - 0.075 * (1 - (x / 0.565) ** 2) + 0.002; const k = n % 2 ? -1 : 1; return ([[-0.02, 0.004], [-0.034, -0.006], [-0.01, 0.022], [0.006, 0.034], [0.016, 0.034], [0.028, 0.026], [0.017, 0.022], [0.01, 0.004]] as Spot[]).map(([u, v]) => [x + u * k, y + v] as const); }), { part: 'crows' });
    washing(wires, [-0.86, 0.52], [pa, 0.56], 0.03, 0.082, 6);
    rickshaw(wires, -way * 0.24, 0.235, way, pickOf(d, ['#b8392f', '#3f7f5c', '#5a4a86']), 5);
    // In front the cow, and sacks full of spices.
    const near = new Pile(making, 0);
    prop(near, 'cow', way * 0.74, 0, 0.25, { way: -way, level: 3 });
    const garland = count(7, (n) => { const t = n / 6; return circle(way * 0.74 - way * (0.052 + 0.042 * t), 0.196 - 0.07 * Math.sin(t * Math.PI) - 0.022 * t, 0.0092, 8); });
    near.put(7.4, '#e8952e', garland, { thick: 0.003 });
    const spices = ['#d9502c', '#e5ad2c', '#8f9a3c'];
    spices.forEach((c, n) => {
      const [x, r, l] = [-way * (0.62 + n * 0.118), 0.052, n % 2];
      const cloth = ['#d3b88a', '#c9a878', '#dcc49c'][n];
      near.put(4 + l, cloth, [[[x - r * 0.8, 0], [x + r * 0.78, 0], [x + r * 1.04, 0.026], [x + r * 0.96, 0.066], [x + r * 1.02, 0.082], [x - r * 1.02, 0.08], [x - r * 0.96, 0.062], [x - r * 1.05, 0.024]]]).put(4.4 + l, shift(cloth, -0.08), [-0.5, 0.05, 0.55].map((u) => beam([x + u * r, 0.012], [x + u * r * 1.2, 0.07], 0.0036)), { thick: 0.0015 });
      near.put(4.6 + l, shift(cloth, 0.08), [[[x - r * 1.1, 0.072], [x - r * 0.4, 0.066], [x + r * 0.3, 0.07], [x + r * 1.1, 0.074], [x + r * 1.04, 0.093], [x - r * 1.04, 0.091]]], { thick: 0.006 });
      near.put(3.4 + l, c, [[[x - r, 0.085], [x + r, 0.085], ...line(12, (t) => { const u = 1 - 2 * t; return [x + u * r * 0.95, 0.088 + 0.07 * (1 - Math.abs(u) ** 1.35)] as [number, number]; })]]).put(3.7 + l, shift(c, 0.09), [[[x - r * 0.66, 0.1], [x - r * 0.1, 0.094], [x + r * 0.02, 0.15], [x - r * 0.14, 0.145]]], { thick: 0.003 });
    });
    near.put(6.4, '#7a5a3c', spices.map((_, n) => box(-way * (0.62 + n * 0.118) + 0.014, 0.12, 0.005, 0.07)), { thick: 0.0015 }).put(6.8, '#fbf0d4', spices.map((_, n) => box(-way * (0.62 + n * 0.118) + 0.014, 0.172, 0.04, 0.032)), { thick: 0.003 }).put(7, '#a8322d', spices.flatMap((_, n) => script(d, -way * (0.62 + n * 0.118) + 0.014, 0.18, 0.028, 0.016)), { thick: 0.0015 });
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3 }), far.layer(-0.52), temple.layer(-0.45), back.layer(-0.33, 81, -1), main.layer(-0.17, 77, -1), wires.layer(-0.09, 80, -1), near.layer(0.52)],
      ground: ground(mood, '#c9a377', '#b8936c', 0.4, 'sand', false, [...count(2, (k): Flat => ({ colour: thin(paper(making, k ? '#a8815a' : '#e2c39a'), 0.4), shapes: count(9, () => ({ ring: circle(between(d, -0.8, 0.8), between(d, -0.2, 0.6), between(d, 0.03, 0.1), 16, 0.5) })) })), { colour: thin(paper(making, '#8f6b4c'), 0.45), shapes: both.map((k) => ({ ring: rope(line(12, (t) => [k * (0.07 + 0.05 * t) + 0.04 * Math.sin(t * 4), mix(-0.3, 0.7, t)] as [number, number]), 0.014, 0.024) })) }, { colour: paper(making, '#e8902c'), shapes: count(12, () => ({ ring: circle(between(d, -0.7, 0.7), between(d, 0.0, 0.5), 0.0075, 7) })) }, ...pools(mood, [[-way * 0.7, 0], [way * 0.7, 0]], 0.26, '#ffb45a')]),
      rows: rows({ back: { z: -0.24 }, middle: { z: -0.02 }, air: { on: () => 0.94 } }),
      fire: glow(mood, 0, 0.42, 0.08, 0.5, '#ffb45a'),
    };
  },
};

/* ---- Cape Town ---- */

const CAPE: Style = { walls: ['#e3a63c', '#d9695a', '#4f9f9a', '#7f8fc4', '#8db163', '#e08a9c'], roofs: ['#8a8f94'], trim: '#fffaf0', doors: ['#2f5f6a', '#7a3436'], tops: ['flat'], pane: 'cross', bricks: 0 };
/** A house of the Bo-Kaap: low, one bright colour, a flat roof behind a moulded edge, and a stoep. */
function kaap(p: Pile, x: number, wide: number, high: number, wall: string, door: string, y = 0) {
  const [w, stoep] = [wide / 2, high * 0.12];
  const trim = '#fffaf0';
  const s = { ...CAPE, trim, doors: [door] };
  const doorAt = x + (p.d() < 0.5 ? -1 : 1) * w * 0.52;
  const holes: Ring[] = [];
  const [ww, wh] = [wide * 0.17, high * 0.36];
  p.put(0, GLASS, [box(x, y, wide - 0.02, high * 0.8)]);
  const spots = doorAt < x ? [x + w * 0.06, x + w * 0.6] : [x - w * 0.6, x - w * 0.06];
  for (const u of spots) holes.push(...glass(p, s, u, y + stoep + high * 0.2, ww, wh, true, '', 0.75));
  p.put(3, trim, [{ ring: arch(doorAt, y + stoep, wide * 0.22, high * 0.68, 10), holes: [arch(doorAt, y + stoep, wide * 0.155, high * 0.62, 10)] }]).put(3.4, door, [box(doorAt, y + stoep, wide * 0.155, high * 0.46)]).put(4, shift(door, 0.12), both.flatMap((k) => [0.04, 0.24].map((t) => box(doorAt + k * wide * 0.037, y + stoep + high * t, wide * 0.05, high * 0.16))), { thick: 0.003 });
  p.lit([arch(doorAt, y + stoep + high * 0.47, wide * 0.15, high * 0.15, 10)], 3.6);
  p.put(2, wall, [{ ring: box(x, y, wide, high), holes }]).put(3, trim, [box(x, y + high * 0.86, wide, 0.008), box(x, y + high - 0.004, wide + 0.012, 0.013), ...both.map((k) => box(x + k * (w - 0.006), y + stoep, 0.012, high * 0.88)), [[x - wide * 0.17, y + high], [x + wide * 0.17, y + high], [x + wide * 0.1, y + high + 0.022], [x, y + high + 0.036], [x - wide * 0.1, y + high + 0.022]]]);
  p.put(4.4, '#c9bca4', [box(x, y, wide, stoep)]).put(5, '#ded2ba', [box(x, y + stoep - 0.004, wide, 0.008), box(doorAt, y, wide * 0.26, stoep * 0.55), box(doorAt, y, wide * 0.34, stoep * 0.28)]);
  if (p.night) p.lit([circle(doorAt - Math.sign(doorAt - x) * wide * 0.16, y + high * 0.62, 0.009, 10)], 5, '#ffdf9a', { part: `porch${x.toFixed(2)}`, shine: { at: [doorAt - Math.sign(doorAt - x) * wide * 0.16, y + high * 0.62], wide: 0.4, much: 0.45, colour: '#ffbe66' } });
}
const capeTown: Place = {
  when: 'Cape Town: Table Mountain under its cloth of cloud, the low bright houses of the Bo-Kaap, a palm, proteas; also other towns of South Africa',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const snow = mood.weather === 'snow';
    const mountain = new Pile(making, 0.42);
    const stone = '#7f8a9a';
    const flat = 0.83;
    const rim = (t: number) => flat + 0.006 * Math.sin(t * 31) + 0.004 * Math.sin(t * 73);
    // Devil's Peak on one hand, the table, Lion's Head on the other.
    const foot = (k: number) => (k < 0 ? -0.93 : 0.93);
    const outline: Spot[] = [[-0.93, 0], [-0.93, 0.36], [-0.84, 0.46], [-0.74, 0.62], [-0.69, 0.655], [-0.64, 0.6], [-0.585, 0.56], [-0.53, 0.6], [-0.5, 0.7], [-0.475, 0.79], [-0.45, 0.82], ...line(26, (t) => [mix(-0.44, 0.42, t), rim(t)] as [number, number]), [0.44, 0.8], [0.462, 0.71], [0.49, 0.64], [0.53, 0.53], [0.6, 0.46], [0.665, 0.5], [0.71, 0.585], [0.735, 0.612], [0.765, 0.59], [0.81, 0.48], [0.88, 0.38], [0.93, 0.34], [0.93, 0]];
    const turned = outline.map(([x, y]) => [x * way, y] as const);
    mountain.put(2, stone, [turned]);
    // Its cliffs stand upright in the sun, with dark gullies between, on slopes of scree.
    const at = (t: number) => way * mix(-0.47, 0.455, t);
    const under = (t: number) => 0.585 + 0.022 * Math.sin(t * 17 + 1) + 0.014 * Math.sin(t * 41);
    const spurs = count(8, (n): Ring => { const [t, w] = [0.06 + n * 0.126, between(d, 0.05, 0.08)]; return [[at(t - 0.02), 0.62], [at(t + 0.025), 0.62], [at(t + 0.03) + w * 0.5, 0.48], [at(t) + w, 0.3], [at(t) - w * 0.9, 0.3], [at(t - 0.03) - w * 0.2, 0.47]]; });
    mountain.put(2.6, '#96998f', spurs, { part: 'cliffs' });
    mountain.put(3, '#b0a496', [[...line(26, (t) => [at(t), rim(t) - 0.012] as [number, number]), ...line(48, (t) => [at(1 - t) * 1.02, under(1 - t)] as [number, number])]], { part: 'cliffs' });
    let from = 0.012;
    const faces: Ring[] = [];
    const gullies: Ring[] = [];
    while (from < 0.95) {
      const w = between(d, 0.028, 0.075);
      const [a, b] = [at(from), at(Math.min(0.985, from + w))];
      const low = under(from) + between(d, 0.012, 0.05);
      faces.push([[a, flat - 0.022], [b, flat - 0.022], [mix(a, b, 0.86), 0.76], [mix(a, b, 0.98), 0.7], [mix(a, b, 0.7), low + 0.02], [mix(a, b, 0.3), low], [mix(a, b, 0.12), 0.68], [mix(a, b, 0.2), 0.75]]);
      if (w > 0.045) gullies.push([[b - 0.002, flat - 0.02], [b + way * 0.012, flat - 0.02], [b + way * 0.009, 0.7], [b + way * 0.002, under(from + w) - 0.01], [b - way * 0.003, 0.68]]);
      from += w + 0.014;
    }
    mountain.put(3.5, '#d2bda0', faces, { part: 'cliffs' }).put(3.7, '#77747c', gullies, { part: 'cliffs', thick: 0.003 });
    mountain.put(4, '#a3917f', [0.755, 0.69].map((y, k) => rope(line(40, (t) => [at(0.01 + t * 0.98), y + 0.006 * Math.sin(t * 23 + k)] as [number, number]), 0.005)), { thick: 0.0015, part: 'cliffs' });
    mountain.put(3, '#a89a90', [[[-0.69, 0.648], [-0.64, 0.59], [-0.6, 0.5], [-0.68, 0.44], [-0.72, 0.52]], [[0.735, 0.604], [0.76, 0.585], [0.79, 0.49], [0.73, 0.45], [0.7, 0.53]]].map((r) => r.map(([x, y]) => [x * way, y] as const)));
    // Green slopes, with pines, and the town climbing up them.
    const slope = (x: number) => 0.4 + 0.07 * Math.cos(x * way * 5 + 0.6) - 0.05 * x * x;
    const land = (h: (x: number) => number): Ring => [[foot(-1), 0], ...line(40, (t) => [mix(-0.93, 0.93, t), h(mix(-0.93, 0.93, t))] as [number, number]), [foot(1), 0]];
    mountain.put(5, mountain.open('#7c9468'), [land((x) => slope(x) + 0.03 * Math.abs(Math.sin(x * 14)))]).put(5.6, mountain.open('#5f8058'), [land((x) => slope(x) - 0.09 + 0.02 * Math.sin(x * 9))]);
    mountain.put(6, '#46684e', count(20, (n) => { const x = -0.88 + n * 0.092 + between(d, -0.03, 0.03); return bush(d, x, slope(x) - 0.1, between(d, 0.016, 0.03), 7); }));
    const white = count(34, (n) => { const x = -0.88 + ((n * 0.618) % 1) * 1.76; const y = 0.13 + ((n * 0.381) % 1) * 0.15; return [x, y] as const; });
    mountain.put(6.6, '#f3e6cc', white.map(([x, y]) => box(x, y, 0.036, 0.03))).put(7, '#b86a50', white.filter((_, n) => n % 3).map(([x, y]) => [[x - 0.022, y + 0.029], [x + 0.022, y + 0.029], [x + 0.012, y + 0.044], [x - 0.012, y + 0.044]] as Ring)).lit(white.map(([x, y]) => box(x, y + 0.008, 0.01, 0.012)), 7.2);
    // The cloth of cloud: it lies on the table and pours over the edge.
    const cloud = (n: number, colour: string, far: number, puffs: Outline[]): Card => ({ shapes: puffs, tone: { ...mood.tone(colour, far), ...(mood.dark > 0.5 ? { glow: 0.12 } : {}) }, lift: 0.095 + n * 0.01, thick: 0.005, part: `cloth${n}`, move: { how: 'drift', far: 0.012 + n * 0.006, takes: 11 + n * 4, after: n * 3 } });
    // Where it hangs over: tongues of any width, round at their ends.
    const hem = (seed: number, deep: number): Ring => {
      const drop = (t: number) => Math.sin(Math.PI * t) ** 0.4 * deep * (0.28 + 0.5 * Math.max(0, Math.sin(t * 11 + seed)) ** 2 + 0.3 * Math.max(0, Math.sin(t * 23 + seed * 2)) + 0.12 * Math.abs(Math.sin(t * 52)));
      const bend = (t: number) => 0.1 * Math.abs(2 * t - 1) ** 5;
      return [...line(60, (t) => [way * mix(-0.5, 0.48, t), flat + 0.02 + 0.012 * Math.abs(Math.sin(t * 19 + seed)) - bend(t)] as [number, number]), ...line(90, (t) => [way * mix(0.488, -0.508, t), flat - 0.008 - drop(1 - t) - bend(t) * 1.25] as [number, number])];
    };
    const back = mountain.layer(-0.5);
    const p = d() * 6;
    back.cards.push(
      cloud(0, '#cfd9dd', 0.3, [heap(d, -way * 0.14, flat + 0.012, 0.5, 0.115, 9), heap(d, way * 0.22, flat + 0.012, 0.4, 0.085, 8)]),
      cloud(1, '#e9ebe6', 0.18, [heap(d, -way * 0.28, flat + 0.004, 0.34, 0.07, 7), heap(d, way * 0.08, flat + 0.004, 0.42, 0.078, 8), heap(d, way * 0.34, flat, 0.24, 0.05, 5)]),
      cloud(2, '#fcf7ee', 0.08, [{ ring: hem(p, 0.105) }]),
    );
    const row = new Pile(making, 0.24);
    const first = Math.floor(d() * 6);
    const hue = (n: number) => CAPE.walls[(first + n) % 6];
    const doors = ['#2f5f6a', '#8a3a34', '#f3e9d2', '#3f6a4c'];
    // Up the hill, each a step higher than the last.
    count(5, (n) => { const x = -0.5 + n * 0.25; const y = 0.03 + (way > 0 ? n : 4 - n) * 0.02; row.put(1.8, '#b8a88c', [box(x, 0, 0.245, y + 0.01)]); kaap(row, x, 0.243, 0.185, hue(n), doors[n % 4], y); });
    const main = new Pile(making, 0.1);
    kaap(main, -way * 0.765, 0.33, 0.33, hue(5), doors[(first + 1) % 4]);
    kaap(main, way * 0.765, 0.33, 0.3, hue(way > 0 ? 7 : 3), doors[(first + 2) % 4]);
    const near = new Pile(making, 0.04);
    palm(near, way * 0.705, 0.77, 3);
    lamps(near, [-way * 0.58], 0.46);
    const edge = new Pile(making, 0);
    for (const k of both) {
      edge.put(2, '#f4ead6', [box(k * 0.75, 0, 0.36, 0.06)]).put(3, edge.open('#fffaf0'), [box(k * 0.75, 0.057, 0.375, 0.013)]);
      // Proteas: a cup of pointed leaves round a pale heart.
      const spots = [0.61, 0.7, 0.79, 0.87].map((u, n) => [k * u, 0.115 + 0.028 * (n % 2) + between(d, 0, 0.012)] as const);
      edge.put(0, '#4f7a58', [bush(d, k * 0.67, 0.07, 0.05, 8), bush(d, k * 0.82, 0.07, 0.056, 8)]).put(1, '#6d9a6c', spots.flatMap(([x, y]) => [-0.7, -0.25, 0.25, 0.7].map((a) => leafed(x, y - 0.034, 0.045, Math.PI / 2 + a))));
      if (!snow) edge.put(1.6, '#c9506a', spots.flatMap(([x, y]) => [-0.62, -0.22, 0.22, 0.62].map((a) => leafed(x, y - 0.018, 0.05, Math.PI / 2 + a, 0.3)))).put(1.8, '#f3d9c4', spots.map(([x, y]) => lathe(x, y - 0.014, [[0.009, 0], [0.013, 0.012], [0.008, 0.028], [0, 0.034]]))).put(2, '#e58b98', spots.flatMap(([x, y]) => [-0.42, 0, 0.42].map((a) => leafed(x, y - 0.02, 0.034, Math.PI / 2 + a, 0.34))));
    }
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 0 : 3 }), back, row.layer(-0.3, 81, -1), main.layer(-0.16, 78, -1), near.layer(0.05), edge.layer(0.52)],
      ground: ground(mood, '#b8aa94', '#a59a86', 0.35, 'stones', false, [...pavements(mood, [-0.4, 0.4], [-0.58, 0.58], -0.22, '#e0d3b8'), ...pools(mood, [[-way * 0.58, 0.1]], 0.24)]),
      rows: rows({ back: { z: -0.24 }, middle: { z: -0.02 }, air: { on: () => 1.0 } }),
      fire: glow(mood, 0, 0.4, 0.08, 0.36),
    };
  },
};
/** A pointed leaf from (x, y), this long, at this angle. */
const leafed = (x: number, y: number, long: number, a: number, wide = 0.26): Ring => [[x, y], [x + long * (0.45 * Math.cos(a) - wide * Math.sin(a) * 0.5), y + long * (0.45 * Math.sin(a) + wide * Math.cos(a) * 0.5)], [x + long * Math.cos(a), y + long * Math.sin(a)], [x + long * (0.45 * Math.cos(a) + wide * Math.sin(a) * 0.5), y + long * (0.45 * Math.sin(a) - wide * Math.cos(a) * 0.5)]];

/* ---- A township ---- */

/** A house of corrugated iron: sheets of any colour that could be found, a roof that is kept down with stones, a door and a window with a cloth. */
function shack(p: Pile, x: number, wide: number, high: number, colours: readonly string[], door: string, { y = 0, slant = 0.05, fine = true }: { y?: number; slant?: number; fine?: boolean } = {}) {
  const { d } = p;
  const w = wide / 2;
  const way = side(d);
  const top = (u: number) => y + high + way * (u - x) * (slant / w) * 0.5;
  const sheets = 3;
  const step = wide / sheets;
  const doorAt = x + way * w * 0.42;
  const winAt = x - way * w * 0.44;
  const [dw, dh, ww, wh] = [wide * 0.24, high * 0.74, wide * 0.27, high * 0.29];
  const pane = box(winAt, y + high * 0.42, ww, wh);
  p.put(0, GLASS, [pane]);
  const home = p.home(0.8);
  if (home) p.lit([pane], 1);
  p.curtains(winAt, y + high * 0.42, ww, wh, home).put(1.7, '#e9dcc0', [box(winAt, y + high * 0.42, 0.005, wh), box(winAt, y + high * 0.56, ww, 0.005)], { thick: 0.003 });
  count(sheets, (n) => {
    const [a, b] = [x - w + n * step, x - w + (n + 1) * step];
    const colour = colours[n % colours.length];
    const inside = winAt > a && winAt < b;
    const cut = pane.map(([u, v]) => [Math.max(a + 0.001, Math.min(b - 0.001, u)), v] as const);
    const touches = !inside && Math.min(...pane.map(([u]) => u)) < b && Math.max(...pane.map(([u]) => u)) > a;
    p.put(2, colour, [{ ring: [[a, y], [b, y], [b, top(b)], [a, top(a)]], holes: inside || touches ? [cut] : [] }]);
    // The waves of the iron, and rust from below.
    const many = Math.round(step / (fine ? 0.0135 : 0.02));
    p.put(2.4, shift(colour, -0.09), count(many, (k) => { const u = a + ((k + 0.5) * step) / many; return Math.abs(u - winAt) < ww / 2 ? [box(u, y, step / many / 2.4, high * 0.42), [[u - step / many / 4.8, y + high * 0.42 + wh], [u + step / many / 4.8, y + high * 0.42 + wh], [u + step / many / 4.8, top(u)], [u - step / many / 4.8, top(u)]] as Ring] : [[[u - step / many / 4.8, y], [u + step / many / 4.8, y], [u + step / many / 4.8, top(u)], [u - step / many / 4.8, top(u)]] as Ring]; }).flat(), { thick: 0.0015 });
    if (fine) p.put(2.8, '#a8562f', [[[a, y], [b, y], [b, y + high * between(d, 0.05, 0.12)], ...line(6, (t) => [mix(b, a, t), y + high * between(d, 0.03, 0.16)] as [number, number]).slice(1, -1), [a, y + high * between(d, 0.04, 0.12)]]], { thick: 0.0015 });
  });
  p.put(3.4, door, [box(doorAt, y, dw, dh)]).put(3.8, shift(door, 0.1), count(3, (n) => box(doorAt + (n - 1) * dw * 0.31, y + 0.006, dw * 0.25, dh - 0.012)), { thick: 0.003 }).put(4.2, shift(door, -0.12), [box(doorAt, y + dh * 0.2, dw * 0.92, dh * 0.06), box(doorAt, y + dh * 0.72, dw * 0.92, dh * 0.06), circle(doorAt - way * dw * 0.34, y + dh * 0.47, 0.005, 7)], { thick: 0.003 });
  p.put(3.2, '#e4d3ac', [{ ring: box(winAt, y + high * 0.42 - 0.007, ww + 0.018, wh + 0.014), holes: [box(winAt, y + high * 0.42, ww, wh)] }]);
  // The roof, seen from the front as an edge of waves, and what keeps it there.
  const lip = 0.02 + high * 0.03;
  p.put(5, p.open('#9a9a94'), [[...line(24, (t) => { const u = mix(x - w * 1.08, x + w * 1.08, t); return [u, top(u) - lip * 0.6 - 0.003 * Math.abs(Math.sin(t * 40))] as [number, number]; }), ...line(10, (t) => { const u = mix(x + w * 1.04, x - w * 1.04, t); return [u, top(u) + lip] as [number, number]; })]]).put(5.4, shift('#9a9a94', -0.1), count(Math.round(wide / 0.018), (n) => { const u = mix(x - w, x + w, (n + 0.5) / Math.round(wide / 0.018)); return [[u - 0.0022, top(u) - lip * 0.5], [u + 0.0022, top(u) - lip * 0.5], [u + 0.0022, top(u) + lip * 0.9], [u - 0.0022, top(u) + lip * 0.9]] as Ring; }), { thick: 0.0015 });
  if (fine) {
    const u = x + way * w * 0.3;
    p.put(6, '#3f3a40', [{ ring: circle(u, top(u) + lip + 0.012, 0.026, 18, 0.55), holes: [circle(u, top(u) + lip + 0.013, 0.012, 14, 0.5)] }]).put(6, '#a89a84', [-0.2, -0.62, 0.8].map((k) => { const v = x + way * w * k; return bush(d, v, top(v) + lip + 0.006, 0.014, 5, 0.7); }));
  }
  return top;
}
const township: Place = {
  when: 'a South African township, or a poor quarter anywhere built from corrugated iron and planks: a tap in the dust, wires from pole to pole, washing, a dog; from 1940 until now',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const irons = [['#6f97a0', '#a9b0aa', '#c07a4e'], ['#c7694c', '#b9b3a2', '#8a9a78'], ['#8fa38c', '#d9a95c', '#a8aca8'], ['#b0a894', '#7d8fa8', '#c98a62'], ['#d6b064', '#9aa6a4', '#7a9a94']];
    const first = Math.floor(d() * 5);
    const iron = (n: number) => irons[(first + n) % 5];
    const doors = ['#3f7f8a', '#b04a3a', '#dfa63e', '#5f7f4c'];
    // On the hill nothing but roofs, close together, and masts with lamps above them.
    const hill = new Pile(making, 0.56);
    const slope = (x: number) => 0.3 + 0.08 * Math.cos((x - way * 0.25) * 3.2);
    hill.put(1, hill.open('#b89468'), [[[-0.93, 0], ...line(30, (t) => [mix(-0.93, 0.93, t), slope(mix(-0.93, 0.93, t))] as [number, number]), [0.93, 0]]]);
    for (let r = 0; r < 4; r++) count(13, (n) => {
      const x = -0.87 + n * 0.145 + (r % 2) * 0.06 + between(d, -0.015, 0.015);
      if (x > 0.89) return;
      const [y, w, h, k] = [slope(x) - 0.05 - r * 0.062, between(d, 0.09, 0.13), between(d, 0.05, 0.068), side(d)];
      hill.put(2 + r * 0.8, irons[(n + r) % 5][r % 3], [[[x - w / 2, y - 0.04], [x + w / 2, y - 0.04], [x + w / 2, y + h + k * 0.006], [x - w / 2, y + h - k * 0.006]]]).put(2.4 + r * 0.8, hill.open('#c9c4b4'), [[[x - w * 0.56, y + h - k * 0.007 - 0.004], [x + w * 0.56, y + h + k * 0.007 - 0.004], [x + w * 0.52, y + h + k * 0.007 + 0.012], [x - w * 0.52, y + h - k * 0.007 + 0.012]]]);
      if (hill.home(0.75)) hill.lit([box(x + k * w * 0.2, y + h * 0.36, w * 0.2, h * 0.34)], 2.5 + r * 0.8);
      else hill.put(2.5 + r * 0.8, '#4f4a4e', [box(x + k * w * 0.2, y + h * 0.36, w * 0.2, h * 0.34)], { thick: 0.003 });
    });
    const mast = new Pile(making, 0.44);
    const mx = way * 0.17;
    mast.put(2, '#6c7272', [rope([[mx, 0], [mx, 0.9]], 0.02, 0.01), box(mx, 0.885, 0.16, 0.01), box(mx, 0.86, 0.1, 0.007)]).lit([-0.064, -0.022, 0.022, 0.064].map((u) => [[mx + u - 0.015, 0.884], [mx + u + 0.015, 0.884], [mx + u + 0.01, 0.908], [mx + u - 0.01, 0.908]] as Ring), 4, '#fff0cc', { part: 'mast', ...(mast.night && { shine: { at: [mx, 0.89], wide: 1.1, much: 0.7, colour: '#fff0c8' } }) });
    const back = new Pile(making, 0.26);
    shack(back, -way * 0.34, 0.25, 0.25, iron(0), doors[(first + 1) % 4]);
    shack(back, way * 0.02 - way * 0.06, 0.24, 0.21, iron(1), doors[(first + 2) % 4], { slant: 0.03 });
    shack(back, way * 0.26, 0.26, 0.26, iron(2), doors[(first + 3) % 4]);
    // A tree that found water, behind the roofs.
    tree(back, way * 0.44, 0, 0.5, '#7f9458', -3);
    const main = new Pile(making, 0.12);
    shack(main, -way * 0.755, 0.34, 0.42, iron(3), doors[first % 4], { slant: 0.06 });
    shack(main, way * 0.765, 0.33, 0.38, iron(4), doors[(first + 2) % 4], { slant: 0.05 });
    // Poles that are anything but straight, wires to every roof, and the washing.
    const wires = new Pile(making, 0.08);
    const [pa, pb] = [-way * 0.525, way * 0.5];
    wires.put(3, '#6a5140', [rope([[pa, 0], [pa + 0.012, 0.8]], 0.02, 0.014), rope([[pb, 0], [pb - 0.016, 0.74]], 0.019, 0.013), rope([[pa - 0.05, 0.735], [pa + 0.07, 0.75]], 0.012), rope([[pb - 0.07, 0.685], [pb + 0.045, 0.675]], 0.012)]);
    wires.put(2, '#3f383c', ([[[pa + 0.06, 0.75], [pb - 0.06, 0.69], 0.07], [[pa - 0.04, 0.737], [pb + 0.03, 0.68], 0.1], [[pa, 0.745], [pb - 0.02, 0.68], 0.045], [[pa, 0.745], [-way * 0.9, 0.5], 0.03], [[pa, 0.745], [-way * 0.7, 0.46], 0.03], [[pb, 0.68], [way * 0.9, 0.44], 0.03], [[pb, 0.68], [way * 0.68, 0.42], 0.02], [[pa, 0.745], [mx, 0.36], 0.05], [[pb, 0.68], [mx, 0.34], 0.04]] as [Spot, Spot, number][]).map(([a, b, deep]) => rope(sag(a, b, deep, 14), 0.0032)), { thick: 0.0015 });
    washing(wires, [pa, 0.44], [pb, 0.42], 0.07, 0.105, 6);
    const edge = new Pile(making, 0);
    // The tap on its post, with a puddle, buckets, and somebody's dog.
    const t = -way * 0.72;
    edge.put(3, '#8b8f90', [rope([[t, 0], [t, 0.2]], 0.018)]).put(3.4, '#c9973c', [rope([[t - 0.006, 0.182], [t + way * 0.052, 0.182], [t + way * 0.06, 0.172], [t + way * 0.06, 0.152]], 0.013), box(t + way * 0.026, 0.186, 0.006, 0.018), box(t + way * 0.026, 0.202, 0.036, 0.008)]).put(2, '#7a5a40', [box(t - way * 0.018, 0, 0.022, 0.16)]);
    edge.put(3.8, '#a9d3dc', [rope([[t + way * 0.06, 0.15], [t + way * 0.06, 0.066]], 0.0055)], { part: 'drip', thick: 0.0015, move: { how: 'drift', far: 0.002, takes: 0.8 } });
    for (const [x, r, c] of [[t + way * 0.063, 0.036, '#3f7f9c'], [t + way * 0.155, 0.031, '#d6a03e']] as const) edge.put(4.4, c, [lathe(x, 0, [[r * 0.76, 0], [r, 0.07]])]).put(5, shift(c, 0.12), [box(x, 0.064, r * 2.16, 0.01)]).put(4, '#6b6a6c', [rope(line(10, (q) => [x - r * 0.95 * Math.cos(q * Math.PI), 0.07 + 0.03 * Math.sin(q * Math.PI)] as [number, number]), 0.004)], { thick: 0.0015 });
    edge.put(3, '#b9a24e', count(9, (n) => leafed(t - way * (0.09 + (n % 3) * 0.02), 0, between(d, 0.05, 0.1), between(d, 1, 2.1), 0.14)));
    prop(edge, 'dog', way * 0.74, 0, 0.17, { way: -way, level: 3 });
    prop(edge, 'chicken', way * 0.56, 0, 0.09, { way: -way, level: 3 });
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3 }), hill.layer(-0.52), mast.layer(-0.42, 81, -1), back.layer(-0.33, 81, -1), main.layer(-0.17, 77, -1), wires.layer(-0.09, 80, -1), edge.layer(0.52)],
      ground: ground(mood, '#c69a68', '#b58c60', 0.35, 'sand', false, [...count(2, (k): Flat => ({ colour: thin(paper(making, k ? '#a87c50' : '#ddb886'), 0.45), shapes: count(9, () => ({ ring: circle(between(d, -0.8, 0.8), between(d, -0.2, 0.6), between(d, 0.03, 0.11), 16, 0.5) })) })), ...(mood.weather === 'snow' ? [] : [{ colour: thin(paper(making, '#7fa3a8'), 0.7), shapes: [{ ring: circle(t + way * 0.1, 0.5, 0.11, 24, 0.5) }] }]), { colour: paper(making, '#8f7a5c'), shapes: count(16, () => ({ ring: circle(between(d, -0.8, 0.8), between(d, -0.2, 0.55), between(d, 0.006, 0.012), 6, 0.7) })) }, ...pools(mood, [[-way * 0.7, 0], [way * 0.7, 0]], 0.24)]),
      rows: rows({ back: { z: -0.24 }, middle: { z: -0.02 }, air: { on: () => 0.92 } }),
      fire: glow(mood, 0, 0.42, 0.08, 0.42),
    };
  },
};


/* ---- Under a window ---- */

/** Roses that climb: stems along these points, leaves to both sides, and flowers in bunches. */
function roses(p: Pile, stems: readonly (readonly Spot[])[], bloom: string, much: number, level = 5) {
  const { d } = p;
  const snow = p.mood.weather === 'snow';
  p.put(level, '#6b4a34', stems.map((s) => rope(s, 0.014, 0.005)));
  const along = stems.flatMap((s) => s.slice(1).flatMap(([x, y], n) => { const [a, b] = s[n]; const many = Math.max(1, Math.round((Math.hypot(x - a, y - b) / 0.028) * much)); return count(many, (k) => [mix(a, x, (k + d()) / many) + between(d, -0.034, 0.034), mix(b, y, (k + d()) / many) + between(d, -0.02, 0.03)] as const); }));
  const green = snow ? '#5f7a5c' : '#4f7f48';
  p.put(level + 0.4, green, along.flatMap(([x, y]) => [0.4, 2.2, 3.9].map((a) => leafed(x, y, between(d, 0.028, 0.042), a + between(d, -0.5, 0.5), 0.62)))).put(level + 0.8, shift(green, 0.1), along.filter((_, n) => n % 2).flatMap(([x, y]) => [1.3, 3.0].map((a) => leafed(x + 0.01, y, between(d, 0.022, 0.034), a + between(d, -0.5, 0.5), 0.62))), { thick: 0.003 });
  if (snow) return;
  const heads = along.filter((_, n) => n % 3 !== 1).map(([x, y]) => [x + between(d, -0.02, 0.02), y + between(d, -0.012, 0.02), between(d, 0.012, 0.018)] as const);
  p.put(level + 1.2, bloom, heads.map(([x, y, r]) => bush(d, x, y, r, 6, 0.94))).put(level + 1.6, shift(bloom, 0.1), heads.map(([x, y, r]) => bush(d, x - r * 0.12, y + r * 0.14, r * 0.58, 5, 0.9)), { thick: 0.003 }).put(level + 1.9, shift(bloom, -0.1), heads.map(([x, y, r]) => circle(x - r * 0.1, y + r * 0.12, r * 0.2, 7)), { thick: 0.0015 });
}
const underAWindow: Place = {
  when: 'outside a house by its wall: one lit window, a balcony above it, roses, a ladder; for who listens at a window, lovers, burglars, Romeo and Juliet. Somebody with at "middle" and far stands up on the balcony',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const snow = mood.weather === 'snow';
    // The garden behind: cypresses and round trees above its wall.
    const garden = new Pile(making, 0.5);
    garden.put(1, '#5f8468', count(9, (n) => bush(d, -0.84 + n * 0.21, between(d, 0.3, 0.4), between(d, 0.1, 0.15), 9)).map((r) => r.map(([x, y]) => [Math.max(-0.97, Math.min(0.97, x)), y] as const))).put(2, '#3f6650', [-0.86, -0.735, 0.74, 0.87].map((x) => cypress(d, x, 0, between(d, 0.62, 0.8)))).put(3, '#4f7a58', [-0.8, 0.805].map((x) => cypress(d, x, 0, 0.48)));
    const wall = new Pile(making, 0.17);
    const paint = pickOf(d, ['#dfae74', '#d9967a', '#e6c896', '#cf8f6a']);
    const [w, top] = [0.58, 1.06];
    const trim = '#f6ead0';
    const shut = pickOf(d, ['#3f6f73', '#4f7447', '#5a5f86']);
    const [win, door] = [box(0, 0.26, 0.24, 0.29), arch(0, 0.665, 0.2, 0.325, 16)];
    const upper = [-0.4, 0.4].map((x) => box(x, 0.7, 0.13, 0.22));
    // Within, seen through the window: a lamp, a jug on the sill, a picture.
    wall.lit([win], 0.6, '#ffce7a', mood.dark > 0.3 ? { part: 'window', shine: { at: [0, 0.42], wide: 1.3, much: 0.75, colour: '#ffc46a' } } : { part: 'window' });
    wall.put(1, '#8f5f42', [box(-0.055, 0.44, 0.07, 0.058)], { thick: 0.0015 }).put(1.2, '#e6b45f', [box(-0.055, 0.448, 0.054, 0.042)], { thick: 0.0015 });
    wall.put(1.2, '#7a4636', [lathe(0.052, 0.26, [[0.018, 0], [0.008, 0.012], [0.007, 0.05], [0.014, 0.056]]), [[0.022, 0.316], [0.082, 0.316], [0.068, 0.372], [0.036, 0.372]]], { thick: 0.003 }).put(1.2, '#4a5a72', [lathe(-0.05, 0.26, [[0.016, 0], [0.024, 0.022], [0.012, 0.05], [0.017, 0.062]])], { thick: 0.003 });
    wall.curtains(0, 0.26, 0.24, 0.29, true);
    const lit = mood.dark > 0.3;
    wall.put(0, '#4a3b40', [box(0, 0.665, 0.2, 0.3)]).lit([door], 0.5, '#ffb866', { part: 'door' }).put(1.8, trim, both.map((k) => ({ ring: [[0, 0.665], [k * 0.1, 0.665], ...line(8, (t) => { const a = (t * Math.PI) / 2; return [k * 0.1 * Math.cos(a), 0.89 + 0.1 * Math.sin(a)] as [number, number]; })] as Ring, holes: [box(k * 0.052, 0.69, 0.066, 0.05), box(k * 0.052, 0.752, 0.066, 0.058), box(k * 0.052, 0.822, 0.066, 0.058), [[k * 0.019, 0.892], [k * 0.085, 0.892], [k * 0.068, 0.935], [k * 0.019, 0.966]] as Ring] })), { part: 'leaves', thick: 0.004 });
    // A curtain of the balcony door blows out a little.
    wall.put(1.5, '#f2e6cc', [[[-0.1, 0.96], [-0.02, 0.98], [-0.035, 0.88], [-0.055, 0.78], [-0.05, 0.665], [-0.1, 0.665]]], { part: 'curtain', thick: 0.003, move: { how: 'rock', far: 0.03, takes: 4, about: [-0.09, 0.97] } });
    wall.put(0, GLASS, upper.map((r) => box((r[0][0] + r[1][0]) / 2, 0.7, 0.13, 0.22)));
    wall.put(2, paint, [{ ring: box(0, 0, w * 2, top), holes: [win, door, ...upper] }]);
    // Where the plaster came off you see the bricks.
    const bald: Spot[] = [[-way * 0.5, 0.16], [way * 0.46, 0.5], [-way * 0.24, 0.62], [way * 0.27, 0.13], [-way * 0.53, 0.56]];
    wall.put(2.5, shift(paint, -0.14), bald.flatMap(([x, y], k) => count(5, (n) => box(x + ((n % 3) - 1) * 0.036 + (n > 2 ? 0.018 : 0), y + Math.floor(n / 3) * 0.018 - (k % 2) * 0.004, 0.032, 0.014)).slice(k % 2)), { thick: 0.0015 });
    // Corner stones, a plinth, and frames of pale stone.
    wall.put(3, '#c9b695', [box(0, 0, w * 2 + 0.02, 0.06), ...both.flatMap((k) => count(13, (n) => box(k * (w - (n % 2 ? 0.026 : 0.036)), 0.062 + n * 0.0765, n % 2 ? 0.052 : 0.072, 0.07)))]);
    wall.put(3.4, trim, [{ ring: box(0, 0.236, 0.3, 0.34), holes: [win] }, box(0, 0.226, 0.34, 0.022), [[-0.17, 0.574], [0.17, 0.574], [0.19, 0.598], [-0.19, 0.598]], { ring: arch(0, 0.665, 0.262, 0.358, 16), holes: [door] }, ...upper.map((r) => ({ ring: box((r[0][0] + r[1][0]) / 2, 0.68, 0.17, 0.258), holes: [r] })), ...upper.map((r) => box((r[0][0] + r[1][0]) / 2, 0.672, 0.2, 0.016))]);
    wall.put(3.6, trim, [box(0, 0.26, 0.009, 0.29), box(0, 0.445, 0.24, 0.009), ...upper.flatMap((r) => [box((r[0][0] + r[1][0]) / 2, 0.7, 0.007, 0.22), box((r[0][0] + r[1][0]) / 2, 0.84, 0.13, 0.007)])], { thick: 0.004 });
    // Shutters: open beside the one window that is lit, half open upstairs.
    const louvre = (x: number, y: number, a: number, b: number) => { wall.put(4.4, shut, [{ ring: box(x, y, a, b), holes: [box(x, y + b * 0.06, a * 0.7, b * 0.4), box(x, y + b * 0.54, a * 0.7, b * 0.4)] }]).put(4, shift(shut, -0.06), [box(x, y + 0.004, a * 0.9, b - 0.008)]).put(4.7, shift(shut, 0.08), count(Math.round(b / 0.018), (n) => box(x, y + b * 0.06 + (n * b * 0.88) / Math.round(b / 0.018), a * 0.68, 0.007)), { thick: 0.0015 }); };
    for (const k of both) louvre(k * 0.212, 0.25, 0.112, 0.31);
    for (const k of both) for (const q of both) louvre(k * 0.4 + q * 0.098, 0.695, 0.06, 0.232);
    // The roof: pantiles that stick out over the wall.
    const tile = wall.open('#b9603f');
    wall.put(4, '#7a5238', [box(0, top - 0.02, w * 2 + 0.05, 0.02), ...count(20, (n) => box(-w + 0.03 + n * 0.0589, top - 0.042, 0.018, 0.024))]).put(5, tile, count(24, (n) => arch(-w - 0.022 + (n + 0.5) * ((w + 0.022) / 12), top - 0.006, 0.053, 0.05, 8))).put(4.6, shift(tile, -0.07), [[[-w - 0.03, top], [w + 0.03, top], [w - 0.03, top + 0.13], [-w + 0.03, top + 0.13]]]).put(5.4, tile, count(2, (r) => count(23 - r, (n) => arch(-w + 0.012 + r * 0.02 + (n + 0.5) * ((w * 2 - 0.024 - r * 0.04) / (23 - r)), top + 0.03 + r * 0.034, 0.047, 0.042, 7))).flat());
    wall.put(3, '#c98f6c', [box(way * 0.36, top + 0.07, 0.1, 0.13)]).put(3.6, tile, [box(way * 0.36, top + 0.19, 0.12, 0.014), box(way * 0.36 - 0.024, top + 0.2, 0.026, 0.036), box(way * 0.36 + 0.024, top + 0.2, 0.026, 0.036)]);
    wall.chimneys.push([way * 0.36, top + 0.236]);
    // A box of flowers under the sill.
    wall.put(5, '#7d5238', [box(0, 0.178, 0.27, 0.044)]).put(5.4, '#94643f', [box(0, 0.186, 0.25, 0.006), box(0, 0.206, 0.25, 0.006)], { thick: 0.0015 });
    if (!snow) wall.put(5.6, '#5f8a4a', count(11, (n) => bush(d, -0.12 + n * 0.024, 0.232, 0.02, 6))).put(6, '#d8503f', count(13, (n) => circle(-0.125 + n * 0.0208, between(d, 0.226, 0.252), 0.0095, 8)), { thick: 0.004 }).put(6.2, '#f6e3cc', count(7, (n) => circle(-0.115 + n * 0.037, between(d, 0.222, 0.246), 0.0075, 8)), { thick: 0.004 });
    // Beside the window a lantern on a bracket.
    const lx = way * 0.32;
    wall.put(6, IRON, [rope([[lx + way * 0.03, 0.5], [lx, 0.535], [lx - way * 0.012, 0.52]], 0.008), { ring: lathe(lx - way * 0.012, 0.42, [[0.014, 0], [0.024, 0.006], [0.03, 0.07], [0.034, 0.072], [0.01, 0.094], [0, 0.104]]), holes: [lathe(lx - way * 0.012, 0.43, [[0.015, 0], [0.021, 0.054]])] }]).lit([lathe(lx - way * 0.012, 0.428, [[0.018, 0], [0.024, 0.058]])], 5.6, '#ffd27d', { part: 'lantern' });
    // The balcony stands free of the wall, so there is room to stand on it.
    const balcony = new Pile(making, 0.12);
    const [by, half] = [0.655, 0.27];
    balcony.put(3, '#d9c8a6', [box(0, by - 0.03, half * 2, 0.032), ...[-0.2, 0, 0.2].map((x) => [[x - 0.018, by - 0.03], [x + 0.018, by - 0.03], [x + 0.014, by - 0.07], [x + 0.005, by - 0.092], [x - 0.005, by - 0.092], [x - 0.014, by - 0.07]] as Spot[])]).put(4, '#efe2c4', [box(0, by - 0.004, half * 2 + 0.02, 0.012), box(0, by - 0.034, half * 2 + 0.01, 0.008)]);
    const posts = count(13, (n) => -half + 0.012 + (n * (half * 2 - 0.024)) / 12);
    balcony.put(5, IRON, [box(0, by + 0.126, half * 2 + 0.008, 0.011), box(0, by + 0.018, half * 2, 0.006), ...posts.map((x, n) => box(x, by + 0.006, n % 6 ? 0.0048 : 0.0105, 0.126)), ...posts.slice(0, -1).map((x) => { const c = x + (half * 2 - 0.024) / 24; return { ring: circle(c, by + 0.092, 0.0172, 14), holes: [circle(c, by + 0.092, 0.0125, 12)] }; }), ...posts.slice(0, -1).flatMap((x) => { const c = x + (half * 2 - 0.024) / 24; return [rope([[c, by + 0.075], [c - 0.012, by + 0.05], [c, by + 0.024]], 0.0045), rope([[c, by + 0.075], [c + 0.012, by + 0.05], [c, by + 0.024]], 0.0045)]; })], { thick: 0.003 });
    roses(balcony, [[[-way * 0.42, 0], [-way * 0.4, 0.18], [-way * 0.36, 0.36], [-way * 0.33, 0.5], [-way * 0.29, 0.6], [-way * 0.27, 0.72]], [[-way * 0.4, 0.14], [-way * 0.46, 0.34], [-way * 0.47, 0.52], [-way * 0.42, 0.66], [-way * 0.45, 0.8]], [[-way * 0.29, 0.62], [-way * 0.2, 0.67], [-way * 0.1, 0.66], [way * 0.02, 0.675]], [[-way * 0.33, 0.52], [-way * 0.27, 0.57], [-way * 0.18, 0.6]]], pickOf(d, ['#c23a48', '#dd7f8c', '#b83a34', '#f0dcc0']), 1, 6);
    // The ladder leans against it, with its head just above the rail.
    const rungs = 12;
    const [f0, f1, r0, r1] = [way * 0.44, way * 0.355, way * 0.315, way * 0.235];
    const [head, tail] = [0.83, 0];
    const wood = '#b5834f';
    balcony.put(8.4, wood, [rope([[f0, tail], [r0, head]], 0.013), rope([[f1, tail], [r1, head]], 0.013)]).put(8, shift(wood, 0.08), count(rungs, (n) => { const t = (n + 0.7) / (rungs + 0.4); return beam([mix(f0, r0, t), head * t], [mix(f1, r1, t), head * t], 0.0095); }));
    // The wall of the garden to both sides, with ivy over it and tiles on top.
    const low = new Pile(making, 0.15);
    for (const k of both) {
      const [a, b] = k > 0 ? [0.585, 0.92] : [-0.92, -0.585];
      low.put(2, '#cbb48c', [box((a + b) / 2, 0, b - a, 0.37)]).put(4, tile, count(8, (n) => arch(a + (n + 0.5) * ((b - a) / 8), 0.362, 0.045, 0.034, 7))).put(3, '#b79f78', count(16, (n) => box(mix(a + 0.03, b - 0.03, (n * 0.618) % 1), 0.03 + ((n * 0.37) % 1) * 0.29, 0.036, 0.012)), { thick: 0.0015 });
      if (k === way) low.put(5, snow ? '#5f7a5c' : '#5a8450', count(26, () => { const u = between(d, 0, 1); return leafed(mix(a, b, u), 0.4 - 0.26 * d() * (0.4 + u), between(d, 0.03, 0.045), between(d, 3.6, 5.8), 0.8); }));
      else {
        // A door of planks in it, shut.
        const [cx, dw] = [(a + b) / 2, 0.15];
        low.put(5, '#e3d2ae', [{ ring: arch(cx, 0, dw + 0.05, 0.325, 12), holes: [arch(cx, 0, dw, 0.295, 12)] }]).put(4.6, shut, [arch(cx, 0, dw, 0.295, 12)]).put(5, shift(shut, -0.08), [-0.05, -0.025, 0, 0.025, 0.05].map((u) => box(cx + u, 0.004, 0.0035, 0.25)), { thick: 0.0015 }).put(5.4, IRON, [box(cx - 0.02, 0.06, 0.1, 0.008), box(cx - 0.02, 0.2, 0.1, 0.008), circle(cx + 0.05, 0.13, 0.008, 10)]);
      }
    }
    const edge = new Pile(making, 0);
    pot(edge, -way * 0.84, 0.21, '#e6b13f', '#b8603e');
    pot(edge, -way * 0.7, 0.13, '#8f7fb8', '#c98a58');
    shrub(edge, way * 0.84, 0.045, 0.085, '#5a8450', 0);
    shrub(edge, way * 0.69, 0.03, 0.055, '#6f9a58', 1);
    if (!snow) edge.put(2.4, '#c23a48', count(9, () => circle(way * between(d, 0.68, 0.92), between(d, 0.05, 0.12), 0.0105, 8)), { thick: 0.004 });
    cat(edge, -way * 0.58, 0, 0.115, way);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 0 : 3, sunAt: [way * 0.68, 0.85], more: [range(making, 0.2, 0.42, '#7f9a88')] }), garden.layer(-0.47, 81, -1), low.layer(-0.36, 81, -1), wall.layer(-0.33, 81, -1), balcony.layer(-0.2, 81, -1), edge.layer(0.52)],
      ground: ground(mood, '#a9a06c', '#8f8f60', 0.3, 'grass', false, [{ colour: thin(paper(making, '#d8c79c'), 0.9), shapes: count(11, (n) => ({ ring: circle(0.03 * Math.sin(n * 1.7) * (1 + n * 0.2) + (n % 2 ? 0.075 : -0.075), -0.15 + n * 0.072, between(d, 0.055, 0.075), 11, 0.6) })) }, ...(lit ? [0.5, 0.36, 0.22].map((r) => ({ colour: thin('#ffc46a', 0.16), shapes: [{ ring: [[-0.11, -0.2], [0.11, -0.2], [0.11 + r * 0.5, r - 0.05], [-0.11 - r * 0.5, r - 0.05]] as Spot[] }] })) : [])]),
      rows: rows({ back: { z: -0.12 }, middle: { z: -0.265, on: (x) => (Math.abs(x) < 0.22 ? by : 0), far: 0.1, clear: [-0.2, 0.2] }, air: { z: -0.24, on: () => 0.9 } }),
      fire: glow(mood, 0, 0.42, 0.02, 0.6),
    };
  },
};

/* ---- A barricade ---- */

const FAUBOURG: Style = { walls: ['#b9a27c', '#c98f68', '#a89880', '#d3bb90'], roofs: ['#5f6672'], trim: '#ead9b5', doors: ['#4f6a66', '#7a3f36', '#5b5a48'], tops: ['mansard', 'eaves', 'flat'], pane: 'cross', shutters: 0.75, bricks: 3, shop: 0.4 };
const barricade: Place = {
  when: 'a barricade across a street of old houses: carts, tables, a piano, barrels and paving stones in a heap with a flag on top; revolution, riot, the Commune, Les Misérables, civil war in a town. Somebody with at "middle" and far stands on top of it',
  make: (making) => {
    const { d, mood } = making;
    const way = side(d);
    const street0 = new Pile(making, 0.6);
    street0.put(2, '#8f949a', count(13, (n) => { const [x, h] = [-0.84 + n * 0.14, between(d, 0.34, 0.6) - (Math.abs(n - 6) < 2 ? 0.16 : 0)]; return [[x - 0.074, 0], [x + 0.074, 0], [x + 0.074, h], [x + 0.03, h + 0.07], [x - 0.03, h + 0.07], [x - 0.074, h]] as Spot[]; }));
    street0.put(1, '#8f949a', [lathe(way * 0.06, 0.3, [[0.045, 0], [0.045, 0.32], [0.05, 0.33], [0, 0.56]])]);
    // Smoke of what is burning a few streets on.
    if (mood.weather !== 'snow') street0.put(0, '#77707a', count(9, (n) => circle(-way * (0.26 + 0.022 * n + (n % 2) * 0.02), 0.42 + n * 0.055, 0.04 + n * 0.0075, 20)), { part: 'smoke', far: 0.55, move: { how: 'drift', far: 0.012, takes: 9 } });
    const back = new Pile(making, 0.3);
    street(back, FAUBOURG, -0.62, -0.22, { floors: [4, 4], floor: 0.145, wide: [0.18, 0.22] });
    street(back, FAUBOURG, 0.22, 0.62, { floors: [4, 4], floor: 0.145, wide: [0.18, 0.22] });
    const main = new Pile(making, 0.13);
    street(main, FAUBOURG, -0.92, -0.6, { floors: [4, 4], floor: 0.195, wide: [0.3, 0.34] });
    street(main, FAUBOURG, 0.6, 0.92, { floors: [4, 4], floor: 0.195, wide: [0.3, 0.34] });
    // The back of the heap: a cart on its side with one wheel in the air, a wardrobe, planks and poles.
    const rear = new Pile(making, 0.16);
    const wood = ['#8a5c3c', '#a87a4e', '#6b4632', '#c09560'];
    const wheel = (p: Pile, x: number, y: number, r: number, colour: string, level: number) => p.put(level, colour, [{ ring: circle(x, y, r, 30), holes: [circle(x, y, r * 0.84, 28)] }, circle(x, y, r * 0.17, 14), ...count(5, (n) => { const a = (n * Math.PI) / 5 + 0.2; return beam([x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9], [x - Math.cos(a) * r * 0.9, y - Math.sin(a) * r * 0.9], r * 0.075); })]).put(level + 0.3, '#4a4348', [{ ring: circle(x, y, r * 1.05, 30), holes: [circle(x, y, r * 0.97, 30)] }, circle(x, y, r * 0.08, 10)], { thick: 0.003 });
    const turned = (x: number, y: number, a: number) => (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), Math.max(0, y + u * Math.sin(a) + v * Math.cos(a))] as const);
    const heapTop = (x: number) => 0.2 + 0.2 * Math.exp(-(((x - way * 0.03) / 0.22) ** 2)) - 0.05 * Math.abs(x);
    rear.put(1, '#4d3a34', [[[-0.62, 0], ...line(30, (t) => { const x = mix(-0.62, 0.62, t); return [x, (heapTop(x) - 0.02 + 0.02 * Math.sin(x * 40)) * Math.min(1, (0.63 - Math.abs(x)) * 5)] as [number, number]; }), [0.62, 0]]]);
    // Beams and planks that stick out in every direction.
    count(15, (n) => { const x = mix(-0.55, 0.55, (n * 0.618 + 0.1) % 1); const a = between(d, 0.7, 2.4); const long = between(d, 0.13, 0.22); rear.put(2 + (n % 3) * 0.5, wood[n % 4], [beam([x - Math.cos(a) * 0.1, Math.max(0.01, heapTop(x) - 0.13)], [x + Math.cos(a) * long, heapTop(x) - 0.06 + Math.sin(a) * long * 0.8], between(d, 0.014, 0.024))]); });
    const cart = turned(-way * 0.2, 0.2, way * 0.5);
    rear.put(4, '#7d5236', [cart([[-0.2, -0.02], [0.17, -0.02], [0.17, 0.1], [-0.2, 0.1]])]).put(4.5, '#a87a4e', [0.004, 0.034, 0.064].map((v) => cart([[-0.19, v], [0.16, v], [0.16, v + 0.024], [-0.19, v + 0.024]]))).put(5, '#6b4632', [cart([[-0.2, -0.035], [0.34, -0.035], [0.34, -0.017], [-0.2, -0.017]]), ...[-0.19, -0.02, 0.15].map((u) => cart([[u - 0.009, -0.04], [u + 0.009, -0.04], [u + 0.009, 0.125], [u - 0.009, 0.125]]))]);
    wheel(rear, ...(cart([[0.0, -0.05]])[0] as [number, number]), 0.12, '#a8523a', 6);
    // A wardrobe with its door hanging open.
    const chest = turned(way * 0.27, 0.05, -way * 0.16);
    rear.put(4, '#7a4a34', [chest([[-0.09, 0], [0.09, 0], [0.09, 0.32], [-0.09, 0.32]])]).put(4.5, '#5a3428', [chest([[-0.076, 0.03], [-0.004, 0.03], [-0.004, 0.29], [-0.076, 0.29]])]).put(5, '#94603f', [chest([[0.004, 0.03], [0.078, 0.03], [0.078, 0.29], [0.004, 0.29]]), chest([[-0.1, 0.315], [0.1, 0.315], [0.106, 0.338], [-0.106, 0.338]]), chest([[-0.1, 0.0], [0.1, 0.0], [0.1, 0.02], [-0.1, 0.02]])]).put(5.4, '#b07c50', [chest([[0.018, 0.05], [0.064, 0.05], [0.064, 0.15], [0.018, 0.15]]), chest([[0.018, 0.17], [0.064, 0.17], [0.064, 0.27], [0.018, 0.27]])], { thick: 0.003 });
    // The flag on its pole, highest of all.
    const fx = way * 0.045;
    const fy = 0.86;
    rear.put(3, '#8a6242', [beam([fx, 0.22], [fx + way * 0.02, fy + 0.02], 0.013)]).put(5, '#dfae3d', [circle(fx + way * 0.02, fy + 0.026, 0.011, 12)]);
    const cloth = (a: number, b: number): Ring => [...line(20, (t) => [fx + way * (0.024 + t * 0.27), fy + mix(0.006, -0.016, t) + 0.02 * Math.sin(t * 7.5) * t ** 0.4 - a * 0.18] as [number, number]), ...line(20, (t) => [fx + way * (0.024 + (1 - t) * 0.27 - (b === 1 ? 0.012 * Math.sin(t * 40) * (1 - t) : 0)), fy + mix(-0.016, 0.006, t) + 0.02 * Math.sin((1 - t) * 7.5) * (1 - t) ** 0.4 - b * 0.18] as [number, number])];
    rear.put(5, '#b52f2a', [cloth(0, 1)], { part: 'flag', move: { how: 'rock', far: 0.04, takes: 3, about: [fx, fy - 0.09] } }).put(5.4, '#cf4a3a', [0.16, 0.52].map((t) => rope(line(12, (q) => [fx + way * (0.04 + q * 0.23), fy - t * 0.18 - 0.02 + mix(0.004, -0.016, q) + 0.02 * Math.sin(q * 7.5 + 0.2) * q ** 0.4] as [number, number]), 0.012, 0.018)), { part: 'flag', thick: 0.0015, move: { how: 'rock', far: 0.04, takes: 3, about: [fx, fy - 0.09] } });
    // The front of the heap: what came out of the houses.
    const front = new Pile(making, 0.08);
    prop(front, 'piano', way * 0.12, 0.015, 0.2, { way, level: 3, lean: way * 0.1 });
    prop(front, 'bed', -way * 0.3, 0.0, 0.17, { way: -way, level: 3, lean: -way * 0.24 });
    prop(front, 'barrel', way * 0.4, 0, 0.145, { level: 3 });
    prop(front, 'barrel', way * 0.5, 0, 0.13, { level: 4, lean: way * 0.12 });
    prop(front, 'wooden chair', -way * 0.02, 0.2, 0.17, { way: -way, level: 3, lean: way * 0.5 });
    prop(front, 'wooden chair', way * 0.4, 0.135, 0.16, { level: 2, lean: -way * 0.35 });
    prop(front, 'armchair', -way * 0.13, 0, 0.17, { level: 5, lean: way * 0.16 });
    prop(front, 'sack', -way * 0.47, 0, 0.115, { level: 5 });
    prop(front, 'sack', -way * 0.555, 0, 0.095, { level: 6, lean: -way * 0.2 });
    // Paving stones, torn up and piled at its foot.
    const stoneAt = (x: number, y: number, w: number): Ring => [[x - w / 2, y + 0.002], [x + w / 2, y], [x + w * 0.46, y + w * 0.58], [x + w * 0.1, y + w * 0.66], [x - w * 0.44, y + w * 0.6]];
    front.put(7, '#a79e90', count(15, (n) => stoneAt(way * (-0.06 + n * 0.042) * 1.0, 0, between(d, 0.036, 0.046)))).put(6.6, '#8f8778', count(9, (n) => stoneAt(way * (0.1 + n * 0.046), 0.024, between(d, 0.036, 0.046)))).put(7.4, '#c4baa8', count(15, (n) => [[way * (-0.06 + n * 0.042) - 0.014, 0.021], [way * (-0.06 + n * 0.042) + 0.012, 0.022], [way * (-0.06 + n * 0.042) + 0.004, 0.026], [way * (-0.06 + n * 0.042) - 0.013, 0.025]] as Ring), { thick: 0.0015 });
    const edge = new Pile(making, 0);
    wheel(edge, -way * 0.77, 0.115, 0.115, '#8a5c3c', 4);
    edge.put(3, wood[1], [beam([-way * 0.9, 0.012], [-way * 0.56, 0.05], 0.022), beam([-way * 0.92, 0.06], [-way * 0.62, 0.012], 0.02)]);
    prop(edge, 'wooden chair', way * 0.66, 0.05, 0.19, { level: 3, lean: way * 1.5 });
    edge.put(5, '#a79e90', count(7, (n) => stoneAt(way * (0.6 + n * 0.048), 0, between(d, 0.04, 0.055)))).put(4.6, '#8f8778', count(3, (n) => stoneAt(way * (0.78 + n * 0.05), 0.03, 0.046)));
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 3 : 5 }), street0.layer(-0.53), back.layer(-0.42, 81, -1), main.layer(-0.3, 80, -1), rear.layer(-0.235, 81, -1), front.layer(-0.145, 80, -1), edge.layer(0.52)],
      ground: ground(mood, '#978d7f', '#857d74', 0.35, 'stones', false, [...pavements(mood, [-0.5, 0.5], [-0.6, 0.6], -0.2, '#bfb29a'), { colour: paper(making, '#5f4c3e'), shapes: count(3, (n) => ({ ring: circle(way * (0.12 + n * 0.14), 0.02 + (n % 2) * 0.12, between(d, 0.05, 0.08), 9, 0.6) })) }, { colour: paper(making, '#b3a998'), shapes: count(8, () => ({ ring: circle(way * between(d, 0, 0.6), between(d, -0.02, 0.2), between(d, 0.014, 0.022), 5, 0.75) })) }]),
      rows: rows({ back: { z: -0.1 }, middle: { z: -0.19, on: (x) => (Math.abs(x) < 0.25 ? 0.33 : Math.abs(x) < 0.6 ? 0.2 : 0), clear: [-0.24, 0.24] }, air: { on: () => 1.0 } }),
      fire: glow(mood, 0, 0.4, 0.05, 0.45),
      falls: mood.falls ?? (mood.dark > 0.3 ? 'embers' : undefined),
    };
  },
};


/* ---- In the open: made from single sheets, as in nature.ts ---- */

/** What was put on a pile, as sheets for a layer of nature. */
const sheetsOf = (p: Pile, lift = 0): Card[] => p.layer(0).cards.map((c) => ({ ...c, lift: (c.lift ?? 0) + lift }));
const land = (high: (x: number) => number, wide = HALF): Outline => ({ ring: [[-wide, 0], ...line(56, (t) => { const x = wide * (2 * t - 1); return [x, Math.max(0.002, high(x))] as [number, number]; }), [wide, 0]] });

/** A heron that waits in the shallows. */
function heron(making: Making, x: number, y: number, high: number, way: number, far: number, lift: number): Card[] {
  const at = (all: readonly Point[]): Point[] => all.map(([u, v]) => [x + way * u * high, y + v * high]);
  const { mood } = making;
  const part = { part: 'heron' };
  return [
    card([strip(at([[-0.03, 0], [-0.02, 0.24], [0.0, 0.42]]), high * 0.028, high * 0.028), strip(at([[0.09, 0], [0.05, 0.22], [0.06, 0.42]]), high * 0.028, high * 0.028)], mood.bare('#a8804e', far), lift, part),
    card([soft(at([[-0.4, 0.33], [-0.2, 0.42], [0.02, 0.38], [0.18, 0.48], [0.16, 0.6], [0.02, 0.64], [-0.16, 0.56]]), 4), strip(at([[0.12, 0.54], [0.2, 0.64], [0.12, 0.74], [0.1, 0.84], [0.17, 0.92]]), high * 0.09, high * 0.055), { ring: circle(...(at([[0.18, 0.93]])[0] as [number, number]), high * 0.052, 14) }], mood.bare('#c3ccd2', far), lift + 0.004, part),
    card([soft(at([[-0.42, 0.31], [-0.2, 0.36], [0.02, 0.44], [0.08, 0.56], [-0.06, 0.6], [-0.2, 0.52]]), 4), { ring: at([[0.13, 0.95], [0.2, 0.98], [0.06, 0.99], [-0.06, 0.94], [0.06, 0.955]]) }], mood.bare('#6d8296', far), lift + 0.008, { ...part, thick: 0.004 }),
    card({ ring: at([[0.21, 0.955], [0.46, 0.9], [0.21, 0.905]]) }, mood.bare('#dfa43e', far), lift + 0.008, { ...part, thick: 0.003 }),
  ];
}
/** Rushes: narrow leaves, and here and there a brown cigar on a stalk. */
const rushes = (making: Making, spots: Point[], high: number, colour: string, far: number, lift: number): Card[] => {
  const { d, mood } = making;
  const move = sway(0, 2, 0.006);
  return [
    card(spots.flatMap(([x, y]) => blades(d, x, y, high * between(d, 0.8, 1.1), high * 0.28, 6, high * 0.045)), mood.tone(colour, far, { high }), lift, { move, thick: 0.004 }),
    card(spots.flatMap(([x, y], n) => (n % 2 ? [] : [strip([[x, y], [x + 0.006, y + high * 1.02]], 0.005, 0.004), { ring: circle(x + 0.007, y + high * 1.05, high * 0.034, 12, 2.7) }, strip([[x + 0.007, y + high * 1.1], [x + 0.008, y + high * 1.26]], 0.0035, 0.002)])), mood.bare('#7a4a30', far), lift + 0.006, { move, thick: 0.004 }),
  ];
};
/** Foam round a stone in the stream, on the ground. */
const lap = (x: number, z: number, r: number, wide: number): Outline => ({ ring: circle(x, z, r + wide, 22, 0.55), holes: [circle(x, z, r, 22, 0.5)] });

const stream = wild.outside({
  when: 'a river or a brook in the country without any bridge: reeds, stones in the water, big trees, a heron; for boats, a swim, fishing, a walk along the water, Huckleberry Finn, a baptism',
  make: (making) => {
    const { d, mood } = making;
    const winter = mood.weather === 'snow';
    const side = wild.sideOf(d);
    const own = '#4b93a2';
    // It comes from far away between two banks, and is broad in front of us.
    const mouth = side * 0.05;
    const bankTo = (way: number, to: number, high: number, blade = 0): Outline => ({ ring: [[way * HALF, 0], ...line(blade ? 60 : 24, (t, n) => [way * HALF + (to - way * HALF) * t, high * (1 - t ** 2.6) * (1 + 0.1 * Math.sin(t * 9 + high * 40)) + 0.003 + (blade && n % 2 ? blade * between(d, 0.4, 1) * (1 - t * 0.6) : 0)] as Point), [to, 0]] });
    const sky = heaven(making, { more: [card(hills(d, HALF * 0.98, 0.34, 0.56, 1.3), mood.tone('#86a3b4', 0.86, { high: 0.6 }), 0.036), card(treeline(d, (x) => 0.2 + 0.2 * Math.min(1, Math.abs(x - mouth) * 1.5), 'mixed', 0.07), mood.tone('#6c9484', 0.72, { high: 0.45 }), 0.045)] });
    const sun = sunIn(sky);
    const shore = (off: number) => line(40, (t) => { const x = -1 + 2 * t; return [x, 0.15 + off + 0.035 * Math.sin(x * 4.4 + side) - 0.05 * x * x] as Point; });
    const under = (colour: string, off: number): Flat => ({ colour, shapes: [{ ring: [[-1, -0.5], ...shore(off), [1, -0.5]] }] });
    /** Its course over the meadow, narrower with every bend. */
    const winds = (t: number, k: number): Point => [mouth + side * 0.085 * Math.sin(t * 6.6) * (1 - t * 0.55) + k * (0.2 * (1 - t) ** 1.9 + 0.012), 0.15 * t ** 0.8];
    const rocks = [[side * 0.17, -0.12, 0.075, 0.07], [side * 0.3, -0.06, 0.05, 0.045], [-side * 0.12, -0.02, 0.06, 0.05], [-side * 0.3, -0.16, 0.09, 0.08], [-side * 0.21, -0.17, 0.05, 0.04]] as const;
    const tall = -side * 0.7;
    const snow = inSnow(mood);
    return {
      layers: [
        sky,
        // Where it disappears: light water between dark woods.
        upright(-0.5, [
          card(treeline(d, (x) => (Math.abs(x - mouth) < 0.2 ? 0.16 : 0.18 + 0.2 * Math.min(1, (Math.abs(x - mouth) - 0.2) * 2.2)), 'leaf', 0.085), mood.tone('#5d8a68', 0.46, { high: 0.45 }), 0),
          card(land((x) => 0.15 + 0.05 * Math.abs(x - mouth) + 0.012 * Math.sin(x * 9)), earth(mood, '#8dab68', 0.5, { high: 0.2 }), 0.008),
card({ ring: [...line(24, (t) => winds(t, -1)), ...line(24, (t) => winds(1 - t, 1))] }, { top: wet(mood, 0.95, own), low: wet(mood, 0.6, own), high: 0.14, glow: 0.14 }, 0.012, { thick: 0.003 }),
          card([bankTo(1, mouth + 0.24, 0.1), bankTo(-1, mouth - 0.24, 0.09)], earth(mood, '#7fa25c', 0.44, { high: 0.15 }), 0.016),
          ...[0.3, 0.42, -0.34, -0.5].flatMap((x, n) => birch(making, { x: mouth + x * side, high: between(d, 0.42, 0.56), colour: '#8fae62', far: 0.4, n: n + 20, y: 0.06, lift: 0.022 + n * 0.004 })).filter(() => !snow),
        ]),
        upright(-0.33, [
          card([bankTo(side, side * 0.3, 0.17, 0.02), bankTo(-side, -side * 0.42, 0.14, 0.02)], earth(mood, '#7a9f56', 0.28, { high: 0.18 }), 0.004),
          ...scrub(making, [[side * 0.6, 0.08, 0.08], [side * 0.74, 0.11, 0.1], [side * 0.88, 0.08, 0.07], [-side * 0.62, 0.06, 0.07], [-side * 0.86, 0.09, 0.09]], '#4f7f48', 0.26, 0.012),
          ...rushes(making, [[side * 0.36, 0], [side * 0.41, 0], [side * 0.47, 0], [-side * 0.46, 0], [-side * 0.51, 0]], 0.15, '#6f9a58', 0.24, 0.03),
          ...heron(making, -side * 0.27, 0, 0.26, side, 0.14, 0.05),
        ]),
        upright(-0.135, stones(making, rocks.map(([x, , w, h]) => [x, w * 1.5, h * 1.2]), '#a19c94', 0.14, 0).map((c) => ({ ...c, part: 'rocks' }))),
        upright(0.0, [
          ...oak(making, { x: tall, high: 0.92, colour: '#6f9c4c', far: 0.08, n: 3, lift: 0, wide: 0.52 }),
          ...birch(making, { x: side * 0.8, high: 0.66, colour: '#a3b75c', far: 0.08, n: 4, lift: 0.004 }),
          card([bankTo(-side, -side * 0.4, 0.075, 0.03), bankTo(side, side * 0.6, 0.06, 0.03)], earth(mood, '#5d8745', 0.08, { high: 0.12 }), 0.034),
          ...stones(making, [[-side * 0.44, 0.13, 0.075], [side * 0.6, 0.11, 0.06]], '#a19c94', 0.06, 0.044),
        ]),
        sheet(0.49, [
          ...corner(making, '#4f7f44', { high: 0.08, clear: 0.46, lift: 0, tufts: 4 }),
          ...rushes(making, [[side * 0.6, 0.01], [side * 0.68, 0.02], [side * 0.77, 0.02], [side * 0.86, 0.02]], 0.19, '#4f7f4c', 0, 0.028),
          ...stones(making, [[-side * 0.8, 0.2, 0.1], [-side * 0.65, 0.12, 0.06]], '#a8a39a', 0, 0.03),
          ...bloom(making, [[-side * 0.56, 0.01], [-side * 0.72, 0.03], [-side * 0.88, 0.04], [side * 0.55, 0.01], [side * 0.72, 0.02]], [0.07, 0.12], 0.02, 'bell', '#5f7fb4', '#5f8a45', 0, 0.05),
        ]),
      ],
      ground: {
        // In the snow the banks are white, and the water between them dark.
        ...(winter ? { colour: snowy(mood).top, far: snowy(mood, 0.3).low!, drawn: 'snow' as const, snowed: true } : { colour: mood.tone('#6a9a4c').top, far: mood.tone('#7da653', 0.3).top, drawn: 'grass' as const }),
        flat: [
          patches(d, winter ? snowy(mood, 0.2).top : mood.tone('#86ad58').top, 6, 0.15, 0.3), under(winter ? snowy(mood, 0.4).low! : mood.tone('#b39c6c').top, 0.032), under(mood.tone('#8f7f58').top, 0.018), under(wet(mood, 0.56, own, 0.05), 0.008), under(wet(mood, 0.34, own), -0.008), under(wet(mood, 0.42, own), -0.17), under(wet(mood, 0.6, own), -0.32),
          ripples(d, wet(mood, 0.7, own, 0.05), 24, 0.1, -0.36, 0.08), ...(sun && sunny(mood) ? [{ colour: blend(mood.sun, wet(mood, 0.5, own), 0.3), shapes: glitter(d, sun.x, 0.1, 0.4, 12).map(({ ring }) => ({ ring: ring.map(([x, y]) => [x, y - 0.42] as const) })) }] : []),
          { colour: wet(mood, 0.95, own, 0.06), shapes: rocks.flatMap(([x, z, w]) => [lap(x, -0.125 + z * 0.03, w * 0.95, 0.012), lap(x + side * 0.02, -0.118 + z * 0.03, w * 1.45, 0.005)]) },
          { colour: mood.tone('#a7a196').top, shapes: count(14, (n) => ({ ring: circle(-0.8 + ((n * 0.618) % 1) * 1.6, 0.172 + 0.02 * Math.sin(n * 3), between(d, 0.01, 0.022), 8, 0.7) })) },
          strewn(d, winter ? snowy(mood).top : mood.bare('#f6e6b4').top, 18, 0.0075, 0, 0.24),
        ],
      },
      rows: wild.room({ back: { z: -0.4, on: (x) => 0.08 * Math.abs(x), far: 0.4 }, middle: { z: 0.05, on: () => 0.005, far: 0.08 }, front: { z: 0.32 } }),
      falls: wild.byNight(mood, 'fireflies'),
    };
  },
});

/* ---- Nothing but sky ---- */

const openSky: Place = {
  when: 'nothing but sky, clouds and birds: angels, heaven, gods, somebody who flies or falls, a dream, a soul; no balloons and no mountains (those are in "sky")',
  make: (making) => {
    const { d, mood } = making;
    const s = wild.sideOf(d);
    const day = mood.time === 'day';
    const under = day ? blend(mood.top, '#a8b4e0', 0.35) : blend(mood.low, mood.top, 0.45);
    const puff = (high: number, far: number, light = 0): Tone => { const white = blend(shift(mood.tone('#fff6e4', 0).top, light), blend(mood.low, under, 0.35), far); return { top: white, low: blend(white, under, day ? 0.72 : 0.8), high, glow: 0.12 }; };
    const row = (low: number, high: number, bumps: number, far: number, n: number, lift = 0): Card[] => [
      card(bank(d, low, high, bumps), puff(high * 1.25, far, -0.05), lift, { part: `bank${n}`, move: { how: 'drift', far: 0.022, takes: 12 + n * 3, after: n * 3 } }),
      card(bank(d, low * 0.5, high * 0.68, bumps + 2), puff(high * 0.95, far * 0.8), lift + 0.012, { part: `bank${n}`, move: { how: 'drift', far: 0.014, takes: 15 + n * 3, after: n * 2 } }),
    ];
    // Two towers of cloud with the light between them, one much larger than the other.
    const pillar = (x: number, w: number, h: number, part: string, far: number, lift: number): Card[] => ([[0, 1, 1, 6, 0.4, -0.03], [-0.07, 0.84, 0.78, 6, 0.26, 0], [0.1, 0.7, 0.55, 6, 0.13, 0], [-0.04, 0.6, 0.36, 5, 0.03, 0.02]] as const).map(([a, b, c, lobes, f, light], n) => card(tower(d, x + a * w * s, 0.08, w * b, h * c, lobes), puff(h * c * 1.25, far + f, light), lift + n * 0.01, { part, move: { how: 'drift', far: 0.008 + n * 0.005, takes: 19 + w * 9 } }));
    // Rays that fan out behind the clouds, from where the sun or the moon is.
    const sky = heaven(making, { clouds: 0 });
    const sun = sunIn(sky);
    const from: Spot = [sun?.x ?? 0, 0.8];
    const rays = count(9, (n): Ring => { const a = -2.75 + n * 0.29; const w = between(d, 0.03, 0.065); const far = 1.3; const at = (g: number): Spot => [from[0] + Math.cos(g) * far, Math.max(0.02, from[1] + Math.sin(g) * far)]; return [[from[0] + Math.cos(a) * 0.2, from[1] + Math.sin(a) * 0.2], at(a - w), at(a + w)].map(([x, y]) => [Math.max(-0.92, Math.min(0.92, x)), y] as const); });
    if (mood.weather === 'clear') sky.cards.push(card(rays.map((ring) => ({ ring })), { top: blend(mood.sun, mood.low, day ? 0.55 : 0.7), glow: day ? 0.35 : 0.22 }, 0.03, { thick: 0.0015, part: 'rays' }));
    const wisps = [[-s * 0.3, 1.09, 0.34], [s * 0.62, 1.0, 0.26], [-s * 0.72, 0.9, 0.2], [s * 0.2, 0.93, 0.18]] as const;
    sky.cards.push(...wisps.map(([x, y, w], n) => card(heap(d, x, y, w, w * 0.2, 6), puff(y + 0.1, 0.5 - n * 0.06), 0.042 + n * 0.004, { part: `wisp${n}`, move: { how: 'drift', far: 0.03, takes: 17 + n * 5, after: n * 5 } })));
    /** A bird with long wings, seen from the side as it glides. */
    const swan = (x: number, y: number, size: number, n: number, far: number): Card[] => {
      const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x - s * u * size, y + v * size] as const);
      const move: Motion = { how: 'bob', far: 0.014, takes: 3.6 + n * 0.4, after: n * 1.1 };
      const part = { part: `bird${n}`, move };
      return [
        card({ ring: at([[-0.06, 0.05], [0.1, 0.5], [0.42, 0.98], [0.5, 1.02], [0.44, 0.7], [0.36, 0.3], [0.28, 0.04]]) }, mood.tone('#aeb8c4', far), 0, part),
        card([strip(at([[-0.86, 0.17], [-0.6, 0.13], [-0.3, 0.02], [0.0, -0.02], [0.4, 0.03], [0.66, 0.08]]) as Point[], size * 0.07, size * 0.05), soft(at([[-0.38, 0.02], [-0.1, 0.1], [0.3, 0.08], [0.6, 0.12], [0.62, 0.02], [0.2, -0.12], [-0.16, -0.12]]) as Point[], 4), round(x + s * 0.88 * size, y + 0.18 * size, 0.062 * size)], mood.tone('#fbf6ec', far), 0.005, part),
        card({ ring: at([[-0.18, 0.05], [-0.16, 0.5], [0.02, 1.02], [0.12, 1.2], [0.18, 1.0], [0.24, 0.86], [0.26, 0.6], [0.3, 0.5], [0.28, 0.26], [0.32, 0.18], [0.22, 0.02]]) }, mood.tone('#eae6e0', far), 0.01, part), card({ ring: at([[-0.93, 0.2], [-1.06, 0.13], [-0.92, 0.14]]) }, mood.bare('#e09a3e', far), 0.007, { ...part, thick: 0.003 }),
      ];
    };
    const flock = [[0, 0], [0.13, 0.05], [0.27, 0.105], [0.12, -0.075], [0.25, -0.14], [0.39, 0.15]] as const;
    return {
      layers: [
        sky,
        sheet(-0.47, [...pillar(s * 0.66, 0.42, 0.62, 'west', 0.2, 0), ...row(0.15, 0.25, 8, 0.45, 0, 0.044)]),
        sheet(-0.36, [...pillar(-s * 0.68, 0.48, 0.84, 'east', 0.08, 0)]),
        sheet(-0.26, [...row(0.1, 0.17, 7, 0.22, 1), ...flock.flatMap(([a, b], n) => swan(-s * 0.14 + s * a, 0.7 + b, 0.07, n, 0.06 + n * 0.02))]),
        sheet(0.04, row(0.05, 0.11, 6, 0.08, 2)),
        sheet(0.49, [...row(0.05, 0.11, 8, 0, 3), ...both.map((k) => card(heap(d, k * 0.76, 0.035, 0.34, 0.13, 6), puff(0.2, 0, 0.02), 0.026, { part: `foot${k}`, move: { how: 'drift', far: 0.01, takes: 14 } }))]),
      ],
      ground: { colour: blend(mood.tone('#f6f4ee').top, under, 0.16), far: blend(mood.tone('#f4f6f4').top, under, 0.62), drawn: 'clouds' },
      rows: { back: { z: -0.3, on: () => 0.13, far: 0.2, tall: 0.2 }, middle: { z: -0.08, on: () => 0.05, far: 0.1, tall: 0.3 }, front: { z: 0.28, on: () => 0.02, far: 0, tall: 0.36 }, air: { z: -0.14, on: () => 0.58, far: 0.05, tall: 0.3 } },
    };
  },
};

/* ---- On a cliff ---- */

const cliffTop = wild.outside({
  when: 'on top of a cliff: short grass to the very edge, the sea far below, a path along it, gulls, sea pinks; for looking out, waiting for a ship, a fall, a farewell, Cornwall, Ireland, Normandy',
  make: (making) => {
    const { d, mood } = making;
    const s = wild.sideOf(d);
    const own = '#3f8fa8';
    const rock = pickOf(d, ['#efe3c9', '#e6d3b0', '#d9a57c']);
    const sky = heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4 });
    const sun = sunIn(sky);
    sky.cards.push(...horizon(making, 0.5, sun, 0.036, own));
    // Headlands one behind the other, white where they break off, with surf at their feet.
    const headland = (from: number, to: number, high: number, far: number, lift: number, n: number): Card[] => {
      const turf = (x: number) => { const t = (x - from) / (to - from); return high * (0.92 + 0.08 * Math.cos(t * 5.2 + n)) * (1 - 0.1 * t); };
      const foot = 0.16 - n * 0.045;
      const xs = count(31, (n) => mix(from, to, n / 30));
      const flip = (o: Outline): Outline => ({ ring: o.ring.map(([x, y]) => [s * x, y] as const) });
      const edge = xs.map((x, k) => [x, turf(x) - (k % 2 ? 0.026 : 0.018) - 0.02 * Math.abs(Math.sin(x * 23))] as Point);
      const inset = to - 0.02;
      return [
        card(flip({ ring: [[from, 0], ...xs.map((x) => [x, turf(x)] as Point), [inset, turf(to) - 0.05], [to - 0.012, turf(to) * 0.6], [to + 0.02, foot + 0.03], [to + 0.035, 0]] }), mood.tone(rock, far, { high }), lift, { part: `head${n}` }),
        card(count(7, (k) => { const x = mix(from, to - 0.03, (k + 0.6) / 7); const h = turf(x) - 0.03; return flip({ ring: [[x, h], [x + 0.016, h * 0.94], [x + 0.01, mix(foot, h, 0.5)], [x + 0.034, foot], [x - 0.012, foot], [x + 0.002, mix(foot, h, 0.45)]] }); }), mood.tone(blend(rock, '#7d6a80', 0.3), far), lift + 0.004, { part: `head${n}`, thick: 0.004 }),
        card(flip({ ring: [...xs.map((x) => [x, turf(x) + 0.002] as Point), ...edge.reverse()] }), earth(mood, '#86a75c', far, { high }), lift + 0.008, { part: `head${n}` }),
        card(count(Math.round((to - from) * 26), (k) => ({ ring: circle(s * mix(from, to + 0.05, (k + 0.5) / Math.round((to - from) * 26)), foot + 0.004 * Math.sin(k * 2), between(d, 0.014, 0.024), 12, 0.6) })), mood.bare('#fbf6ea', far * 0.7), lift + 0.012, { part: `surf${n}`, thick: 0.003, move: drift(n, 0.006, 4) }),
      ];
    };
    // Where the grass stops: an uneven edge, a little higher at the sides.
    const brink = (x: number) => 0.03 + 0.07 * Math.abs(x) ** 2.4 + 0.012 * Math.sin(x * 13 + s) + (x * s < -0.3 ? 0.09 * Math.sin(((-x * s - 0.3) / 0.63) * 1.57) : 0);
    const grassy = (off: number, blade: number): Outline => ({ ring: [[-HALF, 0], ...line(110, (t, n) => { const x = HALF * (2 * t - 1); return [x, Math.max(0.004, brink(x) + off + (n % 2 ? blade * between(d, 0.4, 1) : 0))] as Point; }), [HALF, 0]] });
    return {
      layers: [
        sky,
        upright(-0.5, [...headland(-0.93, -0.12, 0.56, 0.44, 0.0, 0), ...headland(-0.93, -0.38, 0.42, 0.32, 0.016, 1), ...swell(making, { high: 0.02, long: 0.24, foot: 0.055, far: 0.5, lift: 0.032, own, n: 1 })]),
        upright(-0.4, [...sheetsOf((() => { const p = new Pile(making, 0.28); prop(p, 'sailing boat', s * 0.24, 0.02, 0.13, { way: -s, level: 0 }); return p; })()), ...swell(making, { high: 0.03, long: 0.33, foot: 0.02, far: 0.34, lift: 0.045, own, n: 2 })].filter((c) => mood.weather !== 'storm' || c.part !== 'sailing boat')),
        // The next bay cuts into our own cliff.
        upright(-0.33, headland(-0.93, -0.5, 0.34, 0.2, 0, 2).filter((c) => !c.part?.startsWith('surf'))),
        // The brink itself.
        upright(-0.23, [
          card(grassy(0.02, 0.018), earth(mood, '#6f9150', 0.2, { high: 0.2 }), 0), card(grassy(0, 0.014), earth(mood, '#86a75c', 0.15, { high: 0.2 }), 0.008),
          ...stones(making, [[-s * 0.34, 0.1, 0.05], [s * 0.36, 0.08, 0.07], [s * 0.47, 0.12, 0.1]], rock, 0.14, 0.014),
          card([-0.36, -0.29, -0.2, 0.1, 0.16, 0.27, 0.32].map((x) => tuft(d, x, brink(x) - 0.012, 0.05, 6)).flat(), earth(mood, '#a3b566', 0.14, { high: 0.2 }), 0.022, { move: sway(0, 1, 0.01), thick: 0.004 }),
        ]),
        // A thorn that the wind has bent, and a post of the path.
        upright(-0.02, [
          card([strip([[-s * 0.86, 0.05], [-s * 0.84, 0.2], [-s * 0.77, 0.32], [-s * 0.66, 0.4]], 0.05, 0.016), strip([[-s * 0.825, 0.24], [-s * 0.79, 0.38], [-s * 0.7, 0.47]], 0.026, 0.01), strip([[-s * 0.75, 0.33], [-s * 0.62, 0.35]], 0.02, 0.008)], mood.tone('#5f4a40', 0.08), 0, { part: 'thorn' }),
          ...(inSnow(mood) ? [card([crown(d, -s * 0.66, 0.44, 0.17, 0.05, 9)], mood.tone('#eef2f6', 0.04), 0.01, { part: 'thorn' })] : [card([crown(d, -s * 0.68, 0.43, 0.19, 0.075, 11), crown(d, -s * 0.57, 0.37, 0.12, 0.045, 8)], mood.tone('#53744a', 0.08, { high: 0.5 }), 0.008, { part: 'thorn', move: sway(-s * 0.8, 1, 0.012, 0.2) }), card([crown(d, -s * 0.71, 0.455, 0.13, 0.045, 9), crown(d, -s * 0.58, 0.385, 0.08, 0.025, 7)], mood.tone('#7d9a56', 0.06, { high: 0.5 }), 0.016, { part: 'thorn', move: sway(-s * 0.8, 2, 0.014, 0.2) })]),
          card(both.map((k) => ({ ring: [[k * HALF, 0], ...line(26, (t, n) => [k * (HALF - t * 0.42), 0.09 * (1 - t ** 1.6) + (n % 2 ? 0.014 : 0)] as Point), [k * 0.5, 0]] })), earth(mood, '#7a9c54', 0.08, { high: 0.12 }), 0.022),
          ...bloom(making, [[-s * 0.6, 0.02], [-s * 0.67, 0.03], [s * 0.62, 0.02], [s * 0.7, 0.04], [s * 0.78, 0.05]], [0.04, 0.07], 0.017, 'daisy', '#e08aa4', '#6f9150', 0.06, 0.03, '#f3c6d2'),
        ]),
        sheet(0.49, [
          ...corner(making, '#6f9150', { high: 0.08, clear: 0.44, lift: 0, tufts: 5 }), ...stones(making, [[s * 0.8, 0.2, 0.1], [s * 0.65, 0.11, 0.055], [-s * 0.88, 0.13, 0.07]], rock, 0, 0.026),
          ...bloom(making, [[-s * 0.55, 0.01], [-s * 0.61, 0.02], [-s * 0.67, 0.02], [-s * 0.73, 0.03], [-s * 0.8, 0.03], [s * 0.56, 0.01], [s * 0.9, 0.05], [s * 0.71, 0.05]], [0.05, 0.1], 0.021, 'daisy', '#dd7f9c', '#5f8a45', 0, 0.044, '#f6cbd6'),
        ]),
      ].map((l, n) => (n === 0 ? { ...l, cards: [...l.cards, ...wild.gulls(d, mood, s, '#fbf7ee', 4)] } : l)),
      ground: {
        colour: mood.tone('#86a75c').top, far: mood.tone('#93b166', 0.2).top, drawn: 'grass',
        flat: [patches(d, mood.tone('#9ab568').top, 9, 0.16), patches(d, mood.tone('#74964e').top, 6, 0.1), { colour: mood.tone('#d9c79a', 0.05).top, shapes: [{ ring: [...line(30, (t) => [-s * (1 - 2 * t) + 0, 0.02 + 0.1 * Math.sin(t * 3.6 + 0.4) + 0.12 * t] as Point), ...line(30, (t) => [s * (1 - 2 * t), 0.105 + 0.1 * Math.sin((1 - t) * 3.6 + 0.4) + 0.12 * (1 - t) + 0.012 * Math.sin(t * 21)] as Point)] }] }, strewn(d, mood.bare('#e3a0b4').top, 26, 0.008), strewn(d, mood.bare('#fbf3e2').top, 16, 0.0075), strewn(d, mood.bare(rock).top, 9, 0.014)],
      },
      rows: wild.room({ back: { z: -0.36, on: () => 0.03, far: 0.32 }, middle: { z: -0.06, on: () => 0.002, far: 0.08 }, air: { z: -0.3, on: () => 0.82 } }),
    };
  },
});


/* ---- A plain of salt ---- */

const dryPlain = wild.outside({
  when: 'an empty plain under a huge sky: white salt or dried mud full of cracks, nothing on it but a dead branch and mountains far off; loneliness, thirst, a dead world, a nightmare, the American desert, the end of the world; without dunes or camels',
  make: (making) => {
    const { d, mood } = making;
    const s = wild.sideOf(d);
    const salt = pickOf(d, ['#efe6d6', '#ece0c8', '#f0e4d8']);
    const crack = blend(salt, '#7d6454', 0.68);
    // Slabs of six sides or so, each with its own gap round it; far off they get flat and small by themselves.
    const [nx, nz] = [13, 11];
    const node = count((nx + 1) * (nz + 1), (n) => { const [i, k] = [n % (nx + 1), Math.floor(n / (nx + 1))]; return [mix(-1.02, 1.02, (i + (k % 2) * 0.5 - 0.25) / nx) + between(d, -0.058, 0.058), mix(-0.62, 0.66, k / nz) + between(d, -0.043, 0.043)] as const; });
    const at = (i: number, k: number) => node[k * (nx + 1) + i];
    const mid = (...ps: (readonly [number, number])[]) => [ps.reduce((a, [x]) => a + x, 0) / ps.length, ps.reduce((a, [, z]) => a + z, 0) / ps.length] as const;
    const slabs = count(nx * nz, (n) => [n % nx, Math.floor(n / nx)] as const).flatMap(([i, k]) => {
      if (i < 1 || k < 1) return [];
      const o = k % 2;
      const c = at(i, k);
      // Corners lie between this one and each two of its neighbours.
      const near = [at(i + 1, k), at(i + o, k + 1), at(i - 1 + o, k + 1), at(i - 1, k), at(i - 1 + o, k - 1), at(i + o, k - 1)];
      if (near.some((p) => !p)) return [];
      const ring = near.map((p, q) => mid(c, p, near[(q + 1) % 6]));
      const small = (g: number): Ring => ring.flatMap(([x, z], q) => { const [u, v] = ring[(q + 1) % 6]; return ([[x * 0.95 + u * 0.05, z * 0.95 + v * 0.05], [x * 0.66 + u * 0.34 + between(d, -0.008, 0.008), z * 0.66 + v * 0.34 + between(d, -0.007, 0.007)], [x * 0.33 + u * 0.67 + between(d, -0.008, 0.008), z * 0.33 + v * 0.67 + between(d, -0.007, 0.007)]] as Spot[]).map(([a, b]) => [Math.max(-1, Math.min(1, c[0] + (a - c[0]) * g)), Math.min(0.72, c[1] + (b - c[1]) * g)] as const); });
      return [{ low: small(0.945), high: small(0.84), n: (i * 7 + k * 3) % 5 }];
    });
    const tone = (c: string, far = 0) => mood.tone(c, far).top;
    const sky = heaven(making, { clouds: mood.weather === 'clear' ? 0 : 3, more: [card(hills(d, HALF * 0.98, 0.2, 0.33, 2.2), mood.tone('#9a95ae', 0.84, { high: 0.35 }), 0.036), card(hills(d, HALF * 0.98, 0.13, 0.24, 2.8), mood.tone('#a5939c', 0.72, { high: 0.3 }), 0.043), card(land((x) => 0.135 + 0.004 * Math.sin(x * 9), HALF * 0.98), mood.tone(salt, 0.62, { high: 0.16 }), 0.05)] });
    // Long thin clouds, very high.
    if (mood.weather === 'clear') sky.cards.push(...([[-s * 0.36, 1.06, 0.4], [s * 0.44, 0.52, 0.5], [-s * 0.6, 0.44, 0.34]] as const).map(([x, y, w], n) => card(heap(d, x, y, w, w * 0.07, 9), mood.tone('#fff6e8', 0.35, { high: 1.2 }), 0.03 + n * 0.004, { part: `thin${n}`, thick: 0.003, move: { how: 'drift', far: 0.02, takes: 24 + n * 6, after: n * 6 } })));
    const curl = (x: number, wide: number, high: number, way: number): Outline => ({ ring: [[x - wide / 2, 0], ...line(9, (t) => [x + (t - 0.5) * wide, high * (0.42 + 0.58 * (way > 0 ? t : 1 - t) ** 2) + 0.004 * Math.sin(t * 21)] as Point), [x + wide / 2, 0]] });
    const bone = '#c9bba6';
    // It leans away over the edge of the page; what broke off lies at its foot, lower than anybody's knees.
    const branch = (x: number, y: number, k: number, w: number): Outline[] => { const at = (all: readonly Spot[]): Point[] => all.map(([a, b]) => [x - s * a * k, y + b * k]); return [
      strip(at([[0, 0], [-0.008, 0.1], [0.022, 0.21], [0.012, 0.31], [0.05, 0.43]]), w, w * 0.3), strip(at([[0.02, 0.19], [-0.035, 0.27], [-0.03, 0.34], [-0.052, 0.4]]), w * 0.5, w * 0.18), strip(at([[0.018, 0.23], [0.075, 0.29], [0.085, 0.36]]), w * 0.42, w * 0.16), strip(at([[-0.005, 0.12], [0.05, 0.16], [0.09, 0.225]]), w * 0.42, w * 0.15), strip(at([[-0.032, 0.32], [-0.012, 0.38]]), w * 0.2, w * 0.1),
      strip(at([[-0.05, 0.012], [-0.15, 0.03], [-0.25, 0.022], [-0.37, 0.034]]), w * 0.62, w * 0.24), strip(at([[-0.17, 0.028], [-0.215, 0.07], [-0.26, 0.082]]), w * 0.32, w * 0.12), strip(at([[-0.26, 0.026], [-0.3, 0.058]]), w * 0.24, w * 0.1), strip(at([[-0.1, 0.022], [-0.085, 0.06]]), w * 0.24, w * 0.1),
    ]; };
    // At the very edge and leaning away, or it grows out of the head of whoever stands there like antlers.
    const tree0 = -s * 0.86;
    return {
      layers: [
        sky,
        // A shimmer above the ground, as if there were water.
        upright(-0.5, [card(land((x) => 0.105 + 0.004 * Math.sin(x * 14 + s)), mood.tone(salt, 0.46, { high: 0.12 }), 0), card(count(7, (n) => { const x = -0.7 + n * 0.23; return { ring: circle(x + between(d, -0.05, 0.05), 0.11, between(d, 0.06, 0.13), 20, 0.045) }; }), { top: blend(mood.low, '#cfe6ee', 0.4), glow: 0.2 }, 0.004, { thick: 0.0015, part: 'shimmer', move: { how: 'drift', far: 0.012, takes: 5 } })]),
        upright(-0.42, [card(land((x) => 0.055 + 0.012 * Math.abs(Math.sin(x * 17)) + 0.006 * Math.sin(x * 41)), mood.tone(blend(salt, '#fffdf6', 0.4), 0.3, { high: 0.08 }), 0)]),
        // One dead tree, bleached like bone.
        upright(-0.05, [
          card([...branch(tree0, 0, 1.15, 0.05), { ring: [[tree0 - 0.08, 0], [tree0 - 0.026, 0.035], [tree0 + 0.026, 0.035], [tree0 + 0.075, 0]] }], mood.bare(bone, 0.06), 0.004, { part: 'tree' }), card([0, 1, 5].map((n) => branch(tree0 - 0.004, 0.012, 1.12, 0.014)[n]), mood.bare(blend(bone, '#fffaf0', 0.5), 0.06), 0.008, { part: 'tree', thick: 0.003 }),
          card([curl(tree0 - 0.13, 0.11, 0.028, -1), curl(tree0 + 0.12, 0.12, 0.032, 1), curl(s * 0.82, 0.16, 0.04, 1), curl(s * 0.68, 0.11, 0.028, -1)], mood.bare(blend(salt, '#b59c80', 0.24), 0.06), 0.014),
        ]),
        sheet(0.5, [
          card([curl(-s * 0.84, 0.17, 0.055, -1), curl(-s * 0.67, 0.13, 0.04, 1), curl(s * 0.6, 0.14, 0.036, -1), curl(s * 0.77, 0.18, 0.062, 1)], mood.bare(blend(salt, '#a98d70', 0.36)), 0), card([curl(-s * 0.76, 0.15, 0.036, 1), curl(-s * 0.57, 0.1, 0.024, -1), curl(s * 0.69, 0.13, 0.034, 1), curl(s * 0.88, 0.1, 0.03, -1)], mood.bare(salt), 0.01),
          // The skull of an ox, half in the salt.
          ...((): Card[] => { const [x, y, k] = [s * 0.74, 0.012, 0.155]; const p = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + u * k, y + v * k] as const); return [
            card([strip(p([[-0.24, 0.72], [-0.5, 0.76], [-0.72, 0.92], [-0.76, 1.12]]) as Point[], k * 0.14, k * 0.03), strip(p([[0.24, 0.72], [0.5, 0.76], [0.72, 0.92], [0.76, 1.12]]) as Point[], k * 0.14, k * 0.03)], mood.bare('#a8937a'), 0.018, { part: 'skull' }),
            card({ ring: p([[-0.14, 0], [0.14, 0], [0.18, 0.14], [0.17, 0.32], [0.27, 0.5], [0.34, 0.6], [0.28, 0.76], [0.1, 0.84], [-0.1, 0.84], [-0.28, 0.76], [-0.34, 0.6], [-0.27, 0.5], [-0.17, 0.32], [-0.18, 0.14]]), holes: [] }, mood.bare('#f7efe0'), 0.023, { part: 'skull' }),
            card([...both.map((q) => ({ ring: circle(x + q * 0.19 * k, y + 0.56 * k, 0.075 * k, 12, 1.1) })), ...both.map((q) => ({ ring: p([[q * 0.03, 0.1], [q * 0.1, 0.12], [q * 0.09, 0.22], [q * 0.04, 0.24]]) }))], mood.bare('#5a463e'), 0.027, { part: 'skull', thick: 0.002 }),
          ]; })(),
        ]),
      ],
      ground: { colour: tone(crack), far: tone(crack, 0.5), drawn: undefined, flat: [{ colour: tone(blend(salt, crack, 0.22)), shapes: slabs.map(({ low }) => ({ ring: low })) }, { colour: tone(salt), shapes: slabs.filter(({ n }) => n % 2 === 0).map(({ high }) => ({ ring: high })) }, { colour: tone(blend(salt, '#fffdf6', 0.45)), shapes: slabs.filter(({ n }) => n % 2 === 1).map(({ high }) => ({ ring: high })) }] },
      rows: wild.room({ back: { z: -0.34, on: () => 0.004, far: 0.26 }, middle: { z: -0.08 }, air: { on: () => 0.82 } }),
    };
  },
});

/* ---- A ranch ---- */

const ranch = wild.outside({
  when: 'a ranch or a farm in dry country: hills of yellow grass, a farmhouse with a veranda and a roof of iron, a wind pump, a fence with a gate, cattle; California, Texas, Of Mice and Men, or a farm in the Karoo',
  make: (making) => {
    const { d, mood } = making;
    const s = wild.sideOf(d);
    const gold = pickOf(d, ['#d9b56a', '#d3a95c', '#dcbf7c']);
    const wind = mood.weather === 'storm' || mood.weather === 'wind';
    // The wind pump, as high as anything here: a tower of iron, a wheel of blades, a tail with a stripe.
    const p = new Pile(making, 0.16);
    const [px, top, foot] = [-s * 0.27, 0.86, 0.0];
    const w = (h: number) => 0.088 * (1 - h / top) + 0.008;
    p.put(1, '#6f6a6a', [...both.map((k) => rope([[px + k * w(0), foot], [px + k * w(top), top]], 0.012, 0.008)), ...count(5, (n) => { const [a, b] = [n * 0.155, (n + 1) * 0.155]; return [beam([px - w(a), a], [px + w(b), b], 0.0055), beam([px + w(a), a], [px - w(b), b], 0.0055), box(px, b, w(b) * 2, 0.006)]; }).flat(), box(px, top - 0.06, 0.07, 0.009)], { part: 'pump' });
    p.put(2, '#a8412f', [[[px, top - 0.006], [px + s * 0.13, top - 0.008], [px + s * 0.15, top - 0.05], [px + s * 0.25, top - 0.058], [px + s * 0.235, top], [px + s * 0.25, top + 0.058], [px + s * 0.15, top + 0.05], [px + s * 0.13, top + 0.008], [px, top + 0.006]]], { part: 'pump', move: { how: 'rock', far: 0.05, takes: 7, about: [px, top] } }).put(2.3, '#f0e2c4', [[[px + s * 0.176, top - 0.05], [px + s * 0.2, top - 0.053], [px + s * 0.2, top + 0.053], [px + s * 0.176, top + 0.05]]], { part: 'pump', thick: 0.003, move: { how: 'rock', far: 0.05, takes: 7, about: [px, top] } });
    const blades0 = count(18, (n): Ring => { const g = (n / 18) * Math.PI * 2; const at = (r: number, a: number): Spot => [px + r * Math.cos(g + a), top + r * Math.sin(g + a)]; return [at(0.034, -0.05), at(0.128, -0.1), at(0.132, 0.1), at(0.034, 0.18)]; });
    p.put(3, '#dcdad0', [...blades0, circle(px, top, 0.016, 12)], { part: 'pump', thick: 0.004, move: { how: 'turn', far: 1, takes: wind ? 3 : 9, about: [px, top] } }).put(3.3, '#8f8f8c', [{ ring: circle(px, top, 0.098, 32), holes: [circle(px, top, 0.092, 32)] }, { ring: circle(px, top, 0.052, 24), holes: [circle(px, top, 0.046, 24)] }], { part: 'pump', thick: 0.002, move: { how: 'turn', far: 1, takes: wind ? 3 : 9, about: [px, top] } });
    // Its tank, with water running in.
    p.put(4, '#a9a59a', [box(px - s * 0.17, 0, 0.17, 0.095)]).put(5, '#8f8b80', count(8, (n) => box(px - s * 0.17 + (n - 3.5) * 0.021, 0.006, 0.0045, 0.08)), { thick: 0.0015 }).put(5, '#c4c0b4', [box(px - s * 0.17, 0.088, 0.18, 0.011)]).put(4.5, '#6f6a6a', [rope([[px, 0.12], [px - s * 0.12, 0.12], [px - s * 0.12, 0.1]], 0.009)]);
    // The house: low and broad, with a veranda all along.
    const h = new Pile(making, 0.24);
    const [hx, hw] = [s * 0.3, 0.44];
    const wall = pickOf(d, ['#efe2c6', '#e6cfa4', '#dfe0cc']);
    const trim = '#fbf4e4';
    const st: Style = { walls: [wall], roofs: ['#a8503c'], trim, doors: ['#3f6a5c'], tops: ['hip'], pane: 'sash' };
    const holes = [-0.32, -0.13, 0.13, 0.32].flatMap((u) => glass(h, st, hx + u * hw, 0.075, 0.042, 0.075, true, '#3f6a5c', 0.7));
    h.put(0, GLASS, [box(hx, 0.03, hw * 0.88, 0.16)]).put(2, wall, [{ ring: box(hx, 0.02, hw * 0.92, 0.19), holes }]).put(3, '#3f6a5c', [box(hx, 0.035, 0.05, 0.12)]).put(3.5, trim, [{ ring: box(hx, 0.035, 0.064, 0.13), holes: [box(hx, 0.035, 0.05, 0.121)] }]);
    const iron = h.open('#a8503c');
    h.put(4, iron, [[[hx - hw * 0.5, 0.2], [hx + hw * 0.5, 0.2], [hx + hw * 0.33, 0.315], [hx - hw * 0.33, 0.315]]]).put(4.4, shift(iron, -0.07), count(18, (n) => { const u = (n + 0.5) / 9 - 1; return beam([hx + u * hw * 0.5, 0.2], [hx + u * hw * 0.33, 0.314], 0.003); }), { thick: 0.0015 });
    h.put(7, iron, [[[hx - hw * 0.58, 0.15], [hx + hw * 0.58, 0.15], [hx + hw * 0.5, 0.208], [hx - hw * 0.5, 0.208]]]).put(7.4, shift(iron, -0.07), count(20, (n) => { const u = (n + 0.5) / 10 - 1; return beam([hx + u * hw * 0.58, 0.152], [hx + u * hw * 0.5, 0.206], 0.003); }), { thick: 0.0015 });
    h.put(6, trim, [...count(6, (n) => box(hx + (n / 2.5 - 1) * hw * 0.55, 0.0, 0.01, 0.152)), box(hx, 0.143, hw * 1.12, 0.01), ...count(5, (n) => box(hx + ((n + 0.5) / 2.5 - 1) * hw * 0.55, 0.064, n === 2 ? 0 : hw * 0.2, 0.006)).filter((_, n) => n !== 2), ...count(6, (n) => both.map((k) => [[hx + (n / 2.5 - 1) * hw * 0.55, 0.12], [hx + (n / 2.5 - 1) * hw * 0.55 + k * 0.024, 0.146], [hx + (n / 2.5 - 1) * hw * 0.55, 0.146]] as Ring)).flat()]).put(5, '#a98b62', [box(hx, 0, hw * 1.14, 0.03)]).put(5.4, '#c4a478', [box(hx, 0, 0.09, 0.016), box(hx, 0.026, hw * 1.15, 0.006)]);
    h.put(1, '#b9684a', [box(hx + hw * 0.2, 0.28, 0.034, 0.09)]).put(1.4, '#d0886a', [box(hx + hw * 0.2, 0.364, 0.044, 0.01)]);
    h.chimneys.push([hx + hw * 0.2, 0.376]);
    h.smoke(1, 0.7);
    // Fence of the yard, close by: rails between posts, and the gate stands open.
    const f = new Pile(making, 0.08);
    const wood = '#8a6848';
    for (const k of both) {
      const [a, b] = k > 0 ? [0.36, 0.93] : [-0.93, -0.36];
      f.put(3, shift(wood, 0.05), [0.055, 0.115, 0.172].map((y, n) => [[a, y + 0.004 * n], [b, y + 0.006 * k * (n - 1)], [b, y + 0.02 + 0.006 * k * (n - 1)], [a, y + 0.02 + 0.004 * n]] as Ring)).put(4, wood, count(4, (n) => { const x = mix(a + 0.012, b - 0.012, n / 3); return [[x - 0.014, 0], [x + 0.014, 0], [x + 0.012, 0.215], [x, 0.225], [x - 0.012, 0.212]] as Ring; }));
    }
    f.put(4.6, '#d9c39a', [circle(s * 0.374, 0.168, 0.022, 14), circle(s * 0.374, 0.145, 0.016, 12)].map((r) => ({ ring: r, holes: [r.map(([x, y]) => [s * 0.374 + (x - s * 0.374) * 0.7, y] as const).map(([x, y], n) => [x, (y + r[(n + r.length / 2) % r.length | 0][1]) / 2 + (y - r[(n + r.length / 2) % r.length | 0][1]) * 0.35] as const)] })), { thick: 0.004 });
    const edge = new Pile(making, 0);
    prop(edge, 'horse', s * 0.77, 0, 0.32, { way: -s, level: 2 });
    prop(edge, 'barrel', -s * 0.86, 0.01, 0.12, { level: 4 });
    const oaks = inSnow(mood) ? [] : [0.62, 0.8].flatMap((x, n) => oak(making, { x: s * x, high: 0.36 - n * 0.06, colour: '#6f8450', far: 0.36, n: n + 30, y: 0.03, lift: 0.02 + n * 0.02, wide: 0.3 }));
    const herd = new Pile(making, 0.44);
    for (const [x, k, q] of [[-0.62, 1, 0.075], [-0.5, -1, 0.07], [-0.76, 1, 0.066], [0.02, -1, 0.06]] as const) prop(herd, 'cow', s * x, 0.125 - 0.05 * Math.abs(x), q, { way: k, level: 2, without: [9, 10, 11, 12] });
    return {
      layers: [
        heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4, more: [card(hills(d, HALF * 0.98, 0.34, 0.54, 1.5), mood.tone('#9b93a8', 0.84, { high: 0.55 }), 0.036), card(hills(d, HALF * 0.98, 0.26, 0.42, 1.9), mood.tone('#b89a7c', 0.7, { high: 0.45 }), 0.043)] }),
        // Folds of yellow hills, with dark oaks in the creases.
        upright(-0.52, [card(hills(d, HALF, 0.22, 0.36, 1.7), earth(mood, blend(gold, '#b98a58', 0.4), 0.54, { high: 0.36 }), 0), card(count(15, (n) => crown(d, -0.86 + n * 0.123 + between(d, -0.03, 0.03), 0.17 + 0.09 * Math.sin(n * 2.4) ** 2, between(d, 0.018, 0.036), 0.018, 7)), mood.tone('#77854f', 0.48), 0.006, { thick: 0.004 }), card(land((x) => 0.12 + 0.05 * Math.cos(x * 3.4 + s) + 0.01 * Math.sin(x * 11)), earth(mood, gold, 0.44, { high: 0.2 }), 0.012), ...sheetsOf(herd, 0.018)]),
        upright(-0.38, [...sheetsOf(h), ...oaks]),
        upright(-0.3, [...sheetsOf(p), card(land((x) => 0.02 + 0.02 * x * x + 0.004 * Math.sin(x * 21)), earth(mood, blend(gold, '#f0dba0', 0.3), 0.2, { high: 0.05 }), 0.07), card([-0.8, -0.62, -0.05, 0.05, 0.62, 0.84].map((x) => tuft(d, x, 0.02, 0.06, 6)).flat(), earth(mood, '#c9a052', 0.16), 0.076, { move: sway(0, 1, 0.01), thick: 0.004 })]),
        upright(-0.02, [...sheetsOf(f), card([-0.86, -0.7, -0.52, -0.4, 0.41, 0.58, 0.76, 0.88].map((x) => tuft(d, x, 0, 0.09, 7)).flat(), earth(mood, '#d9b866', 0.08), 0.06, { move: sway(0, 2, 0.01), thick: 0.004 })]),
        sheet(0.5, [...sheetsOf(edge), ...corner(making, '#c9a558', { high: 0.05, clear: 0.5, blade: 0.03, grass: 0.13, tufts: 5, lift: 0.045 }), ...stones(making, [[-s * 0.7, 0.13, 0.06]], '#b59a80', 0, 0.06)]),
      ],
      ground: { colour: mood.tone(blend(gold, '#e6cfa0', 0.4)).top, far: mood.tone(gold, 0.35).top, drawn: 'sand', flat: [patches(d, mood.tone('#ead6a4').top, 8, 0.18), patches(d, mood.tone(blend(gold, '#a8763f', 0.35)).top, 6, 0.1), trail(d, s, mood.tone('#eedcb2', 0.03).top, 0.3, hx * 0.6), strewn(d, mood.bare('#a8855c').top, 26, 0.01), strewn(d, mood.tone('#a89a50').top, 18, 0.015)] },
      rows: wild.room({ back: { z: -0.24, on: () => 0.006, far: 0.2, taken: [wild.beside(-s, 0.12, 0.5)] }, middle: { z: -0.08 }, air: { on: () => 0.84 } }),
    };
  },
});

/* ---- An allotment ---- */

const allotment: Place = {
  when: 'a kitchen garden or an allotment: rows of cabbages, beans on poles, a shed, a scarecrow, a watering can; gardening, self-sufficiency, a grandfather and his vegetables, Peter Rabbit',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const snow = mood.weather === 'snow';
    const soil = '#8a5f42';
    const far = new Pile(making, 0.6);
    street(far, { walls: ['#b07a5c', '#c4906c'], roofs: ['#6a6470'], trim: '#ead9b8', doors: ['#4f6a66'], tops: ['gable', 'eaves'], pane: 'cross', bricks: 0 }, -0.9, 0.9, { floors: [1, 2], floor: 0.13, wide: [0.13, 0.17], gap: 0.03, fine: false, y: () => 0.13 });
    far.put(8, '#6f9064', count(17, (n) => bush(d, -0.9 + n * 0.1125, 0.16, between(d, 0.06, 0.1), 8)).map((r) => r.map(([x, y]) => [Math.max(-0.95, Math.min(0.95, x)), y] as const)));
    // Hedge, bean poles with red flowers, and the shed.
    const back = new Pile(making, 0.3);
    back.put(1, '#55784c', [[[-0.93, 0], ...line(60, (t) => [mix(-0.93, 0.93, t), 0.17 + 0.012 * Math.abs(Math.sin(t * 44)) + 0.008 * Math.sin(t * 9)] as [number, number]), [0.93, 0]]]).put(1.6, '#6c9058', count(24, (n) => bush(d, -0.9 + n * 0.078, between(d, 0.07, 0.13), 0.028, 6, 0.7)), { thick: 0.004 });
    for (const x of [-s * 0.26, -s * 0.05]) tree(back, x, 0.05, 0.46, '#7f9f56', 0);
    if (!snow) back.put(5, '#c8412f', count(20, () => { const u = side(d); const x = (u > 0 ? -s * 0.26 : -s * 0.05) + between(d, -0.1, 0.1); return circle(x, between(d, 0.32, 0.46), 0.0105, 8); }), { thick: 0.004 });
    const shed = new Pile(making, 0.16);
    const [x0, w, h] = [s * 0.66, 0.2, 0.34];
    const plank = pickOf(d, ['#6f9a94', '#8fa07a', '#a8764a']);
    const pane = box(x0 + s * 0.095, 0.16, 0.115, 0.1);
    shed.put(0, GLASS, [pane]).put(1.7, '#f0e2c4', [box(x0 + s * 0.095, 0.16, 0.006, 0.1), box(x0 + s * 0.095, 0.207, 0.115, 0.006)], { thick: 0.003 });
    if (mood.dark > 0.3) shed.lit([pane], 1);
    shed.put(2, plank, [{ ring: [[x0 - w, 0], [x0 + w, 0], [x0 + w, h], [x0, h + 0.13], [x0 - w, h]], holes: [pane] }]).put(2.4, shift(plank, -0.08), count(13, (n) => { const x = x0 - w + ((n + 0.7) * w * 2) / 13.4; const top = h + 0.13 * (1 - Math.abs(x - x0) / w); const cut = Math.abs(x - pane[0][0] - 0.0575) < 0.06; return cut ? [box(x, 0, 0.0035, 0.155), box(x, 0.265, 0.0035, top - 0.265)] : [box(x, 0, 0.0035, top)]; }).flat(), { thick: 0.0015 });
    shed.put(3, '#f0e2c4', [{ ring: box(x0 + s * 0.095, 0.152, 0.135, 0.118), holes: [pane] }, box(x0 + s * 0.095, 0.144, 0.15, 0.011)]).put(3, shift(plank, -0.05), [box(x0 - s * 0.085, 0, 0.13, 0.265)]).put(3.4, shift(plank, 0.06), count(4, (n) => box(x0 - s * 0.085 + (n - 1.5) * 0.031, 0.004, 0.028, 0.257)), { thick: 0.003 }).put(4, '#4a4246', [box(x0 - s * 0.085, 0.05, 0.12, 0.01), box(x0 - s * 0.085, 0.2, 0.12, 0.01), circle(x0 - s * 0.036, 0.13, 0.008, 10)]);
    const felt = shed.open('#5f5a62');
    shed.put(5, felt, both.map((k) => [[x0 + k * (w + 0.035), h - 0.028], [x0 + k * (w + 0.035), h + 0.006], [x0, h + 0.166], [x0, h + 0.128]] as Ring)).put(5.4, shift(felt, 0.08), both.map((k) => [[x0 + k * (w + 0.035), h - 0.028], [x0 + k * (w + 0.035), h - 0.016], [x0, h + 0.142], [x0, h + 0.128]] as Ring), { thick: 0.003 });
    // A butt for the rain, a fork and a spade against the wall, a row of pots.
    prop(shed, 'barrel', x0 + s * 0.245, 0, 0.16, { level: 6 });
    prop(shed, 'spade', x0 - s * 0.225, 0, 0.21, { level: 6, lean: s * 0.12, without: [0, 1] });
    for (const k of [0, 1, 2]) shed.put(6, '#c0673f', [lathe(x0 + s * (0.03 + k * 0.058), 0, [[0.014, 0], [0.02, 0.036]])]).put(6.4, '#d07f55', [box(x0 + s * (0.03 + k * 0.058), 0.032, 0.046, 0.009)]);
    const poles = new Pile(making, 0.2);
    // Wigwams of poles, green to the top.
    for (const [k, x] of [-s * 0.72, -s * 0.5, -s * 0.28].entries()) {
      const top = 0.47;
      poles.put(3, '#b08a5a', [-0.085, -0.03, 0.03, 0.085].map((u) => beam([x + u, 0], [x - u * 0.16, top + 0.02], 0.0085))).put(4, '#8a5a3c', [box(x, top - 0.035, 0.034, 0.011)]);
      const vines = count(34, (n) => { const t = 0.05 + (n / 34) * 0.86; const r = mix(0.09, 0.012, t); return [x + r * Math.sin(n * 2.4), t * top] as const; });
      if (!snow) {
        poles.put(4.4, '#5a8a48', vines.flatMap(([a, b], n) => [leafed(a, b, between(d, 0.03, 0.042), n * 1.9, 0.8), leafed(a, b, 0.034, n * 1.9 + 2.1, 0.8)])).put(5, '#7aa857', vines.filter((_, n) => n % 2).map(([a, b], n) => leafed(a, b + 0.008, 0.03, n * 2.3 + 0.7, 0.8)), { thick: 0.003 });
        poles.put(5.6, k === 1 ? '#f3ead8' : '#d5523a', vines.filter((_, n) => n % 4 === 1).map(([a, b]) => circle(a + 0.01, b + 0.012, 0.0085, 7)), { thick: 0.003 }).put(5.4, '#8fb562', vines.filter((_, n) => n % 5 === 2).map(([a, b]) => rope([[a, b], [a + 0.005, b - 0.028], [a + 0.002, b - 0.052]], 0.0075, 0.004)), { thick: 0.003 });
      }
    }
    // Rows of cabbages, larger the nearer they are, and leeks and carrots between.
    const cabbage = (p: Pile, x: number, r: number, red: boolean, level: number) => {
      const c = snow ? (red ? '#8a7596' : '#9db8a8') : red ? '#7d5a86' : '#7fa56c';
      p.put(level, shift(c, -0.05), [-1.35, -0.8, 0.8, 1.35].map((a) => { const g = Math.PI / 2 + a; return circle(x + Math.cos(g) * r * 0.62, r * 0.5 + Math.sin(g) * r * 0.36, r * 0.58, 12, 0.84); }).map((q) => q.map(([a, b]) => [a, Math.max(0, b)] as const))).put(level + 0.4, shift(c, 0.05), [bush(d, x - r * 0.3, r * 0.52, r * 0.5, 6), bush(d, x + r * 0.32, r * 0.5, r * 0.48, 6)].map((q) => q.map(([a, b]) => [a, Math.max(0, b)] as const))).put(level + 0.8, shift(c, 0.12), [circle(x, r * 0.62, r * 0.44, 14)]).put(level + 1, shift(c, 0.19), [rope([[x, r * 0.22], [x + r * 0.03, r * 0.98]], r * 0.05, r * 0.025), rope([[x, r * 0.5], [x + r * 0.25, r * 0.78]], r * 0.034, r * 0.016), rope([[x, r * 0.42], [x - r * 0.26, r * 0.72]], r * 0.034, r * 0.016)], { thick: 0.0015 });
    };
    const leaves = (p: Pile, x: number, high: number, colour: string, level: number) => p.put(level, colour, [-0.55, -0.22, 0.12, 0.46].map((a) => rope([[x, 0], [x + Math.sin(a) * high * 0.5, high * 0.6], [x + Math.sin(a) * high * 1.05, high * (0.98 - Math.abs(a) * 0.3)]], high * 0.13, high * 0.03)));
    const row1 = new Pile(making, 0.13);
    count(9, (n) => { const x = -0.44 + n * 0.11; if (Math.abs(x - s * 0.02) > 0.05) leaves(row1, x, between(d, 0.1, 0.125), snow ? '#8aa694' : '#6f9f74', 3); });
    row1.put(4, shift(soil, 0.03), [[[-0.52, 0], ...line(40, (t) => [mix(-0.5, 0.5, t), 0.014 + 0.007 * Math.abs(Math.sin(t * 29))] as [number, number]), [0.52, 0]]]);
    const row2 = new Pile(making, 0.09);
    count(8, (n) => cabbage(row2, -0.385 + n * 0.11, 0.05, n % 4 === 1, 3));
    prop(row2, 'scarecrow', s * 0.12, 0, 0.5, { way: s, level: 1 });
    const row3 = new Pile(making, 0.05);
    for (const k of both) count(3, (n) => cabbage(row3, k * (0.66 + n * 0.115), 0.056, n === 1, 3));
    const edge = new Pile(making, 0);
    for (const k of both) {
      const n0 = k === s ? 3 : 2;
      count(n0, (n) => cabbage(edge, k * (0.56 + n * 0.135), 0.064, (n + (k > 0 ? 1 : 0)) % 3 === 0, 3));
    }
    // Carrots, some pulled out of the ground already, and the can.
    prop(edge, 'watering can', -s * 0.84, 0, 0.14, { way: s, level: 4 });
    edge.put(6.5, shift(soil, 0.02), both.map((k) => [[k * 0.5, 0], ...line(20, (t) => [k * mix(0.51, 0.93, t), 0.018 + 0.01 * Math.abs(Math.sin(t * 17))] as [number, number]), [k * 0.93, 0]] as Ring));
    const furrow = (z: number, wide: number, deep: number): Ring => [...line(24, (t) => [mix(-wide, wide, t), z + 0.006 * Math.sin(t * 31)] as [number, number]), ...line(24, (t) => [mix(wide, -wide, t), z + deep + 0.006 * Math.sin(t * 27)] as [number, number])];
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4 }), far.layer(-0.52), back.layer(-0.43, 81, -1), shed.layer(-0.33, 81, -1), poles.layer(-0.29, 81, -1), row1.layer(-0.215, 80, -1), row2.layer(-0.15, 81, -1), row3.layer(0.03, 80, -1), edge.layer(0.5)],
      ground: ground(mood, '#9c7350', '#8f6a48', 0.3, undefined, false, [...(snow ? [] : [{ colour: paper(making, '#7a9a55'), shapes: [{ ring: [[-1, -0.72], [1, -0.72], [1, -0.36], [-1, -0.36]] as Spot[] }] }, { colour: paper(making, '#7f573c'), shapes: [-0.3, -0.225, -0.155, -0.085, 0.02, 0.09, 0.46, 0.54].map((z) => ({ ring: furrow(z, 0.97, 0.028) })) }, { colour: paper(making, '#b08a62'), shapes: [-0.262, -0.19, -0.12, 0.055, 0.125, 0.5].map((z) => ({ ring: furrow(z, 0.97, 0.012) })) }]), { colour: paper(making, '#c9ab7c'), shapes: [{ ring: [...line(20, (t) => [mix(-1, 1, t), 0.16 + 0.012 * Math.sin(t * 13)] as [number, number]), ...line(20, (t) => [mix(1, -1, t), 0.4 + 0.012 * Math.sin(t * 17)] as [number, number])] }] }, { colour: paper(making, '#e0cba0'), shapes: count(16, (n) => ({ ring: circle(-0.85 + ((n * 0.618) % 1) * 1.7, 0.19 + ((n * 0.37) % 1) * 0.18, between(d, 0.012, 0.03), 9, 0.6) })) }]),
      rows: rows({ back: { z: -0.38, taken: [[s > 0 ? 0.42 : -0.9, s > 0 ? 0.9 : -0.42]] }, middle: { z: -0.04 }, air: { on: () => 0.86 } }),
      fire: glow(mood, s * 0.5, 0.3, -0.1, 0.4),
    };
  },
};


/* ---- A garden in Japan ---- */

const japaneseGarden: Place = {
  when: 'a Japanese garden or a temple in the country: a red bridge over a pond with carp, a red gate in the water, a stone lantern, maples, a pine that was cut into shape, a tea house, Mount Fuji far off; for Japan without a town ("eastern city" is the town), also for a quiet moment, a geisha, a samurai at home',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const snow = mood.weather === 'snow';
    const red = pickOf(d, ['#b8402f', '#c0483a', '#a8392f']);
    const [leafy, name] = pickOf(d, [['#c8503a', 'maple'], ['#e5a0ae', 'cherry'], ['#d9823f', 'maple']] as const);
    const water0 = '#4f8f98';
    // Fuji, with its cap of snow and a band of mist in front of it.
    const sky = heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3 });
    const fx = -s * 0.16;
    const flank = (t: number, k: number): Spot => [fx + k * (0.05 + 0.62 * t ** 1.55), 0.88 - 0.7 * t];
    const fuji: Ring = [...line(16, (t) => [...flank(1 - t, -1)] as [number, number]), [fx - 0.02, 0.872], [fx + 0.015, 0.886], ...line(16, (t) => [...flank(t, 1)] as [number, number])];
    const cap: Ring = [...line(6, (t) => [...flank(0.36 * (1 - t), -1)] as [number, number]), [fx - 0.02, 0.872], [fx + 0.015, 0.886], ...line(6, (t) => [...flank(0.33 * t, 1)] as [number, number]), ...count(8, (n) => { const u = (n + 0.5) / 8; return [mix(flank(0.33, 1)[0], flank(0.36, -1)[0], u), (n % 2 ? 0.7 : 0.6) + 0.03 * Math.sin(n * 2.1)] as Spot; })];
    sky.cards.push(
      { shapes: [{ ring: fuji }], tone: mood.tone('#6f86a8', 0.62, { high: 0.9 }), lift: 0.036 }, { shapes: [{ ring: cap }], tone: mood.tone('#fbf6ee', 0.12), lift: 0.041, thick: 0.004 },
      { shapes: [hills(d, HALF * 0.98, 0.2, 0.34, 2)], tone: mood.tone('#7d9a90', 0.72, { high: 0.35 }), lift: 0.05 }, mist(making, 0.36, 0.055, 1, 0.045),
    );
    // Woods, and a tea house on posts at the water with its paper doors.
    const back = new Pile(making, 0.32);
    back.put(0, '#5f8460', count(14, (n) => bush(d, -0.88 + n * 0.135, between(d, 0.2, 0.3) + 0.12 * Math.abs(-0.88 + n * 0.135), between(d, 0.09, 0.13), 9)).map((r) => r.map(([x, y]) => [Math.max(-0.97, Math.min(0.97, x)), y] as const)));
    back.put(0.5, '#7fa066', count(12, (n) => bush(d, -0.82 + n * 0.15, between(d, 0.1, 0.17), between(d, 0.06, 0.09), 8)).map((r) => r.map(([x, y]) => [Math.max(-0.97, Math.min(0.97, x)), Math.max(0, y)] as const)));
    if (name === 'maple') back.put(0.8, back.open('#c86a44'), [-0.36, 0.06, 0.2].map((x) => bush(d, s * x, 0.2, between(d, 0.06, 0.085), 9)));
    else back.put(0.8, back.open('#e8b4b8'), [-0.36, 0.06, 0.2].map((x) => bush(d, s * x, 0.2, between(d, 0.06, 0.085), 9)));
    const [hx, hw, roof] = [s * 0.46, 0.44, back.open('#4a5a62')];
    const tea = new Pile(making, 0.2);
    const open = box(hx, 0.085, hw * 0.8, 0.165);
    tea.lit([open], 0.6, '#ffdf9f').put(1, '#7a5240', [...count(9, (n) => box(hx + (n - 4) * hw * 0.1, 0.085, n % 2 ? 0.004 : 0.008, 0.165)), ...count(3, (n) => box(hx, 0.123 + n * 0.038, hw * 0.8, 0.0035))], { thick: 0.003 });
    // One door has been slid open: somebody's shadow, a scroll, a branch in a vase.
    tea.put(1.6, '#5a4038', [box(hx - s * hw * 0.1, 0.085, hw * 0.19, 0.165)]).put(2, '#f3e6c8', [box(hx - s * hw * 0.13, 0.13, 0.034, 0.1)], { thick: 0.003 }).put(2.4, '#3f3a44', [rope([[hx - s * hw * 0.13 - 0.004, 0.15], [hx - s * hw * 0.13 + 0.006, 0.175], [hx - s * hw * 0.13 - 0.004, 0.205]], 0.0055, 0.002), circle(hx - s * hw * 0.13 + 0.006, 0.146, 0.004, 7)], { thick: 0.0015 });
    tea.put(3, '#6b4636', [box(hx, 0.07, hw * 1.04, 0.017), ...count(5, (n) => box(hx + (n - 2) * hw * 0.225, 0, 0.013, 0.075)), ...[-0.42, -0.4 / 3, 0.4 / 3, 0.42].map((u) => box(hx + u * hw, 0.08, 0.012, 0.18)), box(hx, 0.25, hw * 0.94, 0.013)]).put(4, '#8a5e42', [box(hx, 0.115, hw * 1.0, 0.006), box(hx, 0.1, hw, 0.004), ...count(12, (n) => box(hx + (n - 5.5) * hw * 0.09, 0.084, 0.005, 0.034))]);
    const slate = tea.open('#4a5a62');
    void roof;
    tea.put(5, slate, [swoop(hx, 0.255, hw * 1.32, 0.115, hw * 0.62)]).put(5.5, shift(slate, 0.07), count(17, (n) => { const u = (n - 8) / 8; return rope([[hx + u * hw * 0.6, 0.268 + 0.012 * u * u], [hx + u * hw * 0.43, 0.315], [hx + u * hw * 0.32, 0.366]], 0.0045); }), { thick: 0.0015 }).put(6, slate, [swoop(hx, 0.362, hw * 0.72, 0.03, hw * 0.6)]).put(6.5, '#d3a13a', both.map((k) => circle(hx + k * hw * 0.3, 0.384, 0.0085, 9)));
    // The gate that stands in the water, and a small waterfall between stones.
    const gate = new Pile(making, 0.16);
    const [gx, gh] = [-s * 0.32, 0.47];
    gate.put(3, red, [...both.map((k) => [[gx + k * 0.105 - 0.015, 0], [gx + k * 0.105 + 0.015, 0], [gx + k * 0.093 + 0.012, gh * 0.9], [gx + k * 0.093 - 0.012, gh * 0.9]] as Ring), box(gx, gh * 0.68, 0.27, 0.024), box(gx, gh * 0.7, 0.024, gh * 0.18), ...both.flatMap((k) => [box(gx + k * 0.155, 0, 0.013, gh * 0.36), box(gx + k * 0.13, gh * 0.24, 0.06, 0.011)])]).put(4, '#33303a', [...both.map((k) => box(gx + k * 0.105, 0, 0.04, 0.034)), ...both.map((k) => box(gx + k * 0.155, 0, 0.02, 0.022))]);
    gate.put(4, shift(red, 0.05), [[[gx - 0.165, gh * 0.985], ...line(12, (t) => { const u = t * 2 - 1; return [gx + u * 0.15, gh * 0.88 + 0.022 * u * u] as [number, number]; }), [gx + 0.165, gh * 0.985], ...line(12, (t) => { const u = 1 - t * 2; return [gx + u * 0.175, gh * 0.94 + 0.028 * u * u] as [number, number]; })]]).put(5, gate.open('#4a4652'), [[...line(12, (t) => { const u = t * 2 - 1; return [gx + u * 0.18, gh * 0.945 + 0.028 * u * u] as [number, number]; }), ...line(12, (t) => { const u = 1 - t * 2; return [gx + u * 0.19, gh * 0.99 + 0.034 * u * u] as [number, number]; })]]).put(5, '#efe0b8', [box(gx, gh * 0.735, 0.034, 0.056)]).put(5.4, '#3f3a44', [box(gx, gh * 0.75, 0.005, 0.04), box(gx, gh * 0.8, 0.018, 0.004), box(gx, gh * 0.765, 0.014, 0.004)], { thick: 0.0015 });
    // The red bridge, high in its middle.
    const bridge = new Pile(making, 0.09);
    const [bx, half] = [s * 0.05, 0.3];
    const arc = (u: number) => 0.02 + 0.125 * Math.cos((u * Math.PI) / 2);
    const bow = (up: number, thick: number, level: number, c: string) => bridge.put(level, c, [rope(line(24, (t) => { const u = t * 2 - 1; return [bx + u * half, arc(u) + up] as [number, number]; }), thick)]);
    bow(-0.012, 0.03, 4, red);
    bow(0.004, 0.01, 5, '#d9b27a');
    bow(0.088, 0.012, 5, shift(red, 0.05));
    bow(0.048, 0.007, 4.4, shift(red, 0.05));
    bridge.put(3, shift(red, -0.07), both.map((k) => box(bx + k * half * 0.42, 0, 0.018, arc(0.42)))).put(5.4, red, count(9, (n) => { const u = (n - 4) / 4.1; return box(bx + u * half, arc(u) - 0.006, 0.014, 0.108); })).put(6, '#d3a13a', count(9, (n) => { const u = (n - 4) / 4.1; return lathe(bx + u * half, arc(u) + 0.1, [[0.01, 0], [0.01, 0.006], [0.0055, 0.01], [0.0095, 0.018], [0, 0.031]]); }));
    bridge.put(7, '#8f8a82', [bush(d, bx - half - 0.03, 0.012, 0.05, 6, 0.7), bush(d, bx + half + 0.03, 0.012, 0.045, 6, 0.7), bush(d, bx + half + 0.09, 0.0, 0.034, 6, 0.8)].map((r) => r.map(([x, y]) => [x, Math.max(0, y)] as const))).put(7.4, bridge.open('#6f9a58'), [bush(d, bx - half - 0.09, 0.02, 0.05, 8), bush(d, bx + half + 0.15, 0.02, 0.05, 8)].map((r) => r.map(([x, y]) => [x, Math.max(0, y)] as const)));
    // A maple with leaves in clouds, and a pine in layers.
    const near = new Pile(making, 0.05);
    const t0 = -s * 0.8;
    near.put(3, '#5a4038', [rope([[t0, 0], [t0 + s * 0.02, 0.14], [t0 - s * 0.03, 0.28], [t0 + s * 0.04, 0.44]], 0.042, 0.018), rope([[t0 - s * 0.01, 0.2], [t0 + s * 0.12, 0.32], [t0 + s * 0.2, 0.36]], 0.02, 0.008), rope([[t0 - s * 0.02, 0.26], [t0 - s * 0.09, 0.38]], 0.018, 0.008)]);
    const clouds = [[0.06, 0.52, 0.12], [0.21, 0.4, 0.085], [-0.07, 0.43, 0.085], [0.13, 0.46, 0.09]] as const;
    const swayed: Motion = { how: 'drift', far: 0.006, takes: 5 };
    const crownTone = near.open(leafy);
    near.put(4, shift(crownTone, -0.07), clouds.map(([a, b, r]) => bush(d, t0 + s * a, b, r, 10, 0.66)), { part: 'maple', move: swayed }).put(5, crownTone, clouds.map(([a, b, r]) => bush(d, t0 + s * a - 0.01, b + r * 0.16, r * 0.76, 9, 0.62)), { part: 'maple', move: swayed });
    if (!snow) near.put(5.6, shift(leafy, 0.09), clouds.flatMap(([a, b, r]) => count(9, () => { const [g, q] = [d() * 6.28, r * Math.sqrt(d()) * 0.95]; return star(t0 + s * a + Math.cos(g) * q, b + Math.sin(g) * q * 0.66, 0.015, 5, 0.45); })), { part: 'maple', move: swayed, thick: 0.003 });
    const p0 = s * 0.82;
    near.put(3, '#6b4a3a', [rope([[p0, 0], [p0 - s * 0.05, 0.12], [p0 + s * 0.02, 0.25], [p0 - s * 0.05, 0.38], [p0 - s * 0.02, 0.5]], 0.036, 0.014), rope([[p0 - s * 0.04, 0.14], [p0 - s * 0.17, 0.2]], 0.015, 0.008), rope([[p0, 0.24], [p0 + s * 0.09, 0.3]], 0.015, 0.008), rope([[p0 - s * 0.04, 0.36], [p0 - s * 0.14, 0.41]], 0.013, 0.007)]);
    const pad = (a: number, b: number, r: number, k = 1): Ring => [...line(22, (t) => [p0 - s * a + r * Math.cos(t * Math.PI), b + r * 0.42 * k * Math.sin(t * Math.PI) ** 0.7 * (0.86 + 0.14 * Math.abs(Math.sin(t * 15.7)))] as [number, number]), ...line(6, (t) => [p0 - s * a - r * 0.92 * (1 - 2 * t), b - r * 0.06 * (1 + Math.sin(t * 15))] as [number, number])];
    const pads = [[0.18, 0.2, 0.095], [-0.07, 0.3, 0.085], [0.14, 0.41, 0.085], [0.02, 0.5, 0.1]] as const;
    const needle = near.open('#3f6b50', 0.7);
    near.put(4, needle, pads.map(([a, b, r]) => pad(a, b, r)), { part: 'pine', move: swayed }).put(5, shift(needle, 0.09), pads.map(([a, b, r]) => pad(a + 0.008, b + r * 0.14, r * 0.7, 0.8)), { part: 'pine', move: swayed, thick: 0.004 });
    const edge = new Pile(making, 0);
    // The stone lantern among moss and irises.
    const lx = -s * 0.7;
    edge.put(3, '#a8a294', [lathe(lx, 0, [[0.055, 0], [0.055, 0.02], [0.022, 0.036], [0.022, 0.1], [0.048, 0.112], [0.048, 0.126]]), { ring: box(lx, 0.124, 0.07, 0.062), holes: [arch(lx, 0.134, 0.04, 0.044, 8)] }]).put(4, edge.open('#b8b2a4'), [swoop(lx, 0.182, 0.155, 0.052, 0.13), lathe(lx, 0.232, [[0.012, 0], [0.016, 0.012], [0, 0.034]])]).lit([box(lx, 0.13, 0.05, 0.05)], 2, '#ffc566', { part: 'stone', ...(edge.night && { shine: { at: [lx, 0.155], wide: 0.7, much: 0.6, colour: '#ffb75e' } }) });
    edge.put(5, edge.open('#6f9a58'), [bush(d, lx - s * 0.11, 0.0, 0.055, 9, 0.7), bush(d, lx + s * 0.1, 0.0, 0.045, 9, 0.7)].map((r) => r.map(([x, y]) => [x, Math.max(0, y)] as const)));
    edge.put(3, '#5a8a55', count(20, (n) => { const x = s * (0.58 + (n % 10) * 0.034); return leafed(x, 0, between(d, 0.09, 0.15), Math.PI / 2 + between(d, -0.35, 0.35), 0.1); }));
    if (!snow) {
      const iris = [0.6, 0.68, 0.755, 0.84, 0.9].map((u, n) => [s * u, 0.13 + (n % 2) * 0.028] as const);
      edge.put(4, '#5a8a55', iris.map(([x, y]) => box(x, 0, 0.0055, y))).put(5, '#5f5aa4', iris.flatMap(([x, y]) => [leafed(x, y, 0.036, -0.5, 0.7), leafed(x, y, 0.036, Math.PI + 0.5, 0.7), leafed(x, y - 0.004, 0.036, -Math.PI / 2, 0.7)])).put(5.5, '#8a80c8', iris.flatMap(([x, y]) => [-0.4, 0.4].map((a) => leafed(x, y - 0.002, 0.034, Math.PI / 2 + a, 0.6)))).put(6, '#e6b84a', iris.map(([x, y]) => leafed(x, y - 0.002, 0.018, -Math.PI / 2, 0.4)), { thick: 0.002 });
    }
    const wetted = (far: number) => blend(mood.bare(water0, far).top, mood.low, 0.12);
    const pond = (off: number): Ring => [[-1, -0.5], ...line(40, (t) => { const x = -1 + 2 * t; return [x, 0.045 + off + 0.05 * Math.sin(x * 5 + s) - 0.04 * Math.cos(x * 9)] as [number, number]; }), [1, -0.5]];
    const carp = (x: number, z: number, a: number, k: number): Ring => { const at = (u: number, v: number): Spot => [x + (u * Math.cos(a) - v * Math.sin(a)) * k, z + (u * Math.sin(a) + v * Math.cos(a)) * k]; return [at(0.5, 0), at(0.36, 0.13), at(0.05, 0.16), at(-0.28, 0.05), at(-0.5, 0.15), at(-0.44, 0), at(-0.5, -0.15), at(-0.28, -0.05), at(0.05, -0.16), at(0.36, -0.13)]; };
    const fish = [[0.1, -0.02, 0.5], [0.24, -0.06, 2.6], [-0.12, -0.03, 3.6], [-0.3, 0.0, 0.2], [0.42, -0.03, 1.2]] as const;
    return {
      layers: [sky, back.layer(-0.5), tea.layer(-0.4, 81, -1), gate.layer(-0.29, 81, -1), bridge.layer(-0.16, 80, -1), near.layer(0.06), edge.layer(0.52)],
      // The pond stays open when it snows.
      ground: { ...(snow && { snowed: true }), ...ground(mood, '#d8ceb0', '#8fa06a', 0.3, 'sand', false, [
        { colour: paper(making, '#7f9a58', 0.1), shapes: [{ ring: pond(0.055) }] }, { colour: paper(making, '#a8a294', 0.08), shapes: count(30, (n) => { const x = -0.97 + n * 0.067; return { ring: circle(x, 0.055 + 0.05 * Math.sin(x * 5 + s) - 0.04 * Math.cos(x * 9), between(d, 0.018, 0.032), 9, 0.6) }; }) },
        { colour: wetted(0.1), shapes: [{ ring: pond(0) }] }, { colour: wetted(0.4), shapes: [{ ring: pond(-0.2) }] }, { colour: thin(mood.low, 0.35), shapes: count(12, () => ({ ring: circle(between(d, -0.8, 0.8), between(d, -0.4, -0.05), between(d, 0.04, 0.1), 14, 0.06) })) },
        ...(snow ? [] : [{ colour: mood.bare('#6f9f5c').top, shapes: count(12, (n) => { const [x, z, r] = [s * (0.42 + (n % 4) * 0.075), -0.1 + Math.floor(n / 4) * 0.045 + 0.02 * (n % 2), between(d, 0.022, 0.032)]; return { ring: [[x, z] as Spot, ...line(14, (t) => [x + r * Math.cos(0.5 + t * 5.6), z + r * 0.8 * Math.sin(0.5 + t * 5.6)] as [number, number])] }; }) }, { colour: mood.bare('#f3c6cc').top, shapes: [0, 3, 7, 9].map((n) => ({ ring: star(s * (0.42 + (n % 4) * 0.075) + 0.012, -0.095 + Math.floor(n / 4) * 0.045 + 0.02 * (n % 2), 0.021, 8, 0.5) })) }, { colour: mood.bare('#e0663a').top, shapes: fish.map(([x, z, a]) => ({ ring: carp(x, z, a, 0.085) })) }, { colour: mood.bare('#fbf0de').top, shapes: fish.map(([x, z, a]) => ({ ring: circle(x + 0.008 * Math.cos(a), z + 0.008 * Math.sin(a), 0.011, 9, 0.8) })) }]),
        // Gravel that was raked in waves, and stones to step on.
        ...(snow ? [] : [{ colour: paper(making, '#c2b592'), shapes: count(7, (n) => ({ ring: rope(line(50, (t) => { const x = -1 + 2 * t; return [x, 0.2 + n * 0.055 + 0.05 * Math.sin(x * 5 + s) * (1 - n * 0.11) - 0.04 * Math.cos(x * 9) * (1 - n * 0.13)] as [number, number]; }), 0.006) })) }]), { colour: paper(making, '#8f897c'), shapes: [[-0.1, 0.12], [0.0, 0.21], [-0.09, 0.31], [0.02, 0.41], [-0.07, 0.52]].map(([x, z]) => ({ ring: bush(d, x, z, 0.052, 7, 0.66) })) }, { colour: paper(making, '#a8a294'), shapes: [[-0.1, 0.12], [0.0, 0.21], [-0.09, 0.31], [0.02, 0.41], [-0.07, 0.52]].map(([x, z]) => ({ ring: bush(d, x - 0.003, z - 0.005, 0.043, 7, 0.62) })) },
        ...pools(mood, [[lx, 0.5], [hx, -0.28]], 0.24),
      ]) },
      rows: rows({ back: { z: -0.22, taken: [[Math.min(gx - 0.16, gx + 0.16), gx + 0.16]] }, middle: { z: 0.08 }, air: { on: () => 0.86 } }),
      falls: mood.falls ?? (mood.dark < 0.3 ? (name === 'cherry' ? 'petals' : 'leaves') : 'fireflies'),
      fire: glow(mood, s * 0.3, 0.34, -0.05, 0.5, '#ffb46a'),
    };
  },
};

/* ---- The Capitol ---- */

const capitol: Place = {
  when: 'Washington: the white dome of the Capitol over its broad steps, lawns, trees, flags; politics, presidents, a march, The Lost Symbol; also any other great government building with a dome',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const snow = mood.weather === 'snow';
    const white = '#f3ecdc';
    const p = new Pile(making, 0.3);
    const y0 = 0.13;
    // The wings, with columns before their windows, and the middle with its pediment.
    const windows = (from: number, to: number, y: number, h: number, step: number) => count(Math.round((to - from) / step), (n) => box(from + (n + 0.5) * ((to - from) / Math.round((to - from) / step)), y, step * 0.42, h));
    const block = (from: number, to: number, high: number, level: number) => {
      const panes = [...windows(from + 0.012, to - 0.012, y0 + 0.02, 0.05, 0.038), ...windows(from + 0.012, to - 0.012, y0 + 0.09, 0.062, 0.038), ...windows(from + 0.012, to - 0.012, y0 + 0.172, 0.034, 0.038)].filter(([, , [, b]]) => b < y0 + high - 0.02);
      p.put(0, '#6f7c8c', [box((from + to) / 2, y0, to - from - 0.012, high - 0.02)]).lit(panes.filter(() => p.home(0.62)), 1).put(level, white, [{ ring: box((from + to) / 2, y0, to - from, high), holes: panes }]).put(level + 1, shift(white, 0.02), [box((from + to) / 2, y0 + 0.078, to - from + 0.004, 0.006), box((from + to) / 2, y0 + high - 0.012, to - from + 0.014, 0.014), ...count(Math.round((to - from) / 0.018), (n) => box(from + 0.009 + n * 0.018, y0 + high + 0.001, 0.0055, 0.014)), box((from + to) / 2, y0 + high + 0.014, to - from + 0.006, 0.006)]);
    };
    const porch = (x: number, wide: number, high: number, n: number, level: number) => {
      const step = wide / n;
      p.put(level - 1, '#b9b4b0', [box(x, y0 + 0.07, wide, high - 0.07)]).put(level - 0.6, '#7d8088', count(n - 1, (k) => box(x + (k - (n - 2) / 2) * step, y0 + 0.082, step * 0.36, (high - 0.08) * 0.72)), { thick: 0.003 });
      p.put(level, white, [box(x, y0, wide + 0.01, 0.076), box(x, y0 + high - 0.004, wide + 0.02, 0.02), [[x - wide / 2 - 0.018, y0 + high + 0.014], [x + wide / 2 + 0.018, y0 + high + 0.014], [x, y0 + high + 0.014 + wide * 0.19]]]).put(level + 0.6, white, count(n, (k) => lathe(x + (k - (n - 1) / 2) * step, y0 + 0.074, [[step * 0.25, 0], [step * 0.25, 0.006], [step * 0.17, 0.01], [step * 0.14, high - 0.095], [step * 0.25, high - 0.086], [step * 0.25, high - 0.078]])));
      p.put(level + 0.6, '#c9c2b4', [[[x - wide / 2 + 0.012, y0 + high + 0.021], [x + wide / 2 - 0.012, y0 + high + 0.021], [x, y0 + high + 0.006 + wide * 0.17]]], { thick: 0.003 }).put(level + 1, white, [circle(x, y0 + high + wide * 0.07, wide * 0.036, 12), ...both.map((k) => [[x + k * wide * 0.08, y0 + high + 0.022], [x + k * wide * 0.3, y0 + high + 0.022], [x + k * wide * 0.09, y0 + high + wide * 0.1]] as Ring)], { thick: 0.003 });
    };
    block(-0.86, -0.5, 0.215, 2);
    block(0.5, 0.86, 0.215, 2);
    block(-0.5, -0.24, 0.19, 1.6);
    block(0.24, 0.5, 0.19, 1.6);
    block(-0.25, 0.25, 0.24, 2.4);
    for (const k of both) porch(k * 0.68, 0.2, 0.19, 6, 5);
    porch(0, 0.29, 0.22, 8, 5.4);
    // The dome: a ring of columns, a second one with windows, ribs, and the lantern with its statue.
    const drum = y0 + 0.24;
    p.put(2, white, [box(0, drum, 0.36, 0.05), box(0, drum + 0.045, 0.33, 0.04)]).put(1, '#9da3ac', [box(0, drum + 0.08, 0.27, 0.13)]).put(1.5, '#5f6c80', count(9, (n) => arch(Math.sin(((n - 4) / 9) * Math.PI) * 0.128, drum + 0.1, 0.016 * Math.cos(((n - 4) / 9.5) * Math.PI) + 0.003, 0.082, 6)), { thick: 0.003 });
    if (p.night) p.lit([box(0, drum + 0.085, 0.26, 0.1)], 1.2, '#ffe0a0', { part: 'drum', shine: { at: [0, drum + 0.2], wide: 1.5, much: 0.55, colour: '#ffe6bc' } });
    p.put(3, white, [box(0, drum + 0.082, 0.31, 0.012), box(0, drum + 0.2, 0.325, 0.018), ...count(14, (n) => { const u = Math.sin(((n - 6.5) / 14.4) * Math.PI); return box(u * 0.146, drum + 0.09, 0.0095 - 0.004 * u * u, 0.112); })]).put(3.6, shift(white, 0.02), count(19, (n) => box((n - 9) * 0.0165, drum + 0.217, 0.005, 0.014)).concat([box(0, drum + 0.23, 0.312, 0.006)]));
    const base = drum + 0.23;
    p.put(2, white, [box(0, base, 0.264, 0.075)]).put(2.6, '#5f6c80', count(9, (n) => { const u = Math.sin(((n - 4) / 9.6) * Math.PI); return arch(u * 0.122, base + 0.014, 0.017 - 0.008 * u * u, 0.046, 6); }), { thick: 0.003 }).put(3, white, [box(0, base + 0.068, 0.284, 0.012)]);
    if (p.night) p.lit(count(9, (n) => { const u = Math.sin(((n - 4) / 9.6) * Math.PI); return arch(u * 0.122, base + 0.014, 0.017 - 0.008 * u * u, 0.046, 6); }), 2.8, '#ffd890', { part: 'drum2' });
    const [cy, r, tall] = [base + 0.078, 0.128, 0.19];
    const shell = (u: number, t: number): [number, number] => [u * r * Math.cos(t * 1.36), cy + tall * Math.sin(t * 1.36)];
    p.put(3, p.open(white, 0.4), [[...line(18, (t) => shell(1, t)), ...line(18, (t) => shell(-1, 1 - t))]]).put(4, shift(white, -0.09), [-0.84, -0.56, -0.28, 0, 0.28, 0.56, 0.84].map((u) => rope(line(12, (t) => shell(u, t)), 0.0055, 0.003)), { thick: 0.002 }).put(4.4, shift(white, -0.13), [0.16, 0.36, 0.56].flatMap((t) => [-0.7, -0.42, -0.14, 0.14, 0.42, 0.7].map((u) => { const [x, y] = shell(u, t); return circle(x, y, 0.0068 * (1 - t * 0.4), 9, 1.4); })), { thick: 0.0015 });
    const lan = cy + tall * Math.sin(1.36) - 0.006;
    p.put(0.9, white, [box(0, lan, 0.075, 0.012), ...count(5, (n) => box((n - 2) * 0.0125, lan + 0.01, 0.0045, 0.045)), box(0, lan + 0.052, 0.066, 0.009), lathe(0, lan + 0.06, [[0.026, 0], [0.02, 0.018], [0.006, 0.026], [0.006, 0.034]])]).put(0.1, '#8f949c', [box(0, lan + 0.01, 0.045, 0.045)], { part: 'top', thick: 0.003 }).put(0.2, '#6a8478', [lathe(0, lan + 0.092, [[0.008, 0], [0.0105, 0.018], [0.0055, 0.03], [0.0075, 0.036], [0.0065, 0.046], [0, 0.054]])]);
    if (p.night) p.lit([box(0, lan + 0.01, 0.044, 0.044)], 0.4, '#ffd27d', { part: 'top', thick: 0.003 });
    // Steps as broad as a square, between walls with lamps; on both sides terraces with green.
    const stairs = new Pile(making, 0.2);
    const n = 11;
    stairs.put(2, '#d9d0be', [[[-0.3, 0], [0.3, 0], [0.2, 0.2], [-0.2, 0.2]]]).put(3, '#f3ecdc', count(n, (k) => { const w = mix(0.292, 0.2, k / n); return box(0, 0.006 + k * 0.018, w * 2, 0.0095); }), { thick: 0.004 });
    for (const k of both) stairs.put(4, white, [[[k * 0.3, 0], [k * 0.36, 0], [k * 0.36, 0.055], [k * 0.27, 0.2], [k * 0.2, 0.2]]]).put(4.6, shift(white, -0.05), [[[k * 0.31, 0.012], [k * 0.35, 0.012], [k * 0.35, 0.05], [k * 0.31, 0.112]]], { thick: 0.002 });
    lamps(stairs, [-0.345, 0.345], 0.22, 0.05, 5);
    const lawn = stairs.open('#7fa35c');
    stairs.put(1, lawn, both.map((k) => [[k * 0.3, 0], [k * 0.93, 0], [k * 0.93, 0.135], [k * 0.6, 0.15], [k * 0.25, 0.16]] as Ring)).put(1.6, '#e3dac6', both.map((k) => [[k * 0.28, 0.15], [k * 0.93, 0.128], [k * 0.93, 0.145], [k * 0.25, 0.168]] as Ring));
    for (const k of both) for (const [x, r0] of [[0.46, 0.05], [0.56, 0.04], [0.66, 0.055], [0.77, 0.045], [0.87, 0.06]] as const) stairs.put(5, x === 0.56 || x === 0.77 ? '#4f7a4c' : '#648f52', [bush(d, k * x, 0.03, r0, 8, 0.8)].map((q) => q.map(([a, b]) => [a, Math.max(0, b)] as const)));
    const near = new Pile(making, 0.07);
    for (const k of both) tree(near, k * 0.82, 0, k === s ? 0.66 : 0.6, pickOf(d, ['#6f9a4c', '#7fa356', '#c79a45']), 3);
    // Two poles with the flag, one each side of the way.
    for (const k of both) {
      const x = k * 0.45;
      const top = 0.66;
      const wave = (t: number) => 0.007 * Math.sin(t * 8);
      const strip0 = (a: number, b: number, from: number): Ring => [...line(10, (t) => [x + k * mix(from, 0.15, t) + k * 0.006, top - a + wave(mix(from / 0.15, 1, t))] as [number, number]), ...line(10, (t) => [x + k * mix(0.15, from, t) + k * 0.006, top - b + wave(mix(1, from / 0.15, t))] as [number, number])];
      const move: Motion = { how: 'rock', far: 0.05, takes: 3 + k * 0.3, about: [x, top - 0.045] };
      near.put(8, '#d9d4c8', [box(x, 0, 0.0085, top + 0.012)]).put(8.4, '#d3a13a', [circle(x, top + 0.018, 0.0105, 10)]).put(8.4, '#fbf4e4', [strip0(0, 0.091, 0)], { part: `flag${k}`, move }).put(8.8, '#b5342f', count(7, (n) => strip0(n * 0.014, n * 0.014 + 0.007, n < 4 ? 0.062 : 0)), { part: `flag${k}`, move, thick: 0.0015 }).put(9, '#33507a', [strip0(0, 0.049, 0).map(([a, b]) => [x + (a - x) * 0.42, b] as const)], { part: `flag${k}`, move, thick: 0.0015 }).put(9.3, '#fbf4e4', count(9, (n) => circle(x + k * (0.016 + (n % 3) * 0.018), top - 0.01 - Math.floor(n / 3) * 0.0145 + wave(0.2), 0.0032, 6)), { part: `flag${k}`, move, thick: 0.001 });
    }
    const edge = new Pile(making, 0);
    for (const k of both) {
      edge.put(3, '#4f7a4c', [[[k * 0.54, 0], [k * 0.93, 0], [k * 0.93, 0.072], ...line(14, (t) => [k * mix(0.92, 0.55, t), 0.074 + 0.005 * Math.abs(Math.sin(t * 16))] as [number, number]), [k * 0.54, 0.068]]]);
      if (!snow) edge.put(4, k === s ? '#c8412f' : '#f3e6d0', count(9, (n) => circle(k * (0.565 + n * 0.042), 0.022, 0.0125, 8))).put(4.4, k === s ? '#f3e6d0' : '#c8412f', count(8, (n) => circle(k * (0.586 + n * 0.042), 0.034, 0.0105, 8)), { thick: 0.004 }).put(3.6, '#6f9a58', count(9, (n) => bush(d, k * (0.565 + n * 0.042), 0.014, 0.02, 6)));
    }
    pigeons(edge, [[-s * 0.47, 0, 1], [s * 0.44, 0, -1]], 0.055, '#8a929c', 4);
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4, more: [range(making, 0.12, 0.2, '#8fa88f')] }), p.layer(-0.46, 82, -1), stairs.layer(-0.32, 81, -1), near.layer(0.0), edge.layer(0.52)],
      ground: ground(mood, '#e0d6c0', '#cfc6b2', 0.3, 'stones', false, [{ colour: paper(making, '#7fa35c'), shapes: both.map((k) => ({ ring: [[k * 0.36, -0.3], [k * 1, -0.3], [k * 1, 0.72], [k * 0.62, 0.72]] as Spot[] })) }, { colour: paper(making, '#92b36b'), shapes: both.flatMap((k) => count(5, (n) => ({ ring: ([[0, 0.02], [0, 0.11], [1, 0.11], [1, 0.02]] as Spot[]).map(([u, v]) => { const z = -0.26 + n * 0.19 + v; return [k * mix(0.38 + (z + 0.3) * 0.255, 1, u), z] as const; }) }))) }, { colour: paper(making, '#f0e8d6'), shapes: both.map((k) => ({ ring: [[k * 0.345, -0.3], [k * 0.37, -0.3], [k * 0.635, 0.72], [k * 0.6, 0.72]] as Spot[] })) }, ...pools(mood, [[-0.34, -0.24], [0.34, -0.24]], 0.22)]),
      rows: rows({ back: { z: -0.2, on: () => 0 }, middle: { z: -0.06 }, air: { on: () => 1.0 } }),
      fire: glow(mood, 0, 0.5, -0.05, 0.5, '#ffe0b0'),
    };
  },
};


/* ---- A pier ---- */

/** A lamp with three globes, as on a promenade. */
function globes(p: Pile, x: number, high: number, n: number, level = 5) {
  const r = high * 0.055;
  p.put(level, '#3f6a66', [lathe(x, 0, [[high * 0.05, 0], [high * 0.05, high * 0.04], [high * 0.026, high * 0.08], [high * 0.024, high * 0.24], [high * 0.014, high * 0.28], [high * 0.012, high * 0.86]]), rope(line(10, (t) => [x + (t - 0.5) * high * 0.34, high * 0.8 - Math.sin(t * Math.PI) * high * 0.05] as [number, number]), high * 0.016), ...both.map((k) => box(x + k * high * 0.17, high * 0.79, high * 0.03, high * 0.02))]);
  p.lit([circle(x - high * 0.17, high * 0.85, r, 14), circle(x + high * 0.17, high * 0.85, r, 14), circle(x, high * 0.925, r * 1.1, 14)], level + 0.4, '#ffe3a6', { part: `globes${n}`, ...(p.night && { shine: { at: [x, high * 0.88], wide: high * 1.7, much: 0.6, colour: '#ffc97a' } }) });
}
const pier: Place = {
  when: 'on a pier at the seaside: planks out into the sea, rails with lamps, a pavilion with domes at the end, gulls, a telescope; an English seaside town, a holiday, waiting for a boat, a farewell; for ships and cranes take "harbour"',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const own = '#3f8fa0';
    const sky = heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4 });
    sky.cards.push(...horizon(making, 0.3, sunIn(sky), 0.036, own));
    const [iron, cream] = ['#3f6a66', '#f3e8d0'];
    const roofs = pickOf(d, ['#b8503f', '#3f7f8a', '#5f8a6c']);
    // The pavilion at the far end, on its legs in the water.
    const hall = new Pile(making, 0.3);
    const y0 = 0.085;
    hall.put(0, '#5a5252', count(12, (n) => box(-0.33 + n * 0.06, 0, 0.0095, y0)).concat(count(11, (n) => beam([-0.33 + n * 0.06, 0], [-0.27 + n * 0.06, y0], 0.0045)))).put(6, '#a98660', [box(0, y0 - 0.012, 0.74, 0.02)]);
    const panes = count(14, (n) => n).filter((n) => Math.abs(n - 6.5) > 1.6).map((n) => arch(-0.292 + n * 0.045, y0 + 0.035, 0.029, 0.105, 7));
    hall.put(0, GLASS, [box(0, y0, 0.62, 0.15)]).lit(panes, 1).lit([arch(0, y0, 0.1, 0.17, 12)], 1, '#ffcf80');
    hall.put(2, cream, [{ ring: box(0, y0, 0.64, 0.17), holes: [...panes, arch(0, y0, 0.1, 0.17 - 0.004, 12)] }, box(0, y0 + 0.165, 0.24, 0.1)]).put(3, iron, [...count(15, (n) => box(-0.315 + n * 0.045, y0 + 0.008, 0.0055, 0.155)), box(0, y0 + 0.024, 0.64, 0.006), ...count(20, (n) => box(-0.33 + n * 0.0347, y0 + 0.008, 0.003, 0.03))], { thick: 0.003 }).put(3.4, cream, [{ ring: arch(0, y0, 0.14, 0.2, 12), holes: [arch(0, y0, 0.1, 0.166, 12)] }]);
    const lead = hall.open(roofs);
    hall.put(4, lead, [[[-0.36, y0 + 0.16], [0.36, y0 + 0.16], [0.31, y0 + 0.225], [-0.31, y0 + 0.225]]]).put(4.4, cream, count(28, (n) => arch(-0.351 + n * 0.026, y0 + 0.146, 0.021, 0.02, 5)), { thick: 0.003 });
    // The great dome in the middle lies low, or both halves of the sheet would show its point.
    dome(hall, 0, y0 + 0.262, 0.115, roofs, 0.1, 0.16, { part: 'dome' });
    for (const k of both) { hall.put(2, cream, [box(k * 0.29, y0 + 0.16, 0.1, 0.075)]).lit([box(k * 0.29 - 0.018, y0 + 0.185, 0.018, 0.034), box(k * 0.29 + 0.018, y0 + 0.185, 0.018, 0.034)], 5); dome(hall, k * 0.29, y0 + 0.235, 0.053, roofs, 4.6, 0.3); }
    // Flags on a line from dome to dome.
    const lines = [sag([-0.29, y0 + 0.345], [0, y0 + 0.44], 0.03, 9), sag([0, y0 + 0.44], [0.29, y0 + 0.345], 0.03, 9)];
    hall.put(7, '#5a4a48', lines.map((l) => rope(l, 0.0035)), { thick: 0.0015 });
    ['#c4573a', '#f3e8d0', '#dfae3d', '#5f8fae'].forEach((c, n) => hall.put(7.4, c, lines.flatMap((l) => l.slice(1, -1).filter((_, k) => k % 4 === n).map(([x, y]) => [[x - 0.012, y], [x + 0.012, y], [x, y - 0.028]] as Ring)), { thick: 0.003 }));
    // Boats out at sea.
    const boats = new Pile(making, 0.4);
    prop(boats, 'sailing boat', s * 0.62, 0.03, 0.2, { way: -s, level: 2 });
    prop(boats, 'sailing boat', -s * 0.74, 0.05, 0.13, { way: s, level: 1 });
    // Rails that come nearer on both sides, two and two, with lamps between them.
    const rail = (p: Pile, x: number, out: number, high: number) => {
      for (const k of both) {
        const [a, b] = [x, out].map((u) => k * u);
        p.put(4, cream, [box((a + b) / 2, high, Math.abs(b - a) + 0.02, high * 0.09), box((a + b) / 2, high * 0.12, Math.abs(b - a), high * 0.055)]);
        const n = Math.max(1, Math.round(Math.abs(b - a) / (high * 0.62)));
        count(n, (q) => { const c = mix(a, b, (q + 0.5) / n); const r = Math.abs(b - a) / n / 2; p.put(3.6, iron, [beam([c - r, high * 0.15], [c + r, high], high * 0.035), beam([c + r, high * 0.15], [c - r, high], high * 0.035), { ring: circle(c, high * 0.57, r * 0.5, 18), holes: [circle(c, high * 0.57, r * 0.38, 16)] }], { thick: 0.002 }); });
        p.put(5, iron, count(n + 1, (q) => { const c = mix(a, b, q / n); return lathe(c, 0, [[high * 0.075, 0], [high * 0.045, high * 0.1], [high * 0.04, high * 1.06], [high * 0.07, high * 1.09], [high * 0.07, high * 1.14], [0, high * 1.26]]); }));
      }
    };
    const mid = new Pile(making, 0.17);
    rail(mid, 0.47, 0.76, 0.12);
    globes(mid, -0.47, 0.44, 0);
    globes(mid, 0.47, 0.44, 1);
    const near = new Pile(making, 0.05);
    rail(near, 0.63, 0.92, 0.16);
    globes(near, s * 0.64, 0.6, 2, 6);
    const edge = new Pile(making, 0);
    prop(edge, 'bench', -s * 0.74, 0.004, 0.17, { level: 3 });
    prop(edge, 'telescope', s * 0.76, 0, 0.27, { way: s, level: 3 });
    /** A gull that stands and looks. */
    const stood = (p: Pile, x: number, y: number, h: number, way: number, level: number) => {
      const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + way * u * h, y + v * h]);
      p.put(level, '#dfa43e', [at([[-0.04, 0], [0.0, 0], [0.0, 0.3], [-0.04, 0.3]]), at([[0.1, 0], [0.14, 0], [0.14, 0.3], [0.1, 0.3]]), at([[0.5, 0.82], [0.7, 0.76], [0.5, 0.74]])]).put(level + 0.4, '#fbf6ec', [at([[-0.5, 0.4], [-0.2, 0.26], [0.16, 0.26], [0.36, 0.42], [0.42, 0.62], [0.54, 0.74], [0.52, 0.88], [0.4, 0.95], [0.26, 0.9], [0.2, 0.74], [0.06, 0.64], [-0.2, 0.56]])]).put(level + 0.8, '#8f9aa6', [at([[-0.72, 0.36], [-0.3, 0.34], [0.1, 0.36], [0.2, 0.52], [0.04, 0.62], [-0.2, 0.55]])]).put(level + 1, '#3a3640', [circle(x + way * 0.42 * h, y + 0.83 * h, 0.03 * h, 7), at([[-0.72, 0.36], [-0.44, 0.36], [-0.46, 0.44]])], { thick: 0.0015 });
    };
    stood(edge, -s * 0.52, 0, 0.09, 1, 5);
    stood(near, -s * 0.78, 0.18, 0.075, s, 7);
    const deck = (z: number) => mix(0.29, 0.98, Math.max(0, Math.min(1, (z + 0.5) / 0.95)) ** 0.8);
    const shape = (off: number): Ring => [...line(24, (t) => { const z = mix(-0.52, 0.72, t); return [-Math.min(1, deck(z) + off), z] as [number, number]; }), ...line(24, (t) => { const z = mix(0.72, -0.52, t); return [Math.min(1, deck(z) + off), z] as [number, number]; })];
    const plank = '#c9a67a';
    const waves: Flat[] = [0.72, 0.4].map((far, n) => ({ colour: wet(mood, far, own, n ? 0 : 0.05), shapes: count(26, () => { const k = side(d); const z = between(d, -0.45, 0.35); const x = k * between(d, Math.min(0.95, deck(z) + 0.06), 0.98); return { ring: circle(x, z, between(d, 0.03, 0.07), 14, 0.1) }; }) }));
    const snow = mood.weather === 'snow';
    const wood = (c: string) => mood.tone(snow ? blend(c, SNOW, 0.8) : c, 0.05).top;
    return {
      layers: [
        { ...sky, cards: [...sky.cards, ...wild.gulls(d, mood, -s, '#fbf7ee', 5)] },
        sheet(-0.49, [...swell(making, { high: 0.03, long: 0.26, foot: 0.05, far: 0.55, own, n: 1 }), ...sheetsOf(boats, 0.016)], 81, -1),
        hall.layer(-0.44, 81, -1),
        sheet(-0.39, swell(making, { high: 0.03, long: 0.33, foot: 0.02, far: 0.38, own, n: 2 }).map((c) => ({ ...c, shapes: c.shapes }))),
        mid.layer(-0.17, 81, -1), near.layer(0.1, 81, -1), edge.layer(0.52),
      ],
      ground: {
        colour: wet(mood, 0.3, own), far: wet(mood, 0.55, own), drawn: 'waves',
        flat: [
          ...waves, { colour: thin(shift(wood('#6b5240'), -0.1), 0.6), shapes: [{ ring: shape(0.05) }] }, { colour: wood(plank), shapes: [{ ring: shape(0) }] },
          { colour: wood(shift(plank, 0.05)), shapes: count(21, (n) => { const [a, b] = [mix(-0.52, 0.72, (n * 2) / 42), mix(-0.52, 0.72, (n * 2 + 0.94) / 42)]; return { ring: [[-Math.min(1, deck(a)), a], [Math.min(1, deck(a)), a], [Math.min(1, deck(b)), b], [-Math.min(1, deck(b)), b]] as Spot[] }; }) },
          { colour: thin(wood('#7a5a40'), 0.75), shapes: count(43, (n) => { const z = mix(-0.52, 0.72, n / 43); const q = Math.min(1, deck(z)); return { ring: box(0, z - 0.0022, q * 2, 0.0044) }; }) },
          { colour: thin(wood('#7a5a40'), 0.7), shapes: count(40, (n) => { const z = mix(-0.5, 0.68, n / 40) + 0.0145; return { ring: box(deck(z) * between(d, -0.85, 0.85), z - 0.012, 0.005, 0.026) }; }) },
          { colour: wood('#efe2c4'), shapes: both.map((k) => ({ ring: [...line(20, (t) => { const z = mix(-0.5, 0.42, t); return [k * (deck(z) - 0.004), z] as [number, number]; }), ...line(20, (t) => { const z = mix(0.42, -0.5, t); return [k * (deck(z) - 0.026), z] as [number, number]; })] })) },
          ...pools(mood, [[-0.42, -0.13], [0.42, -0.13], [s * 0.58, 0.16]], 0.2),
        ],
        ...(snow ? { snowed: true } : {}),
      },
      rows: rows({ back: { z: -0.35, on: () => 0.02, far: 0.3 }, middle: { z: -0.06, on: () => 0 }, air: { on: () => 0.9 } }),
      fire: glow(mood, 0, 0.4, 0.1, 0.45),
    };
  },
};

/* ---- A village in the mountains ---- */

const mountainVillage: Place = {
  when: 'a village high in the mountains: low houses of stone and mud one above the other on the slope, terraces, poplars, goats, a stony path, snow on the peaks; Afghanistan, Kashmir, Nepal, the Caucasus, and also an old hamlet in the Alps or the Pyrenees',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const snow = mood.weather === 'snow';
    const sky = heaven(making, { clouds: mood.weather === 'clear' ? 1 : 3 });
    const giant = (x: number, high: number, wide: number, colour: string, far: number, lift: number): Card[] => { const m = wild.peak(d, x, high, wide); return [card(m.body, mood.tone(colour, far, { high }), lift), card(m.shade, mood.tone(blend(colour, '#3a4a78', 0.34), far, { high }), lift + 0.003, { thick: 0.003 }), card(m.snow, mood.tone('#fbf6ee', far * 0.25), lift + 0.006, { thick: 0.004 })]; };
    sky.cards.push(...giant(-s * 0.34, 0.8, 0.58, '#8296b2', 0.68, 0.034), ...giant(s * 0.44, 0.86, 0.48, '#8296b2', 0.6, 0.046));
    const crest = [...giant(s * 0.1, 1.02, 0.78, '#6a7f9c', 0.4, 0), ...giant(-s * 0.62, 0.66, 0.44, '#647a94', 0.38, 0.012), card(land((x) => 0.33 + 0.1 * Math.sin(x * 3.1 * s + 1) + 0.025 * Math.sin(x * 11)), earth(mood, '#8f9a78', 0.42, { high: 0.45 }), 0.024)];
    const walls = ['#dfb383', '#cf9a6c', '#ecd3a6', '#c98a62', '#d9c29a'];
    /** A house as they build them there: thick walls of stone and clay, a flat roof on beams that stick out, small windows, a blue or a green door. */
    const croft = (p: Pile, x: number, y: number, wide: number, high: number, wall: string, door: string, pitched: boolean, level: number) => {
      const w = wide / 2;
      const k = side(d);
      const [dw, dh] = [wide * 0.19, high * 0.58];
      const dx = x + k * w * 0.5;
      const panes = [box(x - k * w * 0.1, y + high * 0.42, wide * 0.12, high * 0.25), box(x - k * w * 0.62, y + high * 0.42, wide * 0.12, high * 0.25)];
      p.put(level, '#3f3a44', panes);
      const burn = panes.filter(() => p.home(0.75));
      p.lit(burn, level + 0.15);
      p.put(level + 0.3, wall, [{ ring: [[x - w * 1.03, y - 0.03], [x + w * 1.03, y - 0.03], [x + w * 0.97, y + high], [x - w * 0.97, y + high]], holes: panes }], { part: 'houses' });
      p.put(level + 0.6, shift(wall, -0.1), count(Math.round(wide * 44), () => { const [a, b, r] = [x + between(d, -0.92, 0.92) * w, y + between(d, 0.03, 0.88) * high, between(d, 0.009, 0.016)]; return panes.concat([box(dx, y, dw * 1.5, dh * 1.1)]).some((q) => a > q[0][0] - 0.016 && a < q[1][0] + 0.016 && b > q[0][1] - 0.012 && b < q[2][1] + 0.01) ? box(x, y, 0.001, 0.001) : bush(d, a, b, r, 5, 0.55); }), { thick: 0.0015, part: 'houses' });
      p.put(level + 0.9, '#7d5a40', [...panes.map((q) => ({ ring: box((q[0][0] + q[1][0]) / 2, q[0][1] - high * 0.03, wide * 0.165, high * 0.33), holes: [q] })), { ring: box(dx, y - 0.005, dw * 1.36, dh * 1.1), holes: [box(dx, y, dw, dh)] }]).put(level + 0.7, door, [box(dx, y, dw, dh)], { part: 'houses' }).put(level + 1.0, shift(door, -0.1), [box(dx, y, 0.0035, dh), box(dx, y + dh * 0.3, dw, 0.004), box(dx, y + dh * 0.72, dw, 0.004)], { thick: 0.0015 }).put(level + 1, '#7d5a40', panes.flatMap((q) => [box((q[0][0] + q[1][0]) / 2, q[0][1], 0.004, high * 0.25), box((q[0][0] + q[1][0]) / 2, q[0][1] + high * 0.12, wide * 0.12, 0.004)]), { thick: 0.0015 });
      if (pitched) {
        const slate = p.open('#7f8590');
        p.put(level + 1.3, slate, [[[x - w * 1.16, y + high * 0.94], [x + w * 1.16, y + high * 0.94], [x + w * 0.86, y + high * 1.42], [x - w * 0.86, y + high * 1.42]]], { part: 'houses' }).put(level + 1.6, shift(slate, -0.07), count(3, (r) => count(9, (n) => { const t = 0.06 + r * 0.3; return box(x + ((n - 4 + (r % 2) * 0.5) / 4.6) * w * mix(1.1, 0.86, t), y + high * (0.95 + t * 0.46), 0.0035, high * 0.1); })).flat().concat(count(2, (r) => box(x, y + high * (1.08 + r * 0.15), wide * mix(1.08, 0.94, r), 0.004))), { thick: 0.0015 }).put(level + 1.9, '#a49a8c', [-0.8, -0.3, 0.35, 0.85].map((u) => bush(d, x + u * w, y + high * 1.12, 0.012, 5, 0.6)));
        p.put(level + 1.1, shift(wall, -0.05), [box(x - k * w * 0.4, y + high * 1.2, wide * 0.13, high * 0.4)]).put(level + 1.4, p.open('#8a8580'), [box(x - k * w * 0.4, y + high * 1.58, wide * 0.19, 0.01)]);
        p.chimneys.push([x - k * w * 0.4, y + high * 1.62]);
      } else {
        p.put(level + 1.1, '#6f4f3a', count(Math.round(wide / 0.034), (n) => circle(x - w + (n + 0.5) * (wide / Math.round(wide / 0.034)), y + high * 0.93, 0.0072, 8))).put(level + 1.3, p.open(shift(wall, 0.07)), [[[x - w * 1.09, y + high * 0.98], [x + w * 1.09, y + high * 0.98], [x + w * 1.08, y + high * 1.1], [x + w * 0.4, y + high * 1.12], [x - w * 0.5, y + high * 1.1], [x - w * 1.08, y + high * 1.115]]], { part: 'houses' });
        // On the roof lies what has to dry: apricots, hay, a carpet.
        const kind = Math.floor(d() * 3);
        if (!snow) { if (kind === 0) p.put(level + 1.5, '#d98a3a', [[...line(12, (t) => [x + (t - 0.5) * wide * 0.5, y + high * 1.1 + 0.012 * Math.sin(t * Math.PI)] as [number, number])]]); else if (kind === 1) p.put(level + 1.2, '#d3b25a', [bush(d, x + w * 0.3, y + high * 1.16, wide * 0.15, 8, 0.72)]); else p.put(level + 1.6, '#a8322d', [box(x - w * 0.35, y + high * 0.72, wide * 0.3, high * 0.4)]).put(level + 1.8, '#e6b84a', [box(x - w * 0.35, y + high * 0.76, wide * 0.3, 0.006), box(x - w * 0.35, y + high * 0.84, wide * 0.3, 0.004), star(x - w * 0.35, y + high * 0.95, wide * 0.05, 4, 0.5)], { thick: 0.0015 }); }
      }
    };
    const doors = ['#3f7f8a', '#4f7a52', '#5f7fae', '#a8543c'];
    const first = Math.floor(d() * 5);
    /** A step of the slope: a wall of loose stones with green on top. */
    const terrace0 = (p: Pile, from: number, to: number, y: number, high: number, level: number) => {
      const stone = '#a39884';
      p.put(level, stone, [[[from, 0], [to, 0], ...line(20, (t) => [mix(to, from, t), y + 0.004 * Math.sin(t * 27)] as [number, number])]]).put(level + 0.3, shift(stone, 0.07), count(Math.round((to - from) * 34), () => { const r = between(d, 0.011, 0.02); return bush(d, between(d, from + 0.02, to - 0.02), y - between(d, 0.014, high), r, 5, 0.6); }), { thick: 0.003 }).put(level + 0.6, p.open('#8fa862'), [[...line(30, (t) => [mix(from, to, t), y - 0.008 - 0.006 * Math.abs(Math.sin(t * 40))] as [number, number]), ...line(30, (t) => [mix(to, from, t), y + 0.012 + 0.008 * Math.abs(Math.sin(t * 37))] as [number, number])]]);
    };
    const poplar = (p: Pile, x: number, y: number, high: number, level: number) => { const c = snow ? '#8a8a7c' : '#8fa653'; p.put(level, '#7a6450', [box(x, y - 0.02, high * 0.03, high * 0.3)]).put(level + 0.2, c, [bend(x, y, high, 1)]).put(level + 0.5, shift(c, 0.08), [bend(x - high * 0.015, y + high * 0.12, high * 0.76, 0.6)], { thick: 0.004 }); };
    const bend = (x: number, y: number, high: number, wide: number): Ring => { const half = (t: number) => high * 0.105 * wide * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) ** 0.7 * (0.88 + 0.12 * Math.abs(Math.sin(t * 19))); return [...line(26, (t) => [x + half(t), y + high * (0.1 + 0.9 * t)] as [number, number]), ...line(26, (t) => [x - half(1 - t), y + high * (0.1 + 0.9 * (1 - t))] as [number, number])]; };
    // Row above row up the slope.
    const upper = new Pile(making, 0.32);
    terrace0(upper, -0.93, 0.93, 0.3, 0.07, 1);
    for (const x of [-0.13, 0.36, 0.44, -0.6]) poplar(upper, s * x, 0.28, between(d, 0.26, 0.34), 0);
    croft(upper, -s * 0.36, 0.305, 0.17, 0.115, walls[first], doors[0], false, 3);
    croft(upper, s * 0.02, 0.305, 0.16, 0.105, walls[(first + 1) % 5], doors[1], true, 3);
    croft(upper, s * 0.24, 0.305, 0.17, 0.12, walls[(first + 2) % 5], doors[2], false, 3);
    croft(upper, -s * 0.78, 0.305, 0.18, 0.12, walls[(first + 3) % 5], doors[3], true, 3);
    croft(upper, s * 0.68, 0.305, 0.2, 0.115, walls[(first + 4) % 5], doors[0], false, 3);
    upper.smoke(2, 0.7, '#e6e0d4');
    const middle = new Pile(making, 0.22);
    terrace0(middle, -0.93, 0.93, 0.15, 0.07, 1);
    croft(middle, -s * 0.2, 0.155, 0.22, 0.14, walls[(first + 2) % 5], doors[3], true, 3);
    croft(middle, s * 0.12, 0.155, 0.23, 0.135, walls[(first + 3) % 5], doors[0], false, 3.2);
    croft(middle, s * 0.46, 0.155, 0.23, 0.15, walls[first], doors[1], true, 3);
    croft(middle, -s * 0.54, 0.155, 0.22, 0.14, walls[(first + 4) % 5], doors[2], false, 3.2);
    if (!snow) middle.put(6, '#7d9f56', count(9, (n) => bush(d, -0.8 + n * 0.2, 0.158, between(d, 0.018, 0.03), 7, 0.8)));
    // Below a wall with steps up through it, and the first houses close by.
    const lower = new Pile(making, 0.12);
    terrace0(lower, -0.93, -0.12, 0.075, 0.055, 1);
    terrace0(lower, 0.12, 0.93, 0.075, 0.055, 1);
    lower.put(1.4, '#b8ab94', count(5, (n) => box(0, n * 0.0155, 0.25 - n * 0.012, 0.014))).put(1.2, '#8f8472', [box(0, 0, 0.26, 0.078)]);
    croft(lower, -s * 0.73, 0.08, 0.34, 0.24, walls[(first + 1) % 5], doors[2], false, 3);
    croft(lower, s * 0.75, 0.08, 0.32, 0.22, walls[(first + 2) % 5], doors[3], true, 3);
    lower.smoke(1, 1, '#e6e0d4');
    const edge = new Pile(making, 0);
    goat(edge, -s * 0.76, 0.2, s, '#e6dcc8', 4);
    goat(edge, -s * 0.6, 0.12, -s, '#8a6a52', 5);
    // A pile of firewood, a basket and a jug of copper.
    const logs = count(5, (r) => count(6 - r, (n) => [s * (0.645 + (n + r * 0.5) * 0.0475), 0.022 + r * 0.039] as const)).flat();
    edge.put(3, '#7a5a42', logs.map(([x, y]) => circle(x, y, 0.0232, 12))).put(3.5, '#d9b582', logs.map(([x, y]) => circle(x, y, 0.0178, 12)), { thick: 0.003 }).put(3.8, '#b88f5c', logs.map(([x, y]) => ({ ring: circle(x, y, 0.0115, 10), holes: [circle(x, y, 0.0085, 10)] })), { thick: 0.0015 });
    if (snow) edge.put(4, SNOW, [bush(d, s * 0.765, 0.196, 0.05, 7, 0.4)]);
    edge.put(4.4, '#b8683a', [lathe(s * 0.565, 0, [[0.026, 0], [0.036, 0.03], [0.03, 0.055], [0.014, 0.076], [0.014, 0.092], [0.021, 0.1]])]).put(4.8, '#d9905a', [lathe(s * 0.565 - 0.012, 0.018, [[0.005, 0], [0.007, 0.018], [0.004, 0.034]])], { thick: 0.0015 }).put(4.2, '#8f4a2a', [{ ring: circle(s * 0.565 + s * 0.026, 0.064, 0.019, 14), holes: [circle(s * 0.565 + s * 0.026, 0.064, 0.0135, 12)] }]);
    edge.put(6, edge.open('#8fa05a'), [-0.9, -0.69, -0.53, 0.52, 0.61, 0.9].flatMap((x) => [1.1, 1.57, 2.0].map((a) => leafed(s * x, 0, between(d, 0.035, 0.06), a, 0.2))));
    return {
      layers: [sky, upright(-0.52, crest), upper.layer(-0.42, 82, -1), middle.layer(-0.33, 81, -1), lower.layer(-0.225, 80, -1), edge.layer(0.52)],
      ground: ground(mood, '#c2ad88', '#a89a76', 0.3, 'sand', false, [
        { colour: paper(making, '#96a566'), shapes: both.flatMap((k) => count(4, (n) => ({ ring: circle(k * between(d, 0.55, 0.92), -0.12 + n * 0.17, between(d, 0.07, 0.13), 14, 0.5) }))) },
        { colour: paper(making, '#dcc8a0'), shapes: [{ ring: [...line(20, (t) => { const z = mix(-0.22, 0.72, t); return [-0.13 - 0.24 * t + 0.03 * Math.sin(t * 7), z] as [number, number]; }), ...line(20, (t) => { const z = mix(0.72, -0.22, t); return [0.13 + 0.24 * (1 - t) + 0.03 * Math.sin((1 - t) * 7), z] as [number, number]; })] }] },
        { colour: paper(making, '#a3957e'), shapes: count(34, () => { const z = between(d, -0.2, 0.6); return { ring: circle(between(d, -0.85, 0.85), z, between(d, 0.007, 0.02), 7, 0.7) }; }) },
        { colour: paper(making, '#efe0bc'), shapes: count(14, () => ({ ring: circle(between(d, -0.24, 0.24), between(d, -0.1, 0.6), between(d, 0.016, 0.034), 8, 0.6) })) },
      ]),
      rows: rows({ back: { z: -0.27, on: () => 0.16, far: 0.24, tall: 0.18 }, middle: { z: -0.07 }, air: { on: () => 0.98 } }),
      fire: glow(mood, 0, 0.42, 0.02, 0.42),
    };
  },
};

/* ---- A school yard ---- */

const schoolYard: Place = {
  when: 'the yard of a school: a brick building with a bell tower and high windows, a chestnut tree, a wall, hopscotch chalked on the ground, satchels on a heap; children among each other, bullying, a first day, saying goodbye; no slides or swings (those are in "playground") and no smiling sun',
  make: (making) => {
    const { d, mood } = making;
    const s = side(d);
    const snow = mood.weather === 'snow';
    const town = new Pile(making, 0.6);
    street(town, { walls: ['#a87a5c', '#b8926c'], roofs: ['#66636e'], trim: '#ead9b8', doors: ['#4f6a66'], tops: ['eaves', 'gable'], pane: 'cross', bricks: 0 }, -0.92, 0.92, { floors: [2, 3], floor: 0.135, wide: [0.15, 0.2], fine: false });
    town.put(8, '#6f9064', count(9, (n) => bush(d, -0.88 + n * 0.22, 0.1, between(d, 0.08, 0.13), 8)).map((r) => r.map(([x, y]) => [Math.max(-0.95, Math.min(0.95, x)), Math.max(0, y)] as const)));
    // The school itself: a middle with a gable, a bell in its tower, and two long wings.
    const p = new Pile(making, 0.24);
    const brick = pickOf(d, ['#b0583f', '#a34e3c', '#b86a48']);
    const trim = '#f0e2c4';
    const slate = p.open('#525a68');
    const panes: Ring[] = [];
    const window0 = (x: number, y: number, w: number, h: number, round = false) => {
      const q = round ? arch(x, y, w, h, 12) : box(x, y, w, h);
      panes.push(q);
      p.put(0, GLASS, [box(x, y, w, h)]);
      const burns = p.home(0.6);
      if (burns) p.lit([box(x, y, w, h)], 1, '#ffdc95');
      else if (d() < 0.4) p.put(1.2, '#eadcc0', [box(x, y + h * 0.62, w, h * 0.38)], { thick: 0.003 });
      p.put(3, trim, [{ ring: round ? arch(x, y - 0.006, w + 0.022, h + 0.016, 12) : box(x, y - 0.006, w + 0.02, h + 0.018), holes: [q] }, box(x, y - 0.012, w + 0.036, 0.011)]); p.put(1.8, burns && p.night ? '#8a6a4c' : trim, [...count(2, (n) => box(x + (n - 0.5) * w * 0.34, y, 0.0048, h)), ...count(3, (n) => box(x, y + ((n + 1) * h) / 4, w, n === 1 ? 0.006 : 0.004))], { thick: 0.003 });
    };
    for (const k of both) {
      for (const n of [0, 1, 2]) { window0(k * (0.27 + n * 0.13), 0.075, 0.086, 0.135); window0(k * (0.27 + n * 0.13), 0.285, 0.086, 0.12); }
    }
    window0(0, 0.29, 0.12, 0.165, true);
    for (const k of both) window0(k * 0.115, 0.075, 0.05, 0.12);
    const h = 0.43;
    p.put(2, brick, [{ ring: [[-0.61, 0], [0.61, 0], [0.61, h], [0.19, h], [0.19, h + 0.03], [0, h + 0.2], [-0.19, h + 0.03], [-0.19, h], [-0.61, h]], holes: panes }]);
    p.put(2.4, shift(brick, -0.07), count(60, () => { const [x, y] = [between(d, -0.58, 0.58), between(d, 0.06, h - 0.04)]; return panes.some((q) => { const xs = q.map(([a]) => a); const ys = q.map(([, b]) => b); return x > Math.min(...xs) - 0.04 && x < Math.max(...xs) + 0.04 && y > Math.min(...ys) - 0.03 && y < Math.max(...ys) + 0.03; }) ? box(x, 0.02, 0.001, 0.001) : box(x, y, 0.03, 0.0095); }), { thick: 0.0015 });
    p.put(3, trim, [box(0, 0.245, 1.22, 0.012), ...both.map((k) => box(k * 0.4, h - 0.012, 0.42, 0.016)), ...both.map((k) => box(k * 0.19, 0, 0.018, h + 0.03)), ...both.map((k) => box(k * 0.602, 0, 0.018, h))]).put(3, '#8d8478', [box(0, 0, 1.23, 0.045)]);
    p.put(4, slate, both.map((k) => [[k * 0.17, h], [k * 0.635, h], [k * 0.58, h + 0.115], [k * 0.13, h + 0.115]] as Ring)).put(4.4, shift(slate, -0.07), both.flatMap((k) => count(3, (r) => box(k * 0.385, h + 0.026 + r * 0.03, 0.43 - r * 0.03, 0.004))), { thick: 0.0015 });
    p.put(5, trim, both.map((k) => [[k * 0.215, h + 0.012], [k * 0.215, h + 0.042], [0, h + 0.235], [0, h + 0.2]] as Ring)).put(5, slate, both.map((k) => [[k * 0.225, h + 0.032], [k * 0.225, h + 0.05], [0, h + 0.252], [0, h + 0.23]] as Ring));
    // Doors under an arch, up two steps, with a lamp.
    p.put(3.6, trim, [{ ring: arch(0, 0, 0.148, 0.235, 14), holes: [arch(0, 0.02, 0.108, 0.196, 14)] }]).lit([arch(0, 0.13, 0.108, 0.086, 14)], 3, '#ffd690').put(4, '#2f5f5a', [box(0, 0.03, 0.108, 0.112)]).put(4.4, '#4a7f78', both.flatMap((k) => [box(k * 0.027, 0.042, 0.038, 0.036), box(k * 0.027, 0.088, 0.038, 0.044)]), { thick: 0.003 }).put(4.6, '#d3a13a', both.map((k) => circle(k * 0.0085, 0.084, 0.004, 7)), { thick: 0.002 }).put(5, '#c4b89f', [box(0, 0, 0.2, 0.017), box(0, 0.016, 0.16, 0.016)]);
    // It is a quarter past nine. (What stands in the crease lies low, or both halves of the sheet would show it.)
    p.put(2.1, '#3f4048', [circle(0, h + 0.108, 0.043, 28)], { thick: 0.004 }).put(2.2, '#f6ecd2', [circle(0, h + 0.108, 0.036, 28)], { thick: 0.003 }).put(2.3, '#3f4048', [box(0.013, h + 0.106, 0.03, 0.0045), box(-0.01, h + 0.1055, 0.02, 0.0055), ...count(12, (n) => n).filter((n) => n % 6).map((n) => circle(Math.sin((n * Math.PI) / 6) * 0.029, h + 0.108 + Math.cos((n * Math.PI) / 6) * 0.029, 0.0026, 6))], { thick: 0.002 });
    // The tower with its bell.
    const ty = h + 0.215;
    p.put(0.6, trim, [{ ring: box(0, ty - 0.03, 0.094, 0.15), holes: [arch(0, ty + 0.012, 0.056, 0.09, 10)] }, box(0, ty + 0.112, 0.118, 0.012), box(0, ty - 0.006, 0.108, 0.01)], { part: 'tower' }).put(0.05, '#4a4650', [box(0, ty, 0.07, 0.11)], { part: 'tower', thick: 0.003 }).put(0.3, '#d3a13a', [lathe(0, ty + 0.03, [[0.0225, 0], [0.018, 0.008], [0.0135, 0.034], [0.006, 0.044], [0, 0.048]]), circle(0, ty + 0.027, 0.0065, 9)], { part: 'bell', thick: 0.003, move: { how: 'rock', far: 0.12, takes: 2.4, about: [0, ty + 0.085] } });
    p.put(0.9, slate, [[[-0.066, ty + 0.122], [0.066, ty + 0.122], [0.022, ty + 0.2], [0, ty + 0.27], [-0.022, ty + 0.2]]], { part: 'tower' }).put(0.2, '#d3a13a', [box(0, ty + 0.255, 0.0045, 0.062), [[0.002, ty + 0.302], [0.034, ty + 0.294], [0.002, ty + 0.284]], circle(0, ty + 0.275, 0.007, 9)], { part: 'vane', thick: 0.003 });
    for (const k of both) { p.put(3.4, brick, [box(k * 0.45, h + 0.08, 0.05, 0.1)]).put(3.8, trim, [box(k * 0.45, h + 0.175, 0.062, 0.011)]).put(3.6, '#b9684a', [-0.012, 0.012].map((u) => box(k * 0.45 + u, h + 0.185, 0.015, 0.024))); p.chimneys.push([k * 0.45, h + 0.21]); }
    p.smoke(1, 0.8);
    // The wall round the yard, with railings and the gate.
    const wall = new Pile(making, 0.12);
    for (const k of both) {
      const [a, b] = k > 0 ? [0.6, 0.93] : [-0.93, -0.6];
      blocks(wall, a, b, 0.13, shift(brick, 0.02));
      wall.put(4, trim, [box((a + b) / 2, 0.128, b - a + 0.01, 0.014)]);
      railing(wall, a + 0.01, b - 0.01, 0.142, 0.13, 0.021, 4, '#3f5a56', 0.005);
      wall.put(5, trim, [box(k * 0.6, 0, 0.05, 0.3), box(k * 0.6, 0.298, 0.066, 0.016), circle(k * 0.6, 0.336, 0.024, 14)]);
    }
    prop(wall, 'bicycle', -s * 0.77, 0, 0.17, { way: s, level: 6 });
    const near = new Pile(making, 0.05);
    const green = pickOf(d, ['#6f9a4c', '#c0913f', '#7fa356']);
    tree(near, s * 0.8, 0, 0.72, green, 3);
    if (!snow) near.put(7, '#f3e4c8', count(9, () => { const [g, q] = [d() * 6.28, 0.15 * Math.sqrt(d())]; return lathe(s * 0.79 + Math.cos(g) * q, 0.5 + Math.sin(g) * q, [[0.012, 0], [0.013, 0.008], [0.006, 0.026], [0, 0.036]]); }), { part: 'trees', thick: 0.004 });
    // A bench round the trunk.
    near.put(8, '#8a5e42', [box(s * 0.8, 0.07, 0.25, 0.015), box(s * 0.8, 0.046, 0.25, 0.009), ...[-0.105, 0, 0.105].map((u) => box(s * 0.8 + u, 0, 0.013, 0.07))]);
    const edge = new Pile(making, 0);
    prop(edge, 'backpack', -s * 0.72, 0, 0.14, { level: 3 });
    /** A satchel of leather with two buckles. */
    const satchel = (x: number, y: number, w: number, c: string, lean: number, level: number) => {
      const at = (all: readonly Spot[]): Ring => all.map(([u, v]) => [x + (u * Math.cos(lean) - v * Math.sin(lean)) * w, Math.max(0, y + (u * Math.sin(lean) + v * Math.cos(lean)) * w)] as const);
      edge.put(level, shift(c, -0.08), [{ ring: at([[-0.2, 0.66], [-0.2, 0.84], [0.2, 0.84], [0.2, 0.66]]), holes: [at([[-0.13, 0.66], [-0.13, 0.77], [0.13, 0.77], [0.13, 0.66]])] }, at([[-0.5, 0], [0.5, 0], [0.5, 0.66], [-0.5, 0.66]])]).put(level + 0.4, c, [at([[-0.52, 0.28], [-0.4, 0.22], [0.4, 0.22], [0.52, 0.28], [0.52, 0.72], [-0.52, 0.72]])]).put(level + 0.8, shift(c, -0.12), [-0.28, 0.28].map((u) => at([[u - 0.05, 0.12], [u + 0.05, 0.12], [u + 0.05, 0.7], [u - 0.05, 0.7]])), { thick: 0.003 }).put(level + 1.1, '#d3a13a', [-0.28, 0.28].map((u) => ({ ring: at([[u - 0.085, 0.17], [u + 0.085, 0.17], [u + 0.085, 0.3], [u - 0.085, 0.3]]), holes: [at([[u - 0.045, 0.21], [u + 0.045, 0.21], [u + 0.045, 0.26], [u - 0.045, 0.26]])] })), { thick: 0.002 });
    };
    satchel(-s * 0.85, 0, 0.135, '#a8693a', s * 0.08, 4);
    satchel(-s * 0.58, 0, 0.12, '#8a3f38', -s * 0.2, 5);
    prop(edge, 'football', s * 0.58, 0, 0.085, { level: 4 });
    if (!snow) edge.put(5, green === '#c0913f' ? '#c0913f' : '#8a9a4c', count(11, () => leafed(s * between(d, 0.62, 0.92), 0.004, between(d, 0.03, 0.05), between(d, 0.1, 3), 0.5)));
    prop(edge, 'book', s * 0.8, 0, 0.09, { level: 3, lean: s * 0.12 });
    const chalked = (c: string, shapes: Ring[]): Flat => ({ colour: mood.tone(c, 0.02).top, shapes: shapes.map((ring) => ({ ring })) });
    const hs = 0.082;
    // Hopscotch: one, one, two, one, two, and heaven at the end.
    const squares: Spot[] = [[0, 0], [0, 1], [-0.5, 2], [0.5, 2], [0, 3], [-0.5, 4], [0.5, 4]];
    const frame = (x: number, z: number, w: number, deep: number): Ring[] => [box(x, z, w, 0.007), box(x, z + deep, w, 0.007), box(x - w / 2, z, 0.0075, deep + 0.007), box(x + w / 2, z, 0.0075, deep + 0.007)];
    return {
      layers: [heaven(making, { clouds: mood.weather === 'clear' ? 2 : 4 }), town.layer(-0.52), p.layer(-0.37, 81, -1), wall.layer(-0.22, 80, -1), near.layer(0.05), edge.layer(0.52)],
      ground: ground(mood, '#8f8c8c', '#8a8684', 0.3, undefined, false, [
        { colour: paper(making, '#9a9694'), shapes: count(26, () => ({ ring: circle(between(d, -0.95, 0.95), between(d, -0.3, 0.6), between(d, 0.05, 0.14), 14, 0.5) })) }, { colour: thin(paper(making, '#6f6c70'), 0.5), shapes: count(60, () => ({ ring: circle(between(d, -0.95, 0.95), between(d, -0.3, 0.6), between(d, 0.003, 0.007), 6, 0.7) })) },
        ...(snow ? [] : [
          chalked('#fbf4e2', squares.flatMap(([u, v]) => frame(u * hs * 1.35, 0.52 - (v + 1) * hs, hs * 1.35, hs))), chalked('#f0b8b0', [rope(line(20, (t) => [hs * 1.35 * Math.cos(t * Math.PI), 0.52 - 5 * hs - hs * 0.98 * Math.sin(t * Math.PI)] as [number, number]), 0.008)]),
          chalked('#fbf4e2', [[box(0, 0.52 - hs * 0.8, 0.008, hs * 0.6)], [rope([[-0.018, 0.52 - hs * 1.75], [0.012, 0.52 - hs * 1.78], [0.014, 0.52 - hs * 1.6], [-0.016, 0.52 - hs * 1.25], [0.018, 0.52 - hs * 1.24]], 0.007)]].flat()), chalked('#a8cfe0', [star(0, 0.52 - 5.45 * hs, 0.026, 5, 0.45), circle(hs * 0.67, 0.52 - 2.4 * hs, 0.016, 12)]),
        ]),
        ...pools(mood, [[0, -0.28]], 0.22),
      ]),
      rows: rows({ back: { z: -0.27 }, middle: { z: -0.06 }, air: { on: () => 0.94 } }),
      fire: glow(mood, 0, 0.4, 0.05, 0.4),
      falls: mood.falls ?? (green === '#c0913f' ? 'leaves' : undefined),
    };
  },
};

/** Thin pieces (stripes, slates, stones in a wall) lie on top of the sheet beneath them, not sunk into it: whoever would be hidden comes up as far as it takes. */
function settled(layers: Layer[]): Layer[] {
  const within = (x: number, y: number, ring: Ring) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [[a, b], [p, q]] = [ring[i], ring[j]]; if (b > y !== q > y && x < ((p - a) * (y - b)) / (q - b) + a) odd = !odd; } return odd; };
  return layers.map((layer) => {
    const under: { shapes: { ring: Ring; holes: readonly Ring[]; at: number[] }[]; face: number }[] = [];
    const cards = new Map<Card, Card>();
    for (const c of [...layer.cards].sort((a, b) => (a.lift ?? 0) - (b.lift ?? 0))) {
      const thick = c.thick ?? THICK;
      let face = (c.lift ?? 0) + thick;
      const spots = c.shapes.flatMap(({ ring, holes }) => {
        const [x, y] = [0, 1].map((k) => ring.reduce((t, p) => t + p[k], 0) / ring.length);
        const some = ring.filter((_, n) => n % Math.ceil(ring.length / 8) === 0).map(([a, b]) => [a + (x - a) * 0.08, b + (y - b) * 0.08] as const);
        return holes?.length ? some : [[x, y] as const, ...some];
      });
      const [left, right] = [Math.min(...spots.map(([x]) => x)), Math.max(...spots.map(([x]) => x))];
      // The sky behind a place is one sheet, whatever lies upon it.
      if (layer.z > -0.58 || (c.lift ?? 0) > 0.033) for (const u of under) if (u.face + 0.0007 > face && u.shapes.some((s) => s.at[0] < right && s.at[1] > left && spots.some(([x, y]) => x > s.at[0] && x < s.at[1] && y > s.at[2] && y < s.at[3] && within(x, y, s.ring) && !s.holes.some((h) => within(x, y, h))))) face = u.face + 0.0007;
      under.push({ face, shapes: c.shapes.map(({ ring, holes = [] }) => ({ ring, holes, at: [Math.min(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[1]))] })) });
      cards.set(c, { ...c, lift: face - thick });
    }
    return { ...layer, cards: layer.cards.map((c) => cards.get(c)!) };
  });
}
export const finished = (place: Place): Place => ({ ...place, make: (making) => { const made = place.make(making); return { ...made, layers: settled(made.layers) }; } });

export const ABROAD: Record<string, Place> = Object.fromEntries(Object.entries({
  london, paris, 'cape town': capeTown, township, 'indian street': indianStreet, capitol, 'japanese garden': japaneseGarden, 'mountain village': mountainVillage,
  stream, 'cliff top': cliffTop, pier, 'open sky': openSky, 'dry plain': dryPlain, ranch, allotment, 'school yard': schoolYard, 'under a window': underAWindow, barricade,
}).map(([name, place]) => [name, finished(place)]));
