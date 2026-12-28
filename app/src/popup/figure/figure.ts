/** Somebody cut from paper: who, what they do, what they have on and what is in their hands. */
import { blend, lightOf, shift } from '../colour';
import type { Outline, Ring } from '../cut';
import type { Dice } from '../draw';
import type { Colour, Someone } from '../recipe';
import { bodyOf, buildOf, type Arm, type Body, type Build, type Point } from './body';
import { leg, sleeve, torso, wornBy, wristHand, type Outfit } from './clothes';
import { wisps } from './costumes';
import { WARDROBE, type Worn } from './wardrobe';
import { EXTRAS } from './extras';
import { besideBed, furniture, seenLegs, standsOn, under as below } from './furniture';
import { dress as dressHead, face, HATS, headPapers, ON_FACE, type Head } from './heads';
import { HELD, LIGHTS, SHINES, TOOLS, type Held } from './held';
import { KINDS, kindOf } from './kinds';
import { POSES, type Pose, type Spot } from './pose';
import { INK } from './stands';
import { boxOf, edged, Pen, sheetsOf, turned, type Piece, type Turn } from './shape';
import { HORSES } from './rides';
import { JOINED, type Cut } from './joined';
import { PROPS } from './props';

export { HELD, KINDS, LIGHTS, POSES };
/** Whom somebody can have in their arms, by the feet or by the wrist: words for what they hold. */
export const BORNE = ['man', 'woman', 'boy', 'girl'];

