/**
 * Draws and measures pop-ups:  node run.mjs <popups.json> <where to> [part of all, such as 0/4]
 * It ends with 3 when there is more to do (run.sh starts it again).
 * Leaves a picture and a list of numbers for each book; what is there already isn't drawn again.
 */
import fs from 'node:fs';
import { draw, sheetOf } from './picture.mjs';
const [file, to, part = '0/1'] = process.argv.slice(2);
const [mine, of] = part.split('/').map(Number);
const all = JSON.parse(fs.readFileSync(file));
fs.mkdirSync(to, { recursive: true });
const begun = Date.now();
const MOST = 8; // then a new process goes on: the drawing library keeps memory that nothing gives back
let done = 0;
for (const [n, [id, { openings, tall, cloth, spoil }]] of Object.entries(all).entries()) {
  if (n % of !== mine || fs.existsSync(`${to}/${id}.json`)) continue;
  if (done++ >= MOST) process.exit(3);
  try {
    const found = await draw(id.split('~')[0], openings, { tall, cloth, spoil: spoil && (await import('./plant.mjs')).SPOIL[spoil] });
    fs.writeFileSync(`${to}/${id}.jpg`, sheetOf(found.map((o) => o.as.picture)).toBuffer('image/jpeg', 86));
    fs.writeFileSync(`${to}/${id}.night.jpg`, sheetOf(found.map((o) => o.relit.picture), 384).toBuffer('image/jpeg', 80));
    fs.writeFileSync(`${to}/${id}.json`, JSON.stringify(found.map(({ as, relit }) => ({ seen: as.seen.map((q) => ({ ...q, relit: relit.seen.find((r) => r.kind === q.kind && r.n === q.n)?.stands })) }))));
  } catch (error) {
    fs.writeFileSync(`${to}/${id}.json`, JSON.stringify({ broke: String(error) }));
    console.log(id, error);
  }
  if (n % 40 < of) console.log(part, n, Math.round((Date.now() - begun) / 1000), 's');
}
process.exit(0);
