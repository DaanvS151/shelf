import type { Page } from '@playwright/test';
import { expect, test } from './house';
import { misfits } from './misfits';

/** The small library of the tests has no fantasy: here all of it is. */
async function enchanted(page: Page) {
  await page.route(/\/api\/snapshot/, async (route) => {
    const headers = { ...route.request().headers() };
    delete headers['if-none-match']; // it has to be all of it, not "nothing new"
    const response = await route.fetch({ headers });
    const body = await response.json();
    for (const work of body.works ?? []) work.subjects = ['Fantasy fiction'];
    await route.fulfill({ response, json: body });
  });
}

test('the books of a genre fly into its room; one comes to your hand, and back leads out again step by step', async ({ phone }) => {
  test.slow(); // drawn without a graphics card
  await enchanted(phone);
  await phone.goto('/genres');
  await phone.locator('a[href="/genre/fantasy"]').tap();
  const room = phone.locator('.genreroom');
  await expect(phone.getByRole('heading', { name: 'Fantasy' })).toBeVisible();
  const pick = phone.getByRole('button', { name: 'Pick one for me' });
  await expect(pick).toBeVisible({ timeout: 60_000 });
  await expect(room).toHaveClass(/is-here/, { timeout: 60_000 });
  expect(await misfits(phone)).toEqual([]);

  await pick.tap();
  const open = phone.getByRole('link', { name: 'Open the book' });
  await expect(open).toBeVisible({ timeout: 30_000 });
  await phone.goBack(); // it goes back to its place, and you stay
  await expect(open).toBeHidden();
  await expect(phone).toHaveURL(/\/genre\/fantasy$/);

  await phone.getByRole('link', { name: 'All books' }).tap();
  await expect(phone).toHaveURL(/\/genre\/fantasy\?all$/);
  await expect(phone.locator('canvas')).toHaveCount(0);
  await phone.goBack();
  await expect(pick).toBeVisible({ timeout: 60_000 });
  await phone.getByRole('button', { name: 'Back' }).tap();
  await expect(phone).toHaveURL(/\/genres$/);
});

test.describe('without a connection to the rooms', () => {
  test.use({ forgiven: /ERR_FAILED/ });
  test('a room that does not come leaves the covers', async ({ phone }) => {
    await enchanted(phone);
    await phone.route('**/genres/*.bin', (route) => route.abort());
    await phone.goto('/genre/fantasy');
    await expect(phone.getByRole('link', { name: 'Pick one for me' })).toBeVisible({ timeout: 30_000 });
    await expect(phone.locator('canvas')).toHaveCount(0);
  });
});
