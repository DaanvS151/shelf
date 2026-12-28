/** From a recipe to paper: the place, and in it whoever and whatever the story needs. */
import { blend, lightOf, shift } from './colour';
import type { Outline, Ring } from './cut';
import { dice } from './draw';
import { figureOf, HELD, KINDS, LIGHTS, PAINT, shineOf, TOGETHER, type Carried } from './figure/figure';
import { TOGETHER_ALSO } from './figure/kinds';
import { POSES } from './figure/pose';
import { moodOf, type Mood } from './mood';
import kit from './kit.json';
import { PLACES } from './places';
import { sheet } from './places/common';
import { SIDES, type Colour, type Opening, type Side, type Someone } from './recipe';
import type { Card, Layer, Row, Scene } from './scene';

type Sheets = number[][][]; // of each shape: its outline and then its holes, as x y, and from there on how far to the next: 1000 for its height
interface Cutting {
  /** Next to a grown-up; for what is small, more than it is. */
  high: number;
  /** How high it really is, in metres. */
  real?: number;
  wide: number;
  also?: string[];
  /** Where it belongs, if not on the ground. */
  where?: 'air' | 'water' | 'far';
  /** It gives light. */
  lit?: boolean;
  /** The colour of that light, when it isn't that of a lamp. */
  glow?: string;
  /** The colour that the one asked for takes the place of; without it, that of the first sheet with a *. */
  main?: string;
  /** When it stands there small, its sheets lie close together, so that what belongs together stays together. */
  close?: boolean;
  /** Sheets of coloured paper, from the back to the front. With a * it takes the colour that is asked for. */
  art: [colour: string, shapes: Sheets][];
}
export const THINGS = kit as unknown as Record<string, Cutting>;

