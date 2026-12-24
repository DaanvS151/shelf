/** "Three for tonight" on Home: a librarian holds out a book, and it is taken, or another one comes. */
import type { Page } from '@playwright/test';
import type { Snapshot } from '../src/data/types';
import { expect, openLibrary, test } from './house';

const three = (page: Page) => page.getByRole('group', { name: 'The three books' }).getByRole('button');
const titles = (page: Page) => three(page).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')));
const say = (page: Page, what: string) => page.getByRole('button', { name: what, exact: true }).tap();
const put = (page: Page) => page.locator('.invite').getByRole('button', { name: 'Put this away' }).tap();

/** What the server knows this person thinks of a book. */
async function mark(page: Page, title: string) {
  const { works, states, me }: Snapshot = await (await page.request.get('/api/snapshot')).json();
  const work = works.find((w) => w.title === title)!;
  return states.find((s) => s.user === me && s.work === work.id)?.status ?? 'unread';
}

test('three books take the place of the round, and stay the same until another is asked for', async ({ phone }) => {
  await expect(three(phone)).toHaveCount(0);
  await put(phone);
  await expect(three(phone)).toHaveCount(3);
  const first = await titles(phone);
  await openLibrary(phone);
  await expect.poll(() => titles(phone)).toEqual(first);

  await three(phone).nth(1).tap();
  await expect(phone.locator('.tonight').getByRole('heading', { name: first[1]!, exact: true })).toBeVisible();
  await say(phone, 'Another');
  await expect.poll(() => titles(phone)).not.toEqual(first);
  const after = await titles(phone);
  expect([after[0], after[2]]).toEqual([first[0], first[2]]);
});

test('this one is what they are reading, with the way to its shelf, until they take it back', async ({ phone }) => {
  await put(phone);
  const [first] = await titles(phone);
  await say(phone, 'This one');
  await expect(phone.getByRole('heading', { name: 'For tonight' })).toBeVisible();
  await expect.poll(() => mark(phone, first!)).toBe('reading');
  await say(phone, 'Want to read');
  await expect.poll(() => mark(phone, first!)).toBe('want');

  await phone.locator('.tonight__picked .where__shelf').tap();
  await expect(phone).toHaveURL(/\/shelf\/.+at=/);
  await phone.goBack();
  await phone.getByRole('main').getByRole('button', { name: 'Undo' }).tap();
  await expect(three(phone)).toHaveCount(3);
  await expect.poll(() => mark(phone, first!)).toBe('unread');
});
