/** What somebody sits on, lies in or rides, drawn along with them. `behind` goes first, `over` comes over the lap. 0,0 is between the hips. */
import type { Body } from './body';
import type { Pose } from './pose';
import type { Pen } from './shape';

export function furniture(p: Pen, pose: Pose, b: Body, ground: number, when: 'behind' | 'over'): void {
  const wood = '#7a5233' as const;
  if (pose.seat === 'chair' || pose.seat === 'table') {
    if (when === 'behind') p.add(wood, `-46,-120! -34,-120! -32,${26}! -46,26!`, `-48,24! 56,24! 56,38! -48,38!`, `-46,36! -34,36! -38,${ground}! -50,${ground}!`, `42,36! 54,36! 58,${ground}! 46,${ground}!`);
    else if (pose.seat === 'table') {
      const top = Math.min(b.near.wrist[1], b.far.wrist[1]) + 22;
      p.add(wood, `34,${top}! 230,${top}! 230,${top + 14}! 34,${top + 14}!`, `48,${top + 12}! 60,${top + 12}! 58,${ground}! 48,${ground}!`, `204,${top + 12}! 216,${top + 12}! 216,${ground}! 206,${ground}!`);
    }
  }
  if (pose.seat === 'bed') {
    const [from, to] = [b.head.x! - 74, b.legs[0].ankle[0] + 36];
    if (when === 'behind') {
      p.add(wood, `${from - 16},-150! ${from},-156! ${from},${ground}! ${from - 16},${ground}!`, `${to},-40! ${to + 14},-40! ${to + 14},${ground}! ${to},${ground}!`, `${from - 4},52! ${to + 4},52! ${to + 4},74! ${from - 4},74!`);
      p.add('light', `${from},22! ${to},22! ${to},54! ${from},54!`, `${from + 2},22! ${from + 4},-40 ${from + 30},-92 ${from + 62},-86 ${from + 96},-10 ${from + 104},22!`);
    } else p.add('second', `-46,24! -30,-26 20,-40 110,-42 ${to - 40},-36 ${to - 14},-52 ${to},-20! ${to + 2},44! 100,50 -44,46!`).add('light', '-50,30! -34,-30 -8,-42! 10,-40! -10,-20 -22,34!').fold('main', `40,-34,2 60,0,4 56,46,6`, `150,-36,2 176,0,4 168,48,7`);
  }
}
