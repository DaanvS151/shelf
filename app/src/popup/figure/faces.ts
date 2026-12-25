/** Faces: in profile, looking to the right, 0,0 in the middle of the head and 84 from the crown to the chin. What age, build and character do to them, and what somebody feels. */
import type { Age } from './body';
import type { Feels } from './pose';
import type { Knot, Paper, Pen } from './shape';

/** Another face than people usually have. */
export type Profile = 'hooked' | 'witch' | 'orc';
export type Ears = 'round' | 'pointed' | 'none';
export interface Face {
  age: Age;
  her: boolean;
  /** 1 is stout, less than 0 thin. */
  stout: number;
  /** 0 to 1, always the same for the same person: which nose, which chin, whether she wears earrings. */
  own: number;
  profile?: Profile;
  feels?: Feels;
  ears?: Ears;
}

/** A round one, or an oval that is turned. */
export const blob = (x: number, y: number, rx: number, ry = rx, rot = 0): Knot[] =>
  Array.from({ length: 8 }, (_, n) => {
    const [a, r] = [(n * Math.PI) / 4, (rot * Math.PI) / 180];
    const [u, v] = [Math.cos(a) * rx, Math.sin(a) * ry];
    return { x: x + u * Math.cos(r) - v * Math.sin(r), y: y + u * Math.sin(r) + v * Math.cos(r) };
  });

const INK: Paper = '#2a2230';
const BACK = '-14,34 -23,28 -29,18 -35,2 -31,-24 -14,-41';
// From between the eyes to the upper lip.
const NOSES = {
  him: ['33,-1 38.8,6! 37.6,9.8 30.6,11.6!', '29.4,-2 36,3 38.8,7 36.4,10.8 30.6,11.6!', '33.6,-5 37.6,0.5 40.4,9! 37,11.8 30.8,12!', '30.4,-1 36,4.6 40,8.6 38,12 33,13 30.6,12.4!'],
  her: ['28.4,-3 33,2 36.2,4.8! 34.6,8.2 29.4,10!', '29,-3 36.4,6.2! 34.6,9 29.6,10.6!', '28,-1 33,2.6 36.2,6 34.4,9.4 29.6,10.4!'],
  child: ['28,-1 32.6,2 35.6,5.4 33.8,9 29.4,10!', '27.6,0 33.4,2 36.2,4.8! 34.2,8.6 29,10!'],
  oldHim: ['34,-6 38.6,1 42.6,10! 39.6,13.4 31.4,13!', '30.4,-2 37,3 42,8 41.4,13 36,14.4 31,13.2!'],
  oldHer: ['31.6,-4 36.4,2 39.4,9! 37,12 30,12!', '29.4,-1 35.4,4 38.4,8 36.6,11.8 30,12!'],
};
/** From under the lower lip to under the jaw. */
const CHINS = {
  him: ['30,31.5 32,37 27.5,43.5 18,45.5 4,42.5', '29,31 29.5,36.5 24.5,43 15,44.5 3,41'],
  her: ['28,30 28.5,35 23.5,40.5 15,42 2,38', '27.5,30 27,34.5 21.5,40.5 13,41.5 1,37.5'],
  child: ['27.5,29.5 27,34 22,40.5 13,42.5 0,39.5', '27.5,29.5 26.5,34.5 20.5,41.5 11,43 -1,39'],
  oldHim: ['28,31.5 32.5,36 30,43 20,45.5 11,43 6,46.5 -4,42', '28,32 31,38 25.5,44.5 15,46 7,44 2,46 -6,41'],
  oldHer: ['27,31 30,35.5 26.5,41.5 17,43 9,41 3,43 -5,38.5'],
};
/** From the nose to under the lower lip, and the line of the mouth itself. Lips are of their own paper. */
interface Mouth {
  edge: string;
  line?: string;
  lips?: string;
  open?: boolean;
}
const MOUTHS: Record<string, Mouth> = {
  calm: { edge: '31.8,17 29.4,20.6! 30.8,24.6', line: '19,19.6,1.4 24.4,21.4,2.8 30,20.7,2', lips: '21.4,20! 27,18.4 30.4,17.2 31.8,18.2 30,20.7! 30.8,23 28,24.6 24.4,23.2' },
  glad: { edge: '31.8,16 29.6,19.4! 30.8,23.6', line: '16,14.8,1.2 19.6,19.8,2.8 25,21.4,3 30.4,19.4,1.8', lips: '18,15.8! 23.6,18.4 30,16.2 31.6,17.2 30,19.5! 30.6,22 27,24 21.6,21.6' },
  down: { edge: '31.8,16.6 29.6,19.8! 30.8,24', line: '19,25,1.4 24,21.4,2.8 30,20,2', lips: '20.4,24.6! 26,18.6 30.2,17 31.6,18 30,20! 30.6,22.6 27.6,24' },
  tight: { edge: '31.4,17.4 30,20.6! 31,24', line: '19,22.4,1.6 25,21,3.2 30.4,20.8,2.2', lips: '20.4,22! 27,19 31,18.4 30.2,20.7! 30.6,22.6 26.6,23.4' },
  small: { edge: '31.8,16 30.4,17.8! 31,25', open: false },
  wide: { edge: '32,15.4! 25,20! 27.4,32!', open: true },
};
const MOUTH_OF: Record<Feels | 'calm', keyof typeof MOUTHS> = { calm: 'calm', glad: 'glad', sad: 'down', afraid: 'small', angry: 'tight', asleep: 'calm', stern: 'tight', amazed: 'small', laughing: 'wide', shouting: 'wide', crying: 'down' };
const mouthOf = (f: Face) => MOUTHS[MOUTH_OF[f.feels ?? 'calm']];
const pick = <T>(all: T[], own: number): T => all[Math.min(all.length - 1, Math.floor(own * all.length))];