/** What a place has of its own already. */
const HAS: Record<string, string[]> = {
  bedroom: ['bed'],
  nursery: ['bed'],
  'palace room': ['bed'],
  parlour: ['fireplace', 'armchair', 'coal scuttle'],
  library: ['bookshelf', 'globe'],
  inn: ['fireplace'],
  stage: ['stage curtain'],
  theatre: ['stage curtain'],
  station: ['steam train'],
  'old street': ['street lamp'],
  castle: ['castle'],
  circus: ['circus tent', 'ferris wheel'],
  forest: ['pine tree'],
  wood: ['tree'],
  'eastern city': ['pagoda'],
  'city of domes': ['mosque'],
  farm: ['barn'],
  'english farm': ['barn'],
  'castle hall': ['fireplace'],
  'greek house': ['couch'],
  camp: ['watchtower'],
  bridge: ['bridge'],
  'poor room': ['bed', 'candle'],
  'barn inside': ['horse', 'ladder'],
  bathroom: ['bath'],
  bunkhouse: ['bed'],
  'night club': ['microphone'],
  'japanese room': ['folding screen', 'kimono'],
  'space capsule': ['earth'],
  submarine: ['fish', 'diving helmet'],
  'ship’s hold': ['barrel', 'sack'],
  bookshop: ['bookshelf'],
  'study at night': ['bookshelf', 'globe'],
  'dark hall': ['throne'],
  cellar: ['barrel', 'coal scuttle'],
  'river steamer': ['steamboat'],
  studio: ['easel', 'dust sheet', 'palette'],
  london: ['street lamp', 'clock tower', 'postbox'],
  paris: ['street lamp'],
  'under a window': ['ladder', 'balcony'],
  allotment: ['scarecrow'],
  ranch: ['windmill'],
  'school yard': ['school'],
  'japanese garden': ['pagoda'],
  dormitory: ['bed'],
  'domed library': ['bookshelf', 'globe'],
  'cave of shadows': ['campfire'],
  'crystal palace': ['fountain'],
  'laboratory of today': ['microscope'],
  'watchtower inside': ['lantern'],
  'spanish village': ['donkey', 'guitar'],
  'rice fields': ['water buffalo'],
};
/** Where the water lies behind whoever stands in front, and where it lies behind the quay as well. */
const SHORES = new Set(['river', 'stream', 'coast', 'island', 'sea', 'open sea', 'sea of long ago', 'frozen river']);
/** Where everybody stands or floats in front, with the water behind. */
const SEAS = new Set(['sea', 'open sea', 'sea of long ago', 'ship’s deck', 'warship']);
const QUAYS = new Set(['harbour', 'canal', 'venice', 'bridge', 'southern harbour', 'table bay']);
/** What nobody has in a room. */
const OUTDOORS = new Set(['greenhouse', 'broken greenhouse', 'glass palace', 'rapunzel\'s tower', 'chalk horse', 'burning ship', 'dyke', 'young willows', 'castle', 'palace', 'tower', 'church', 'haunted house', 'old town', 'village', 'city', 'hospital', 'school', 'factory', 'windmill', 'lighthouse', 'watchtower', 'clock tower', 'house', 'hut', 'barn', 'wood cabin', 'shop', 'circus tent', 'greek temple', 'colosseum', 'pyramid', 'aztec temple', 'pagoda', 'mosque', 'russian cathedral', 'eiffel tower', 'tower bridge', 'ferris wheel', 'mountain', 'volcano', 'igloo', 'bridge', 'waterfall', 'stagecoach', 'open carriage', 'horse and cart', 'haystack', 'swimming pool', 'balcony', 'sun', 'moon', 'crescent moon', 'eclipse', 'pond', 'picket fence', 'board fence', 'cornfield', 'hedge', 'open grave', 'bulldozer', 'hut on chicken legs', 'telephone box', 'traffic light', 'petrol pump', 'fifties car', 'taxi', 'great gun', 'window in a wall', 'burning house', 'burning barn', 'dark house', 'white villa', 'elephant pulling a tram', 'winged chariot', 'sandworm']);
/** What has a door that people beside it could go in by. */
const HOUSES = new Set(['house', 'wood cabin', 'hut', 'shop', 'school', 'haunted house', 'barn', 'church', 'hut on chicken legs', 'hospital', 'window in a wall', 'greenhouse', 'broken greenhouse', 'burning house', 'burning barn', 'dark house', 'white villa']);
/** What hangs in the air right before somebody's hand. */
const HOVERS = new Set(['floating dagger']);
const HEAVENLY = new Set(['sun', 'moon', 'crescent moon', 'eclipse']);
/** What belongs on a table, and the rooms where one stands. */
const TABLETOP = new Set(['candle', 'teapot', 'wine', 'clock', 'cake', 'skull', 'television', 'radio', 'book', 'open book', 'spell book', 'stack of letters', 'letter', 'telephone', 'typewriter', 'computer', 'vase', 'goblet', 'cup', 'beer', 'cheese', 'bread', 'roast goose', 'fruit', 'apple', 'banana', 'tomato', 'orange', 'carrot', 'egg', 'honey jar', 'sweets', 'potion', 'poison', 'pills', 'syringe', 'crystal', 'diamond', 'hourglass', 'magnifying glass', 'scales', 'microscope', 'dice', 'playing cards', 'gift', 'revolver', 'knife', 'quill', 'pencil', 'scroll', 'map', 'menorah', 'key', 'film camera', 'fish', 'brain', 'microphone', 'theatre masks', 'coins', 'x-ray machine', 'handcuffs', 'old school bell', 'samovar', 'oil lamp', 'candlestick', 'lever box', 'light bulb', 'newspaper', 'lantern', 'crown']);
const TABLES = new Set(['parlour', 'library', 'kitchen', 'bedroom', 'classroom', 'ballroom', 'laboratory', 'hospital', 'inn', 'office', 'attic', 'ship cabin', 'tent', 'mansion hall', 'shop', 'castle hall', 'courtroom', 'poor room', 'barn inside', 'corridor', 'bathroom', 'night club', 'tower stair', 'bunkhouse', 'submarine', 'ship’s hold', 'bookshop', 'study at night', 'dark hall', 'studio', 'tea room', 'nursery', 'dark tower stair', 'unlit hall', 'glasshouse', 'cellar', 'mortuary', 'stairwell', 'palace room', 'hut inside', 'steamer saloon', 'chinese house', 'veranda', 'dormitory', 'domed library', 'laboratory without light', 'operating train', 'watchtower inside', 'crystal palace', 'laboratory of today', 'starship bridge']);
/** Beasts that were cut larger, back when nothing knew how large it was, or a horse was a pony. */
const BEASTS = new Set(['horse', 'white horse', 'cow', 'bull', 'ox', 'buffalo', 'water buffalo', 'camel', 'elephant', 'bear', 'deer', 'stag', 'donkey', 'giraffe', 'rhino', 'zebra', 'moose', 'gorilla', 'unicorn', 'kudu', 'hippo', 'mule', 'sandworm', 'cow in a flannel suit', 'animals on each other\'s backs']);
const LARGE = 1.85; // people next to their houses, as in any picture book
const MAN = 1.75; // metres
/**
 * How high a thing is next to somebody who stands beside it. What is as large as they are is as large as it is; what
 * is small is a little larger, so that one sees it, and what is huge a little smaller: a cup isn't a bucket, and a cow isn't a dog.
 */