export interface Told {
  does?: string;
  holds?: string;
  looks?: string[];
  colour?: Colour;
  /** Of two who are together: what the second wears. */
  second?: Colour;
  skin?: Someone['skin'];
  feels?: Someone['feels'];
  /** How somebody stands who is only part of something: in a group, or in somebody's arms. */
  pose?: Pose;
  build?: Partial<Build>;
}
/** Something from the things that somebody carries: its shapes with y down, 0,0 where the hands are. */
export type Carried = { of: `#${string}`; ring: Ring; holes?: Ring[] }[];
export interface Figure {
  /** 600 is as high as they stand; 0,0 is between the feet on the ground, y goes up. */
  leaves: { colour: string; shapes: Outline[]; /** How far it lies in front of the first one, in the measures of the book. */ up: number; /** Letters: the middle of them, about which they are turned back when the whole figure is turned round. */ reads?: number }[];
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
const SKIN = { light: '#e7bd9a', brown: '#a9714a', dark: '#784a34' };
/** What only creatures have. */
const SKINS: Record<string, string> = { 'green skin': '#86a05c', 'grey skin': '#90959a', 'clay skin': '#b07a5c', 'blue skin': '#6b93b8', 'shaggy fur': '#5a3f31' };
export const PAPER = '#f6e8cb';
export const HAIR_COLOURS: Record<string, string> = { black: '#231d20', brown: '#5a3520', blond: '#d1a552', red: '#a4532a', grey: '#a29d98', white: '#efe9dc', dark: '#3b2519' };
/** Words for what somebody looks like, next to the hats, the beards and the clothes. */
const SHAPES: Record<string, string> = { 'short hair': 'short', 'parted hair': 'parted', curls: 'curls', 'tousled hair': 'tousled', afro: 'afro', balding: 'balding', bald: 'bald', bob: 'bob', 'long hair': 'long', 'loose hair': 'loose', bun: 'bun', 'low bun': 'low bun', plaits: 'plaits', ponytail: 'ponytail', 'pinned up hair': 'pinned up' };
const MORE = ['stout', 'very stout', 'thin', 'tall', 'small', 'hooked nose'] as const;
export const LOOKS = [...Object.keys(SHAPES), ...Object.keys(HAIR_COLOURS).filter((c) => c !== 'dark').map((c) => `${c} hair`), ...Object.keys(ON_FACE), ...Object.keys(HATS), ...Object.keys(EXTRAS), ...MORE, ...Object.keys(SKINS).filter((s) => !(s in EXTRAS)), ...HORSES, ...Object.keys(WARDROBE)];

/** What they always have in their hands; what they only have now and then goes by the dice, or stays away when it is said how they are. */
function sure(all: string[] = [''], said: boolean, d: Dice): string {
  const it = one(d, all);
  return said && all.includes('') ? '' : it;
}
const one = <T>(d: Dice, all: readonly T[]): T => all[Math.floor(d() * all.length)];

/** `d` is of the person: the same one every time. `now` is of the scene. */
export function figureOf(kind: string, said: Told, d: Dice, now: Dice, held?: Carried): Figure {
  // "red, yellow": the first one in red, the second in yellow.
  const [first, second] = (said.colour ?? '').split(/\s*,\s*/).map((c) => (c in PAINT ? (c as Colour) : undefined));
  const [told, carried] = [{ ...said, colour: first, second: second ?? said.second }, BORNE.includes(said.holds ?? '') ? undefined : held];
  if (kind in GROUPS) return together(kind, told, now);
  if (kind in JOINED) return joined(kind, told, d);
  const { pieces, back, ...rest } = person(kind, told, d, now, carried);
  return { ...rest, leaves: leavesOf(pieces, 0.05, back) };
}
/** Up instead of down, and so many sheets of paper. */
/** Not further apart than this, and all together not deeper than there is room for. */
const STEP = 0.0026;
const leavesOf = (pieces: Piece[], deep: number, back = PAPER): Figure['leaves'] => {
  const at = (ring: Ring): Ring => ring.map(([x, y]) => [x, -y] as const);
  const all = sheetsOf(pieces);
  const step = Math.min(STEP, deep / Math.max(...all.map((l) => l.up)));
  return all.map(({ of, up, shapes }, n) => ({ colour: of === 'back' ? back : of, up: n ? 0.0022 + up * step : 0, shapes: shapes.map(({ ring, holes }) => ({ ring: at(ring), holes: holes?.map(at) })), ...(of === INK && { reads: middleOf(shapes.map((s) => s.ring)) }) }));
};
const middleOf = (rings: Ring[]): number => { const xs = rings.flatMap((r) => r.map(([x]) => x)); return (Math.min(...xs) + Math.max(...xs)) / 2; };
function person(kind: string, told: Told, d: Dice, now: Dice, carried?: Carried): Cut {
  const said = (told.looks ?? []).map((l) => LOOKS.find((w) => w.toLowerCase() === l.toLowerCase()) ?? l.toLowerCase());
  const k = kindOf(kind, said);
  const her = !!k.her;
  // What is only there by chance (a beard, glasses) stays away once somebody has said what they look like.
  const own = (k.looks ?? []).map((row) => { const l = one(d, row); return said.length && row.includes('') ? '' : l; }).filter(Boolean);
  const usual = one(d, k.wears);
  const [style, shade, held, does] = [one(d, her ? ['bob', 'long', 'bun'] : ['short', 'parted']), one(d, ['brown', 'dark', 'black', 'brown', 'blond', 'dark', 'red']), sure(k.holds, !!said.length || !!told.holds, d), one(now, k.does ?? Object.keys(POSES).filter((p) => POSES[p].plain))];
  const cloth = SHOW[Math.floor(d() * SHOW.length)];
  const skin = told.skin ?? k.skin ?? 'light';
  // Whoever looks out through a telescope has no hand left for the sun.
  const pose = told.does === 'looking out' && HELD[told.holds ?? '']?.touch === 'eyes' ? { ...POSES.standing, lean: 5 } : (told.pose ?? (BORNE.includes(told.holds ?? '') && POSES[told.does ?? '']?.lifts ? { ...POSES[told.does!], bears: POSES[told.does!].lifts, near: [44, 88], far: [62, 92], hands: ['flat', 'open'], full: true, busy: true } : BORNE.includes(told.holds ?? '') && !POSES[told.does ?? '']?.bears ? POSES['carrying somebody'] : POSES[told.does ?? ''] ?? POSES[does]));
  // A child is pulled along by a hand held low.
  const pullsChild = pose.bears?.by === 'arm' && ['boy', 'girl'].includes(told.holds ?? '');
  // Nobody lies in bed with a hat and a coat on.
  const abed = pose.seat === 'bed' || pose.by === 'hung tub';
  // In the bath nobody has anything on, whatever they are known by; a hat only if somebody says so.
  const bathes = pose.seat === 'bath';
  const worn: Worn = bathes ? 'bare' : (said.find((l) => l in WARDROBE) as Worn | undefined) ?? (abed ? 'nightshirt' : usual);
  const given = (bathes ? { ...WARDROBE.bare, legs: 'bare' } : WARDROBE[worn === 'armour' ? (k.armour ?? worn) : worn]) as Outfit;
  const brought = abed || bathes ? [] : (given.brings ?? []).filter((l) => !clash(l, said));
  const looks = [...said.filter((l) => !(bathes && l in EXTRAS)), ...brought, ...[pose.wears ?? ''].filter((l) => l && !clash(l, said)), ...own.filter((l) => !clash(l, [...said, ...brought]) && !((abed || bathes || pose.seat === 'desk') && (l in HATS || l in EXTRAS)))];
  const has = (w: string) => looks.includes(w);
  const outfit = wornBy(her, given, looks.map((l) => EXTRAS[l]?.dress ?? HATS[l]?.dress));
  const strange = said.find((l) => l in SKINS) ?? (told.skin ? undefined : looks.find((l) => l in SKINS));
  const tied = looks.map((l) => SHAPES[l]).find(Boolean) ?? style;
  // A grown man has it low in the neck.
  const hair = tied === 'ponytail' && !her && k.age !== 'child' ? 'queue' : tied;
  const colour = HAIR_COLOURS[looks.map((l) => l.replace(/ hair$/, '')).find((l) => l in HAIR_COLOURS) ?? (skin === 'light' && !strange ? shade : 'black')];
  // A sword that nobody asked for hangs at the hip, until there is a fight.
  const sheathed = held === 'sword' && !told.holds && !carried && !pose.seat && !pose.rot && !['fighting', 'hitting'].includes(told.does ?? does);
  let asked: Held | undefined = carried && !pose.tows && !pose.bears ? { hand: 'near', near: [12, 80], far: [38, 82], draw: (p) => { p.pieces.push(...carried.map((c) => { const [t] = p.here(); return { ...c, ring: moved(c.ring, t), holes: c.holes?.map((h) => moved(h, t)) }; })); } } : pose.full ? undefined : told.holds && !(told.holds === 'phone' && pose.takes === 'lit phone') ? HELD[told.holds] : pose.takes ? (HELD[pose.takes] ?? TOOLS[pose.takes]) : abed || (pose.rot ?? 0) < -60 || (told.does && (pose.busy || (!pose.plain && (held === 'walking stick' ? pose.seat !== 'chair' : pose.seat === 'horse' || pose.seat === 'bed')))) || sheathed ? undefined : HELD[held];
  // Only who goes on a crusade has a cross on the shield, and in Africa it is of hide and as tall as a man's chest.
  if (asked === HELD.shield) asked = kind === 'crusader' || worn === 'crusader’s coat' ? TOOLS['shield with a cross'] : skin === 'dark' && worn !== 'armour' && !/armour/.test(worn) ? HELD['hide shield'] : asked;

  // Who rides needs the hands: then a gun goes across the back.
  const slung = asked === HELD.gun && pose.seat === 'horse' && !pose.prop;
  if (slung) asked = undefined;

  const [round, large] = [(d() - 0.5) * 0.4, 0.98 + d() * 0.05];
  const build = buildOf(k.age, her, has('very stout') ? 1.6 : has('stout') ? 1 : has('thin') ? -0.7 : round);
  for (const [part, by] of Object.entries(k.build ?? {})) build[part as keyof Build] *= by;
  for (const [part, by] of Object.entries(told.build ?? {})) build[part as keyof Build] *= by;
  build.high *= (k.high ?? 1) * (has('tall') ? 1.1 : has('small') ? 0.86 : large);
  if (asked?.hangs && asked.child && k.age === 'child') asked = { ...asked, hangs: asked.hangs * asked.child, far: [44, 14] };
  const thing = asked?.hangs && pose.low ? { ...asked, hand: 'near' as const, near: pose.carries ?? asked.far ?? asked.near, far: undefined } : asked;
  const dye = told.colour ?? k.colour ?? cloth;
  // Whoever has a child on the way and nothing else to do lays a hand on it.
  const waits = !!outfit.belly && !!pose.plain && !thing && !pose.touch && !pose.away;
  const set: Pose = { ...pose, ...(pose.by === 'tower' && { braid: ['long', 'loose', 'plaits', 'ponytail'].includes(hair) }), coat: pose.seat === 'car' || pose.by?.startsWith('coach') || pose.by === 'sleigh' ? (['red', 'pink', 'brown'].includes(dye) ? 'blue' : 'red') : said.find((l) => HORSES.includes(l)) };
  if (pullsChild) set.near = [-34, -46];
  if (slung) set.prop = 'slung gun';
  // Somebody with the tail of a fish sits on a rock, whatever else they do, and a statue doesn't leave its pedestal.
  if (outfit.perch && !set.rot && !['bed', 'sea', 'boat', 'bath', 'car', 'horse', 'throne'].includes(set.seat ?? '')) Object.assign(set, { seat: 'rock', by: undefined, up: 0, floor: undefined, lean: Math.min(4, set.lean ?? 0), legs: [[80, 20], [86, 28]] } satisfies Partial<Pose>);
  if (k.stone && !set.rot) set.up = 0;
  if (waits) Object.assign(set, { touch: [[50, -92], undefined], turn: [74, undefined], hands: ['flat', 'open'], near: [-20, 60] } satisfies Partial<Pose>);
  // What takes both arms does so in a leap as well, and what is looked at closely is held low, or it hides the face.
  if ((thing?.clasped || (thing && carried && pose === POSES.studying)) && pose.own) Object.assign(set, { own: false, near: thing.near, far: thing.far, hands: ['fist', 'fist'] } satisfies Partial<Pose>);
  // Who points with a wand or a sword has it in the hand that points.
  const aims = !!thing?.aims && set.hands?.[1] === 'point' && told.does === 'pointing';
  if (aims) set.hands = ['fist', 'fist'];
  if (thing && set.own) set.hands = ((thing.shoulder && pose.hand === 'far') || (pose.hand ?? thing.hand) === 'near') && thing.long !== 'up' ? ['fist', pose.hands?.[1] ?? 'open'] : [pose.hands?.[0] ?? 'open', 'fist'];
  // Whoever just stands there with crossed arms uses one of them for what they hold.
  const busy = pose.busy && !(thing && pose.plain);
  if (thing && pose.plain && pose.front && (thing.far || (thing.hand ?? 'far') === 'far')) set.front = false;
  if (thing && !busy && !pose.own) {
    if (thing.near) set.near = thing.near;
    if (thing.far) set.far = thing.far;
    if (thing.seated && set.seat) set[thing.hand ?? 'far'] = thing.seated;
    if (pose.lean && Math.abs(pose.lean) > 20) for (const side of ['near', 'far'] as const) if (thing[side]) set[side] = pose[side];
    if (pose.holding) for (const [n, side] of (['near', 'far'] as const).entries()) if (thing[side] || (thing.hand ?? 'far') === side) { set[side] = pose.holding[n]; if (set.turn) set.turn = [n ? set.turn[0] : undefined, n ? undefined : set.turn[1]]; }
    if (pose.touch) set.touch = [thing.near || thing.hand === 'near' ? undefined : pose.touch[0], thing.far || (thing.hand ?? 'far') === 'far' ? undefined : pose.touch[1]];
    set.hands = [thing.near || thing.hand === 'near' ? 'fist' : (pose.hands?.[0] ?? 'open'), thing.far || thing.hand === 'far' ? 'fist' : (pose.hands?.[1] ?? 'open')];
    if (thing.palms) set.hands = ['open', 'open'];
  }
  if (thing?.bows && !busy && !(pose.head && pose.head > 4)) set.head = (pose.head ?? 0) + thing.bows;
  // Under the brim of a hat one wouldn't see the eyes of somebody small who bows, so they look up a little and have it further back.
  const peeps = (set.lean ?? 0) > 30 && !set.rot && (build.head > 1.4 || has('small')) && looks.some((l) => HATS[l]?.hides === 'top');
  if (peeps) set.head = (set.head ?? 0) - 15;
  const b = bodyOf(build, set, her);
  // About every other piece of cloth has a pattern.
  if (outfit.prints && d() < 0.55) b.print = one(d, outfit.prints);
  const ground = standsOn(set, b);
  const wayOf = (a: Arm) => set.turn?.[a === b.near ? 0 : 1] ?? a.bend[1];
  const grip = (a: Arm): Point => [a.wrist[0] + Math.sin((wayOf(a) * Math.PI) / 180) * 9, a.wrist[1] + Math.cos((wayOf(a) * Math.PI) / 180) * 9];
  // A flag is what one waves with.
  const holder = aims ? 'far' : thing && (thing.shoulder && pose.hand === 'far' ? 'near' : thing.long === 'up' && pose.own ? 'far' : (pose.hand ?? thing.hand ?? 'far'));
  const holding = holder === 'near' ? b.near : b.far;

  const touch = [...(set.touch ?? [undefined, undefined])];
  if (thing?.touch && !busy) touch[holder === 'near' ? 0 : 1] = thing.touch;
  touch.forEach((spot, n) => {
    if (!spot) return;
    const k = build.torso / 196;
    const [{ x, y }] = typeof spot === 'string' ? turned([{ x: SPOTS[spot][0] + (n ? 5 : 0), y: SPOTS[spot][1] }], b.head) : [{ x: spot[0] * k, y: spot[1] * k }];
    reach(n ? b.far : b.near, [x, y], n && set.short ? { arm: build.arm * 0.66, fore: build.fore * 0.72 } : spot === 'brow' ? longer(n ? b.far : b.near, [x, y], build) : build, set.raised?.[n] ?? (spot === 'ear' && !n));
  });
  if (thing?.also && !set.works && !busy && holder === 'far') reach(b.near, turnedPoint(grip(b.far), thing.also), build);
  if (thing?.also && !set.works && !busy && holder === 'near') reach(b.far, turnedPoint(grip(b.near), thing.also), build);
  set.floor?.forEach((x, n) => { const a = n ? b.far : b.near; if (x !== undefined) reach(a, [a.shoulder[0] + x, ground - 14], build); });
  // What is too tall to hang from the hand stands on the ground.
  const lap = -22 - (thing?.hangs ?? 0);
  if (thing?.hangs && set.seat && set.seat !== 'bed' && !busy) reach(holding, [104 * (build.thigh / 146), lap - 9], { arm: build.arm * 0.7, fore: build.fore * 0.8 });
  else if (thing?.hangs && !set.up && !set.rot && ground - grip(holding)[1] < thing.hangs) reach(holding, [pose.low ? holding.shoulder[0] + 10 : Math.max(holding.wrist[0], holding.shoulder[0] + 40), ground - thing.hangs - 9], build);

  const pen = new Pen();
  const hold = (p: Pen) => {
    if (!thing) return;
    const [x, y] = grip(holding);
    // For a child it is larger next to their hand.
    const size = k.age === 'child' ? (thing.child ?? 1) : 1;
    const draw = (turn: Turn, down: number) => {
      const from = p.pieces.length;
      p.at({ ...turn, size }, (q) => thing.draw(q, down));
      if (thing.long) for (let n = from; n < p.pieces.length; n++) p.pieces[n].over = true;
    };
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
    if (set.strikes && (thing.long || thing.hangs)) { const [rot, far] = thing.head || !thing.stick ? [-48, 90] : [138, 190]; return draw({ x, y, rot }, far); }
    if (thing.long && set.rot === -89) return draw({ x: -76 * build.wide, y: -40 }, 200);
    if (thing.long && (set.seat === 'horse' || (thing.long === 'up' && pose.own))) return draw({ x, y }, 110);
    if (thing.long && (set.up || set.rot || (set.lean ?? 0) > 12)) return draw({ x, y, rot: thing.long === 'up' ? 12 : 62 }, 150);
    const own = thing.as?.[told.does ?? does];
    if (thing.carry && !own) return draw({ x, y, rot: set.shoulders ? -56 : thing.carry[0] }, thing.carry[1]);
    const lies = own ? turned([{ x: own.x ?? 0, y: own.y ?? 0 }], {})[0] : { x: 0, y: 0 };
    draw({ x: x + lies.x, y: y + lies.y, rot: (thing.turns && set.rot !== -89 ? -wayOf(holding) : 0) + (own?.rot ?? 0) }, ground - y - (set.seat === 'throne' ? 24 : 0));
  };
  // Somebody else in their arms, or behind them on the ground.
  const load = set.bears;
  const bear = () => {
    if (!load) return;
    const thing = carried ?? (load.pose.rot === 180 && told.holds && HELD[told.holds] ? drawnOf(HELD[told.holds]) : undefined);
    if (thing && load.pose.rot === 180) {
      // By the tail, or by the feet.
      const [box, [x, y]] = [boxOf(thing), grip(b.far)];
      const t: Turn = /mouse|rat|cat|kitten|fish|lizard|snake/.test(told.holds ?? '') ? { x: x + (box.top + box.bottom) / 2, y: y - box.left - 8, rot: 90 } : { x: x + (box.left + box.right) / 2, y: y + box.bottom - 8, rot: 180 };
      pen.pieces.push(...thing.map((c) => ({ ...c, ring: moved(c.ring, t), holes: c.holes?.map((h) => moved(h, t)) })));
      return;
    }
    const who = [told.holds ?? '', k.age === 'child' && load.who === 'woman' ? 'girl' : k.age === 'child' && load.who === 'man' ? 'boy' : load.who].map((w) => Object.keys(KINDS).find((n) => n === w || KINDS[n].also?.includes(w))).find(Boolean)!;
    const other = person(who, { pose: load.by === 'arm' ? { ...load.pose, touch: [undefined, pullsChild ? [104, (258 - ((ground - grip(b.near)[1]) * build.high) / 0.73) / 0.867] : [126, grip(b.near)[1] - ground + 296]] } : load.pose, colour: [SHOW.filter((c) => c !== (told.colour ?? k.colour ?? cloth))[Math.floor(d() * 6)]].map((c) => told.second ?? c)[0] }, d, now);
    const l = build.torso / 196;
    const size = (other.high / build.high) * (load.size ?? 1);
    // On their feet behind, so far off that the wrist is where the hand is.
    const t: Turn = load.by === 'arm' ? { x: grip(b.near)[0] - other.far[0] * size - 6, y: ground, size } : load.by === 'hand' ? { x: grip(b.near)[0] + other.near[0] * size * (load.flip ? 1 : -1), y: ground, size, flip: load.flip } : { x: load.x * l, y: load.y * l, size, flip: load.flip };
    pen.pieces.push(...other.pieces.map((q) => ({ ...q, ring: moved(q.ring, t), holes: q.holes?.map((h) => moved(h, t)) })));
  };
  const extras = looks.filter((l) => l in EXTRAS).map((l) => EXTRAS[l]);
  // A wooden leg and a hook come in the place of the real ones; the hook on the side that holds nothing.
  const [peg, hook] = [extras.find((e) => e.leg), extras.find((e) => e.hand)];
  const handOf = (a: Arm) => {
    const near = a === b.near;
    if (hook?.hand && near === (holder === 'far')) hook.hand(pen, b, a);
    else { const it: Arm = { ...a, bend: [a.bend[0], wayOf(a)] }; if (outfit.handAs) outfit.handAs(pen, b, it, near); else wristHand(pen, b, it, near, undefined, outfit.gloves); }
  };
  // A cloak lies over the back of the horse.
  const under = () => { for (const e of extras) e.under?.(pen, b); };
  if (set.seat !== 'horse') under();
  if (load?.by) bear();
  const legs = k.pale ? [] : seenLegs(set);
  const stand = (n: 0 | 1) => { if (!n && peg?.leg) peg.leg(pen, b, outfit); else leg(pen, b, n, outfit); };
  if (set.seat === 'bicycle' && legs.length) stand(1);
  if (!set.bare) furniture(pen, set, b, ground, 'behind');
  const cut = pen.pieces.length;
  if (carried && set.tows) {
    const box = boxOf(carried.map((c) => ({ ...c })));
    const size = Math.max(1, 210 / (box.right - box.left), 150 / (box.bottom - box.top));
    const [[x, y], t] = [grip(b.near), { x: grip(b.near)[0] - 96 - box.right * size, y: ground - box.bottom * size, size }];
    const end = [x - 100, ground - (box.bottom - box.top) * size * 0.4];
    pen.line('#c9a468', `${x},${y},9 ${(x + end[0]) / 2},${(y + end[1]) / 2 + 12},9 ${end[0] - 12},${end[1]},9`);
    pen.pieces.push(...carried.map((c) => ({ ...c, ring: moved(c.ring, t), holes: c.holes?.map((h) => moved(h, t)) })));
  } else PROPS[set.prop ?? '']?.behind?.(pen, b, ground);
  if (set.seat === 'horse') under();
  if (thing?.long && set.seat === 'bed') pen.at({ x: besideBed(b), y: ground - 190, rot: -5 }, (p) => thing.draw(p, 190));
  // An arm that comes over the chest is cut last.
  const last = !!set.front || !!set.works;
  if (!last && !set.one) sleeve(pen, b, b.far, outfit, false);
  if (holder === 'far' && !last && !inFront(b.far)) hold(pen);
  if (!last && !set.one) handOf(b.far);
  for (const n of legs) if (set.seat !== 'bicycle' || !n) stand(n);
  if (set.seat === 'sea') outfit.astern?.(pen, b);
  if (k.pale && !set.seat) wisps(pen, b);
  const head: Head = { age: k.age, her, stout: has('stout') || has('very stout') ? 1 : has('thin') ? -0.7 : 0, own: (large - 0.98) / 0.05, profile: k.face ?? (has('hooked nose') ? (her ? 'witch' : 'hooked') : undefined), ears: k.ears, feels: told.feels ?? set.feels ?? k.feels, hair, looks, mark: k.mark, back: peeps ? 7 : 0 };
  pen.at(b.head, (p) => face(p, head));
  // Behind the back.
  const away = set.away && !thing?.near && holder !== 'near';
  if (away) handOf(b.near);
  const armed = () => { sleeve(pen, b, b.near, outfit, true); if (holder === 'near') hold(pen); if (!away) handOf(b.near); };
  torso(pen, b, set.seat === 'bed' || set.seat === 'sea' || set.sunk ? { ...outfit, skirt: undefined, over: undefined } : outfit);
  if (set.tucked) { pen.at(b.head, (p) => dressHead(p, head)); armed(); }
  const covers = pen.pieces.length;
  if (!set.bare) furniture(pen, set, b, ground, 'over');
  const from = pen.pieces.length;
  PROPS[set.prop ?? '']?.over?.(pen, b, ground);
  for (const e of extras) e.on?.(pen, b, outfit);
  if (!set.tucked) pen.at(b.head, (p) => dressHead(p, head));
  for (const e of extras) e.last?.(pen, b);
  if (sheathed) scabbard(pen, b);
  if (last) sleeve(pen, b, b.far, outfit, false);
  if (holder === 'far' && (last || inFront(b.far))) hold(pen);
  if (last || (holder === 'far' && inFront(b.far))) handOf(b.far);
  if (load && !load.by) bear();
  const arm = pen.pieces.length;
  if (set.tucked) for (const e of extras) e.over?.(pen, b);
  else {
    sleeve(pen, b, b.near, outfit, true);
    for (const e of extras) e.over?.(pen, b);
    if (thing?.covers && holder === 'near') { handOf(b.near); hold(pen); }
    else {
      if (holder === 'near') hold(pen);
      if (!away) handOf(b.near);
    }
  }
  PROPS[set.prop ?? '']?.last?.(pen, b, ground);

  // The edge round somebody who stands before a room or before leaves, under all that is theirs.
  if (set.halo) pen.pieces.splice(cut, 0, ...edged([...pen.pieces.slice(cut, covers), ...pen.pieces.slice(from)], PAPER));
  let { pieces } = pen;
  const base = k.stone && !set.rot ? pedestal(pieces, ground) : 0;
  if (set.rot) pieces = pieces.map((p) => ({ ...p, ring: turned(p.ring.map(([x, y]) => ({ x, y })), { rot: set.rot }).map(({ x, y }) => [x, y] as const), holes: p.holes?.map((h) => turned(h.map(([x, y]) => ({ x, y })), { rot: set.rot }).map(({ x, y }) => [x, y] as const)) }));
  if (set.mirror) pieces = pieces.map((p) => ({ ...p, ring: moved(p.ring, { flip: true }), holes: p.holes?.map((h) => moved(h, { flip: true })) }));
  if (set.flat) { const low = (ring: Ring): Ring => ring.map(([x, y]) => [x, y * set.flat!] as const); pieces = pieces.map((p) => ({ ...p, ring: low(p.ring), holes: p.holes?.map(low) })); }
  const less = set.small ?? 1;
  // They may come out over the top of the page, as long as the rope is where it belongs.
  if (set.small) pieces = pieces.map((p) => ({ ...p, over: boxOf([p]).top < ground, ring: moved(p.ring, { size: less }), holes: p.holes?.map((h) => moved(h, { size: less })) }));
  const box = boxOf(pieces);
  // A spear that sticks out above somebody doesn't make them any taller.
  const crown = pieces.some((p) => p.over) ? boxOf(pieces.filter((p) => !p.over)).top : box.top;
  const foot = (set.rot ? box.bottom : (ground + below(set, b)) * less) + (set.up ?? 0) + base;
  const middle = set.rot || set.seat || set.by || set.prop || Math.abs(set.lean ?? 0) > 40 ? (box.left + box.right) / 2 : (b.legs[0].ankle[0] + b.legs[1].ankle[0]) / 2;
  const at = (ring: readonly (readonly [number, number])[]) => ring.map(([x, y]) => [x - middle, y - foot] as const);
  const main = PAINT[dye];
  const flesh = strange ? SKINS[strange] : SKIN[skin];
  const papers: Record<string, string> = { main, ...headPapers(flesh, k.stone ? '#a88f70' : colour), ...(k.stone && { blush: flesh }), second: blend(main, lightOf(main) > 0.6 ? '#4a4038' : '#f1dfbd', 0.5), other: ['gold', 'yellow', 'orange', 'white'].includes(dye) ? '#a8322d' : '#dfae3d', dark: DARK, light: '#f8efdc', cross: lightOf(main) > 0.6 ? '#a8322d' : '#f8efdc', third: blend(main, lightOf(main) > 0.35 ? '#1f1a26' : '#8d8a94', 0.3) };
  const tone = (of: string) => { const [, dye, sign] = /^(.*?)([-+]*)$/.exec(of)!; const c = papers[dye] ?? dye; return sign ? toned(c, sign) : c; };
  const paper = (of: string) => { const c = tone(of); return (k.pale ? blend(c, '#edf0ec', 0.74) : k.stone ? hewn(c, told.colour ? PAINT[told.colour] : STONE) : c) as `#${string}`; };
  const [near, far] = [b.near, b.far].map((a): Point => { const [{ x, y }] = turned([{ x: grip(a)[0], y: grip(a)[1] }], { rot: set.rot }); return [x - middle, y - foot]; });
  return {
    back: outfit.back,
    pieces: pieces.map(({ of, ring, holes }) => ({ of: paper(of), ring: at(ring), holes: holes?.map(at) })), arm, near, far,
    wide: box.right - box.left, left: box.left - middle, top: (foot - crown) / (set.large ?? 1), high: build.high * (set.large ?? 1),
  };
}

/** With a sword in it, on a belt at the hip: the hilt before the belly and the point behind the knee. */
function scabbard(pen: Pen, b: Body): void {
  const lean = b.pose.lean ?? 0;
  const down = b.legs[0].bend[1] < -60 || b.legs[1].bend[1] < -60;
  pen.at({ x: -16 * b.build.wide, y: -26, rot: (down ? 52 : 26) + lean * 0.35, size: (b.build.thigh + b.build.shin) / 290 }, (p) => {
    p.line('#d3a13a', '-22,-24,9 22,-24,9').line('#4a3022', '0,-62,11 0,-26,10').dots('#d3a13a', 8, [0, -66]);
    p.add('#6b3a2a', '-10,-18! 10,-18! 7,166 0,200! -7,166').add('#8a4f38', '-10,-18! -3,-18! -1,166 0,196! -7,166').add('#d3a13a', '-11,-19! 11,-19! 11,-4! -11,-4!', '-7.6,158! 7.6,158! 6,176 0,203! -6,176').line('#d3a13a', '-10,40,6 10,40,6');
  });
}
/** The arms longer than they are, as far as it takes to get there without hiding the face. */
const longer = (a: Arm, [x, y]: Point, { arm, fore }: { arm: number; fore: number }) => {
  const k = Math.max(1, Math.min(1.4, Math.hypot(x - a.shoulder[0], y - a.shoulder[1]) / ((arm + fore) * 0.9)));
  return { arm: arm * k, fore: fore * k };
};

const drawnOf = (it: Held): Piece[] => { const p = new Pen(); it.draw(p, 100); return p.pieces; };

/** Nearly black. */
const DARK = '#25232d';
/** The same paper where the light falls on it otherwise. What is nearly black can't get darker, so it gets a little lighter. */
const toned = (c: string, sign: string): string => {
  const black = lightOf(c) < 0.34;
  return sign === '+' ? shift(c, black ? 0.1 : 0.055, 1.02) : shift(c, (black ? 0.055 : -0.06) * sign.length, 1 - 0.07 * sign.length);
};
/** Under a hat, long hair or an arm a face would lie in the dark: skin shines a little of itself, by day as much as at night. */
const FLESH = new Set(Object.values(SKIN).flatMap((c) => { const { blush, lip, shade } = headPapers(c, DARK); return [c, blush, lip, shade].flatMap((of) => [of, toned(of, '-'), toned(of, '+')]); }));
export const shineOf = (colour: string, dark: number): number => (FLESH.has(colour) ? 0.34 / (0.12 + 0.88 * dark) : SHINES.has(colour) ? 0.15 + 0.75 * dark : 0);
/** Every colour becomes a shade of the same stone. */
const STONE = '#aaa79b';
const hewn = (c: string, of: string) => blend(shift(of, -0.17, 0.9), shift(of, 0.13, 0.8), Math.max(0, Math.min(1, (lightOf(c) - 0.2) / 0.75)));
/** What a statue stands on, as wide as it needs. Gives back how high it is. */
function pedestal(pieces: Piece[], ground: number): number {
  const low = boxOf(pieces.map((q) => ({ ...q, ring: q.ring.filter(([, y]) => y > ground - 40) })));
  const [m, w] = [(low.left + low.right) / 2, Math.max(74, (low.right - low.left) / 2 + 14)];
  const pen = new Pen();
  pen.at({ x: m, y: ground }, (p) => p.add('#8f8f8f', `${-w + 8},14! ${w - 8},14! ${w - 8},132! ${-w + 8},132!`).add('#dcdcdc', `${-w},-2! ${w},-2! ${w},12! ${w - 8},22! ${-w + 8},22! ${-w},12!`, `${-w + 6},118! ${w - 6},118! ${w + 6},132! ${w + 6},150! ${-w - 6},150! ${-w - 6},132!`).add('#c4c4c4', `${-w + 24},40! ${w - 24},40! ${w - 24},100! ${-w + 24},100!`));
  pieces.unshift(...pen.pieces);
  return 150;
}
const moved = (ring: Ring, t: Turn): Ring => turned(ring.map(([x, y]) => ({ x, y })), t).map(({ x, y }) => [x, y] as const);
/** At attention, with a spear in the hand on our side. */
const ON_GUARD: Pose = { feels: 'stern', lean: -2, near: [-9, -2], far: [16, 26], legs: [[-3, -5], [8, 2]], hands: ['fist', 'open'], own: true, hand: 'near' };
/** The axe over the shoulder, its head behind theirs. */
const WITH_AXE: Pose = { feels: 'stern', lean: -2, head: 2, near: [6, 112], far: [10, 22], legs: [[-6, -9], [13, 3]], hands: ['fist', 'open'], hand: 'near', busy: true, shoulders: true };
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
    ...[-190, -95, 0, 95, 190].map((x, n) => ({ kind: 'soldier', x, y: 26, told: { does: 'marching', holds: n % 3 ? 'gun' : undefined } })), ...[-240, -145, -50, 45, 140].map((x, n) => ({ kind: 'soldier', x, y: -2, told: { does: 'marching', holds: n % 3 === 1 ? undefined : 'gun' } })),
  ],
  'three dwarves': [
    { kind: 'dwarf', x: 0, y: 26, told: { colour: 'red', does: 'arms crossed', looks: ['tunic', 'long beard', 'red hair', 'pointed hat'] } },
    { kind: 'dwarf', x: -178, told: { colour: 'teal', holds: 'pickaxe', does: 'standing', looks: ['tunic', 'long beard', 'grey hair', 'woolly hat'] } }, { kind: 'dwarf', x: 178, flip: true, told: { colour: 'green', holds: 'lantern', does: 'standing', looks: ['tunic', 'long beard', 'brown hair', 'hood'] } },
      ],
  'three trolls': [
    { kind: 'giant', x: 0, y: 40, told: { does: 'hands on hips', colour: 'brown', looks: ['tunic', 'bald'] } },
    { kind: 'giant', x: -330, told: { holds: 'club', does: 'standing', colour: 'green', looks: ['tunic', 'tousled hair', 'beard', 'stout'] } }, { kind: 'giant', x: 330, flip: true, told: { does: 'arguing', colour: 'grey', looks: ['tunic', 'tousled hair', 'beard'] } },
  ],
  children: [
    { kind: 'boy', x: -130, y: 22, told: { does: 'waving', looks: ['jersey', 'curls'] } }, { kind: 'girl', x: 112, y: 26, flip: true, told: { does: 'arms up', looks: ['dress', 'loose hair'] } },
    { kind: 'girl', x: -246, told: { does: 'walking', looks: ['plaits', 'dress'] } }, { kind: 'girl', x: -14, told: { does: 'talking', looks: ['bob', 'dress'] } }, { kind: 'boy', x: 236, flip: true, told: { does: 'running', looks: ['cap', 'braces'] } },
  ],
  'indian crowd': [
    { kind: 'man', x: -136, y: 26, told: { looks: ['kurta', 'turban', 'beard', 'black hair'], colour: 'orange', skin: 'brown' } }, { kind: 'woman', x: -22, y: 30, flip: true, told: { looks: ['sari', 'bun', 'black hair'], colour: 'pink', skin: 'brown' } }, { kind: 'man', x: 112, y: 26, flip: true, told: { looks: ['kurta', 'moustache', 'short hair', 'black hair'], colour: 'teal', skin: 'brown' } },
    { kind: 'old man', x: -236, y: 0, told: { looks: ['kurta', 'turban', 'long beard', 'white hair'], colour: 'white', skin: 'brown', holds: 'walking stick' } }, { kind: 'boy', x: -84, y: -4, told: { looks: ['kurta', 'short hair', 'black hair'], colour: 'blue', skin: 'brown', does: 'waving' } }, { kind: 'woman', x: 42, y: 0, told: { looks: ['sari', 'low bun', 'black hair'], colour: 'purple', skin: 'brown', holds: 'basket', does: 'standing' } }, { kind: 'girl', x: 170, y: -4, flip: true, told: { looks: ['sari', 'plaits', 'black hair'], colour: 'yellow', skin: 'brown' } },
  ],
  'african crowd': [
    { kind: 'man', x: -136, y: 26, told: { looks: ['dashiki', 'short hair'], colour: 'blue', skin: 'dark' } }, { kind: 'woman', x: -22, y: 30, flip: true, told: { looks: ['wrap dress', 'headwrap'], colour: 'gold', skin: 'dark' } }, { kind: 'man', x: 112, y: 26, flip: true, told: { looks: ['dashiki', 'skullcap', 'beard'], colour: 'green', skin: 'dark' } },
    { kind: 'old man', x: -236, y: 0, told: { looks: ['toga', 'white hair', 'balding', 'beard'], colour: 'orange', skin: 'dark', holds: 'staff' } }, { kind: 'boy', x: -84, y: -4, told: { looks: ['dashiki', 'short hair'], colour: 'red', skin: 'dark' } }, { kind: 'woman', x: 42, y: 0, told: { looks: ['wrap dress', 'headwrap'], colour: 'red', skin: 'dark', holds: 'basket', does: 'standing' } }, { kind: 'girl', x: 170, y: -4, flip: true, told: { looks: ['wrap dress', 'plaits'], colour: 'teal', skin: 'dark', does: 'waving' } },
  ],
  // Poor people of the fields, who all hold up the same three fingers to the same person.
  'crowd with three fingers up': ([
    ['man', -224, 34, [156, 174], ['straw hat', 'shirt', 'braces', 'black hair', 'short hair'], 'brown'], ['woman', -52, 40, [150, 172], ['headscarf', 'long dress', 'black hair', 'bun'], 'orange'], ['man', 118, 30, [152, 173], ['waistcoat', 'afro', 'black hair'], 'red'], ['young woman', 282, 40, [152, 175], ['headwrap', 'dress', 'thin'], 'teal'],
    ['old woman', -318, 0, [148, 166], ['headscarf', 'long dress', 'shawl', 'grey hair'], 'purple'], ['girl', -132, -4, [154, 172], ['dress', 'plaits', 'black hair'], 'gold'], ['boy', 36, -4, [154, 174], ['shirt', 'braces', 'short hair', 'black hair', 'barefoot'], 'green'], ['old man', 212, 0, [148, 168], ['waistcoat', 'cap', 'white hair', 'beard', 'small'], 'gold'],
  ] as const).map(([kind, x, y, far, looks, colour]) => ({ kind, x, y, told: { pose: { ...POSES['three fingers up'], far: [...far] }, looks: [...looks], colour, skin: 'dark' } satisfies Told })),
  // Their spears upright beside them, where they hide no face.
  'men at arms': [[-196, 28, 'short hair'], [-60, 28, 'moustache'], [76, 28, 'beard'], [-128, -2, 'beard'], [8, -2, 'short hair'], [144, -2, 'moustache']].map(([x, y, l]) => ({ kind: 'soldier', x: +x, y: +y, told: { pose: ON_GUARD, holds: 'spear', looks: ['armour', 'helmet', `${l}`] } satisfies Told })),
  redcoats: [
    ...[-160, -34, 92].map((x, n) => ({ kind: 'soldier', x, y: 26, told: { does: 'marching', holds: 'gun', looks: ['old uniform', 'tricorne', 'ponytail', ['brown hair', 'black hair', 'blond hair', 'red hair'][n]], colour: 'red' } satisfies Told })),
    ...[-228, -100, 28].map((x, n) => ({ kind: 'soldier', x, y: -2, told: { does: 'marching', holds: 'gun', looks: ['old uniform', 'tricorne', 'ponytail', ['black hair', 'red hair', 'brown hair', 'grey hair'][n]], colour: 'red' } satisfies Told })),
    { kind: 'officer', x: 168, y: 0, told: { does: 'marching', holds: 'sword', looks: ['old uniform', 'tricorne', 'wig'], colour: 'red' } },
  ],
  monks: [
    { kind: 'monk', x: -128, y: 26, told: { does: 'walking', looks: ['hood', 'beard'], colour: 'brown' } }, { kind: 'monk', x: 6, y: 28, told: { does: 'walking', looks: ['tonsure', 'grey hair'], holds: 'open book', colour: 'brown' } }, { kind: 'monk', x: 134, y: 26, told: { does: 'walking', looks: ['hood'], holds: 'cross', colour: 'brown' } },
    { kind: 'monk', x: -196, y: 0, told: { does: 'walking', looks: ['tonsure', 'stout'], holds: 'candle', colour: 'brown' } }, { kind: 'monk', x: -58, y: -2, told: { does: 'walking', looks: ['tonsure', 'long beard', 'white hair'], holds: 'candle', colour: 'brown' } }, { kind: 'monk', x: 78, y: 0, told: { does: 'walking', looks: ['tonsure', 'black hair'], holds: 'candle', colour: 'brown' } },
  ],
  dancers: [
    { kind: 'dancer', x: -136, y: 30, told: { does: 'arms up', looks: ['tutu', 'bun', 'black hair'], colour: 'pink' } }, { kind: 'dancer', x: 136, y: 30, flip: true, told: { does: 'arms up', looks: ['tutu', 'bun', 'red hair'], colour: 'pink' } },
    { kind: 'dancer', x: -268, y: 0, flip: true, told: { does: 'dancing', looks: ['tutu', 'bun', 'blond hair'], colour: 'pink' } }, { kind: 'dancer', x: 268, y: 0, told: { does: 'dancing', looks: ['tutu', 'bun', 'black hair'], colour: 'pink' } }, { kind: 'dancer', x: 0, y: -4, told: { does: 'dancing', looks: ['tutu', 'low bun', 'brown hair', 'tiara'], colour: 'white' } },
  ],
  'football team': [
    { kind: 'athlete', x: -150, y: 28, told: { does: 'arms crossed', looks: ['football', 'short hair', 'beard'] } }, { kind: 'athlete', x: -10, y: 30, told: { does: 'hands on hips', looks: ['football', 'curls', 'black hair'], skin: 'dark' } }, { kind: 'athlete', x: 130, y: 28, flip: true, told: { does: 'arms up', looks: ['football', 'parted hair', 'blond hair'] } },
    { kind: 'athlete', x: -262, y: 0, told: { does: 'running', looks: ['football', 'tousled hair', 'red hair'] } }, { kind: 'athlete', x: 62, y: -4, told: { does: 'standing', holds: 'football', looks: ['football', 'short hair', 'black hair'], skin: 'brown' } }, { kind: 'athlete', x: 220, y: 0, flip: true, told: { does: 'waving', looks: ['football', 'short hair', 'moustache'] } },
  ],
  'ladies of long ago': [
    { kind: 'lady', x: -186, y: 26, told: { does: 'talking', colour: 'purple', looks: ['long dress', 'pinned up hair', 'brown hair', 'shawl'] } }, { kind: 'lady', x: 64, y: 30, flip: true, told: { does: 'arms crossed', colour: 'green', looks: ['long dress', 'bun', 'grey hair', 'glasses'] } },
    { kind: 'lady', x: -58, y: -4, told: { does: 'standing', colour: 'red', looks: ['long dress', 'bonnet', 'black hair'] } }, { kind: 'lady', x: 200, y: 6, flip: true, told: { does: 'standing', holds: 'fan', colour: 'blue', looks: ['long dress', 'flowered hat', 'red hair'] } },
  ],
  // The axes on the shoulder of each, one behind the other.
  'men with axes': [
    { kind: 'man', x: -288, y: 24, told: { pose: WITH_AXE, holds: 'axe', colour: 'red', looks: ['shirt', 'braces', 'cap', 'beard', 'brown hair'] } }, { kind: 'man', x: -100, y: 0, told: { pose: WITH_AXE, holds: 'axe', colour: 'green', looks: ['jersey', 'woolly hat', 'moustache', 'black hair', 'stout'] } },
    { kind: 'man', x: 92, y: 24, told: { pose: WITH_AXE, holds: 'axe', colour: 'brown', looks: ['waistcoat', 'felt hat', 'grey hair', 'beard'] } }, { kind: 'young man', x: 272, y: 0, told: { pose: WITH_AXE, holds: 'axe', colour: 'blue', looks: ['shirt', 'braces', 'tousled hair', 'red hair', 'thin'] } },
  ],
  schoolboys: [
    { kind: 'boy', x: -158, y: 24, told: { does: 'talking', looks: ['school uniform', 'school cap', 'brown hair'] } }, { kind: 'boy', x: 164, y: 26, flip: true, told: { does: 'laughing', looks: ['school uniform', 'curls', 'red hair'] } },
    { kind: 'boy', x: -48, y: -2, told: { does: 'hands behind the back', looks: ['school uniform', 'school cap', 'blond hair', 'glasses'] } }, { kind: 'boy', x: 58, y: 30, flip: true, told: { does: 'standing', holds: 'book', looks: ['school uniform', 'school cap', 'black hair'] } },
  ],
  'praying people': [
    { kind: 'man', x: -232, y: 26, told: { does: 'praying', colour: 'brown', looks: ['robe', 'beard', 'brown hair', 'short hair'] } }, { kind: 'woman', x: -48, y: 30, told: { does: 'praying', colour: 'blue', looks: ['robe', 'headscarf', 'black hair'] } }, { kind: 'old man', x: 134, y: 26, told: { does: 'praying', colour: 'purple', looks: ['robe', 'white hair', 'long beard', 'balding'] } },
    { kind: 'woman', x: -150, y: -8, told: { does: 'praying', colour: 'green', looks: ['robe', 'long hair', 'red hair'] } }, { kind: 'man', x: 44, y: -8, told: { does: 'praying', colour: 'red', looks: ['robe', 'hood', 'black hair'] } },
  ],
  couple: [{ kind: 'man', x: -46, told: { does: 'standing' } }, { kind: 'woman', x: 50, flip: true, told: { does: 'talking' } }],
  'mother with child': [{ kind: 'woman', x: -60, told: { does: 'reaching out' } }, { kind: 'girl', x: 96, flip: true, told: { does: 'waving' } }],
};
/** All of them wear the same colour, this one if nobody says which. */
const SAME: Record<string, Colour> = { 'football team': 'blue', redcoats: 'red', 'men at arms': 'red', monks: 'brown', schoolboys: 'blue' };
export const TOGETHER = [...Object.keys(GROUPS), ...Object.keys(JOINED)];
function together(name: string, told: Told, now: Dice): Figure {
  const all = GROUPS[name].map(({ kind, x, y = 0, flip, told: own }, n) => {
    const f = figureOf(kind, { skin: told.skin, ...own, colour: SAME[name] ? (told.colour ?? SAME[name]) : (own?.colour ?? (n ? undefined : told.colour)) }, now, now);
    const at = (ring: Ring): Ring => ring.map(([a, b]) => [x + (flip ? -a : a) * f.high, y + b * f.high] as const);
    return { left: x - f.wide * f.high * 0.6, right: x + f.wide * f.high * 0.6, top: y + f.top * f.high, leaves: f.leaves.map((l) => ({ colour: l.colour, up: l.up, shapes: l.shapes.map((s) => ({ ring: at(s.ring), holes: s.holes?.map(at) })) })) };
  });
  const [left, right] = [Math.min(...all.map((a) => a.left)), Math.max(...all.map((a) => a.right))];
  // One behind the other, all of them in the room there is for a group.
  let deep = 0;
  const leaves = all.flatMap((a) => { const from = deep; deep += Math.max(...a.leaves.map((l) => l.up)) + STEP; return a.leaves.map((l) => ({ ...l, up: from + l.up })); });
  const less = Math.min(1, 0.11 / deep);
  return { leaves: leaves.map((l) => ({ ...l, up: l.up * less })), wide: right - left, left, top: Math.max(...all.map((a) => a.top)), high: 1 };
}

