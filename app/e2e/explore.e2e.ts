import type { Page } from '@playwright/test';
import { expect, menu, test, whereabouts } from './house';
import { misfits } from './misfits';

type Dot = { x: number; y: number; red: number; green: number; blue: number };

/** The room as it is drawn, without the buttons that lie over it: one dot for every four pixels. */
async function look(page: Page): Promise<Dot[]> {
  const canvas = page.locator('canvas');
  const picture = await canvas.screenshot({ style: '.twin > :not(canvas), .nav { visibility: hidden }' });
  const { x: left, y: top, width, height } = (await canvas.boundingBox())!;
  const dots = await page.evaluate(
    async ({ picture, wide, high }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${picture}`;
      await image.decode();
      const small = new OffscreenCanvas(wide, high).getContext('2d')!;
      small.drawImage(image, 0, 0, wide, high);
      const { data } = small.getImageData(0, 0, wide, high);
      return Array.from({ length: wide * high }, (_, n) => ({ x: (n % wide) * 4 + 2, y: Math.floor(n / wide) * 4 + 2, red: data[n * 4], green: data[n * 4 + 1], blue: data[n * 4 + 2] }));
    },
    { picture: picture.toString('base64'), wide: Math.floor(width / 4), high: Math.floor(height / 4) },
  );
  return dots.map((dot) => ({ ...dot, x: left + dot.x, y: top + dot.y }));
}

const mean = (numbers: number[]) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
const brightness = (dots: Dot[]) => mean(dots.map((d) => d.red + d.green + d.blue));

/**
 * Waits until The Hobbit is to be seen above a height on the screen, and tells where its middle is.
 * It is the only pink book, and it is lit up while the others are dimmed.
 */
async function hobbit(page: Page, height: number) {
  let at = { x: 0, y: 0 };
  await expect(async () => {
    const book = (await look(page)).filter((d) => d.red > 170 && d.red > 1.5 * d.green && d.blue > 1.1 * d.green);
    expect(book.length, 'dots of The Hobbit').toBeGreaterThan(100);
    at = { x: mean(book.map((d) => d.x)), y: mean(book.map((d) => d.y)) };
    expect(at.y).toBeLessThan(height);
  }).toPass();
  return at;
}

test('the shelves are there in 3D; a tap takes a book out, and another one opens it', async ({ phone }) => {
  test.slow(); // drawn without a graphics card
  await menu(phone, 'Explore').tap();
  await expect(phone.locator('main.is-ready')).toBeVisible({ timeout: 60_000 });
  const room = await look(phone);
  expect(new Set(room.map((d) => `${d.red >> 4} ${d.green >> 4} ${d.blue >> 4}`)).size).toBeGreaterThan(40);
  await phone.getByRole('button', { name: /^Make it/ }).tap(); // evening, or day
  await expect.poll(async () => Math.abs(brightness(await look(phone)) - brightness(room))).toBeGreaterThan(20);
  expect(await misfits(phone)).toEqual([]);

  // Tapped twice in a hurry: it comes closer, and no book is taken by accident.
  const { x, y } = (await phone.locator('canvas').boundingBox())!;
  for (let n = 0; n < 2; n++) await phone.touchscreen.tap(x + 206, y + 430);
  await expect(phone.getByRole('button', { name: 'Whole bookcase' })).toBeVisible();
  expect(await phone.evaluate(() => (history.state as { path: string }).path)).not.toContain('item=');

  // Away and back: the room is still there, so nobody waits for it again.
  await menu(phone, 'Library').tap();
  await menu(phone, 'Explore').tap();
  await expect(phone.locator('main.is-ready canvas')).toBeVisible({ timeout: 1_000 });
  await phone.getByRole('button', { name: 'Whole bookcase' }).tap();

  await phone.getByRole('searchbox', { name: 'Find a book on the shelves' }).fill('hobbit');
  await expect(phone.getByText('1 book here')).toBeVisible();
  const onShelf = await hobbit(phone, 860);
  await phone.touchscreen.tap(onShelf.x, onShelf.y);
  await expect(phone.getByRole('heading', { name: 'The Hobbit' })).toBeVisible();

  const inHand = await hobbit(phone, onShelf.y - 100);
  await phone.touchscreen.tap(inHand.x, inHand.y);
  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the left');
});