const beside = (t: Cutting) => Math.max(0.1, (t.real ? t.real / MAN : t.high) ** 0.8);
/** A heart or an atom has no size: that is as large as it is drawn. */
const sized = (t: Cutting) => t.real !== undefined || t.high >= 1.1;
/** Whoever it is about has a little light of their own, and at night a little more. */
const seen = (mood: Mood) => 0.1 + 0.3 * mood.dark;

const place = (sheets: Sheets, x: number, y: number, size: number, flip: boolean): Outline[] =>
  sheets.map(([ring, ...holes]) => {
    const at = (steps: number[]): Ring => {
      let [a, b] = [0, 0];
      return Array.from({ length: steps.length / 2 }, (_, n) => {
        a += steps[n * 2];
        b += steps[n * 2 + 1];
        return [x + (flip ? -a : a) * size, y + b * size] as const;
      });
    };
    return { ring: at(ring), holes: holes.map(at) };
  });

/** Under its own name or another word for it; a "red fox" is a fox too. */
function find<T extends { also?: string[] }>(all: Record<string, T>, word: string): string | undefined {
  const asked = word.toLowerCase().trim();
  const named = (w: string) => (Object.hasOwn(all, w) ? w : Object.keys(all).find((k) => all[k].also?.includes(w)));
  const words = asked.split(/[\s-]+/);
  return named(asked) ?? named(asked.replace(/s$/, '')) ?? named(words.at(-1)!) ?? named(words.at(-1)!.replace(/s$/, '')) ?? named(words[0]);
}
export const thingOf = (word: string) => find(THINGS, word);
/** Everybody the scissors know. */
export const EVERYBODY: Record<string, { also?: string[] }> = { ...Object.fromEntries(TOGETHER.map((name) => [name, { also: TOGETHER_ALSO[name] }])), ...KINDS };
export const personOf = (word: string) => find(EVERYBODY, word);

const HOME: Record<Side, number> = { left: -0.5, middle: 0, right: 0.5 };

/** Where the place itself has something that stands next to this row or just before it: nobody can stand there. */
const standing = (layers: Layer[], row: Row): [number, number][] =>
  layers.filter((l) => l.z > row.z - 0.05 && l.z < Math.min(row.z + 0.2, 0.2)).flatMap((l) => l.cards.flatMap((c) => c.shapes.map(({ ring }): [number, number, number] => [Math.min(...ring.map(([x]) => x)), Math.max(...ring.map(([x]) => x)), Math.max(...ring.map(([, y]) => y))])))
    .filter(([a, b, high]) => high > 0.13 && b - a < 0.7).sort((a, b) => a[0] - b[0])
    .reduce<[number, number][]>((all, [a, b]) => { const last = all.at(-1); if (last && a <= last[1]) last[1] = Math.max(last[1], b); else all.push([a, b]); return all; }, [])
    .flatMap(([a, b]): [number, number][] => { const [p, q] = row.clear ?? [2, 2]; return p >= b || q <= a ? [[a, b]] : ([[a, p], [q, b]] as [number, number][]).filter(([u, v]) => v > u); });

/** Whoever or whatever has been put down: where, how high, and how bad it is when one doesn't see it (somebody: 1). */
interface Put {
  row: Row;
  at: [number, number];
  high: number;
  worth: number;
  /** It hangs over the ground, so high: what is lower than that stands under it. */
  under?: number;
}
const LOOK = Math.tan(0.38); // from how high one looks down on the book: what stands further back comes out above what is in front
/** How much of this one goes behind the other, or of the other behind this one. */
function hides(a: Put, b: Put): number {
  const wide = Math.min(a.at[1], b.at[1]) - Math.max(a.at[0], b.at[0]);
  if (wide <= 0) return 0;
  // What is lower than the crown of the tree stands under it; further to the front it comes out lower.
  const [ahead, tree] = a.under ? [b, a] : [a, b];
  if (tree.under && !ahead.under && ahead.high - Math.max(0, ahead.row.z - tree.row.z) * LOOK < tree.under) return 0;
  if (a.row === b.row) return wide;
  const [front, back] = a.row.z > b.row.z ? [a, b] : [b, a];
  const foot = (p: Put) => p.row.on((p.at[0] + p.at[1]) / 2);
  const over = foot(front) + front.high - foot(back) - (front.row.z - back.row.z) * LOOK;
  return wide * back.worth * Math.min(1, Math.max(0, over / back.high));
}
/** Where in this row there is room for it: as near as can be to where it was wanted, or else where it hides least. */
function spot(row: Row, want: number, wide: number, high: number, worth: number, others: Put[]): { x: number; covers: number } {
  const most = Math.max(0, 0.86 - wide / 2);
  const from = Math.max(-most, Math.min(most, want));
  // People keep to their own side: those who talk look at each other.
  const stays = worth === 1 ? 0.22 : 0.07;
  const covers = (x: number) => {
    const at: [number, number] = [x - wide / 2, x + wide / 2];
    const own = (row.taken ?? []).reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, at[1]) - Math.max(a, at[0])), 0);
    return others.reduce((sum, p) => sum + hides({ row, at, high, worth }, p), own) + Math.abs(x - from) * stays;
  };
  let best = { x: from, covers: covers(from) };
  for (let off = 0.02; off < 1.8 && best.covers > off * stays; off += 0.02)
    for (const x of [from + off, from - off]) if (Math.abs(x) <= most && covers(x) < best.covers - 0.001) best = { x, covers: covers(x) };
  return best;
}

