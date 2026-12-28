/** A book as a pop-up: it opens, its pages are turned by a finger or a button, and it says what you can do with it. */
import type { Page } from '@playwright/test';
import { atHome, expect, openBook, test } from './house';

const SAYS = ['Emma lives with her father, who is afraid of cake.', 'She finds a husband for her friend, and it is the wrong one.', 'A letter comes from somebody who has never been to see them.'];
const RECIPE = {
  openings: [
    { place: 'sea', time: 'night', things: [{ what: 'ship', at: 'left', colour: 'red' }], people: [{ what: 'woman', at: 'right' }], say: SAYS[0] },
    { place: 'forest', time: 'day', weather: 'snow', things: [{ what: 'something nobody can cut' }], say: SAYS[1] },
    { place: 'a place that is gone', say: SAYS[2] },
  ],
};
const answers = (page: Page, told: () => { status: number; json: unknown }) => page.route('**/api/works/*/popup', (route) => route.fulfill(told()));
const words = (page: Page, text: string) => expect(page.locator('.popup__page[data-on]')).toContainText(text);
const press = (page: Page, name: string) => page.locator('.popup').getByRole('button', { name }).tap();
const open = async (page: Page, title = 'Emma') => {
  await openBook(page, title);
  await page.getByRole('link', { name: /pop-up book/ }).tap();
};

test('it opens by itself, turns page by page, and at the end goes on the list to read', async ({ phone }) => {
  await answers(phone, () => ({ status: 200, json: RECIPE }));
  await open(phone);
  await words(phone, SAYS[0]);
  await press(phone, 'Next page');
  await words(phone, SAYS[1]);
  await press(phone, 'Make it night');
  await expect(phone.getByRole('button', { name: 'Make it day' })).toBeVisible();
  await press(phone, 'Next page');
  await words(phone, SAYS[2]);
  await press(phone, 'Back a page');
  await words(phone, SAYS[1]);
  await press(phone, 'Next page');
  await press(phone, 'Close the book');
  await words(phone, 'Emma');
  await press(phone, 'Want to read');
  await expect(phone.getByRole('button', { name: 'On your list to read' })).toBeVisible();
  await expect.poll(async () => {
    const { library, work } = await atHome(phone, 'Emma');
    return library.states.find((s) => s.user === library.me && s.work === work.id)?.status;
  }).toBe('want');
  await phone.getByRole('button', { name: 'Close', exact: true }).tap();
  await expect(phone.locator('.popup')).toHaveCount(0);
  await expect(phone.getByRole('heading', { name: 'Emma', level: 1 })).toBeVisible();
});

test('a finger turns the page and lets it fall back', async ({ phone }) => {
  await answers(phone, () => ({ status: 200, json: RECIPE }));
  await open(phone);
  await words(phone, SAYS[0]);
  const drag = async (from: number, to: number) => {
    const box = (await phone.locator('.popup canvas').boundingBox())!;
    await phone.mouse.move(box.width * from, box.height * 0.4);
    await phone.mouse.down();
    for (let n = 1; n <= 6; n++) await phone.mouse.move(box.width * (from + ((to - from) * n) / 6), box.height * 0.4);
    await phone.waitForTimeout(300); // held still, so it isn't thrown
    await phone.mouse.up();
  };
  await drag(0.9, 0.2);
  await words(phone, SAYS[1]);
  await drag(0.6, 0.45);
  await phone.waitForTimeout(500);
  await words(phone, SAYS[1]);
  await drag(0.15, 0.9);
  await words(phone, SAYS[0]);
  await phone.goBack();
  await expect(phone.locator('.popup')).toHaveCount(0);
});

test.describe('without an answer', () => {
  test.use({ forgiven: /409/ });
  test('when it can’t be made that is said, and it can be tried again', async ({ phone }) => {
    let away = true;
    await answers(phone, () => (away ? { status: 409, json: { detail: 'Try it in a minute.' } } : { status: 200, json: RECIPE }));
    await open(phone);
    await words(phone, 'Try it in a minute.');
    away = false;
    await press(phone, 'Try again');
    await words(phone, SAYS[0]);
  });
});

test('a book nobody knows stays shut', async ({ phone }) => {
  await open(phone); // this server has nobody to write them
  await words(phone, 'There is no pop-up of this book yet');
  await expect(phone.getByRole('button', { name: 'Open the book' })).toBeHidden();
});
