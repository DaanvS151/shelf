/** What every browser test starts with: a household of its own, and phones that are signed in. */
import { join } from 'node:path';
import { expect, test as base, type APIRequestContext, type BrowserContext, type Locator, type Page } from '@playwright/test';
import type { Change, Snapshot } from '../src/data/types';
import { strict } from './strict';

export { expect };

interface House {
  /** Sign-in links, each good for one phone. */
  links: { Owner: string; Partner: string };
}

interface Fixtures {
  house: House;
  /** The owner's phone, signed in, with the library on its screen. */
  phone: Page;
  /** The other person's phone. */
  partner: Page;
  /** Errors that belong to what a test does, such as losing the connection. */
  forgiven: RegExp | undefined;
}

export const test = base.extend<Fixtures>({
  baseURL: async ({}, use) => use(process.env.SHELF_E2E_URL),
  forgiven: [undefined, { option: true }],

  house: async ({ request }, use) => use(await furnish(request)),

  // Nothing leaves this machine, and nothing goes wrong unseen.
  context: async ({ context, forgiven }, use) => {
    const troubles = await watch(context, forgiven);
    await use(context);
    expect(troubles).toEqual([]);
  },

  phone: async ({ page, house }, use) => {
    await signIn(page.context(), house.links.Owner);
    await openLibrary(page);
    await use(page);
  },

  partner: async ({ browser, house, forgiven }, use) => {
    const context = await browser.newContext();
    const troubles = await watch(context, forgiven);
    await signIn(context, house.links.Partner);
    const page = await context.newPage();
    await openLibrary(page);
    await use(page);
    await context.close();
    expect(troubles).toEqual([]);
  },
});

/** A new household with a bookcase that has been scanned. */
export async function furnish(request: APIRequestContext): Promise<House> {
  const response = await request.post('/e2e/house');
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

/** Collects what goes wrong on the pages of a phone, and stands in for the only other site it uses. */
async function watch(context: BrowserContext, forgiven?: RegExp): Promise<string[]> {
  const troubles: string[] = [];
  const note = (text: string) => void (forgiven?.test(text) || troubles.push(text));
  await context.addInitScript(strict);
  // Nell looks after the books in these tests, unless one says otherwise: a book club takes its time.
  await context.addInitScript(() => location.protocol.startsWith('http') && (localStorage.getItem('company') ?? localStorage.setItem('company', 'nell')));
  context.on('console', (m) => void (m.type() === 'error' && note(`${m.text()} (${m.location().url})`)));
  context.on('weberror', (e) => note(String(e.error())));
  await context.route(
    (url) => url.origin !== process.env.SHELF_E2E_URL,
    (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
      note(`asked ${url.href}`); // covers too come through the server
      return route.abort();
    },
  );
  return troubles;
}


export async function signIn(context: BrowserContext, link: string) {
  const joined = await context.request.post('/api/join', { data: { link: link.split('#')[1], device: 'Test phone' } });
  expect(joined.ok(), await joined.text()).toBe(true);
}

export async function openLibrary(page: Page) {
  await page.goto('/');
  await expect(searchBox(page)).toBeVisible();
}

export const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Search the library' });

/** Looks a book up and opens its page. */
export async function openBook(page: Page, title: string) {
  await page.goto(`/?q=${encodeURIComponent(title)}`);
  await page.locator('.results .bookrow', { has: page.getByText(title, { exact: true }) }).tap();
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
}

/** How many changes are still on their way to the server (src/data/store.ts). */
const waiting = () =>
  new Promise<number>((resolve) => {
    const request = indexedDB.open('shelf', 1);
    request.onsuccess = () => {
      const kept = request.result.transaction('kept').objectStore('kept').get('outbox');
      kept.onsuccess = () => (request.result.close(), resolve(kept.result?.length ?? 0));
    };
  });

/** Opens the page again with nothing kept on the phone but the sign-in: what it shows now comes from the server. */
export async function openAfresh(page: Page) {
  const { href, origin } = new URL(page.url());
  await expect.poll(() => page.evaluate(waiting), { message: 'changes that the server has not had yet' }).toBe(0); // or they are wiped here too
  await page.goto('about:blank');
  const browser = await page.context().newCDPSession(page);
  await browser.send('Storage.clearDataForOrigin', { origin, storageTypes: 'indexeddb' });
  await page.goto(href);
}

/** Where the open book stands, or who has it. */
export const whereabouts = (page: Page) => page.locator('.where');

/** The menu at the bottom. */
/** To where your own shelves are scanned. */
export async function myShelves(page: Page) {
  await menu(page, 'Camera').tap();
  await page.getByRole('link', { name: 'Scan shelves' }).tap();
}

export const menu = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });

/** The settings, from Home. */
export async function toSettings(page: Page) {
  await menu(page, 'Home').tap();
  await page.getByRole('link', { name: 'Settings' }).tap();
}

/** Taps a button that asks for a photo, and chooses one that is on this phone. */
export const choosePhoto = (button: Locator, name: string) => choosePhotos(button, name);
export async function choosePhotos(button: Locator, ...names: string[]) {
  await button.page().waitForTimeout(500); // sooner on the same spot is a double tap, which does one thing (lib/taps.ts)
  const [chooser] = await Promise.all([button.page().waitForEvent('filechooser'), button.tap()]);
  await chooser.setFiles(names.map((name) => join(process.env.SHELF_E2E_PHOTOS!, `${name}.jpg`)));
}

/** What the server has now: the library, and the copies of one book in it. */
export async function atHome(page: Page, title: string) {
  const library: Snapshot = await (await page.request.get('/api/snapshot')).json();
  const work = library.works.find((w) => w.title === title)!;
  return { library, work, copies: library.copies.filter((c) => c.work === work?.id) };
}

/** A change made on another phone of the same person. */
export async function elsewhere(page: Page, change: Change) {
  const response = await page.request.post('/api/ops', { data: { ops: [{ ...change, id: crypto.randomUUID(), at: new Date().toISOString() }] } });
  const [result] = (await response.json()).results;
  expect(result.ok, JSON.stringify(result)).toBe(true);
  return result as { copy: string };
}

/** A second copy of The Hobbit, which stands on the left: this one is on the right. */
export async function secondHobbit(page: Page) {
  const { library, work, copies } = await atHome(page, 'The Hobbit');
  const right = library.units[0].compartments[1].id;
  const { copy } = await elsewhere(page, { kind: 'add_book', book: { source: 'manual', title: 'The Hobbit', authors: ['J. R. R. Tolkien'] }, shelf: right });
  expect((await atHome(page, 'The Hobbit')).copies).toHaveLength(2);
  await openAfresh(page);
  return { page: `/book/${work.id}`, right, first: copies[0].id, second: copy };
}

/** What the server remembers of a book, the oldest first. The app isn't asked, so this also works while it is offline. */
export async function remembered(page: Page, title: string): Promise<string[]> {
  const { works, copies } = await (await page.request.get('/api/snapshot')).json();
  const work = works.find((w: { title: string }) => w.title === title);
  const copy = copies.find((c: { work: string }) => c.work === work.id);
  const events = await (await page.request.get(`/api/history/${copy.id}`)).json();
  return events.map((e: { kind: string }) => e.kind).reverse();
}