/** How large somebody is who is further off. */
const AWAY = 0.66;

export function compose(opening: Opening, seed: string): Scene {
  const d = dice(seed + opening.place);
  const there = PLACES[opening.place] ?? PLACES.forest;
  const mood = moodOf(d, opening.time ?? 'day', opening.weather, there.inside);
  // Whoever sits in a boat or on a raft, or swims, has water under them, and no deck or grass.
  const afloat = (p: Someone) => personOf(p.what) === 'two in a boat' || (['boat', 'sea'].includes(POSES[p.does ?? '']?.seat ?? '') || POSES[p.does ?? '']?.by === 'raft' || POSES[p.does ?? '']?.prop === 'floes') && personOf(p.what)! in KINDS;
  const setting = there.make({ d, mood, peopled: !!opening.people?.some((p) => personOf(p.what) && !afloat(p)), abed: !!opening.people?.some((p) => ['bed', 'bedside'].includes(POSES[p.does ?? '']?.seat ?? '')) });
  const rows = { ...setting.rows, middle: { ...setting.rows.middle, taken: [...(setting.rows.middle.taken ?? []), ...standing(setting.layers, setting.rows.middle)] } };
  const cards = new Map<Row, Card[]>();
  // Whoever asks for a sun or a moon gets that one, and not the one of the sky as well.
  if (!there.inside && opening.things?.some((t) => HEAVENLY.has(thingOf(t.what) ?? ''))) setting.layers = setting.layers.map((l) => ({ ...l, cards: l.cards.filter((c) => c.part !== 'sun') }));
  // What hangs in the sky keeps clear of the sun and the moon.
  const sun = setting.layers.flatMap((l) => l.cards).find((c) => c.part === 'sun')?.shine;
  if (sun && rows.air) rows.air = { ...rows.air, taken: [...(rows.air.taken ?? []), [sun.at[0] - sun.wide / 7, sun.at[0] + sun.wide / 7]] };
  // What burns among the things lights whoever stands beside it.
  let lamp: Scene['fire'];
  let count = 0;
  const near: Put[] = [];
  /** The people among them. */
  const clear: Put[] = [];
  /** In the first of these rows where it hides nobody. */
  const put = (where: Row[], side: Side | undefined, { wide, high, worth, tree }: { wide: number; high: number; worth: number; /** They sit in it: how far the ground is under it, and how far its trunk stands to the left. */ tree?: { under: number; left: number } }, make: (x: number, y: number, lift: number) => Card[], beside = 0, faces?: 'left' | 'right') => {
    const want = HOME[side ?? SIDES[(count * 2 + 1) % 3]];
    const at = (want || (d() < 0.5 ? -beside : beside)) + (d() - 0.5) * 0.08;
    const [{ row, x }] = where.map((row, n) => ({ row, ...spot(row, at, wide, high, worth, near), n })).sort((a, b) => (Math.abs(a.covers - b.covers) < 0.01 ? a.n - b.n : a.covers - b.covers));
    near.push({ row, at: [x - wide / 2 - 0.01, x + wide / 2 + 0.01], high, worth, under: tree?.under });
    if (worth === 1) clear.push(near.at(-1)!);
    if (tree) {
      const trunk = x + (faces === 'left' || (!faces && x > 0.05) ? 1 : -1) * tree.left;
      const it: Put = { row, at: [trunk - tree.under * 0.24, trunk + tree.under * 0.24], high: tree.under, worth };
      near.push(it);
      clear.push(it);
    }
    const all = cards.get(row) ?? [];
    cards.set(row, [...all, ...make(x, row.on(x), 0.012 + (all.length % 5) * 0.004)]);
    count++;
  };

  // A second bed in the bedroom looks silly. But something has to be left to tap.
  const things = (opening.things ?? []).map((t) => ({ ...t, name: thingOf(t.what)! })).filter((t) => t.name && !(there.inside && OUTDOORS.has(t.name)));
  // A storm out of doors has its lightning in the sky already.
  const struck = setting.layers.some((l) => l.cards.some((c) => c.part === 'bolt'));
  const asked = things.filter((t) => !HAS[opening.place]?.includes(t.name) && !(struck && t.name === 'lightning'));
  const small = opening.place === 'table' || opening.place === 'idea'; // there everything lies in front of you
  const byEye = !!opening.byEye;
  const rowOf = (t: Cutting) => t.where === 'air' && rows.air ? rows.air : (t.where === 'far' || t.high >= 2.4 || (t.where === 'water' && QUAYS.has(opening.place) && t.high >= 0.8)) && rows.back ? rows.back : (t.high >= 1.1 && !small) || (t.where === 'water' && SHORES.has(opening.place)) || (!small && !byEye && (t.real ?? 0) >= 1.3) ? rows.middle : rows.front;
  // Behind the rail of a ship there is only water.
  const railed = opening.place === 'ship’s deck' || opening.place === 'river steamer' || opening.place === 'warship' || (opening.place === 'sea' && !!opening.people?.some((p) => personOf(p.what) && !afloat(p)));
  const later = (t: (typeof things)[number]) => !small && !t.far && rowOf(THINGS[t.name]) === rows.front;
  const lay = ({ at, colour, name, far, large }: (typeof things)[number]) => {
    const t = THINGS[name];
    const row = HOVERS.has(name) ? rows.middle : far && rowOf(t) === rows.front ? rows.middle : railed && t.where === 'water' && rows.back ? rows.back : rowOf(t);
    const home = HOUSES.has(name);
    const near = row !== rows.back && !small && sized(t) && (row !== rows.air || (t.real ?? 9) < 1);
    const own = near ? Math.max(0.09, beside(t) * row.tall * LARGE * (row === rows.air ? 1.3 : 1)) : small && sized(t) ? Math.min(0.42, Math.max(0.13, beside(t) * row.tall * LARGE * 1.45)) : Math.max(row === rows.air ? 0.14 : small ? 0.2 : 0.12, t.high * row.tall);
    // A tower doesn't stick out of the book, and a lorry leaves room for whoever stands beside it.
    const most = row === rows.back ? 0.66 : HOVERS.has(name) ? 0.24 : home && large ? 0.98 : near && (t.real ?? t.high * MAN) >= 3 ? 0.9 : 0.74;
    // What was asked for large and is as high as a house may be nearly as wide as the stage: a tyrannosaur is mostly tail.
    const broad = near ? (opening.people?.length ? (large && (t.real ?? 0) >= 5 ? 1.15 : 0.82) : 0.95) : !large && (t.high < 0.6 || small) ? 0.46 : 0.95;
    const homely = row === rows.middle && !far && !small && (home ? 1.42 : BEASTS.has(name) ? 1.32 : 0);
    const drawn = () => (far ? AWAY : 1) * Math.min(row === rows.back ? 0.66 : HOVERS.has(name) ? 0.24 : homely && large && home ? 0.98 : home && homely ? 0.84 : homely && large ? 0.66 : 0.74, (homely || 1) * Math.max(row === rows.air ? 0.14 : small ? 0.2 : 0.12, t.high * row.tall) * (large ? Math.max(1.7, Math.min(3.2, 0.36 / Math.max(0.12, t.high * row.tall))) : 1), ((!large && (t.high < 0.6 || small) ? 0.46 : 0.95) * 1000) / t.wide);
    const whole = byEye ? drawn() : (far ? AWAY : 1) * Math.min(most, own * (large ? Math.max(1.7, Math.min(3.2, 0.36 / own)) : 1), (broad * 1000) / t.wide);
    // What would stand before somebody wherever one puts it is cut a little smaller: a pig may be large, but one has to see the swineherd.
    const strips = row === rows.front && !small && !railed ? [rows.front, rows.middle] : [row];
    const sizes = !byEye && later({ name, far } as (typeof things)[number]) && opening.people?.length ? [1, ...(large ? [0.94, 0.89] : []), 0.84, ...(large ? [0.77] : []), 0.7, 0.58] : [1];
    const high = whole * (sizes.find((k) => k * whole < 0.12 || strips.some((r) => spot(r, HOME[at ?? 'middle'], (t.wide / 1000) * whole * k, whole * k, 0.5, clear).covers < 0.05)) ?? sizes.at(-1)!);
    put(strips, at, { wide: (t.wide / 1000) * high, high, worth: row === rows.front ? 0.5 : 0.35 }, (x, y, lift) => {
      const much = t.lit && row !== rows.back && row !== rows.air && t.high < 2.4 && mood.dark > 0.15 ? Math.min(2, 1 + high * 1.8) * (mood.dark > 0.3 ? 1 : 0.6) * (t.glow ? 0.55 : 1) : 0;
      if (much > (lamp?.much ?? 0)) lamp = { at: [x, y + high * 0.62, row.z + 0.26], colour: t.glow ?? '#ffb066', much };
      return thingCards(name, t, colour, x, HOVERS.has(name) ? y + 0.33 : y, high, lift, row, mood, count);
    });
  };
  // First what is large, then the people in front of it, and what is small finds a place beside them.
  const all = asked.length ? asked : things;
  all.filter((t) => !later(t)).forEach(lay);
  const met = new Map<string, number>();
  for (const asked of opening.people ?? []) {
    const who = personOf(asked.what);
    if (!who) continue;
    // Nobody walks on the open sea: whoever isn't in or on the water already gets a boat.
    const p = (opening.place === 'open sea' || opening.place === 'sea of long ago') && !afloat(asked) && who in KINDS && who !== 'mermaid' ? { ...asked, does: 'in a boat' } : asked;
    const over = p.does === 'walking on the ceiling' ? rows.ceiling : undefined;
    const where = over ? [over] : opening.place === 'table' || (afloat(p) && !SEAS.has(opening.place) && SHORES.has(opening.place)) ? [rows.middle] : afloat(p) && rows.back && QUAYS.has(opening.place) ? [rows.back] : SEAS.has(opening.place) ? [rows.front] : p.far ? [rows.middle] : [rows.front, rows.middle];
    // Without a name the second man in a scene is another man than the first.
    const nth = met.get(who) ?? 0;
    met.set(who, nth + 1);
    const book = seed.replace(/\d$/, '');
    const f = figureOf(who, p, dice(`${book}/${p.who?.toLowerCase() ?? `${who}${nth}`}`), dice(`${seed}/${count}`), carriedOf(p.holds, byEye));
    // A crowd is small enough already: any smaller and they are dolls.
    const large = (p.far ? (TOGETHER.includes(who) ? 0.82 : AWAY) : 1) * Math.min((rows.front.tall * LARGE * f.high) / 600, 0.92 / f.wide);
    // Somebody up in a tree: that is higher than they are, and what waits for them stands before it, if there is room for a tree there.
    const tree = POSES[p.does ?? '']?.seat === 'branch';
    const grown = Math.min(large, 0.98 / f.top);
    const roomy = tree && !over && spot(rows.middle, HOME[p.at ?? 'middle'], f.wide * grown, f.top * grown, 1, near).covers < 0.2;
    const size = roomy ? grown : Math.min(large, ((p.far ? (TOGETHER.includes(who) ? 0.82 : AWAY) : 1) * 0.7) / f.top);
    put(over ? [{ ...over, on: (x) => over.on(x) - f.top * size }] : roomy ? [rows.middle] : where, p.at, { wide: f.wide * size, high: f.top * size, worth: 1, tree: tree ? { under: 250 * size, left: 128 * size } : undefined }, (x, y, lift) => {
      const flip = p.faces ? p.faces === 'left' : x > 0.05;
      if (/candle|lantern|torch|lamp/.test(p.holds ?? '') && mood.dark > 0.3 && (!lamp || lamp.much < 1.5)) lamp = { at: [x + (flip ? -1 : 1) * 0.1, y + f.top * size * 0.6, rows.front.z + 0.24], colour: '#ffb066', much: 1.5 };
      const light = LIGHTS[p.holds ?? ''];
      if (light && mood.dark > 0.3 && (!lamp || lamp.much < light[1])) lamp = { at: [x + (flip ? -1 : 1) * 0.16, y + f.top * size * 0.7, rows.front.z + 0.24], colour: light[0], much: light[1] };
      const from = x - (flip ? -1 : 1) * (f.left + f.wide / 2) * size;
      const at = (ring: Ring, reads?: number): Ring => ring.map(([a, b]) => [from + (!flip ? a : reads === undefined ? -a : a - 2 * reads) * size, over ? y + (f.top - b) * size : y + b * size] as const);
      // Only the sheet at the back is thick: the pale edges of all the others would look like stitches.
      return f.leaves.map(({ colour, shapes, up, reads }, k) => ({
        shapes: shapes.map(({ ring, holes }) => ({ ring: at(ring, reads), holes: holes?.map((h) => at(h, reads)) })), tone: { ...mood.bare(colour, rows.front.far), high: rows.front.tall * 0.4, glow: seen(mood) + shineOf(colour, mood.dark) }, lift: lift + up, thick: k ? 0.0008 : 0.003, part: `${who}${count}`, called: p.who ?? who, move: { how: 'rock', far: 0.012, takes: 4.5 + (count % 3), about: [x, over ? y + f.top * size : y], after: count * 1.7 },
      }));
    }, 0.1, p.faces);
  }
  // In a room the small things stand on a table, those on one side together.
  const tabled = TABLES.has(opening.place) ? all.filter((t) => later(t) && TABLETOP.has(t.name) && !t.large) : [];
  for (const side of new Set(tabled.map((t) => t.at))) {
    const those = tabled.filter((t) => t.at === side).map((t) => {
      const c = THINGS[t.name];
      const high = Math.min(sized(c) && !byEye ? Math.max(0.088, beside(c) * rows.front.tall * LARGE) : Math.max(0.1, c.high * rows.front.tall * 0.86), 330 / c.wide);
      return { ...t, high, wide: (c.wide / 1000) * high };
    });
    const [top, wide] = [byEye ? 0.185 : 0.25, those.reduce((sum, t) => sum + t.wide + 0.015, 0.05)];
    put([rows.front, rows.middle], side, { wide: Math.max(0.2, wide), high: top + Math.max(...those.map((t) => t.high)), worth: 0.5 }, (x, y, lift) => {
      let from = x - wide / 2 + 0.03;
      const row = rows.front;
      return [...tableCards(x, y, Math.max(0.2, wide), top, lift, mood, row, count), ...those.flatMap((t, k) => {
        const at = from + t.wide / 2;
        from += t.wide + 0.015;
        const c = THINGS[t.name];
        if (c.lit && mood.dark > 0.15 && (lamp?.much ?? 0) < 1.4) lamp = { at: [at, y + top + t.high * 0.8, row.z + 0.26], colour: c.glow ?? '#ffb066', much: mood.dark > 0.3 ? 1.4 : 0.8 };
        return thingCards(t.name, c, t.colour, at, y + top - 0.006, t.high, lift + 0.012 + k * 0.002, row, mood, count * 10 + k);
      })];
    });
  }
  all.filter((t) => later(t) && !tabled.includes(t)).forEach(lay);

  // Tall ones further back lean the way the sky leans, or they would come through it when the book shuts.
  const tall = (cards: Card[]) => cards.some((c) => c.shapes.some(({ ring }) => ring.some(([, y]) => y > 0.42)));
  const layers: Layer[] = setting.layers.map((l) => (l.way === 1 && l.z < 0.05 && tall(l.cards) ? sheet(l.z, l.cards, 81, -1) : l));
  for (const [row, all] of cards) layers.push(row.z < 0.05 ? sheet(row.z, all, 81, -1) : sheet(row.z, all, 77));
  layers.sort((a, b) => a.z - b.z);
  const light = { ...mood.light, ...setting.light };
  const white = opening.weather === 'snow' && !there.inside && setting.ground.drawn !== 'waves' && !setting.ground.snowed;
  const ground = white ? { colour: mood.bare('#eef3f8').top, far: mood.bare('#e2eaf2', 0.3).top, drawn: setting.ground.drawn === 'path' ? ('path' as const) : ('snow' as const) } : setting.ground;
  return { layers, ground, light, falls: setting.falls ?? mood.falls, fire: setting.fire ?? lamp };
}

