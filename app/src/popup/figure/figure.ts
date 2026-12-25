/** Somebody cut from paper: who, what they do, what they have on and what is in their hands. */
import { blend, lightOf } from '../colour';
import type { Outline, Ring } from '../cut';
import type { Dice } from '../draw';
import type { Colour, Someone } from '../recipe';
import { bodyOf, buildOf, type Arm, type Point } from './body';
import { leg, sleeve, torso, wristHand, type Outfit } from './clothes';
import { WARDROBE, type Worn } from './wardrobe';
import { EXTRAS } from './extras';
import { furniture } from './furniture';
import { face, HAIR, HATS, ON_FACE, underHat, type Profile } from './heads';
import { HELD, type Held } from './held';
import { KINDS, type Kind } from './kinds';
import { POSES, type Pose, type Spot } from './pose';
import { boxOf, Pen, sheetsOf, turned, type Turn } from './shape';

export { HELD, KINDS, POSES };

export interface Told {
  does?: string;
  holds?: string;
  looks?: string[];
  colour?: Colour;
  skin?: Someone['skin'];
}
/** Something from the things that somebody carries: its shapes with y down, 0,0 where the hands are. */
export type Carried = { of: `#${string}`; ring: Ring; holes?: Ring[] }[];
export interface Figure {
  /** 600 is as high as they stand; 0,0 is between the feet on the ground, y goes up. */
  leaves: { colour: string; shapes: Outline[] }[];
  wide: number;
  left: number;
  top: number;
  /** Next to a grown-up. */
  high: number;
}

export const PAINT: Record<Colour, `#${string}`> = {
  red: '#a8322d', orange: '#cf6a2a', gold: '#c8922e', yellow: '#dfae3d', green: '#3f6b43', teal: '#2c6f73', blue: '#2f5489', purple: '#64417f', pink: '#c9718a', brown: '#6d432b', black: '#262631', grey: '#6d7078', white: '#efe5d2',
};
export const SHOW: Colour[] = ['red', 'blue', 'brown', 'teal', 'purple', 'gold', 'green'];
const SKIN = { light: '#e7bd9a', brown: '#a9714a', dark: '#6b4330' };
export const PAPER = '#f6e8cb';
export const HAIR_COLOURS: Record<string, string> = { black: '#231d20', brown: '#5a3520', blond: '#d1a552', red: '#a4532a', grey: '#a29d98', white: '#efe9dc', dark: '#3b2519' };
/** Words for what somebody looks like, next to the hats, the beards and the clothes. */
const SHAPES: Record<string, string> = { 'short hair': 'short', 'parted hair': 'parted', curls: 'curls', 'tousled hair': 'tousled', afro: 'afro', balding: 'balding', bald: 'bald', bob: 'bob', 'long hair': 'long', 'loose hair': 'loose', bun: 'bun', 'low bun': 'low bun', plaits: 'plaits', ponytail: 'ponytail', 'pinned up hair': 'pinned up' };
const MORE = ['stout', 'thin', 'tall', 'small', 'hooked nose'] as const;
export const LOOKS = [...Object.keys(SHAPES), ...Object.keys(HAIR_COLOURS).filter((c) => c !== 'dark').map((c) => `${c} hair`), ...Object.keys(ON_FACE), ...Object.keys(HATS), ...Object.keys(EXTRAS), ...MORE, ...Object.keys(WARDROBE)];

const one = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];

