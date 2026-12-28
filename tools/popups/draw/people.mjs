/**
 * The app's own people as outlines, for a drawing they are part of (a statue, a painting):
 *   node people.mjs '[{"kind": "man", "told": {"looks": ["glasses"]}}]'
 * Of each: its sheets from the back to the front, [colour, [[ring, hole, ...], ...]], in x and y down, 0,0 between the feet, 600 high.
 * `npm run bundle` in tools/popups comes first.
 */
const { figureOf, dice } = await import('../app.gen.mjs');
const all = JSON.parse(process.argv[2]).map(({ kind, told, seed = 'a' }) => {
  const { leaves, ...f } = figureOf(kind, told, dice(seed), dice(seed));
  const at = (ring) => ring.map(([x, y]) => [Math.round(x * f.high * 10) / 10, Math.round(-y * f.high * 10) / 10]);
  return leaves.map(({ colour, shapes }) => [colour, shapes.map(({ ring, holes }) => [at(ring), ...(holes ?? []).map(at)])]);
});
process.stdout.write(JSON.stringify(all));