const ODD: Record<Profile, { head: string; neck?: string }> = {
  hooked: { head: '8,-42 24,-31 29.5,-15 29,-9 39,-3 47,9 46,15.5! 41,14 32,14! 33.5,18 30,22! 33,26 30,31 34.5,36 29.5,43 18,45.5 4,42.5' },
  // Nose and chin nearly meet.
  witch: { head: '0,-41 21,-33 28,-17 28.5,-9 38,-7 47,3 53,18! 46,16.5 37,13 31,15! 32,18 28,22.5! 30,25.5 29,28.5 37,33 46,40.5! 38,46 24,47 6,41' },
  // A brow like a shelf, a flat nose and a jaw that sticks out.
  orc: { head: '-2,-38 15,-34 28,-27 39,-18 39,-11! 34,-6 38,3 47,9 47,17! 38,18.5 43,22 45,26! 49,32 50,42 43,54 26,61 4,55', neck: '14,40! 13,68 17,84! -38,84! -38,48 -42,20!' },
};

/** The outline of the head, down to under the jaw and round the back. */
function outline(f: Face): string {
  const { age, her, own, profile } = f;
  if (profile) return `${ODD[profile].head} ${profile === 'orc' ? '-16,46 -34,36 -42,22 -44,2 -40,-20 -22,-34' : BACK}`;
  const old = age === 'old';
  const kind = age === 'child' ? 'child' : old ? (her ? 'oldHer' : 'oldHim') : her ? 'her' : 'him';
  const top = age === 'child' ? '6,-44 23,-36 31,-19 28.5,-7' : her ? '8,-42 22,-33 28.5,-18 27,-8.5' : '8,-42 23.5,-32 29,-17 27.5,-9';
  const chin = pick(CHINS[kind], (own * 7.3) % 1);
  const mouth = mouthOf(f);
  // With the mouth wide open the jaw drops.
  return `${top} ${pick(NOSES[kind], own)} ${mouth.edge} ${mouth.open ? chin.split(' ').slice(1).map((q) => { const [x, y] = q.split(',').map(Number); return `${x - 2.5},${y + 5}`; }).join(' ') : chin} ${BACK}`;
}

/** The neck and the head, the cheek and what the years have done. */
export function skull(p: Pen, f: Face, neck = true): void {
  const { age, her, stout, profile, feels } = f;
  const child = age === 'child';
  if (neck) {
    p.add('skin', (profile && ODD[profile].neck) ?? (child ? '2,28! 2,50 5,66! -21,66! -20,44 -26,14!' : her ? '1,28! 1,54 5,76! -20,76! -19,46 -26,14!' : '6,30! 5.5,54 9,76! -24,76! -23,46 -28,14!'));
    // The jaw throws its shadow on it.
    if (profile === 'orc') p.add('shade', '-38,34! 14,50! 13,68! -6,66 -26,56 -38,44!');
    else p.add('shade', child ? '-24,26! 4,36! 3,50 -7,48 -17,41!' : her ? '-23,28! 3,36! 2,52 -7,50 -16,43!' : '-26,28! 7,40! 6,57 -5,55 -16,47!');
    if (stout > 0.6 && profile !== 'orc') p.add('skin', '-20,24! 2,38 19,39! 23,45 19,53.5 7,58 -8,55 -18,46!');
  }
  p.add('skin', outline(f));
  if (stout > 0.6) p.line('shade', '21,40,1.4 14,45.5,3 4,45,1.4');
  if (profile === 'orc') p.add('shade', '6,-22! 22,-26 36,-19 39,-12! 30,-13 14,-10').line('shade', '30,17,1.6 24,25,3.4 25,34,1.6', '-4,30,1.6 2,40,3.4 12,46,1.6');
  else p.add('blush', blob(child ? 12 : 11, child ? 17 : 15, child ? 8.4 : feels === 'glad' || feels === 'laughing' ? 8 : 7, child ? 7.4 : 6.2, -14));
  // The wing of the nose.
  if (profile !== 'orc') p.line('shade', age === 'old' || profile ? '33.5,7,1.2 31,10,2.4 33,12.4,1.2' : '31.4,5.4,1 29.6,8,2 31,10,1');
  if (age === 'old') {
    p.line('shade', '28.4,13,1.2 21,17,2.4 17,25.4,1.2', '11,7.6,1 16,9.4,2 21,8,1', '7,-3,1.8 1.6,-6,0.8', '7,0,1.8 1,0.6,0.8', '14,-27,0.8 20,-27.6,1.8 26,-25,0.8');
  } else if (stout < -0.4 && !child) p.line('shade', '6,20,1.2 11,28,3 18,33,1.2');
  if (profile === 'witch' && age === 'old') p.add('shade', blob(43, 2, 3.2));
}

