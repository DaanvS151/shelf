// Draws the PNG icons from public/icons/favicon.svg. Run: node scripts/icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const svg = readFileSync(new URL('../public/icons/favicon.svg', import.meta.url), 'utf8');
const square = svg.replace('rx="112"', '');
const browser = await chromium.launch();
const draw = async (name, size, source, padding = 0) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>*{margin:0}body{background:#36566f}svg{display:block;width:${size - 2 * padding}px;height:${size - 2 * padding}px;margin:${padding}px;overflow:visible}</style>${source}`,
  );
  await page.screenshot({ path: new URL(`../public/icons/${name}`, import.meta.url).pathname, omitBackground: source === svg });
  await page.close();
};
await draw('icon-192.png', 192, square);
await draw('icon-512.png', 512, square);
await draw('icon-maskable-512.png', 512, square, 52);
await draw('apple-touch-icon.png', 180, square);
await browser.close();
