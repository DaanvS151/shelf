/**
 * The script's part for all pop-ups:  node check.mjs <all.json> <measured folder> <library.json> <out.json>
 * With a key of planted faults as the fifth it says how many of those it finds.
 */
import fs from 'node:fs';
import { wordsOf } from './words.mjs';
import { lookOf, hovers } from './look.mjs';
import { SPOIL } from './plant.mjs';
const [file, measured, library, out, key] = process.argv.slice(2);
const L = JSON.parse(fs.readFileSync(library));
const books = JSON.parse(fs.readFileSync(file));
const authors = Object.fromEntries(L.authors.map((a) => [a.id, a]));
const works = Object.fromEntries(L.works.map((w) => [w.id, w]));
export const sourceOf = (id) => {
  const w = works[id];
  return [w.title, w.subtitle, w.about, ...(w.subjects ?? []), ...(w.authors ?? []).flatMap((a) => [authors[a].name, authors[a].bio]), ...L.series.filter((s) => s.volumes.some((v) => v.work === id)).flatMap((s) => [s.name, ...s.volumes.map((v) => v.title)])].filter(Boolean).join('. ');
};
const elsewhere = new Map();
const result = {};
for (const [id, book] of Object.entries(books)) {
  const work = id.split('~')[0];
  if (!fs.existsSync(`${measured}/${id}.json`)) continue;
  const seen = JSON.parse(fs.readFileSync(`${measured}/${id}.json`));
  const { found, ask } = wordsOf(book, sourceOf(work), key ? new Map() : elsewhere, work);
  const picture = lookOf(book.openings, seen);
  book.openings.forEach((o, n) => {
    for (const [who, above] of hovers(o, `${work}${n}`, book.spoil && ((s) => SPOIL[book.spoil](s, n)))) {
      const p = (o.people ?? []).find((q) => q.what === who);
      if (p && !/swing|float|fl(?:y|ies)|jump|fall|climb|tightrope|upside|sprawl|in a|on a |on the|riding|throne|bed|driving|raft/.test(p.does ?? '') && !/ghost|fairy|angel|witch|two |three |flying|carriage|boat/.test(who)) picture.push(['fail', n, `${p.who ?? who} hangs above the ground (${above.toFixed(2)})`]);
    }
  });
  const all = [...found.map((f) => ['words', ...f]), ...picture.map((f) => ['picture', ...f])];
  result[id] = { title: works[work].title, pass: !all.some((f) => f[1] === 'fail'), found: all, ask };
}
fs.writeFileSync(out, JSON.stringify(result, null, 1));
const list = Object.values(result);
console.log(list.length, 'checked,', list.filter((r) => r.pass).length, 'pass');
const kinds = {};
for (const r of list) for (const [where, bad, , what] of r.found) if (bad === 'fail') (kinds[`${where}: ${what.replace(/"[^"]*"/g, '…').replace(/\d+/g, '#').slice(0, 60)}`] ??= []).push(r.title);
for (const [k, v] of Object.entries(kinds).sort((a, b) => b[1].length - a[1].length).slice(0, 40)) console.log(String(v.length).padStart(4), k, '|', v.slice(0, 3).join('; '));
if (key) for (const [id, k] of Object.entries(JSON.parse(fs.readFileSync(key)))) if (result[id]) console.log(result[id].pass ? 'MISSED' : 'found ', k.kind, '|', k.title, '|', result[id].found.filter((f) => f[1] === 'fail').map((f) => `${f[2] + 1} ${f[3]}`).join('; ').slice(0, 150));