/** `d` is of the person: the same one every time. `now` is of the scene. */
export function figureOf(kind: string, told: Told, d: Dice, now: Dice, carried?: Carried): Figure {
  if (kind in GROUPS) return together(kind, told, now);
  const k = KINDS[kind];
  const her = !!k.her;
  const own = (k.looks ?? []).map((row) => one(d, row)).filter(Boolean);
  const usual = one(d, k.wears);
  const [style, shade, held, does] = [one(d, her ? ['bob', 'long', 'bun'] : ['short', 'parted']), one(d, ['brown', 'dark', 'black', 'brown', 'blond', 'dark', 'red']), one(d, k.holds ?? ['']), one(now, k.does ?? Object.keys(POSES).filter((p) => POSES[p].plain))];
  const cloth = SHOW[Math.floor(d() * SHOW.length)];
  const skin = told.skin ?? k.skin ?? 'light';
  const said = (told.looks ?? []).map((l) => l.toLowerCase());
  const looks = [...said, ...own.filter((l) => !clash(l, said))];
  const has = (w: string) => looks.includes(w);
  const outfit = WARDROBE[(said.find((l) => l in WARDROBE) as Worn | undefined) ?? usual] as Outfit;
  const hair = looks.map((l) => SHAPES[l]).find(Boolean) ?? style;
  const colour = HAIR_COLOURS[looks.map((l) => l.replace(/ hair$/, '')).find((l) => l in HAIR_COLOURS) ?? (skin === 'light' ? shade : 'black')];
  const hats = looks.filter((l) => l in HATS);
  const pose = POSES[told.does ?? ''] ?? POSES[does];
  const thing: Held | undefined = carried ? { hand: 'near', near: [12, 80], far: [38, 82], draw: (p) => { p.pieces.push(...carried.map((c) => { const [t] = p.here(); return { ...c, ring: moved(c.ring, t), holes: c.holes?.map((h) => moved(h, t)) }; })); } } : HELD[told.holds ?? (told.does && pose.busy ? '' : held)];

  const build = buildOf(k.age, her, has('stout') ? 1 : has('thin') ? -0.7 : (d() - 0.5) * 0.4);
  build.high *= (k.high ?? 1) * (has('tall') ? 1.1 : has('small') ? 0.86 : 0.98 + d() * 0.05);
  const set: Pose = { ...pose };
  if (thing && !pose.busy) {
    if (thing.near) set.near = thing.near;
    if (thing.far) set.far = thing.far;
    if (pose.lean && Math.abs(pose.lean) > 20) for (const side of ['near', 'far'] as const) if (thing[side]) set[side] = pose[side];
    set.hands = [thing.near || thing.hand === 'near' ? 'fist' : (pose.hands?.[0] ?? 'open'), thing.far || thing.hand === 'far' ? 'fist' : (pose.hands?.[1] ?? 'open')];
  }
  const b = bodyOf(build, set, her);
  const ground = Math.max(b.legs[0].ankle[1] + 14, b.legs[1].ankle[1] + 14, b.legs[0].knee[1] + 21, b.legs[1].knee[1] + 21, set.seat ? -999 : 27, set.seat === 'bed' ? 136 : -999);
  const grip = (a: Arm): Point => [a.wrist[0] + Math.sin((a.bend[1] * Math.PI) / 180) * 9, a.wrist[1] + Math.cos((a.bend[1] * Math.PI) / 180) * 9];
  const holder = thing && (thing.hand ?? 'far');
  if (thing?.also && holder === 'far') reach(b.near, turnedPoint(grip(b.far), thing.also), build);
  if (thing?.also && holder === 'near') reach(b.far, turnedPoint(grip(b.near), thing.also), build);

  const touch = [...(set.touch ?? [undefined, undefined])];
  if (thing?.touch && !pose.busy) touch[holder === 'near' ? 0 : 1] = thing.touch;
  touch.forEach((spot, n) => {
    if (!spot) return;
    const [{ x, y }] = turned([{ x: SPOTS[spot][0] + (n ? 5 : 0), y: SPOTS[spot][1] }], b.head);
    reach(n ? b.far : b.near, [x, y], build);
  });

  const pen = new Pen();
  const hold = (p: Pen) => {
    if (!thing) return;
    const a = holder === 'near' ? b.near : b.far;
    const [x, y] = grip(a);
    p.at({ x, y, rot: thing.turns ? -a.bend[1] : 0 }, (q) => thing.draw(q, ground - y));
  };
  const extras = looks.filter((l) => l in EXTRAS).map((l) => EXTRAS[l]);
  for (const e of extras) e.under?.(pen, b);
  furniture(pen, set, b, ground, 'behind');
  sleeve(pen, b, b.far, outfit, false);
  if (holder === 'far' && !inFront(b.far)) hold(pen);
  wristHand(pen, b, b.far, false);
  if (set.seat !== 'bed') { leg(pen, b, 1, outfit); leg(pen, b, 0, outfit); }
  pen.at(b.head, (p) => { if (hair in HAIR) HAIR[hair].under?.(p); face(p, profile(k, her, has)); });
  torso(pen, b, set.seat === 'bed' ? { ...outfit, skirt: undefined, over: undefined } : outfit);
  furniture(pen, set, b, ground, 'over');
  for (const e of extras) e.on?.(pen, b);
  pen.at(b.head, (p) => {
    for (const l of looks) ON_FACE[l]?.(p);
    const hides = hats.some((h) => HATS[h].hides === 'all') ? 'all' : hats.some((h) => HATS[h].hides === 'top') ? 'top' : 'none';
    if (hides === 'none') HAIR[hair]?.on?.(p);
    if (hides === 'top') underHat(hair)?.(p);
    for (const h of hats) HATS[h].draw(p);
  });
  for (const e of extras) e.last?.(pen, b);
  if (holder === 'far' && inFront(b.far)) { hold(pen); wristHand(pen, b, b.far, false); }
  sleeve(pen, b, b.near, outfit, true);
  if (holder === 'near') hold(pen);
  wristHand(pen, b, b.near, true);

  let { pieces } = pen;
  if (set.rot) pieces = pieces.map((p) => ({ ...p, ring: turned(p.ring.map(([x, y]) => ({ x, y })), { rot: set.rot }).map(({ x, y }) => [x, y] as const), holes: p.holes?.map((h) => turned(h.map(([x, y]) => ({ x, y })), { rot: set.rot }).map(({ x, y }) => [x, y] as const)) }));
  const box = boxOf(pieces);
  const foot = (set.rot ? box.bottom : ground) + (set.up ?? 0);
  const middle = set.rot || set.seat || Math.abs(set.lean ?? 0) > 40 ? (box.left + box.right) / 2 : (b.legs[0].ankle[0] + b.legs[1].ankle[0]) / 2;
  const at = (ring: readonly (readonly [number, number])[]) => ring.map(([x, y]) => [x - middle, foot - y] as const);
  const main = PAINT[told.colour ?? k.colour ?? cloth];
  const papers: Record<string, string> = { back: PAPER, main, second: blend(main, lightOf(main) > 0.6 ? '#4a4038' : '#f1dfbd', 0.5), skin: SKIN[skin], hair: colour, dark: '#25232d', light: '#f8efdc' };
  return {
    leaves: sheetsOf(pieces).map(({ of, shapes }) => ({ colour: papers[of] ?? of, shapes: shapes.map(({ ring, holes }) => ({ ring: at(ring), holes: holes?.map(at) })) })),
    wide: box.right - box.left, left: box.left - middle, top: foot - box.top, high: build.high,
  };
}

