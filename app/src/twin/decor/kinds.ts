/** Which ornament is which, by what the library calls it. */

const KINDS: [kind: string, name: RegExp][] = [
  ['chess', /chess/i],
  ['owl', /\bowl\b/i],
  ['buddha', /buddha/i],
  ['butterflies', /painted tin|spherical tin|floral tin/i],
  ['flowers', /flower|\bplant\b/i],
  ['freshener', /air freshener/i],
  ['fireflies', /green .*tin|\btin\b/i],
  ['musicbox', /(decorative|dark|music) .*box|\bmusic box\b/i],
  ['keys', /\bkeys?\b/i],
  ['pen', /\bpen\b/i],
  ['ball', /exercise ball|gym ball/i],
];

const UNSURE = /uncertain|unclear|out of focus|partly|something/i;

/** The ornament for this name. 'standee' is its own photo on a card, for things nobody has modelled. */
export function kindOf(label = ''): string | undefined {
  const known = KINDS.find(([, name]) => name.test(label))?.[0];
  return known ?? (label && !UNSURE.test(label) ? 'standee' : undefined);
}
