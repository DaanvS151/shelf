/**
 * node e2e/framed.mjs DIST [screen…] : the finished preview, two frames deep in another site's page, as on claude.ai.
 * On no screen may two fingers zoom that page, however untidy they are, and a page that is zoomed all the same must come back from
 * inside the app. Exit 1 if not. `--force` is a phone set to allow zoom everywhere.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const [dist, ...rest] = process.argv.slice(2);
const force = rest.includes('--force');
const only = rest.includes('--back'); // only the way back
const screens = rest.filter((word) => !word.startsWith('--'));
const SPOTS = [300, 500, 728]; // the upper half, the lower half, and the bar at the bottom

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const page = (above, attributes) => `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{border:0;display:block;width:100%;height:calc(100% - ${above}px)}</style><div style="height:${above}px;background:#222"></div><iframe ${attributes}></iframe>`;
const server = http.createServer((request, response) => {
  const { port } = server.address();
  const html = { '/_outer': page(50, `src="http://localhost:${port}/_middle"`), '/_middle': page(0, `sandbox="allow-scripts allow-same-origin allow-forms" src="http://app.localhost:${port}/"`) }[request.url];
  if (html) return response.writeHead(200, { 'content-type': 'text/html' }).end(html);
  const file = path.join(dist, decodeURIComponent(request.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(file, (error, data) => response.writeHead(error ? 404 : 200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(error ? '' : data));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
// Each frame its own process, as they are between two sites on a phone.
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--site-per-process', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP app.localhost 127.0.0.1'];
const browser = await chromium.launch({ args: force ? [...args, '--force-enable-zoom'] : args });

/** The app on this screen, in a browser that nobody has touched yet: a session sends all fingers to the frame it touched first. */
async function open(screen) {
  const context = await browser.newContext({ viewport: { width: 412, height: 760 }, hasTouch: true, isMobile: true });
  const outer = await context.newPage();
  const session = await context.newCDPSession(outer);
  await outer.goto(`http://127.0.0.1:${server.address().port}/_outer`);
  await outer.frameLocator('iframe').frameLocator('iframe').locator('nav').first().waitFor();
  const app = outer.frames().at(-1);
  const go = async (to) => {
    const link = app.locator(`a[href^="${to}"]`).first();
    await link.waitFor({ state: 'attached' });
    await link.evaluate((a) => a.click());
  };
  if (screen === 'loft') {
    await go('/explore');
    await app.locator('main.is-ready').waitFor({ timeout: 90_000 });
    await app.getByText('Loft', { exact: true }).first().evaluate((el) => el.click());
  } else if (screen !== 'home') await go(`/${screen}`);
  if (screen === 'explore') await app.locator('main.is-ready').waitFor({ timeout: 90_000 });
  await outer.waitForTimeout(3000); // what is in 3D has come to life
  await app.evaluate(() => {
    window.felt = 0;
    addEventListener('touchstart', () => window.felt++, { capture: true, passive: true });
  });

  /**
   * Two fingers at this height, so far apart at first, along the way and at last. Gives how far the page is zoomed then.
   * With `late` the first finger is already scrolling when the second one comes.
   */
  const pinch = async (y, from, ...way) => {
    const late = way.at(-1) === 'late' && way.pop();
    const fingers = (apart) => [-apart / 2, apart / 2];
    const before = await app.evaluate(() => window.felt);
    let up = 0;
    const move = (type, spots) => session.send('Input.dispatchTouchEvent', { type, touchPoints: spots.map((x, id) => ({ x: 206 + x, y: y - up, id })) });
    await move('touchStart', [-from / 2]);
    if (late) for (; up < 60; up += 6) await move('touchMove', [-from / 2]);
    await outer.waitForTimeout(20);
    await move('touchStart', fingers(from));
    let was = from;
    for (const to of way) {
      const steps = Math.max(2, Math.round(Math.abs(to - was) / 20));
      for (let n = 1; n <= steps; n++) {
        await move('touchMove', fingers(was + ((to - was) * n) / steps));
        await outer.waitForTimeout(16);
      }
      was = to;
    }
    await move('touchEnd', []);
    await outer.waitForTimeout(300);
    if ((await app.evaluate(() => window.felt)) === before) throw new Error('the app never felt the fingers, so this proves nothing');
    return zoomed();
  };
  const zoomed = () => outer.evaluate(() => Number(visualViewport.scale.toFixed(2)));
  const zoom = async (pageScaleFactor) => {
    await session.send('Emulation.setPageScaleFactor', { pageScaleFactor });
    await outer.waitForTimeout(200);
    if ((await zoomed()) !== pageScaleFactor) throw new Error('the page could not be zoomed');
  };
  return { pinch, zoom, close: () => context.close() };
}

let wrong = 0;
const check = (right, ...what) => void (console.log(right ? 'ok   ' : 'WRONG', ...what), (wrong += right ? 0 : 1));

/** Two fingers apart: that never zooms the page, however untidy they are. */
const UNTIDY = { 'fingers apart': [60, 330], 'a little together and then apart': [150, 125, 340], 'together and then apart': [330, 100, 330], 'apart, the second one while the first is scrolling': [60, 330, 'late'] };
async function apart(screen, how) {
  const phone = await open(screen);
  for (const y of SPOTS) {
    const now = await phone.pinch(y, ...UNTIDY[how]);
    check(now === 1, screen, `${how} at ${y}${now === 1 ? '' : `: the page is zoomed to ${now}`}`);
    if (now !== 1) break;
  }
  await phone.close();
}

/** Two fingers together on a page that is zoomed: that brings it back. */
async function back(screen, y) {
  const phone = await open(screen);
  await phone.zoom(2); // and higher up, or this way of touching misses the frame
  let now = 2;
  let n = 0;
  for (; n < 3 && now > 1; n++) now = await phone.pinch(y, 340, 40); // a room steps back first
  check(now === 1, screen, `fingers together at ${y}: from 2 to ${now} in ${n}`);
  await phone.close();
}

const names = screens.length ? screens : ['home', 'explore', 'loft', 'books', 'book', 'ask', 'scan', 'more'];
const todo = names.flatMap((screen) => [...Object.keys(only ? {} : UNTIDY).map((how) => () => apart(screen, how)), ...[180, 320].map((y) => () => back(screen, y))].map((run) => [screen, run]));
const worker = async () => {
  for (let next; (next = todo.shift()); ) await next[1]().catch((error) => check(false, next[0], error.message.split('\n')[0]));
};
await Promise.all([worker(), worker()]);
await browser.close();
server.close();
console.log(wrong ? `${wrong} wrong` : 'all right');
process.exit(wrong ? 1 : 0);
