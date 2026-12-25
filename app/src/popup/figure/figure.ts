/** Somebody cut from paper: who, what they do, what they have on and what is in their hands. */
import { blend, lightOf } from '../colour';
import type { Outline, Ring } from '../cut';
import type { Dice } from '../draw';
import type { Colour, Someone } from '../recipe';
import { bodyOf, buildOf, type Arm, type Build, type Point } from './body';
import { leg, sleeve, torso, wristHand, type Outfit } from './clothes';
import { wisps } from './costumes';
import { WARDROBE, type Worn } from './wardrobe';
import { EXTRAS } from './extras';
import { besideBed, furniture, seenLegs, standsOn } from './furniture';
import { face, HAIR, HATS, ON_FACE, underHat, type Profile } from './heads';
import { HELD, TOOLS, type Held } from './held';
import { KINDS, kindOf, type Kind } from './kinds';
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

/** What they always have in their hands; what they only have now and then goes by the dice, or stays away when it is said how they are. */
function sure(all: string[] = [''], said: boolean, d: Dice): string {
  const it = one(d, all);
  return said && all.includes('') ? '' : it;
}
const one = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];

/** `d` is of the person: the same one every time. `now` is of the scene. */
export function figureOf(kind: string, told: Told, d: Dice, now: Dice, carried?: Carried): Figure {
  if (kind in GROUPS) return together(kind, told, now);
  const said = (told.looks ?? []).map((l) => l.toLowerCase());
  const k = kindOf(kind, said);
  const her = !!k.her;
  // What is only there by chance (a beard, glasses) stays away once somebody has said what they look like.
  const own = (k.looks ?? []).map((row) => { const l = one(d, row); return said.length && row.includes('') ? '' : l; }).filter(Boolean);
  const usual = one(d, k.wears);
  const [style, shade, held, does] = [one(d, her ? ['bob', 'long', 'bun'] : ['short', 'parted']), one(d, ['brown', 'dark', 'black', 'brown', 'blond', 'dark', 'red']), sure(k.holds, !!said.length || !!told.holds, d), one(now, k.does ?? Object.keys(POSES).filter((p) => POSES[p].plain))];
  const cloth = SHOW[Math.floor(d() * SHOW.length)];
  const skin = told.skin ?? k.skin ?? 'light';
  // Whoever looks out through a telescope has no hand left for the sun.
  const pose = told.does === 'looking out' && HELD[told.holds ?? '']?.touch === 'eyes' ? { ...POSES.standing, lean: 5 } : (POSES[told.does ?? ''] ?? POSES[does]);
  // Nobody lies in bed with a hat and a coat on.
  const abed = pose.seat === 'bed';
  const looks = [...said, ...own.filter((l) => !clash(l, said) && !(abed && (l in HATS || l in EXTRAS)))];
  const has = (w: string) => looks.includes(w);
  const worn = (said.find((l) => l in WARDROBE) as Worn | undefined) ?? (abed ? 'nightshirt' : usual);
  const outfit = WARDROBE[worn === 'armour' ? (k.armour ?? worn) : worn] as Outfit;
  const hair = looks.map((l) => SHAPES[l]).find(Boolean) ?? style;
  const colour = HAIR_COLOURS[looks.map((l) => l.replace(/ hair$/, '')).find((l) => l in HAIR_COLOURS) ?? (skin === 'light' ? shade : 'black')];
  const hats = looks.filter((l) => l in HATS);
  const asked: Held | undefined = carried ? { hand: 'near', near: [12, 80], far: [38, 82], draw: (p) => { p.pieces.push(...carried.map((c) => { const [t] = p.here(); return { ...c, ring: moved(c.ring, t), holes: c.holes?.map((h) => moved(h, t)) }; })); } } : pose.full ? undefined : told.holds ? HELD[told.holds] : pose.takes ? (HELD[pose.takes] ?? TOOLS[pose.takes]) : abed || (pose.rot ?? 0) < -60 || (told.does && (pose.busy || (!pose.plain && (held === 'walking stick' ? pose.seat !== 'chair' : pose.seat === 'horse' || pose.seat === 'bed')))) ? undefined : HELD[held];

  const [round, large] = [(d() - 0.5) * 0.4, 0.98 + d() * 0.05];
  const build = buildOf(k.age, her, has('stout') ? 1 : has('thin') ? -0.7 : round);
  for (const [part, by] of Object.entries(k.build ?? {})) build[part as keyof Build] *= by;
  build.high *= (k.high ?? 1) * (has('tall') ? 1.1 : has('small') ? 0.86 : large);
  const thing = asked?.hangs && pose.low ? { ...asked, hand: 'near' as const, near: asked.far ?? asked.near, far: undefined } : asked;
  const set: Pose = { ...pose };
  if (thing && pose.own) set.hands = (pose.hand ?? thing.hand) === 'near' && thing.long !== 'up' ? ['fist', pose.hands?.[1] ?? 'open'] : [pose.hands?.[0] ?? 'open', 'fist'];
  if (thing && !pose.busy && !pose.own) {
    if (thing.near) set.near = thing.near;
    if (thing.far) set.far = thing.far;
    if (thing.seated && set.seat) set[thing.hand ?? 'far'] = thing.seated;
    if (pose.lean && Math.abs(pose.lean) > 20) for (const side of ['near', 'far'] as const) if (thing[side]) set[side] = pose[side];
    if (pose.holding) for (const [n, side] of (['near', 'far'] as const).entries()) if (thing[side] || (thing.hand ?? 'far') === side) set[side] = pose.holding[n];
    if (pose.touch) set.touch = [thing.near || thing.hand === 'near' ? undefined : pose.touch[0], thing.far || (thing.hand ?? 'far') === 'far' ? undefined : pose.touch[1]];
    set.hands = [thing.near || thing.hand === 'near' ? 'fist' : (pose.hands?.[0] ?? 'open'), thing.far || thing.hand === 'far' ? 'fist' : (pose.hands?.[1] ?? 'open')];
  }
  if (thing?.bows && !pose.busy && !(pose.head && pose.head > 4)) set.head = (pose.head ?? 0) + thing.bows;
  const b = bodyOf(build, set, her);
  const ground = standsOn(set, b);
  const wayOf = (a: Arm) => set.turn?.[a === b.near ? 0 : 1] ?? a.bend[1];
  const grip = (a: Arm): Point => [a.wrist[0] + Math.sin((wayOf(a) * Math.PI) / 180) * 9, a.wrist[1] + Math.cos((wayOf(a) * Math.PI) / 180) * 9];
  // A flag is what one waves with.
  const holder = thing && (thing.long === 'up' && pose.own ? 'far' : (pose.hand ?? thing.hand ?? 'far'));
  const holding = holder === 'near' ? b.near : b.far;

  const touch = [...(set.touch ?? [undefined, undefined])];
  if (thing?.touch && !pose.busy) touch[holder === 'near' ? 0 : 1] = thing.touch;
  touch.forEach((spot, n) => {
    if (!spot) return;
    const k = build.torso / 196;
    const [{ x, y }] = typeof spot === 'string' ? turned([{ x: SPOTS[spot][0] + (n ? 5 : 0), y: SPOTS[spot][1] }], b.head) : [{ x: spot[0] * k, y: spot[1] * k }];
    reach(n ? b.far : b.near, [x, y], n && set.short ? { arm: build.arm * 0.66, fore: build.fore * 0.72 } : build, set.raised?.[n] ?? (spot === 'ear' && !n));
  });
  if (thing?.also && !set.works && !pose.busy && holder === 'far') reach(b.near, turnedPoint(grip(b.far), thing.also), build);
  if (thing?.also && !set.works && !pose.busy && holder === 'near') reach(b.far, turnedPoint(grip(b.near), thing.also), build);
  set.floor?.forEach((x, n) => { const a = n ? b.far : b.near; if (x !== undefined) reach(a, [a.shoulder[0] + x, ground - 14], build); });
  // What is too tall to hang from the hand stands on the ground.
  const lap = -22 - (thing?.hangs ?? 0);
  if (thing?.hangs && set.seat && set.seat !== 'bed' && !pose.busy) reach(holding, [104 * (build.thigh / 146), lap - 9], { arm: build.arm * 0.7, fore: build.fore * 0.8 });
  else if (thing?.hangs && !set.up && !set.rot && ground - grip(holding)[1] < thing.hangs) reach(holding, [pose.low ? holding.shoulder[0] + 10 : Math.max(holding.wrist[0], holding.shoulder[0] + 40), ground - thing.hangs - 9], build);

  const pen = new Pen();
  const hold = (p: Pen) => {
    if (!thing) return;
    const [x, y] = grip(holding);
    const draw = (turn: Turn, down: number) => void p.at(turn, (q) => thing.draw(q, down));
    if (thing.long && set.works) {
      // Through both hands down to the ground, with the end that does the work.
      const [[nx, ny], [fx, fy]] = [grip(b.near), grip(b.far)];
      const long = Math.hypot(fx - nx, fy - ny) || 1;
      const [dx, dy] = [(fx - nx) / long, (fy - ny) / long];
      const far = (ground - fy) / dy;
      const head = thing.head;
      if (head) draw({ x: fx + dx * (far - head), y: fy + dy * (far - head), rot: (Math.atan2(dx, -dy) * 180) / Math.PI }, Math.max(20, far + long + 50 - head));
      else draw({ x: fx, y: fy, rot: (Math.atan2(-dx, dy) * 180) / Math.PI }, far);
      return;
    }
    if (thing.long && set.seat === 'bed') return;
    if (thing.long && set.rot === -89) return draw({ x: -76 * build.wide, y: -40 }, 200);
    if (thing.long && (set.seat === 'horse' || (thing.long === 'up' && pose.own))) return draw({ x, y }, 110);
    if (thing.long && (set.up || set.rot || (set.lean ?? 0) > 12)) return draw({ x, y, rot: thing.long === 'up' ? 12 : 62 }, 150);
    const own = thing.as?.[told.does ?? does];
    if (thing.carry && !own) return draw({ x, y, rot: thing.carry[0] }, thing.carry[1]);
    const lies = own ? turned([{ x: own.x ?? 0, y: own.y ?? 0 }], {})[0] : { x: 0, y: 0 };
    draw({ x: x + lies.x, y: y + lies.y, rot: (thing.turns && set.rot !== -89 ? -wayOf(holding) : 0) + (own?.rot ?? 0) }, ground - y - (set.seat === 'throne' ? 24 : 0));
  };
  const extras = looks.filter((l) => l in EXTRAS).map((l) => EXTRAS[l]);
  // A wooden leg and a hook come in the place of the real ones; the hook on the side that holds nothing.
  const [peg, hook] = [extras.find((e) => e.leg), extras.find((e) => e.hand)];
  const handOf = (a: Arm) => {
    const near = a === b.near;
    if (hook?.hand && near === (holder === 'far')) hook.hand(pen, b, a);
    else wristHand(pen, b, { ...a, bend: [a.bend[0], wayOf(a)] }, near, undefined, outfit.gloves);
  };
  // A cloak lies over the back of the horse.
  const under = () => { for (const e of extras) e.under?.(pen, b); };
  if (set.seat !== 'horse') under();
  const legs = k.pale ? [] : seenLegs(set);
  const stand = (n: 0 | 1) => { if (!n && peg?.leg) peg.leg(pen, b, outfit); else leg(pen, b, n, outfit); };
  if (set.seat === 'bicycle' && legs.length) stand(1);
  furniture(pen, set, b, ground, 'behind');
  if (set.seat === 'horse') under();
  if (thing?.long && set.seat === 'bed') pen.at({ x: besideBed(b), y: ground - 190, rot: -5 }, (p) => thing.draw(p, 190));
  // An arm that comes over the chest is cut last.
  const last = !!set.front || !!set.works;
  if (!last) sleeve(pen, b, b.far, outfit, false);
  if (holder === 'far' && !last && !inFront(b.far)) hold(pen);
  if (!last) handOf(b.far);
  for (const n of legs) if (set.seat !== 'bicycle' || !n) stand(n);
  if (k.pale && !set.seat) wisps(pen, b);
  pen.at(b.head, (p) => { if (hair in HAIR) HAIR[hair].under?.(p); face(p, profile(k, her, has), has('stout')); });
  torso(pen, b, set.seat === 'bed' || set.seat === 'sea' ? { ...outfit, skirt: undefined, over: undefined } : outfit);
  furniture(pen, set, b, ground, 'over');
  for (const e of extras) e.on?.(pen, b);
  pen.at(b.head, (p) => {
    for (const l of looks) ON_FACE[l]?.(p);
    const hides = hats.some((h) => HATS[h].hides === 'all') ? 'all' : hats.some((h) => HATS[h].hides === 'top') ? 'top' : 'none';
    if (hides === 'none') HAIR[hair]?.on?.(p);
    if (hides === 'top') underHat(hair)?.(p);
    if (hides !== 'all') k.mark?.(p);
    for (const h of hats) HATS[h].draw(p);
  });
  for (const e of extras) e.last?.(pen, b);
  if (last) sleeve(pen, b, b.far, outfit, false);
  if (holder === 'far' && (last || inFront(b.far))) hold(pen);
  if (last || (holder === 'far' && inFront(b.far))) handOf(b.far);
  sleeve(pen, b, b.near, outfit, true);
  for (const e of extras) e.over?.(pen, b);
  if (holder === 'near') hold(pen);
  handOf(b.near);

  let { pieces } = pen;
  if (set.rot) pieces = pieces.map((p) => ({ ...p, ring: turned(p.ring.map(([x, y]) => ({ x, y })), { rot: set.rot }).map(({ x, y }) => [x, y] as const), holes: p.holes?.map((h) => turned(h.map(([x, y]) => ({ x, y })), { rot: set.rot }).map(({ x, y }) => [x, y] as const)) }));
  const box = boxOf(pieces);
  const foot = (set.rot ? box.bottom : ground) + (set.up ?? 0);
  const middle = set.rot || set.seat || set.by || Math.abs(set.lean ?? 0) > 40 ? (box.left + box.right) / 2 : (b.legs[0].ankle[0] + b.legs[1].ankle[0]) / 2;
  const at = (ring: readonly (readonly [number, number])[]) => ring.map(([x, y]) => [x - middle, foot - y] as const);
  const main = PAINT[told.colour ?? k.colour ?? cloth];
  const papers: Record<string, string> = { back: PAPER, main, second: blend(main, lightOf(main) > 0.6 ? '#4a4038' : '#f1dfbd', 0.5), skin: SKIN[skin], hair: colour, strand: blend(colour, lightOf(colour) > 0.45 ? '#5a3a20' : '#e8c9a0', 0.22), dark: '#25232d', light: '#f8efdc', third: blend(main, lightOf(main) > 0.35 ? '#1f1a26' : '#8d8a94', 0.3) };
  const paper = (of: string) => { const c = papers[of] ?? of; return k.pale && of !== 'back' ? blend(c, '#edf0ec', 0.74) : c; };
  return {
    leaves: sheetsOf(pieces).map(({ of, shapes }) => ({ colour: paper(of), shapes: shapes.map(({ ring, holes }) => ({ ring: at(ring), holes: holes?.map(at) })) })),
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
  'crowd of men': [
    { kind: 'man', x: -140, y: 26 }, { kind: 'young man', x: -20, y: 30, flip: true }, { kind: 'man', x: 110, y: 26, flip: true, told: { looks: ['felt hat'] } },
    { kind: 'old man', x: -205, y: 0 }, { kind: 'man', x: -80, y: -4, told: { looks: ['cap', 'braces'] } }, { kind: 'man', x: 45, y: 0 }, { kind: 'young man', x: 170, y: -4, flip: true },
  ],
  'crowd of long ago': [
    { kind: 'man', x: -150, y: 26, told: { looks: ['tunic', 'beard'] } }, { kind: 'woman', x: -20, y: 30, flip: true, told: { looks: ['long dress', 'headscarf'] } }, { kind: 'man', x: 110, y: 26, flip: true, told: { looks: ['tunic', 'hood'] } },
    { kind: 'old man', x: -215, y: 0, told: { looks: ['robe', 'white hair', 'long beard'] } }, { kind: 'boy', x: -80, y: -4, told: { looks: ['tunic'] } }, { kind: 'woman', x: 40, y: 0, told: { looks: ['long dress', 'plaits'] } }, { kind: 'girl', x: 165, y: -4, flip: true, told: { looks: ['long dress'] } },
  ],
  'victorian crowd': [
    { kind: 'man', x: -150, y: 26, told: { looks: ['frock coat', 'top hat'] } }, { kind: 'woman', x: -20, y: 30, flip: true, told: { looks: ['long dress', 'bonnet'] } }, { kind: 'man', x: 110, y: 26, flip: true, told: { looks: ['frock coat', 'bowler hat', 'moustache'] } },
    { kind: 'old man', x: -215, y: 0, told: { looks: ['frock coat', 'white hair', 'sideburns'] } }, { kind: 'boy', x: -80, y: -4, told: { looks: ['waistcoat', 'cap'] } }, { kind: 'woman', x: 40, y: 0, told: { looks: ['long dress', 'shawl', 'bun'] } }, { kind: 'girl', x: 165, y: -4, flip: true, told: { looks: ['long dress', 'plaits'] } },
  ],
  courtiers: [
    { kind: 'man', x: -150, y: 26, told: { looks: ['frock coat', 'wig'] } }, { kind: 'woman', x: -20, y: 30, flip: true, told: { looks: ['gown', 'white hair', 'pinned up hair'] } }, { kind: 'man', x: 110, y: 26, flip: true, told: { looks: ['frock coat', 'wig'] } },
    { kind: 'old man', x: -215, y: 0, told: { looks: ['frock coat', 'wig', 'stout'] } }, { kind: 'woman', x: -70, y: -2, told: { looks: ['gown', 'white hair', 'pinned up hair'] } }, { kind: 'man', x: 50, y: 0, told: { looks: ['frock coat', 'wig'] } },
  ],
  romans: [
    { kind: 'man', x: -140, y: 26, told: { looks: ['toga', 'laurel wreath'] } }, { kind: 'man', x: -10, y: 30, flip: true, told: { looks: ['toga', 'curls', 'beard'] } }, { kind: 'woman', x: 120, y: 26, flip: true, told: { looks: ['toga', 'bun'] } },
    { kind: 'old man', x: -205, y: 0, told: { looks: ['toga', 'white hair', 'balding'] } }, { kind: 'man', x: -65, y: -4, told: { looks: ['toga', 'short hair'] } }, { kind: 'man', x: 60, y: 0, told: { looks: ['toga', 'short hair'] } },
  ],
  soldiers: [
    ...[-190, -95, 0, 95, 190].map((x) => ({ kind: 'soldier', x, y: 26, told: { does: 'marching' } })), ...[-240, -145, -50, 45, 140].map((x) => ({ kind: 'soldier', x, y: -2, told: { does: 'marching' } })),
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
const SPOTS: Record<Spot, Point> = { mouth: [34, 28], lips: [62, 56], chin: [22, 42], eyes: [28, 0], brow: [64, -22], ear: [-16, 14], cheek: [26, 40] };
/** An arm that comes back over the chest. */
const inFront = (a: Arm) => a.wrist[0] < a.shoulder[0] - 10;
const turnedPoint = ([x, y]: Point, [dx, dy]: [number, number]): Point => [x + dx, y + dy];

/** The arm so bent that the hand is there, as far as it reaches. */
function reach(a: Arm, to: Point, { arm, fore }: { arm: number; fore: number }, raised = false): void {
  const [dx, dy] = [to[0] - a.shoulder[0], to[1] - a.shoulder[1]];
  const far = Math.max(Math.abs(arm - fore) + 4, Math.min(arm + fore - 2, Math.hypot(dx, dy)));
  const way = Math.atan2(dx, dy);
  const inner = Math.acos(Math.max(-1, Math.min(1, (arm * arm + far * far - fore * fore) / (2 * arm * far))));
  const upper = raised ? way + inner : way - inner; // the elbow hangs down
  a.elbow = [a.shoulder[0] + Math.sin(upper) * arm, a.shoulder[1] + Math.cos(upper) * arm];
  a.wrist = [a.shoulder[0] + Math.sin(way) * far, a.shoulder[1] + Math.cos(way) * far];
  const lower = Math.atan2(a.wrist[0] - a.elbow[0], a.wrist[1] - a.elbow[1]);
  const deg = 180 / Math.PI;
  a.bend = [upper * deg, lower * deg];
  a.wrist = [a.elbow[0] + Math.sin(lower) * (fore - 6), a.elbow[1] + Math.cos(lower) * (fore - 6)];
}
