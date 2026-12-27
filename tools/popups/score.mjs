/** Adds up what the script and the readers found:  node score.mjs <out folder> <library.json> [results.json] */
import fs from 'node:fs';
const [out, library, to] = process.argv.slice(2);
const load = (f) => JSON.parse(fs.readFileSync(`${out}/${f}`));
const titles = Object.fromEntries(JSON.parse(fs.readFileSync(library)).works.map((w) => [w.id, w.title]));
const LINES = ['P1', 'P2', 'P3', 'P4', 'P5', 'W1', 'W2', 'W3', 'W4', 'W5'];
const keys = load('names.json').keys;
const planted = load('key.json');
const checks = { ...load('all.check.json'), ...load('planted.check.json') };
export const passes = (x) => x.W1 >= 4 && x.W2 >= 4 && LINES.every((l) => x[l] >= 3) && LINES.reduce((s, l) => s + x[l], 0) / 10 >= 4;
const judged = {};
for (const f of fs.readdirSync(`${out}/read`).filter((n) => /^answer-\d+\.json$/.test(n)).sort())
  for (const x of load(`read/${f}`)) {
    const id = keys[x.key];
    if (!id) { console.log('no such key', f, x.key); continue; }
    if (x.title && titles[id.split('~')[0]] !== x.title) continue; // two had one name; the other one was read again
    judged[id] = { ...x, reader: passes(x), script: checks[id].pass, clean: LINES.every((l) => x[l] >= 4) };
  }
const real = Object.entries(judged).filter(([id]) => !id.includes('~'));
const n = (f) => real.filter(([, x]) => f(x)).length;
console.log(`${real.length} judged. Script passes ${n((x) => x.script)}, reader ${n((x) => x.reader)}, both ${n((x) => x.script && x.reader)}; both and nothing under a 4: ${n((x) => x.script && x.reader && x.clean)}`);
for (const l of LINES) console.log(l, [1, 2, 3, 4, 5].map((s) => String(n((x) => x[l] === s)).padStart(4)).join(' '), (real.reduce((s, [, x]) => s + x[l], 0) / real.length).toFixed(2));
const sum = (x) => LINES.reduce((s, l) => s + x[l], 0) / 10;
console.log('\nFAIL');
for (const [id, x] of real.filter(([, x]) => !(x.script && x.reader)).sort((a, b) => sum(a[1]) - sum(b[1]))) console.log(sum(x).toFixed(1), titles[id], x.reader ? '' : `READER ${LINES.filter((l) => x[l] < 4).map((l) => l + x[l]).join(' ')} ${x.faults.filter((q) => x[q.line] <= 3).map((q) => `[${q.opening} ${q.line}] ${q.what}`).join(' ').slice(0, 330)}`, x.script ? '' : `SCRIPT ${checks[id].found.filter((q) => q[1] === 'fail').map((q) => `[${q[2] + 1}] ${q[3]}`).join('; ')}`);
console.log('\nPLANTED');
for (const [id, k] of Object.entries(planted)) { const x = judged[id]; console.log(!x ? 'NOT READ' : x.script && x.reader ? 'MISSED' : 'caught', k.kind, k.title, x && `script ${x.script ? '-' : 'x'} reader ${x.reader ? '-' : 'x'} ${x.reader ? '' : LINES.filter((l) => x[l] < 4).map((l) => l + x[l]).join(' ')}`); }
if (to) fs.writeFileSync(to, JSON.stringify(Object.fromEntries(real.map(([id, x]) => [id, { title: titles[id], pass: x.script && x.reader, clean: x.script && x.reader && x.clean, scores: Object.fromEntries(LINES.map((l) => [l, x[l]])), faults: [...x.faults.map((q) => [q.opening, q.line, q.what]), ...checks[id].found.filter((q) => q[1] === 'fail').map((q) => [q[2] + 1, 'script', q[3]])] }])), null, 1));
