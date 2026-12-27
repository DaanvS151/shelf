// Takes a picture of every ornament from the front, for the shelves that are drawn flat.
// Run it again when an ornament changes: `npm run dev` in one window, `node src/twin/decor/stills/make.mjs` in the other (it needs playwright).
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire('/')(process.env.PLAYWRIGHT ?? 'playwright');
const here = dirname(fileURLToPath(import.meta.url));
const DEV = process.env.DEV ?? 'http://localhost:5173';

/** As wide and high as they were measured on the shelves, in metres. */
const SIZES = {
  owl: [0.102, 0.106],
  buddha: [0.066, 0.131],
  butterflies: [0.108, 0.105],
  fireflies: [0.122, 0.257],
  flowers: [0.143, 0.172],
  freshener: [0.08, 0.176],
  musicbox: [0.197, 0.117],
  bookbox: [0.217, 0.149],
  keys: [0.063, 0.03],
  pen: [0.139, 0.011],
};
const MEN = ['king', 'queen', 'bishop', 'knight', 'rook', 'pawn'];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log(e.message));
await page.goto(`${DEV}/icons/`, { waitUntil: 'domcontentloaded' }).catch(() => {});
await page.setContent(`<base href="${DEV}/"><body></body>`);
for (const kind of [...Object.keys(SIZES), 'chess']) {
  const made = await page.evaluate(
    async ({ kind, size, men, dev }) => {
      const { Figure } = await import(`${dev}/src/twin/decor/figure.ts`);
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'width:900px;height:900px;display:block';
      document.body.replaceChildren(canvas);
      const figure = await new Promise((done) => {
        const f = new Figure(canvas, { kind, label: '', size: size ?? [0.5, 0.2], deepest: 0.24 }, { say() {}, ready: () => setTimeout(() => done(f), 1500) }, 'day');
      });
      figure.advance(0.1);
      const { renderer, scene, camera, table, ornament } = figure;
      renderer.setPixelRatio(1);
      renderer.setSize(1000, 1000, false);
      const shoot = (wide, high, low = 0) => {
        const span = Math.max(wide, high) * 1.3;
        camera.fov = 4;
        camera.aspect = 1;
        camera.near = 0.1;
        camera.far = 100;
        const away = span / 2 / Math.tan((camera.fov * Math.PI) / 360);
        camera.position.set(0, high / 2 + low + away * 0.05, away);
        camera.lookAt(0, high / 2 + low, 0);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        table.rotation.y = 0;
        table.updateMatrixWorld(true);
        renderer.render(scene, camera);
        // Only what there is to see, no smaller than it needs to be.
        const flat = document.createElement('canvas');
        flat.width = flat.height = 1000;
        const pen = flat.getContext('2d', { willReadFrequently: true });
        pen.drawImage(renderer.domElement, 0, 0);
        const { data } = pen.getImageData(0, 0, 1000, 1000);
        let [x0, y0, x1, y1] = [1000, 1000, 0, 0];
        for (let y = 0; y < 1000; y++)
          for (let x = 0; x < 1000; x++)
            if (data[(y * 1000 + x) * 4 + 3] > 170) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
        const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
        const scale = Math.min(1, 420 / Math.max(w, h));
        const out = document.createElement('canvas');
        [out.width, out.height] = [Math.round(w * scale), Math.round(h * scale)];
        const at = out.getContext('2d');
        at.imageSmoothingQuality = 'high';
        at.drawImage(flat, x0, y0, w, h, 0, 0, out.width, out.height);
        return out.toDataURL('image/webp', 0.86);
      };
      const shadowless = () => ornament.group.traverse((o) => o.isMesh && !o.isInstancedMesh && o.material?.name === 'shadow' && (o.visible = false));
      shadowless();
      if (kind !== 'chess') return { [kind]: shoot(size[0], size[1]) };
      // One man at a time, light and dark; and the dark ones in a row.
      const bodies = ornament.group.children.filter((o) => o.isInstancedMesh && o.renderOrder === 7);
      ornament.group.children.forEach((o) => (o.visible = false));
      const out = {};
      const put = (body, n, x) => body.instanceMatrix.array.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1], n * 16);
      const saved = bodies.map((b) => ({ all: b.count, colours: b.instanceColor.array.slice() }));
      const real = (body, k, light) => {
        // The set's own colours: the light men come first.
        const half = saved[k].all / 2;
        body.instanceColor.array.set(saved[k].colours.slice(light ? 0 : half * 3, light ? 3 : half * 3 + 3), 0);
      };
      for (const [k, body] of bodies.entries())
        for (const light of [true, false]) {
          bodies.forEach((b) => (b.visible = b === body));
          body.count = 1;
          put(body, 0, 0);
          real(body, k, light);
          body.instanceMatrix.needsUpdate = body.instanceColor.needsUpdate = true;
          out[`${men[k]}-${light ? 'light' : 'dark'}`] = shoot(0.04, 0.1);
        }
      const row = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook', ...Array(8).fill('pawn')];
      const counts = bodies.map(() => 0);
      row.forEach((name, n) => {
        const k = men.indexOf(name);
        const at = counts[k]++;
        put(bodies[k], at, (n - 7.5) * 0.0266);
        bodies[k].instanceColor.array.set(saved[k].colours.slice((saved[k].all / 2) * 3, (saved[k].all / 2) * 3 + 3), at * 3);
      });
      bodies.forEach((b, k) => ((b.visible = true), (b.count = counts[k]), (b.instanceMatrix.needsUpdate = b.instanceColor.needsUpdate = true)));
      out['row-dark'] = shoot(0.43, 0.1);
      return out;
    },
    { kind, size: SIZES[kind], men: MEN, dev: DEV },
  );
  for (const [name, url] of Object.entries(made)) {
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(join(here, `${name}.webp`), bytes);
    console.log(name, bytes.length);
  }
}
await browser.close();