/** What isn't the paper of a person: the bench, the boat. */
const dyed = (of: string) => { const [, dye, sign] = /^(.*?)([-+]*)$/.exec(of)!; const c = dye === 'dark' ? DARK : dye; return (sign ? toned(c, sign) : c) as `#${string}`; };
/** People who hold each other or sit in the same boat: one piece of paper. */
function joined(name: string, told: Told, d: Dice): Figure {
  const pieces = JOINED[name]((kind, own) => person(kind, { skin: told.skin, ...own }, d, d), told);
  const { left, right } = boxOf(pieces);
  const { top } = boxOf(name === 'two in a lift' ? pieces.filter((p) => !p.over) : pieces);
  const middle = (left + right) / 2;
  // Only who hold each other can do that together off the ground.
  if (name === 'embracing couple' && ['flying', 'floating'].includes(told.does ?? '')) return aloft(pieces, told.does === 'flying' ? 48 : 9, 120);
  const [t, up] = [{ x: -middle, y: name === 'men in a balloon' ? -FLOATS : 0 }, name === 'men in a balloon' ? FLOATS : 0];
  return { leaves: leavesOf(pieces.map(({ of, ring, holes }) => ({ of: dyed(of), ring: moved(ring, t), holes: holes?.map((h) => moved(h, t)) })), 0.11), wide: right - left, left: left - middle, top: (up - top) / (name === 'two in a lift' ? 1.12 : 1), high: LARGER[name] ?? 1 };
}
const FLOATS = 90;
/** So much of these is something else that the people in it would be dolls. */
const LARGER: Record<string, number> = { 'men in a balloon': 1.6, 'two in a lift': 1.3, 'boys with a pig on a pole': 1.1, 'tossed in a blanket': 1.1 };

