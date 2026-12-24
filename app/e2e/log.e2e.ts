/** The log of what goes wrong (src/lib/diary.ts): it has what a repair needs, and nothing private. */
import type { Page } from '@playwright/test';
import { expect, menu, searchBox, test } from './house';

// These go wrong on purpose.
test.use({ forgiven: /secretly|volumes|status of 500|status of 403/ });

/** All that the log has on this phone. */
const kept = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string>((done) => {
        const asked = indexedDB.open('shelf');
        asked.onsuccess = () => {
          const db = asked.result;
          const found = db.transaction('kept').objectStore('kept').get('log');
          found.onsuccess = () => (db.close(), done(JSON.stringify(found.result ?? null)));
        };
      }),
  );

/** Something in the app goes wrong, with words in it that are nobody's business. */
const goWrong = (page: Page) =>
  page.evaluate(() => {
    setTimeout(() => {
      throw new Error('The Hobbit is secretly lent to Maria');
    });
    setTimeout(() => (undefined as unknown as { volumes: string }).volumes);
  });

async function toProblems(page: Page) {
  await menu(page, 'More').tap();
  await page.getByRole('link', { name: 'Problems on this phone' }).tap();
  await expect(page.getByRole('heading', { name: 'Problems on this phone' })).toBeVisible();
}

const problem = (page: Page) => page.locator('.problems').getByText('Something in the app went wrong');

test('an error lands in the log, and nothing private does', async ({ phone }) => {
  const sent: string[] = [];
  phone.on('request', (r) => void (new URL(r.url()).pathname === '/api/log' && r.method() === 'POST' && sent.push(r.postData()!)));
  await searchBox(phone).fill('The Hobbit');
  await phone.locator('.results .bookrow', { hasText: 'The Hobbit' }).first().tap();
  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 1 })).toBeVisible();
  await goWrong(phone);
  await expect.poll(() => kept(phone), { timeout: 40_000 }).toContain('volumes');
  await phone.route('**/api/ask', (route) => route.fulfill({ status: 500, json: { detail: 'Dune is too long' } }));
  await phone.goto('/ask');
  const field = phone.getByRole('textbox', { name: 'Your question' });
  await field.fill('Would Maria like Dune?');
  await field.press('Enter');
  await expect(phone.getByRole('button', { name: 'Ask again' })).toBeVisible();

  await toProblems(phone);
  await expect(problem(phone)).toHaveCount(2);
  await expect(phone.getByText('An answer didn’t come')).toBeVisible();
  await problem(phone).last().tap();
  await expect(phone.locator('.problems dl:visible')).toContainText('Error');

  await expect.poll(() => kept(phone), { timeout: 40_000 }).toContain('"what":"ask"');
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  for (const text of [await kept(phone), ...sent, await phone.locator('main').innerText()]) expect(text).not.toMatch(/hobbit|dune|maria|secret|owner|too long/i);
  expect(await kept(phone)).toContain("Cannot read properties of undefined (reading 'volumes')");
});

test('the old lines are still there after a reload, and can be cleared', async ({ phone }) => {
  const cleared = phone.waitForResponse((r) => r.url().endsWith('/api/log') && r.request().method() === 'DELETE');
  await goWrong(phone);
  await expect.poll(() => kept(phone), { timeout: 40_000 }).toContain('volumes');
  await phone.reload();
  await toProblems(phone);
  await expect(problem(phone)).toHaveCount(2);
  await phone.getByRole('button', { name: 'Clear' }).tap();
  await expect(phone.getByText('No problems')).toBeVisible();
  expect((await cleared).ok()).toBe(true);
  expect(await kept(phone)).not.toContain('volumes');
});

test('switched off, nothing is written down', async ({ phone }) => {
  await toProblems(phone);
  const log = phone.getByRole('switch', { name: 'Keep a log for repairs' });
  await expect(log).toBeChecked();
  await log.tap();
  await goWrong(phone);
  await phone.reload();
  await expect(log).not.toBeChecked();
  await goWrong(phone);
  await expect(phone.getByText('No problems')).toBeVisible();
  await phone.waitForTimeout(1500);
  expect(await kept(phone)).not.toContain('volumes');
  await log.tap();
  await goWrong(phone);
  await expect(problem(phone)).toHaveCount(2);
});

test('a tap that does nothing, three times on the same spot, is a problem too', async ({ phone }) => {
  await toProblems(phone);
  const { x, y, width, height } = (await phone.getByRole('heading', { name: 'Problems on this phone' }).boundingBox())!;
  for (let n = 0; n < 3; n++) {
    await phone.touchscreen.tap(x + width / 2, y + height / 2);
    await phone.waitForTimeout(250);
  }
  await expect(phone.getByText('Three taps on the same spot did nothing')).toBeVisible();
});
