/**
 * node e2e/ownvoice.mjs DIST [what…] : the finished preview with own-voice/ in it (scripts/own-voice.py), two frames deep in another
 * site's page, as on claude.ai, and under rules as strict as there. Switches the librarians' own voices on, asks a book club of two
 * something, and measures what reaches the loudspeaker. Exit 1 if something is wrong.
 *
 * What: allowed (all of it works), refused (the page may not run wasm), nothing-kept (no storage), slow (a phone that can't keep
 * up). All of them without a word. CORES=2 makes it one worker instead of two.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const [dist, ...rest] = process.argv.slice(2);
const SAYS = ['I would take the big green one, and I would read it twice before the winter.', 'Then I am against it. A book like that belongs on the lowest shelf, behind the door.'];

/** Own files, workers from the page itself, and nothing else. */
const rules = (wasm) =>
  `default-src 'none'; script-src 'self' 'unsafe-inline' blob:${wasm ? " 'wasm-unsafe-eval'" : ''}; worker-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const frame = (above, attributes) => `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{border:0;display:block;width:100%;height:calc(100% - ${above}px)}</style><div style="height:${above}px"></div><iframe ${attributes}></iframe>`;
let wasm = true;
let slowly = 0; // milliseconds that each part takes
let drops = 0; // connections that break off halfway a file
const server = http.createServer((request, response) => {
  const { port } = server.address();
  const html = { '/_outer': frame(50, `src="http://localhost:${port}/_middle"`), '/_middle': frame(0, `sandbox="allow-scripts allow-same-origin allow-forms" src="http://app.localhost:${port}/"`) }[request.url];
  if (html) return response.writeHead(200, { 'content-type': 'text/html' }).end(html);
  const file = path.join(dist, decodeURIComponent(request.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(file, async (error, data) => {
    if (slowly && /part\d/.test(file)) await new Promise((next) => setTimeout(next, slowly));
    response.writeHead(error ? 404 : 200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'content-security-policy': rules(wasm), ...(data && { 'content-length': data.length }) });
    if (data && /part\d/.test(file) && drops-- > 0) return response.write(data.subarray(0, 1e6), () => response.destroy());
    response.end(error ? '' : data);
  });
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=document-user-activation-required', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP app.localhost 127.0.0.1'] });

/** What the test wants to know: everything that goes to the loudspeaker, and what is said in place of Claude. */
function inPage({ says, keeps, lame, cores }) {
  if (cores) Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => cores });
  window.heard = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (at = 0, ...more) {
    const sound = this.buffer.getChannelData(0);
    const one = { at: at || this.context.currentTime, long: this.buffer.duration, loud: Math.sqrt(sound.reduce((sum, x) => sum + x * x, 0) / sound.length), peak: sound.reduce((most, x) => Math.max(most, Math.abs(x)), 0), state: this.context.state, when: performance.now(), sound: Array.from(sound) };
    window.heard.push(one);
    window.speaker = this.context;
    this.addEventListener('ended', () => (one.ended = performance.now()));
    return start.call(this, at, ...more);
  };
  const stop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop = function (...when) {
    window.cut = performance.now();
    return stop.apply(this, when);
  };
  if (lame) {
    // Every second of speech took a second to make.
    const { set } = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage');
    Object.defineProperty(Worker.prototype, 'onmessage', { set(hears) {
      set.call(this, ({ data }) => hears({ data: data.did === 'say' ? { ...data, work: data.sound } : data }));
    } });
  }
  window.byPhone = [];
  SpeechSynthesis.prototype.speak = (words) => (window.byPhone.push(words.text), setTimeout(() => words.onend?.({}), 50));
  if (!keeps) Object.defineProperty(window, 'caches', { get: () => { throw new DOMException('no', 'SecurityError'); } });
  let n = 0;
  const sample = async () => {
    const say = says[n++ % says.length];
    window.answered ??= performance.now();
    return { text: JSON.stringify({ say, wants: 0 }), truncated: false };
  };
  sample.json = async () => ({});
  window.claude = { use: async (name) => (name === 'sample' ? sample : null) };
  try {
    localStorage.setItem('company', localStorage.getItem('company') ?? 'vimes,granny');
    localStorage.setItem('talkby', 'voice');
    localStorage.setItem('talked', 'yes');
  } catch {
    /* another frame */
  }
}

let wrong = 0;
const check = (right, ...what) => void (console.log(right ? 'ok   ' : 'WRONG', ...what), (wrong += right ? 0 : 1));
const until = async (what, true_, most = 60_000) => {
  for (const end = Date.now() + most; Date.now() < end; await new Promise((next) => setTimeout(next, 100))) if (await true_()) return true;
  console.log('      waited in vain for', what);
  return false;
};

async function open({ keeps = true, lame = false, context } = {}) {
  if (!context) {
    context = await browser.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, isMobile: true });
    await context.addInitScript(inPage, { says: SAYS, keeps, lame, cores: Number(process.env.CORES) || 0 });
  }
  const outer = await context.newPage();
  const lines = [];
  outer.on('console', (line) => ['error', 'warning'].includes(line.type()) && lines.push(line.text()));
  outer.on('pageerror', (error) => lines.push(`page: ${error.message}`));
  await outer.goto(`http://127.0.0.1:${server.address().port}/_outer`);
  const nav = outer.frameLocator('iframe').frameLocator('iframe').locator('nav').first();
  await nav.waitFor().catch((error) => {
    console.log(lines.slice(0, 10).join('\n'));
    throw error;
  });
  const app = outer.frames().at(-1);
  const go = (to) => app.evaluate((path) => {
      const state = { path, depth: 1 };
      history.pushState(state, '');
      dispatchEvent(new PopStateEvent('popstate', { state }));
    }, to);
  const row = app.locator('.own-voices');
  return {
    context,
    outer,
    app,
    row,
    lines,
    go,
    says: () => row.innerText().catch(() => ''),
    heard: () => app.evaluate(() => window.heard.map(({ sound: _, ...rest }) => rest)),
    news: () => app.evaluate(() => JSON.parse(localStorage.getItem('ownvoice') ?? '{}')),
    async ask(question) {
      const field = app.getByRole('textbox', { name: 'Your question' });
      // The big button, which also cuts off whoever is speaking: then the keyboard comes, with its microphone.
      await until('the field', async () => (await field.isVisible()) || (await app.locator('.talkbutton').tap({ timeout: 2000 }).catch(() => {}), await outer.waitForTimeout(400), await field.isVisible()));
      await field.fill(question);
      await field.press('Enter');
    },
  };
}

