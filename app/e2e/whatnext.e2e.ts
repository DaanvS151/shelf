/** "What next?" on Home: for whoever reads nothing, three books to choose from, until one is begun. */
import type { Page } from '@playwright/test';
import type { Reading } from '../src/data/types';
import { atHome, expect, menu, openAfresh, openBook, openLibrary, test } from './house';

const next = (page: Page) => page.locator('.section', { has: page.getByRole('heading', { name: 'What next?' }) });
const three = (page: Page) => page.getByRole('group', { name: 'The three books' }).getByRole('button');
/** Without the librarian who holds it. */
const titles = (page: Page) => three(page).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!.replace(/, from .*/, '')));
const say = (page: Page, what: string) => page.getByRole('main').getByRole('button', { name: what, exact: true }).tap();
const reading = (page: Page) => page.locator('.section', { has: page.getByRole('heading', { name: 'You are reading' }) });
const nextToRead = (page: Page) => page.getByRole('heading', { name: 'Next to read' });

/** Says on its page how far they are with a book, and goes Home. */
async function mark(page: Page, title: string, what: string) {
  await openBook(page, title);
  const more = page.getByRole('button', { name: 'Stars, notes and more' });
  if (await more.isVisible()) await more.tap();
  await page.getByRole('group', { name: 'Have you read it?' }).getByRole('button', { name: what, exact: true }).tap();
  await expect.poll(() => status(page, title)).toBe(({ Reading: 'reading', Read: 'read', 'Want to read': 'want', 'Gave up': 'abandoned' } as Record<string, Reading['status']>)[what]);
  await openLibrary(page);
}

/** What the server knows this person thinks of a book. */
async function status(page: Page, title: string) {
  const { library, work } = await atHome(page, title);
  return library.states.find((s) => s.user === library.me && s.work === work.id)?.status ?? 'unread';
}

test('three books are there from the start, and stay until another is asked for', async ({ phone }) => {
  await expect(three(phone)).toHaveCount(3);
  await expect(phone.locator('.invite')).toBeVisible();
  const first = await titles(phone);
  await openLibrary(phone);
  await expect.poll(() => titles(phone)).toEqual(first);

  await three(phone).nth(1).tap();
  await expect(phone.locator('.whatnext').getByRole('heading', { name: first[1], exact: true })).toBeVisible();
  await say(phone, 'Another');
  await expect.poll(() => titles(phone)).not.toEqual(first);
  const after = await titles(phone);
  expect([after[0], after[2]]).toEqual([first[0], first[2]]);
});

test('what they want to read is among them, and no book stands there twice', async ({ phone }) => {
  await expect(three(phone)).toHaveCount(3);
  const { library } = await atHome(phone, 'Emma');
  const shown = await titles(phone);
  const other = ['Saturday', 'Dune', 'The Hobbit', 'Emma'].find((title) => !shown.includes(title) && library.works.some((w) => w.title === title))!;
  await mark(phone, other, 'Want to read');
  await expect.poll(async () => (await titles(phone))[0]).toBe(other);
  await expect(nextToRead(phone)).toHaveCount(0);
});

test('this one is what they are reading, with the way to its shelf, until they take it back', async ({ phone }) => {
  const all = await titles(phone);
  const [first] = all;
  await say(phone, 'This one');
  await expect(reading(phone).getByRole('heading', { name: first, exact: true })).toBeInViewport();
  await expect(phone.getByRole('button', { name: 'Want to read instead' })).toBeInViewport();
  await expect(next(phone)).toHaveCount(0);
  await expect.poll(() => status(phone, first)).toBe('reading');

  await reading(phone).locator('.where__shelf').tap();
  await expect(phone).toHaveURL(/\/shelf\/.+at=/);
  await phone.goBack();
  await say(phone, 'Undo');
  await expect.poll(() => titles(phone)).toEqual(all);
  await expect.poll(() => status(phone, first)).toBe('unread');
});

test('a book they can’t get at now is one to read later, and another comes in its place', async ({ phone }) => {
  const all = await titles(phone);
  await say(phone, 'This one');
  await phone.waitForTimeout(500); // the second of two quick taps on one spot is not meant for the button that came there
  await say(phone, 'Want to read instead');
  await expect(three(phone)).toHaveCount(3);
  expect(await titles(phone)).not.toContain(all[0]);
  await expect.poll(() => status(phone, all[0])).toBe('want');
  await phone.getByRole('status').getByRole('button', { name: 'Undo' }).tap();
  await expect(reading(phone).getByRole('heading', { name: all[0], exact: true })).toBeVisible();
  await expect.poll(() => status(phone, all[0])).toBe('reading');
});

test('while they read it isn’t there, and it is once they have finished', async ({ phone }) => {
  await mark(phone, 'Dune', 'Want to read');
  await mark(phone, 'Saturday', 'Reading');
  await expect(reading(phone)).toContainText('Saturday');
  await expect(nextToRead(phone)).toBeVisible();
  await expect(next(phone)).toHaveCount(0);

  await openBook(phone, 'Saturday');
  await phone.getByRole('button', { name: 'Take out' }).tap();
  await openLibrary(phone);
  await reading(phone).getByRole('button', { name: 'Saturday is back' }).tap();
  await phone.getByRole('dialog', { name: 'Have you finished it?' }).getByRole('button', { name: 'Finished it' }).tap();
  await expect(three(phone)).toHaveCount(3);
  expect((await titles(phone))[0]).toBe('Dune');
  await expect(reading(phone)).toHaveCount(0);
  await expect(nextToRead(phone)).toHaveCount(0);
});

test('put away it stays away until a book is finished, and there is always a way to it', async ({ phone }) => {
  await mark(phone, 'Dune', 'Want to read');
  const all = await titles(phone);
  await say(phone, 'Put What next? away');
  await expect(next(phone)).toHaveCount(0);
  await expect(nextToRead(phone)).toBeVisible();
  await openAfresh(phone);
  await expect(nextToRead(phone)).toBeVisible();
  await expect(next(phone)).toHaveCount(0);

  await menu(phone, 'More').tap();
  await phone.getByRole('link', { name: /^What next\?/ }).tap();
  await expect(phone.getByRole('heading', { name: 'What next?', level: 1 })).toBeVisible();
  expect(await titles(phone)).toEqual(all);

  await mark(phone, 'Saturday', 'Read');
  await expect(next(phone)).toBeVisible();
});
