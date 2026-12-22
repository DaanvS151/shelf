import type { Locator, Page } from '@playwright/test';
import { choosePhoto, expect, test } from './house';
import { misfits } from './misfits';

/** A screen, what has to be there once it has loaded, and what to do first to see it. */
type Stop = [path: string, shows: string | ((page: Page) => Locator), open?: (page: Page) => Promise<unknown>];

const tap =
  (...buttons: string[]) =>
  async (page: Page) => {
    for (const name of buttons) await page.getByRole('button', { name, exact: true }).first().tap();
  };

async function connect(page: Page) {
  await page.getByRole('button', { name: 'Connect another app' }).tap();
  await page.getByRole('button', { name: 'Make a key' }).tap();
}

/** The way past every screen and every sheet. */
async function walk(page: Page): Promise<Stop[]> {
  const get = async (path: string) => (await page.request.get(path)).json();
  const { works, series, units, items } = await get('/api/snapshot');
  const [scan] = await get('/api/scans');
  const { id, authors } = works.find((w: { title: string }) => w.title === 'Dune');
  const unread = items.find((i: { copy?: string; question?: unknown }) => !i.copy && !i.question);
  return [
    ['/', 'To look out for'],
    ['/books', '6 titles'],
    ['/books', 'Which book do you have?', tap('Add a book')],
    ['/?q=children', 'Not here: Dune, number 3'],
    [`/book/${id}`, 'You and this book'],
    [`/book/${id}`, "We don't have this any more", tap('More')],
    [`/book/${id}`, 'Which book is it?', tap('More', 'Correct the title or author')],
    [`/book/${id}`, 'Where it has been', tap('More', 'Where it has been')],
    [`/book/${id}`, 'Who is borrowing it?', tap('Lend')],
    [`/book/${id}`, 'Where does it stand now?', tap('Move')],
    ['/?q=nothing like it', 'No “nothing like it” on your shelves'],
    ['/series', 'With gaps'],
    [`/series/${series[0].id}`, 'You have 2 of 3'],
    [`/author/${authors[0]}`, '2 books on your shelves'],
    [`/unit/${units[0].id}`, 'About this place'],
    [`/shelf/${units[0].compartments[0].id}`, 'The Guernsey Literary and Potato Peel Pie Society'],
    [`/item/${unread.id}`, "This spine couldn't be read"],
    ['/scan', 'Earlier scans'],
    ['/scan', 'Photograph this shelf', tap('left section')],
    [`/scan/${scan.id}`, 'Everything as it was'],
    ['/review', 'Shantaram'],
    ['/review', 'What do you know about it?', tap('Give the checker a hint')],
    ['/lens', 'Ask Nell'],
    ['/lens', '3 books, 1 of them yours', (at) => choosePhoto(at.getByText('Choose a photo'), 'in-the-shop')],
    ['/ask', (at) => at.getByRole('textbox', { name: 'Your question' })],
    ['/librarians', 'Who looks after your books?'],
    ['/more', 'Books are read by'],
    ['/more', 'The key is shown only once', connect],
    ['/wishes', 'To complete a series'],
    ['/wishes', 'Which book?', tap('Wish for a book')],
    ['/lent', 'Everything is where it belongs'],
    ['/people', 'This phone'],
    ['/people', 'A phone for Owner', tap('Add a phone')],
    ['/places/new', 'Stand straight in front of it'],
    ['/places/new', 'Mark the four corners', (at) => choosePhoto(at.getByText('Choose a photo'), 'second-bookcase')],
    ['/places/new?step=shelves', 'How many shelves?'],
    ['/places/new?step=name', 'What is it called?'],
  ];
}

test('every screen fits, can be read by day and by night, and has buttons a finger can hit', async ({ phone }) => {
  test.slow();
  const found = new Set<string>();
  for (const [path, shows, open] of await walk(phone)) {
    await test.step(`${path}: ${typeof shows === 'string' ? shows : ''}`, async () => {
      await phone.keyboard.press('Escape'); // closes the sheet of the last stop
      await expect(phone.getByRole('dialog')).toHaveCount(0);
      if (await phone.locator('.lens.is-open').count()) await phone.goBack(); // the photo in the lens has a step of its own too
      await phone.waitForTimeout(100); // closing a sheet is a step back, and that takes the browser a moment
      await phone.evaluate((to) => {
        history.pushState(null, '', to);
        dispatchEvent(new PopStateEvent('popstate')); // to the next screen without loading the app again
      }, path);
      await open?.(phone);
      await expect(typeof shows === 'string' ? phone.getByText(shows).filter({ visible: true }).first() : shows(phone)).toBeVisible();
      await phone.waitForFunction(() => [...document.images].every((i) => i.complete || i.loading === 'lazy'));
      for (const fault of await misfits(phone)) found.add(`${path.replace(/\/[\w-]{36}$/, '')}: ${fault}`);
    });
  }
  expect([...found].sort()).toEqual([]);
});