/** Something they carry that isn't among what hands know how to hold: small, with the arms round it. */
function carriedOf(holds: string | undefined, byEye: boolean): Carried | undefined {
  const name = holds && !(holds in HELD) ? thingOf(holds) : undefined;
  if (!name) return undefined;
  const t = THINGS[name];
  const high = Math.min(sized(t) && !byEye ? Math.max(46, Math.min(260, beside(t) * 600)) : Math.max(t.high < 0.12 ? 46 : 80, Math.min(230, t.high * 600)), 200_000 / t.wide);
  const cut = (sheets: Sheets, of: string) => place(sheets, 40, 30, high / 1000, false).map(({ ring, holes }) => ({ of: of as `#${string}`, ring: ring.map(([x, y]) => [x, 60 - y] as const), holes: holes?.map((h) => h.map(([x, y]) => [x, 60 - y] as const)) }));
  return t.art.flatMap(([c, shapes]) => cut(shapes, c.replace('*', '')));
}

/** A small round table with a cloth, for what would otherwise stand on the floor. */
function tableCards(x: number, y: number, wide: number, high: number, lift: number, mood: Mood, row: Row, n: number): Card[] {
  const half = wide / 2;
  const [top, drop] = [y + high, high * 0.34];
  const tone = (c: string) => ({ ...mood.bare(shift(c, 0, 0.88), row.far), high: high * 0.6, glow: seen(mood) });
  const leg: Ring = [[-0.02, high * 0.7], [0.02, high * 0.7], [0.016, high * 0.3], [0.03, high * 0.16], [half * 0.62, 0.012], [half * 0.62, 0], [0, high * 0.07], [-half * 0.62, 0], [-half * 0.62, 0.012], [-0.03, high * 0.16], [-0.016, high * 0.3]];
  const scallops = 7;
  const cloth: Ring = [[-half, 0], [half, 0], ...Array.from({ length: scallops * 6 + 1 }, (_, k): [number, number] => { const t = k / (scallops * 6); return [half * 0.97 - t * 2 * half * 0.97, -drop + 0.014 - Math.abs(Math.sin(t * scallops * Math.PI)) * 0.014]; })];
  const at = (r: Ring, dy = 0): Ring => r.map(([a, b]) => [x + a, dy + b] as const);
  const part = `table${n}`;
  return [
    { shapes: [{ ring: at(leg, y) }], tone: tone('#7a5233'), lift, thick: 0.004, part },
    { shapes: [{ ring: at(cloth, top - 0.008) }], tone: tone('#e3cfa6'), lift: lift + 0.004, thick: 0.003, part },
    { shapes: [{ ring: at([[-half * 0.86, -drop * 0.5], [half * 0.86, -drop * 0.5], [half * 0.85, -drop * 0.62], [-half * 0.85, -drop * 0.62]], top - 0.008) }], tone: tone('#a8322d'), lift: lift + 0.0075, thick: 0.0008, part },
    { shapes: [{ ring: at([[-half - 0.008, 0], [half + 0.008, 0], [half + 0.008, -0.014], [-half - 0.008, -0.014]], top) }], tone: tone('#f1e3c4'), lift: lift + 0.008, thick: 0.003, part },
  ];
}

