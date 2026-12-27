/** What the measurements of the drawn picture say (picture.mjs). The limits are explained in RUBRIC.md. */
const { compose, dice, moodOf, PLACES } = await import('./app.gen.mjs');
export const LIMIT = { shown: 0.6, face: 0.75, thing: 0.3, high: 52, less: 36, far: 30, small: 9, stands: 0.45, night: 0.35 };
const LOW = /lying|sleeping|in bed|crawling|on their stomach|sprawled|dead|swimming|in a boat|sick/;

const SMALL = /child|boy|girl|dwar|hobbit|baby|sitting|kneeling|crouching|reading|writing|at a table/;
const MANY = /crowd|two |three |children|soldiers|family|people|dancers|couple|boys |with /;

/** Whoever has no ground under their feet: further above the strip they stand on than any pose takes them. */
function hovers(opening, seed, spoil) {
  let scene = compose(opening, seed);
  scene = spoil ? spoil(scene) || scene : scene;
  const there = PLACES[opening.place] ?? PLACES.forest;
  const d = dice(seed + opening.place);
  const { rows } = there.make({ d, mood: moodOf(d, opening.time ?? 'day', opening.weather, there.inside), peopled: true, abed: false });
  const feet = new Map();
  for (const l of scene.layers) for (const c of l.cards) if (c.part && /\d$/.test(c.part)) for (const { ring } of c.shapes) for (const [x, y] of ring) if (y < (feet.get(c.part)?.y ?? 9)) feet.set(c.part, { x, y });
  return [...feet].flatMap(([part, { x, y }]) => {
    const above = y - Math.max(...[rows.front, rows.middle].filter(Boolean).map((r) => r.on(x)));
    return above > 0.09 ? [[part.replace(/\d+$/, ''), above]] : [];
  });
}
export { hovers };

export function lookOf(openings, measured) {
  const found = [];
  const say = (bad, n, what) => found.push([bad, n, what]);
  if (measured.broke) return [['fail', 0, `can't be drawn: ${measured.broke}`]];
  measured.forEach(({ seen }, n) => {
    for (const q of seen) {
      const { name } = q;
      const p = q.kind === 'person' ? openings[n].people[q.n] : openings[n].things[q.n];
      if (!q.drawn) { say(q.kind === 'person' ? 'fail' : 'left', n, `${name} is asked for and not there`); continue; }
      if (q.off) say('fail', n, `${name} is cut off by the edge of the screen`);
      if (q.kind === 'person') {
        if (q.shown < LIMIT.shown) say('fail', n, `only ${Math.round(q.shown * 100)}% of ${name} can be seen`);
        else if (q.face !== undefined && q.face < LIMIT.face && !p.far && !MANY.test(p.what) && !LOW.test(p.does ?? '')) say('fail', n, `the face of ${name} is hidden`);
        if (q.high < (p.far ? LIMIT.far : SMALL.test(`${p.what} ${p.does}`) ? LIMIT.less : LIMIT.high) && !LOW.test(p.does ?? '')) say('fail', n, `${name} is only ${Math.round(q.high)} high on the phone`);
      } else {
        // What the words speak of has to be there. An extra that nobody finds does no harm, but it is no use either.
        const told = name.split(' ').some((w) => w.length > 3 && openings[n].say.toLowerCase().includes(w.toLowerCase().replace(/s$/, '')));
        if (q.shown < LIMIT.thing) say(told ? 'fail' : 'look', n, `only ${Math.round(q.shown * 100)}% of the ${name} can be seen`);
        if (q.high < LIMIT.small && q.wide < LIMIT.small) say('fail', n, `the ${name} is too small to see`);
      }
      if (q.stands < LIMIT.stands) say('fail', n, `${name} doesn't stand out from what is behind`);
      else if (q.relit !== undefined && q.relit < LIMIT.night) say('fail', n, `${name} can't be made out when the light is changed`);
    }
  });
  return found;
}