/** Switched on. A machine that is doing a lot of other things may be too slow at first. */
async function ready(phone) {
  for (let n = 0; n < 6; n++) {
    await until('an end', async () => /^On\.|too slow|dropped/m.test(await phone.says()), 120_000);
    const says = await phone.says();
    if (/^On\./m.test(says)) return true;
    console.log('     ', says.replaceAll('\n', ' '));
    await new Promise((next) => setTimeout(next, 10_000));
    await phone.row.tap();
  }
  return false;
}

const RUNS = {
  async allowed() {
    wasm = true;
    drops = 1;
    const phone = await open();
    await phone.go('/librarians');
    await phone.row.waitFor();
    check(/Downloads \d\d MB once: use Wi-Fi/.test(await phone.says()), 'the row tells what it takes:', (await phone.says()).replaceAll('\n', ' '));
    await phone.outer.screenshot({ path: `${process.env.PICTURES ?? '/tmp'}/own-off.png` });
    await phone.row.tap();
    check(await until('fetching', async () => /Downloading/.test(await phone.says())), 'it fetches');
    await phone.row.scrollIntoViewIfNeeded();
    await phone.outer.screenshot({ path: `${process.env.PICTURES ?? '/tmp'}/own-fetching.png` });
    check(await ready(phone), 'and is ready, also when the connection broke once');
    await phone.outer.screenshot({ path: `${process.env.PICTURES ?? '/tmp'}/own-ready.png` });
    await phone.go('/ask');
    await phone.ask('Let’s vote: the green one or the red one?');
    await until('sound', async () => (await phone.heard()).length > 0);
    await phone.outer.screenshot({ path: `${process.env.PICTURES ?? '/tmp'}/own-says.png` });
    const [answered, { when }] = await phone.app.evaluate(() => [window.answered, { when: window.heard[0].when }]);
    console.log('      seconds from the answer to the first sound:', ((when - answered) / 1000).toFixed(2));
    await until('the end', async () => {
      const all = await phone.heard();
      return all.length > 60 && all.every((one) => one.ended);
    });
    const all = await phone.heard();
    const long = all.reduce((sum, { long }) => sum + long, 0);
    const breaks = all.flatMap((one, n) => (n && one.at - all[n - 1].at - all[n - 1].long > 0.05 ? [Number((one.at - all[n - 1].at - all[n - 1].long).toFixed(2))] : []));
    const overlap = all.some((one, n) => n && one.at < all[n - 1].at + all[n - 1].long - 0.001);
    const talking = all.filter(({ loud }) => loud > 0.01).length / all.length;
    check(long > 6 && long < 16, `two people said ${long.toFixed(1)} seconds of 31 words`);
    check(talking > 0.6 && all.every(({ peak }) => peak <= 1.2), `it is no silence: ${Math.round(talking * 100)} % of it is loud enough, peak ${Math.max(...all.map(({ peak }) => peak)).toFixed(2)}`);
    const { gaps, speed } = await phone.news();
    check(!overlap && breaks.length === 1 + gaps, 'each in one go, one after the other, with this between them:', breaks.join(', '), `(${gaps} because it was too slow for a moment; it makes ${speed} seconds in a second)`);
    check(all.every(({ state }) => state === 'running') && !(await phone.app.evaluate(() => window.byPhone.length)), 'and not by the voice of the phone');
    if (process.env.PICTURES) fs.writeFileSync(`${process.env.PICTURES}/heard.f32`, Buffer.from(Float32Array.from(await phone.app.evaluate(() => window.heard.flatMap(({ sound }) => sound))).buffer));

    // Stopped, and asked something else at once.
    await phone.app.evaluate(() => (window.heard.length = 0));
    await phone.outer.screenshot({ path: `${process.env.PICTURES ?? '/tmp'}/own-after.png` });
    await phone.ask('Let’s vote again: the blue one or the black one?');
    await until('sound', async () => (await phone.heard()).length > 8);
    await phone.app.evaluate(() => (window.cut = undefined));
    await phone.ask('Let’s vote about the white one');
    await until('the new answer', () => phone.app.evaluate(() => window.cut && window.heard.filter(({ when }) => when > window.cut).length > 8));
    const [cut, before, now] = await phone.app.evaluate(() => [window.cut, window.heard.filter(({ when }) => when < window.cut), window.heard.filter(({ when }) => when > window.cut)].map((x) => (Array.isArray(x) ? x.map(({ sound: _, ...one }) => one) : x)));
    check(cut && now.length && before.some((one) => !(one.ended < cut)), 'a new question cuts off the one who is speaking');
    await until('quiet', async () => (await phone.heard()).slice(before.length).every((one) => one.ended), 30_000);

    // A call comes in, or another app: the phone silences the page, and lets it go on when it is back.
    await phone.app.evaluate(() => (window.heard.length = 0));
    await phone.ask('Let’s vote once more: the old one or the new one?');
    await until('sound', async () => (await phone.heard()).length > 20);
    await phone.app.evaluate(() => {
      window.speaker.resume = () => Promise.reject(new Error('a call')); // nothing sounds while that lasts
      return window.speaker.suspend();
    });
    await phone.outer.waitForTimeout(2500);
    const quiet = (await phone.heard()).filter((one) => one.ended).length;
    await phone.outer.waitForTimeout(500);
    const still = (await phone.heard()).filter((one) => one.ended).length === quiet;
    await phone.app.evaluate(() => delete window.speaker.resume && document.dispatchEvent(new Event('visibilitychange')));
    const whole = await until('the rest', async () => {
      const every = await phone.heard();
      return every.reduce((sum, one) => sum + one.long, 0) > long - 0.5 && every.every((one) => one.ended);
    });
    check(still && whole, 'silenced halfway and back again, it says the rest');
    console.log('      report:', JSON.stringify(await phone.news()));
    const bad = phone.lines.filter((line) => !/GPU|GL|adapters|wake-lock|ERR_INCOMPLETE|ERR_EMPTY|ERR_CONTENT_LENGTH|404/.test(line));
    check(!bad.length, 'nothing complains', bad.slice(0, 5).join(' | '));

    // Another day: it is here, and comes back by itself.
    await phone.outer.close();
    let fetched = 0;
    phone.context.on('request', (request) => void (/own-voice\/(part|voices|known)/.test(request.url()) && fetched++));
    const again = await open({ context: phone.context });
    await again.go('/librarians');
    check((await until('ready again', async () => /^On\./m.test(await again.says()), 40_000)) && !fetched, 'opened again it is ready without fetching anything');
    await again.row.tap();
    check(await until('off', async () => /on your phone already/.test(await again.says())), 'and it can be switched off');
    await phone.context.close();
  },

  async refused() {
    wasm = false;
    const phone = await open();
    await phone.go('/librarians');
    await phone.row.waitFor();
    await phone.row.tap();
    check(await until('impossible', async () => /doesn’t allow/.test(await phone.says())), 'without leave to run wasm it says so:', (await phone.says()).replaceAll('\n', ' '));
    await phone.outer.screenshot({ path: `${process.env.PICTURES ?? '/tmp'}/own-impossible.png` });
    console.log('      report:', JSON.stringify(await phone.news()));
    await phone.go('/ask');
    await phone.ask('Let’s vote: the green one or the red one?');
    check(await until('the phone', () => phone.app.evaluate(() => window.byPhone.length >= 2)), 'and the voice of the phone says it');
    await phone.context.close();
  },

  async slow() {
    wasm = true;
    const phone = await open({ lame: true });
    await phone.go('/librarians');
    await phone.row.waitFor();
    await phone.row.tap();
    check(await until('too slow', async () => /too slow for this, so you hear the usual voices/.test(await phone.says()), 180_000), 'a slow phone is told so:', (await phone.says()).replaceAll('\n', ' '));
    console.log('      report:', JSON.stringify(await phone.news()));
    await phone.go('/ask');
    await phone.ask('Let’s vote: the green one or the red one?');
    check(await until('the phone', () => phone.app.evaluate(() => window.byPhone.length >= 2)), 'and the voice of the phone says it');
    await phone.context.close();
  },

  async 'nothing-kept'() {
    wasm = true;
    slowly = 1500;
    const phone = await open({ keeps: false });
    await phone.go('/librarians');
    await phone.row.waitFor();
    check(/each time you open the app/.test(await phone.says()), 'where nothing can be kept it says so:', (await phone.says()).replaceAll('\n', ' '));
    await phone.row.tap();
    await until('fetching', async () => /Downloading: [1-9]/.test(await phone.says()));
    await phone.row.tap();
    check(await until('off', async () => /Downloads \d/.test(await phone.says())), 'fetching can be stopped');
    slowly = 0;
    await phone.row.tap();
    check(await ready(phone), 'and begun again, and works from memory');
    await phone.context.close();
  },
};

for (const [name, run] of Object.entries(RUNS)) {
  if (rest.length && !rest.includes(name)) continue;
  console.log(name);
  await run().catch((error) => check(false, name, error.message.split('\n')[0]));
}
await browser.close();
server.close();
console.log(wrong ? `${wrong} wrong` : 'all right');
process.exit(wrong ? 1 : 0);