/** Drawn last on the face: over a beard. */
export function mouth(p: Pen, f: Face, bearded = false): void {
  const m = mouthOf(f);
  if (f.profile === 'orc') { p.line('#6e2424', f.feels === 'laughing' || f.feels === 'shouting' ? '22,30,3 33,27,9 45,27,7' : '20,31,2 32,28,4 45,26.5,3'); return; }
  if (f.profile === 'witch' && !m.open) { p.line('lip', '12,19,1.4 19,24.5,3.6 29,23,2.4'); return; }
  if (m.open) {
    p.at({ y: bearded ? 4 : 0 }, (q) => void q.add('#6e2424', '32,15.4! 26,15.8 18,14.6! 17.6,21 20.6,28.6 27.8,32.4! 28.6,25')
      .add('light', '31.6,15.7! 26,16 18.8,15! 19.4,18.4 25,19.8 30.6,19.4!').add('#c9655c', '21,28! 23,25 27,25.8 28,32! 23.6,31'));
    return;
  }
  if (m.open === false) { p.add('#6e2424', blob(28.6, 22, 3.6, f.feels === 'amazed' ? 5 : 4)); return; }
  if (f.her && f.age !== 'child' && f.age !== 'old' && !bearded && m.lips) { p.add('lip', m.lips); return; }
  if (m.line) p.line(bearded ? '#8a3f38' : 'lip', m.line);
}

/** What one sees of the mouth between a moustache and a beard. */
export const lipOf = (p: Pen, f: Face) => { if (!mouthOf(f).open) p.line('lip', f.feels === 'sad' || f.feels === 'crying' || f.feels === 'angry' || f.feels === 'stern' ? '18,27.6,1.4 24,25.4,3.2 31,24.4,1.8' : f.feels === 'glad' ? '17,24,1.4 24,27,3.4 31,24.4,1.8' : '18,25.4,1.4 24,26,3.2 31,24.6,1.8'); };

/** `x,y,wide` for every word of a line, moved. */
const shifted = (line: string, dx: number, dy: number, k = 1) => line.split(' ').map((q) => { const [x, y, w] = q.split(',').map(Number); return `${x + dx},${y + dy}${w === undefined ? '' : `,${w * k}`}`; }).join(' ');
const BROWS: Record<Feels | 'calm', string> = {
  calm: '8.5,-14,2 15.5,-18.4,4.6 25.5,-15.8,2.4', glad: '8,-14.5,2 15.5,-20.4,4.6 25,-17.6,2.2', sad: '7.5,-12.4,2 15.5,-16.6,4.4 25,-21.4,2.6', afraid: '7.5,-14.6,2 15.5,-19,4.4 25,-24,2.6',
  angry: '7,-20.6,2 15.5,-18.2,5.6 27,-10.6,3.6', stern: '7.5,-16.6,2.2 16,-16.4,5.2 27,-12,3', asleep: '8.5,-12.4,2 16,-16,4.2 25,-13.2,2.2', amazed: '8,-18,2 16,-24,4.6 25.5,-20.6,2.2',
  laughing: '8,-15.5,2 15.5,-21,4.6 25,-17.6,2.2', shouting: '7,-20,2 15.5,-18.4,5.6 27,-11.4,3.4', crying: '7.5,-12.4,2 15.5,-16.8,4.4 25,-21.8,2.6',
};