function thingCards(name: string, t: Cutting, colour: Colour | undefined, x: number, y: number, high: number, lift: number, row: Row, mood: Mood, n: number): Card[] {
  const flip = x > 0.05;
  const burns = t.lit && mood.dark > 0.3;
  const part = `${name}${n}`;
  const move: Card['move'] = t.where === 'air' ? { how: 'bob', far: 0.018, takes: 5 + (n % 3), after: n } : t.where === 'water' ? { how: 'rock', far: 0.045, takes: 5, about: [x, y + high * 0.1], after: n } : undefined;
  const main = t.main ?? t.art.find(([c]) => c[0] === '*')?.[0].slice(1);
  const asked = colour && main && PAINT[colour];
  const apart = t.close && high < 0.5 ? Math.min(0.0032, (high * 0.13) / t.art.length) : 0.0032;
  return t.art.map(([c, shapes], k): Card => {
    const plain = c.replace('*', '');
    // Another colour keeps the lights and the darks of the drawing.
    const own = asked && c[0] === '*' ? blend(plain, shift(asked, (lightOf(plain) - lightOf(main)) * 0.9), t.main ? 0.96 : 0.82) : shift(plain, 0, 0.88);
    const lamp = burns && !(asked && c[0] === '*') && lightOf(plain) > 0.78;
    return {
      shapes: place(shapes, x, y, high / 1000, flip), lift: lift + k * apart + (k && high < 0.5 ? 0.0032 : 0), thick: k && high < 0.5 ? 0.0008 : 0.004, part, called: name, move,
      tone: lamp ? { top: blend(own, t.glow ?? '#ffd88a', 0.6), glow: 1.1 } : { ...mood.bare(own, row.far), high: high * 0.6, glow: seen(mood) + (t.close && high < 0.5 && lightOf(own) > 0.84 ? 0.42 : 0) },
    };
  }).map((card, k) => (burns && !k ? { ...card, shine: { at: [x, y + high * 0.55] as [number, number], wide: Math.max(0.5, high * 1.5), much: high > 0.3 ? 0.16 : 0.4, colour: t.glow ?? '#ffc873' } } : card));
}