const moved = (ring: Ring, t: Turn): Ring => turned(ring.map(([x, y]) => ({ x, y })), t).map(({ x, y }) => [x, y] as const);
/** Several people on one card: who, how far to the side, and what they do. */
const GROUPS: Record<string, { kind: string; x: number; y?: number; flip?: boolean; told?: Told }[]> = {
  crowd: [
    { kind: 'man', x: -150, y: 26 }, { kind: 'woman', x: -20, y: 30, flip: true }, { kind: 'man', x: 110, y: 26, flip: true, told: { looks: ['felt hat'] } },
    { kind: 'old man', x: -215, y: 0 }, { kind: 'boy', x: -80, y: -4 }, { kind: 'woman', x: 40, y: 0 }, { kind: 'girl', x: 165, y: -4, flip: true },
  ],
  couple: [{ kind: 'man', x: -46, told: { does: 'standing' } }, { kind: 'woman', x: 50, flip: true, told: { does: 'talking' } }],
  'mother with child': [{ kind: 'woman', x: -60, told: { does: 'reaching out' } }, { kind: 'girl', x: 96, flip: true, told: { does: 'waving' } }],
};
export const TOGETHER = Object.keys(GROUPS);
function together(name: string, told: Told, now: Dice): Figure {
  const all = GROUPS[name].map(({ kind, x, y = 0, flip, told: own }, n) => {
    const f = figureOf(kind, { skin: told.skin, colour: n ? undefined : told.colour, ...own }, now, now);
    const at = (ring: Ring): Ring => ring.map(([a, b]) => [x + (flip ? -a : a) * f.high, y + b * f.high] as const);
    return { left: x - f.wide * f.high * 0.6, right: x + f.wide * f.high * 0.6, top: y + f.top * f.high, leaves: f.leaves.map((l) => ({ colour: l.colour, shapes: l.shapes.map((s) => ({ ring: at(s.ring), holes: s.holes?.map(at) })) })) };
  });
  const [left, right] = [Math.min(...all.map((a) => a.left)), Math.max(...all.map((a) => a.right))];
  return { leaves: all.flatMap((a) => a.leaves), wide: right - left, left, top: Math.max(...all.map((a) => a.top)), high: 1 };
}