export function eye(p: Pen, f: Face): void {
  const { age, her, profile } = f;
  const feels = f.feels ?? 'calm';
  const child = age === 'child';
  const y = child ? 3 : 0;
  const thick = (her || child ? 0.72 : age === 'old' ? 1.4 : 1) * (0.86 + ((f.own * 5.7) % 1) * 0.34);
  if (profile === 'orc') {
    p.add('#f0c659', '20,-9! 34,-10! 33,-3 27,-1 21.5,-3').add(INK, blob(30, -6.4, 2.6, 3.4));
    p.line('brow', '10,-17,3 22,-18,8 38,-11,5');
    return;
  }
  p.at({ x: 0, y }, (q) => {
    q.line('brow', shifted(BROWS[feels], 0, her ? -1.4 : 0, thick));
    if (feels === 'asleep' || feels === 'laughing' || feels === 'crying') {
      // Closed: the lashes lie on the cheek; whoever laughs has them the other way round.
      if (feels !== 'laughing') q.line(INK, '10,-1.6,1.4 14.5,2.6,3.2 20,3,3.2 25.5,-0.6,1.6', ...(her || child ? ['14,2,2 11.4,6,1', '19,3,2 18.6,7.4,1', '23,1.4,2 25,5.4,1'] : []));
      else q.line(INK, '10,2,1.4 14,-4.4,3.2 20,-5.2,3.4 25.5,0.6,1.6');
      if (feels === 'crying') q.add('#9cc3d4', '14.6,6! 19.4,14 18.4,19.6 14.6,21.4 10.6,19 10.4,13.6!', '9,25! 12,30 11.4,33.6 8.4,34.6 5.8,32.6 6,29!');
      return;
    }
    const wide = feels === 'afraid' || feels === 'amazed';
    const low = feels === 'angry' || feels === 'stern' || feels === 'shouting';
    const heavy = feels === 'sad' || (age === 'old' && !wide && !low);
    // A dark leaf with a gleam in it; a sliver of white behind it says which way they look.
    if (wide) q.add('white', blob(18.4, -1.6, 6.6, 7.4)).add(INK, blob(20, -1.4, 3.3, 4.6)).add('light', blob(21, -3, 1.2)).line(INK, '10.4,-4.4,1 14,-8.6,2 19.6,-9.6,2.2 25,-6,1.2');
    else {
      q.add('white', low ? '11.4,-2! 16,-4.6 21,-3! 20,3.6 14.6,2.4' : heavy ? '11,0.4! 15,-3.6 20,-4! 19.6,4 14.4,3' : '11,-0.6! 14.6,-5.4 20,-6! 19.6,4 14.2,3');
      q.add(INK, low ? '15.4,-5! 23.4,-2.8! 23,1.6 19.6,4.4 16,2' : heavy ? '15.4,-4.6! 23.2,-3.8! 23,1 19.4,4.4 15.8,1.8' : blob(19.4, -1.4, 3.9, 5.7));
      q.add('light', blob(20.8, low ? -1 : heavy ? -1.6 : -3.4, 1.3));
      q.line(INK, low ? '9.4,-3.4,1.4 15.6,-6,2.8 25.4,-2.4,1.8' : heavy ? '9.2,0.6,1.2 14.4,-4.8,2.4 20,-5.6,2.6 25,-2.8,1.4' : '9.4,-0.4,1.2 13.6,-6.2,2.3 19.4,-7.9,2.6 24.8,-4.4,1.4');
      if (her) q.line(INK, low ? '23.6,-3.2,2.2 28.6,-5,0.8' : heavy ? '23.4,-3.8,2.2 28.6,-5.6,0.8' : '22.8,-6,2.3 28.4,-8.8,0.8');
    }
  });
}

/** Over the hair, and under a hat. */
export function ear(p: Pen, f: Face, jewel = true): void {
  if (f.ears === 'none') return;
  if (f.ears === 'pointed') { p.add('shade', '-4,-7! -14,-14 -26,-24 -45,-33! -38,-14 -26,2 -16,12 -7,12!').add('skin', '-3,-6! -13,-12 -25,-21 -43,-31! -34,-13 -23,1 -14,10 -6,10!').add('blush', '-9,-3! -20,-11 -32,-21! -25,-9 -13,4!'); return; }
  const k = f.age === 'old' ? 1.04 : f.age === 'child' ? 0.84 : f.her ? 0.8 : 0.9;
  p.at({ x: -12, y: 2, size: k }, (q) => {
    q.add('shade', '7,-8! 1,-12 -7,-9 -9,-1 -6,6 -2,12 4,11!').add('skin', '8,-7! 2,-10.4 -5,-7.6 -7,-0.6 -4.4,5 -0.6,10.4 5,9.4!').line('blush', '4,-4,1.4 -1.4,-5.4,2.6 -3.2,-0.6,2.8 0.4,4,1.4');
    if (jewel && f.her && f.age !== 'child' && f.age !== 'teen' && f.own > 0.4) q.add('#d3a13a', blob(1.4, 14.6, 3.2, 4));
  });
}