/** Turned so far, and so high above the ground. */
function aloft(pieces: Piece[], rot: number, up: number): Figure {
  const all = pieces.map((p) => ({ of: dyed(p.of), ring: moved(p.ring, { rot }), holes: p.holes?.map((h) => moved(h, { rot })) }));
  const { left, right, top, bottom } = boxOf(all);
  const t = { x: -(left + right) / 2, y: -bottom - up };
  return { leaves: leavesOf(all.map((p) => ({ ...p, ring: moved(p.ring, t), holes: p.holes?.map((h) => moved(h, t)) })), 0.11), wide: right - left, left: (left - right) / 2, top: bottom - top + up, high: 1 };
}

/** Two of the same sort can't be true at once: what is said goes before what is usual. */
function clash(own: string, said: string[]): boolean {
  const sort = (l: string) => (l in SHAPES ? 'hair' : l in SKINS ? 'skin' : /hair$/.test(l) ? 'colour' : l in HATS ? 'hat' : /beard|moustache|sideburns/.test(l) ? 'beard' : /glasses|eye/.test(l) ? 'eyes' : /stout|thin/.test(l) ? 'build' : l);
  // Whoever is bald has no ring of hair either.
  return said.some((s) => sort(s) === sort(own) || (own === 'tonsure' && sort(s) === 'hair'));
}
/** Where the fingers go, on the head. */
const SPOTS: Record<Spot, Point> = { mouth: [34, 28], lips: [62, 56], chin: [22, 42], eyes: [28, 0], brow: [74, -27], ear: [-16, 14], 'behind the ear': [-37, 13], cheek: [26, 40] };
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
