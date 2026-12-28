/** Books by the colour of their spine: which colour somebody would call it, and in what order they make a rainbow. */

export type Family = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'brown' | 'cream' | 'white' | 'grey' | 'black';

/** In the order of the rainbow, and then what is not in it. `show`: what its swatch looks like. */
export const FAMILIES: { id: Family; name: string; show: string }[] = [
  { id: 'red', name: 'Red', show: '#bb2f2c' },
  { id: 'orange', name: 'Orange', show: '#dd7d2f' },
  { id: 'yellow', name: 'Yellow', show: '#e3b93f' },
  { id: 'green', name: 'Green', show: '#46805a' },
  { id: 'blue', name: 'Blue', show: '#2f6496' },
  { id: 'purple', name: 'Purple', show: '#6d4b85' },
  { id: 'pink', name: 'Pink', show: '#d57f98' },
  { id: 'brown', name: 'Brown', show: '#7c5236' },
  { id: 'cream', name: 'Cream', show: '#dcc296' },
  { id: 'white', name: 'White', show: '#f1ede4' },
  { id: 'grey', name: 'Grey', show: '#8f8c88' },
  { id: 'black', name: 'Black', show: '#23211f' },
];

/** How light a colour looks (0 to 1), how strong it is (0 to about 0.3) and its angle on the colour wheel: OKLCH. */
export function lch(hex: string): [light: number, strong: number, hue: number] | undefined {
  if (!/^#[\da-f]{6}$/i.test(hex)) return undefined;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

/**
 * What people would call it. What we know is the average of a photo of the whole spine, and the photos are warm and a
 * little dim: old paper is beige in them, and green leather with gold on it is nearly brown. The numbers were set by
 * looking at some 850 spines.
 */
export function familyOf(hex: string): Family {
  const [L, C, h] = lch(hex) ?? [0.5, 0, 0];
  const warm = h > 20 && h < 95;
  const cold = h >= 95 && h < 320;
  if (L < 0.26 || (L < 0.36 && C < (cold ? 0.02 : 0.035))) return 'black';
  if (L > 0.7 && h > 15 && h < 112 && C < (h > 85 ? 0.09 : 0.1)) return C < 0.045 ? 'white' : 'cream';
  if (C < (cold ? 0.023 : warm ? 0.036 : 0.025)) return L > 0.74 ? 'white' : L < 0.4 ? 'black' : 'grey';
  if (h >= 340 || h < 12) return L > 0.6 ? 'pink' : 'red';
  if (h < 42) return L > 0.7 && C < 0.15 ? 'pink' : C > (h < 30 ? 0.065 : 0.078) && (L < 0.68 || h < 34) ? 'red' : C > 0.1 ? 'orange' : 'brown';
  if (h < 70) return L > 0.6 && C > 0.1 ? 'orange' : 'brown';
  if (h < 95) return L > 0.64 && C > 0.09 ? 'yellow' : 'brown';
  if (h < 112) return L > 0.7 ? 'yellow' : 'green';
  if (h < 195) return 'green';
  if (h < 288) return 'blue';
  return L > 0.65 && h > 320 ? 'pink' : 'purple';
}

/** How many stand side by side before the eye starts again. */
const WAVE = 12;

/** One family from light to dark. Those that are about as light go to and fro along the colour wheel, so no neighbour jumps out. */
export function shaded<T extends { colour?: string }>(list: readonly T[]): T[] {
  const known = list.map((x) => ({ x, at: lch(x.colour ?? '') ?? ([0, 0, 0] as const) })).sort((a, b) => b.at[0] - a.at[0]);
  const turned = (h: number) => (h + 30) % 360; // red lies on both sides of nought
  const out: T[] = [];
  for (let n = 0; n * WAVE < known.length; n++) {
    const wave = known.slice(n * WAVE, (n + 1) * WAVE).sort((a, b) => turned(a.at[2]) - turned(b.at[2]));
    out.push(...(n % 2 ? wave.reverse() : wave).map(({ x }) => x));
  }
  return out;
}

/** All of them by family, in the order of the rainbow; a colour that nothing has is left out. */
export function rainbow<T extends { colour?: string }>(list: readonly T[]): { family: Family; items: T[] }[] {
  const by = new Map<Family, T[]>();
  for (const x of list) {
    if (!x.colour || !lch(x.colour)) continue;
    const family = familyOf(x.colour);
    if (by.has(family)) by.get(family)!.push(x);
    else by.set(family, [x]);
  }
  return FAMILIES.flatMap(({ id }) => (by.has(id) ? { family: id, items: shaded(by.get(id)!) } : []));
}

/** What stands on each board of this width: as many as fit. Something wider than the board gets one to itself. */
export function boards(widths: readonly number[], room: number, gap = 0): [from: number, to: number][] {
  const out: [number, number][] = [];
  let from = 0;
  let used = 0;
  widths.forEach((w, n) => {
    if (n > from && used + gap + w > room) {
      out.push([from, n]);
      from = n;
      used = 0;
    }
    used += (n > from ? gap : 0) + w;
  });
  if (from < widths.length) out.push([from, widths.length]);
  return out;
}
