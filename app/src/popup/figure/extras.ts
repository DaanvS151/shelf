/** What comes on top of the clothes: a cloak, a shawl, wings. */
import type { Body } from './body';
import { skirtOf } from './clothes';
import type { Pen } from './shape';

type Draw = (p: Pen, b: Body) => void;
const onChest = (draw: (p: Pen) => void): Draw => (p, b) => void p.at(b.chest, draw);
/** `under` lies behind everybody, `on` over the chest and the skirt, `last` over the head as well. */
export const EXTRAS: Record<string, { under?: Draw; on?: Draw; last?: Draw }> = {
  cloak: { under: (p, b) => cloak(p, b) },
  wings: { under: onChest((p) => p.add('light', '-10,30! -60,-40 -130,-90 -190,-80! -176,-20! -186,0! -160,40! -164,70! -130,96! -128,130! -90,140 -30,100').line('second', '-40,50,3 -110,0,4 -170,-50,3', '-40,66,3 -110,40,4 -156,20,3', '-40,84,3 -90,84,4 -128,74,3')) },
  shawl: { on: onChest((p) => p.add('second', '-20,-6! -52,10 -66,50 -70,110! -30,120 10,96 36,60! 46,30 34,6 20,-4!').fold('main', '-30,14,2 -46,60,6 -58,112,3', '-12,16,2 -14,60,6 -26,114,3')) },
  scarf: { last: onChest((p) => p.add('second', '-26,-16! 0,-4 24,-14! 30,4 10,18 -20,16 -34,4!', '-26,4! -8,8! -14,60 -16,98! -40,96! -38,50')) },
};

function cloak(p: Pen, b: Body): void {
  const { shape } = skirtOf(b, { long: 0.86, flare: [44, 66] });
  p.add('second', shape);
  p.at(b.chest, (q) => q.add('second', '-20,-10! -58,16 -70,60 -66,130 -62,190! 62,190! 60,60 50,14 20,-8!'));
}