/** Two of the same sort can't be true at once: what is said goes before what is usual. */
function clash(own: string, said: string[]): boolean {
  const sort = (l: string) => (l in SHAPES ? 'hair' : /hair$/.test(l) ? 'colour' : l in HATS && HATS[l].hides !== 'none' ? 'hat' : l in HATS ? 'hat' : /beard|moustache|sideburns/.test(l) ? 'beard' : /glasses|eye/.test(l) ? 'eyes' : /stout|thin/.test(l) ? 'build' : l);
  return said.some((s) => sort(s) === sort(own));
}
const profile = (k: Kind, her: boolean, has: (w: string) => boolean): Profile => (has('hooked nose') ? (her ? 'witch' : 'hooked') : k.age === 'child' ? 'child' : her ? 'her' : 'him');
/** Where the fingers go, on the head. */
const SPOTS: Record<Spot, Point> = { mouth: [34, 28], chin: [22, 42], eyes: [28, 0], brow: [32, -16], ear: [-8, 8] };
/** An arm that comes back over the chest. */
const inFront = (a: Arm) => a.wrist[0] < a.shoulder[0] - 10;
const turnedPoint = ([x, y]: Point, [dx, dy]: [number, number]): Point => [x + dx, y + dy];

/** The arm so bent that the hand is there, as far as it reaches. */
function reach(a: Arm, to: Point, { arm, fore }: { arm: number; fore: number }): void {
  const [dx, dy] = [to[0] - a.shoulder[0], to[1] - a.shoulder[1]];
  const far = Math.max(Math.abs(arm - fore) + 4, Math.min(arm + fore - 2, Math.hypot(dx, dy)));
  const way = Math.atan2(dx, dy);
  const inner = Math.acos(Math.max(-1, Math.min(1, (arm * arm + far * far - fore * fore) / (2 * arm * far))));
  const upper = way - inner; // the elbow hangs down
  a.elbow = [a.shoulder[0] + Math.sin(upper) * arm, a.shoulder[1] + Math.cos(upper) * arm];
  a.wrist = [a.shoulder[0] + Math.sin(way) * far, a.shoulder[1] + Math.cos(way) * far];
  const lower = Math.atan2(a.wrist[0] - a.elbow[0], a.wrist[1] - a.elbow[1]);
  const deg = 180 / Math.PI;
  a.bend = [upper * deg, lower * deg];
  a.wrist = [a.elbow[0] + Math.sin(lower) * (fore - 6), a.elbow[1] + Math.cos(lower) * (fore - 6)];
}
