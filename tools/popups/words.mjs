/** What a script can decide about the words of a pop-up and what is asked of the scissors. Gives a list of [how bad, opening, what]. */
const { PLACES, THINGS, WORDS, personOf, thingOf } = await import('./app.gen.mjs');

export const LEAST = 90;
export const MOST = 200;
/** What gives away that nobody told this: a slogan, a review, a promise. */
export const STOCK = new RegExp([
  String.raw`\bnothing is (?:what|as) it seems\b`, String.raw`\beverything (?:changes|will change)\b`, String.raw`\bchanges? everything\b`, String.raw`\bwill change (?:both |all )?(?:of )?(?:their|his|her) (?:life|lives)\b`,
  String.raw`\bin this (?:book|story|novel)\b`, String.raw`\bthis (?:book|novel|story) (?:is|tells|shows|follows)\b`, String.raw`\bthe (?:author|writer) (?:shows|takes us|explores)\b`,
  String.raw`\b(?:must|has to|have to) (?:learn|discover|find out who|confront|face (?:his|her|their))\b`, String.raw`\bfind(?:s)? out who (?:he|she|they) really\b`, String.raw`\bfull of (?:danger|adventure|intrigue|mystery|wonder|secrets)\b`,
  String.raw`\ba (?:tale|story|journey|world) of\b`, String.raw`\bjourney (?:begins|that)\b`, String.raw`\bfollow (?:your|his|her|their) dreams?\b`, String.raw`\bwhat it (?:really )?means to\b`, String.raw`\bcross(?:es)? (?:his|her|their) path\b`,
  String.raw`\blittle (?:does|do|did) (?:he|she|they)\b`, String.raw`\bswept (?:up|into|away)\b`, String.raw`\b(?:bustling|vibrant|colou?rful,)\b`, String.raw`\bfor ever\.$`, String.raw`\bagainst all odds\b`, String.raw`\brace against time\b`,
  String.raw`\b(?:haunting|gripping|luminous|masterful|unflinching|unforgettable|heartwarming|page-turner|must-read|tapestry|testament)\b`, String.raw`\bnot (?:just|only|merely)\b`, String.raw`\bbut (?:soon|then) (?:everything|nothing)\b`,
].join('|'), 'i');
const AGES = [['toddler', 'boy', 'teenage boy', 'young man', 'man', 'old man'], ['girl', 'teenage girl', 'young woman', 'woman', 'old woman']];
const MARKS = /[!;\u2014\u2013\u2026]|\.\.\./;
const AFRIKAANS = /\b(?:die|het|nie|sy|haar|wat|vir|maar|toe|hulle|ek|jy|hy|en|van|dat|om)\b/gi;
const NIGHT = /\b(?:at night|one night|that night|by night|in the dark|midnight|moonlight|by the light of the moon|under the stars|tonight)\b/i;
const DAY = /\b(?:morning|at noon|midday|afternoon|in broad daylight|at breakfast|after breakfast|at lunch)\b/i;
const FALLS = [['snow', /\b(?:snows|snowing|in the snow|snowstorm|through the snow)\b/i], ['rain', /\b(?:it(?:'s| is) raining|it rains|in the rain|pouring)\b/i], ['fog', /\b(?:in the fog|thick fog|fog is so)\b/i]];

const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'");
const sentences = (t) => t.match(/[^.]+(?:\.(?=["”'\s]|$)["”']?|$)/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
/** Names in a text: what has a capital where no sentence begins. */
function namesIn(text) {
  const out = new Set();
  for (const s of plain(text).split(/(?<=[.:"”])\s+/)) for (const [n, w] of (s.match(/[A-Za-z][A-Za-z'-]*/g) ?? []).entries()) if (n && /^[A-Z][a-z]{2,}/.test(w)) out.add(w.replace(/'s$/, '').replace(/s'$/, 's'));
  return out;
}
function steps(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let row = Array.from({ length: b.length + 1 }, (_, n) => n);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const COMMON = new Set('English French German Dutch British American African South North West East Christmas Easter God Lord Lady Sir Miss Mrs King Queen Prince Princess Duke Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Europe Africa America England London Paris'.split(' '));

/** `source`: all that we have about the book, with the names spelled as they are. */
export function wordsOf(book, source, elsewhere = new Map(), id = '') {
  const found = [];
  const say = (bad, n, what) => found.push([bad, n, what]);
  const { openings } = book;
  if (openings.length !== 3) say('fail', 0, `${openings.length} openings, where there should be three`);
  const known = new Set((plain(source).match(/[A-Za-z][A-Za-z'-]*/g) ?? []).map((w) => w.replace(/'s$/, '')));
  const names = new Set([...known].filter((w) => /^[A-Z][a-z]{2,}/.test(w)));
  const every = openings.map((o) => namesIn(o.say));
  const ask = new Set();
  // Twins may be called Boindil and Boendal: whoever is in a picture by that name is meant.
  const cast = new Set(openings.flatMap((o) => (o.people ?? []).flatMap((p) => plain(p.who ?? '').match(/\b[A-Z][a-z]{3,}/g) ?? [])));
  openings.forEach((o, n) => {
    const t = o.say;
    if (t.length < LEAST || t.length > MOST) say(t.length < LEAST || t.length > MOST + 20 ? 'fail' : 'look', n, `${t.length} characters, where ${LEAST} to ${MOST} read well`);
    if (MARKS.test(t)) say('fail', n, `"${MARKS.exec(t)[0]}" doesn't belong here`);
    if (t.includes('?')) say('look', n, 'a question');
    if (STOCK.test(t)) say('fail', n, `"${STOCK.exec(t)[0]}" is a stock phrase`);
    if (/\bsoon\b/i.test(t) && /\bsoon (?:he|she|they|everything|nothing|find|must)\b/i.test(t)) say('look', n, 'a promise with "soon"');
    if (!/[.]["”']?$/.test(t)) say('fail', n, 'the last sentence is not finished');
    if ((plain(t).match(AFRIKAANS) ?? []).length > 6) say('fail', n, 'this is not in English');
    const long = sentences(t).map((x) => x.split(/\s+/).length);
    if (Math.max(...long) > 34) say('look', n, `a sentence of ${Math.max(...long)} words`);
    if (long.length >= 3 && Math.max(...long) <= 9) say('look', n, 'only short statements, one after the other');
    if (/\b(\w+), (\w+),? and (\w+)\b/.test(t) && /\b(?:love|loss|friendship|family|courage|hope|danger|betrayal|death|war),/i.test(t)) say('fail', n, 'a row of three big words');
    // Names: known, or nearly the same as one that is known.
    for (const w of every[n]) {
      if (known.has(w) || COMMON.has(w)) continue;
      const near = [...names].find((k) => k !== w && !known.has(w) && k[0] === w[0] && w.length >= 4 && steps(k, w) <= (w.length > 6 ? 2 : 1) && !k.startsWith(w) && !w.startsWith(k));
      if (near) say('look', n, `"${w}" looks like a misspelt "${near}"`);
      else ask.add(w);
    }
    // Half a name right: "Robert Parker" where the book has a Richard Parker.
    for (const [, a, b] of plain(t).matchAll(/\b([A-Z][a-z]{2,}) (?=([A-Z][a-z]{2,}))/g)) if (known.has(b) && !known.has(a) && !COMMON.has(a) && !COMMON.has(b)) { const right = new RegExp(`\\b([A-Z][a-z]{2,}) ${b}\\b`).exec(plain(source)); if (right && !COMMON.has(right[1])) say('look', n, `"${a} ${b}", where the book has "${right[0]}"`); }
    for (const [m, set] of every.entries()) if (m < n) for (const w of every[n]) for (const v of set) if (v !== w && !(cast.has(v) && cast.has(w)) && v[0] === w[0] && w.length >= 4 && steps(v, w) === 1 && !v.startsWith(w) && !w.startsWith(v)) say('fail', n, `"${v}" and "${w}": one of them is misspelt`);
    for (const p of o.people ?? []) for (const w of plain(p.who ?? '').match(/\b[A-Z][a-z]{3,}/g) ?? []) for (const v of every[n]) if (v !== w && !cast.has(v) && v[0] === w[0] && steps(v, w) <= (w.length > 6 ? 2 : 1) && !v.startsWith(w) && !w.startsWith(v)) say('fail', n, `"${v}" in the words is "${w}" in the picture`);
    // What is asked of the scissors.
    if (!(o.place in PLACES)) say('fail', n, `there is no place "${o.place}"`);
    for (const x of o.things ?? []) if (!thingOf(x.what)) say('fail', n, `nobody can cut a "${x.what}"`);
    for (const p of o.people ?? []) {
      if (!personOf(p.what)) say('fail', n, `nobody can cut a "${p.what}"`);
      if (p.does && !WORDS.does.includes(p.does)) say('fail', n, `nobody can be "${p.does}"`);
      if (p.holds && !WORDS.holds.includes(p.holds) && !thingOf(p.holds)) say('fail', n, `nobody can hold a "${p.holds}"`);
      for (const l of p.looks ?? []) if (!WORDS.looks.includes(l)) say('look', n, `"${l}" is not a look, and is left out`);
    }
    if (!(o.people?.length || o.things?.length)) say('fail', n, 'nobody and nothing in it');
    if ((o.things?.length ?? 0) > 4 || (o.people?.length ?? 0) > 3) say('fail', n, 'more than anybody can take in');
    // The hour and the weather of the words are those of the picture.
    const inside = PLACES[o.place]?.inside;
    if (NIGHT.test(t) && o.time === 'day' && !inside) say('look', n, `"${NIGHT.exec(t)[0]}" in the words, day in the picture`);
    if (DAY.test(t) && o.time === 'night') say('look', n, `"${DAY.exec(t)[0]}" in the words, night in the picture`);
    for (const [weather, sign] of FALLS) if (sign.test(t) && !inside && o.weather !== weather && !(weather === 'rain' && o.weather === 'storm') && !(weather === 'snow' && /snow|frozen|ice/.test(o.place))) say('look', n, `${weather} in the words, ${o.weather ?? 'nothing'} in the picture`);
    // The same words in another book.
    const all = plain(t.toLowerCase()).match(/[a-z']+/g) ?? [];
    for (let k = 0; k + 7 <= all.length; k++) {
      const seven = all.slice(k, k + 7).join(' ');
      const other = elsewhere.get(seven);
      if (other && other !== id) { say('fail', n, `"${seven}" stands in another pop-up too`); break; }
      elsewhere.set(seven, id);
    }
  });
  // The three together.
  const first = openings.map((o) => o.say.toLowerCase().split(/\s+/).slice(0, 2).join(' '));
  if (new Set(first).size === 1 && first.length > 1) say('fail', 0, `all three begin with "${first[0]}"`);
  else if (new Set(openings.map((o) => o.say.split(/\s+/)[0])).size === 1) say('look', 0, `all three begin with "${openings[0].say.split(' ')[0]}"`);
  const seen = openings.map((o) => `${o.place}, ${o.time}`);
  if (new Set(seen).size < seen.length) say('fail', seen.findIndex((x, n) => seen.indexOf(x) < n), 'the same place at the same time as another opening');
  // Whoever comes back is the same, and nobody else looks like them.
  const met = new Map();
  openings.forEach((o, n) => {
    for (const p of o.people ?? []) {
      const key = p.who?.toLowerCase();
      if (!key) continue;
      const was = met.get(key);
      if (!was) { met.set(key, { ...p, n }); continue; }
      const hair = [was, p].map((q) => (q.looks ?? []).filter((l) => /^(?:blond|red|black|brown|grey|white|fair|dark) hair$/.test(l)));
      const face = [was, p].map((q) => (q.looks ?? []).filter((l) => /beard|moustache|glasses|bald|stout|^tall$|thin|wooden leg|hook/.test(l)));
      if ((was.skin ?? '') !== (p.skin ?? '') && was.skin && p.skin) say('fail', n, `${p.who} has another skin than in opening ${was.n + 1}`);
      // Somebody may grow up between two openings, when the words say so.
      const older = AGES.some((of) => of.includes(was.what) && of.indexOf(p.what) > of.indexOf(was.what)) && /\b(?:years? later|turns|grown|when (?:he|she)(?:'s| is)|now (?:he|she)(?:'s| is))\b/.test(o.say);
      if (was.what !== p.what && !older) say('fail', n, `${p.who} is a ${was.what} in opening ${was.n + 1} and a ${p.what} here`);
      // Clothes may change with the weather; hair and faces don't.
      else if (hair[0].length && hair[1].length && !hair[0].some((l) => hair[1].includes(l))) say('fail', n, `${p.who} has ${hair[1][0]} here and ${hair[0][0]} in opening ${was.n + 1}`);
      else if (face[0].length !== face[1].length && Math.abs(face[0].length - face[1].length) > 1) say('fail', n, `${p.who} has another face than in opening ${was.n + 1}`);
    }
    const those = o.people ?? [];
    those.forEach((a, i) => those.slice(i + 1).forEach((b) => {
      const [x, y] = [new Set(a.looks ?? []), new Set(b.looks ?? [])];
      const both = [...x].filter((l) => y.has(l)).length;
      if (a.what === b.what && a.colour === b.colour && (both >= 3 || (!x.size && !y.size))) say('fail', n, `${a.who ?? a.what} and ${b.who ?? b.what} look the same`);
    }));
  });
  return { found, ask: [...ask] };
}
