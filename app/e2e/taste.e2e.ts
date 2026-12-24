/** "Tell your librarian what you like": the round through the books, on a phone in one hand. */
import type { Locator, Page } from '@playwright/test';
import type { Snapshot } from '../src/data/types';
import { expect, openLibrary, test } from './house';

test.use({ serviceWorkers: 'allow', forgiven: /ERR_INTERNET_DISCONNECTED|ERR_FAILED/ });

const INVITE = 'Tell your librarian what you like';
const invite = (page: Page) => page.locator('.invite');
const now = (page: Page) => page.locator('.pile__card.is-now');
const title = (page: Page) => now(page).getByRole('heading').innerText();
const say = (page: Page, what: string) => page.getByRole('button', { name: what, exact: true }).tap();
const snapshot = async (page: Page): Promise<Snapshot> => (await page.request.get('/api/snapshot')).json();

/** What the server knows this person thinks of their books, by title. */
async function marks(page: Page) {
  const { works, states, me } = await snapshot(page);
  const name = new Map(works.map((w) => [w.id, w.title]));
  return Object.fromEntries(states.filter((s) => s.user === me && s.status !== 'unread').map((s) => [name.get(s.work)!, `${s.status}${s.rating ? ` ${s.rating}` : ''}`]));
}

/** As long as anybody needs to see which book it is. A tap before that was meant for the last one. */
const look = (page: Page) => page.waitForTimeout(300);

/** Says it of the book on the screen, and gives its title. The next one has to be there at once. */
async function answer(page: Page, what: string): Promise<string> {
  const was = await title(page);
  await look(page);
  await say(page, what);
  await expect(now(page)).toHaveCount(1);
  expect(await title(page)).not.toBe(was);
  return was;
}

async function begin(page: Page) {
  await invite(page).getByRole('link').tap();
  await expect(page.getByRole('heading', { name: INVITE })).toBeVisible();
  await say(page, 'On to your books');
  await expect(now(page)).toBeVisible();
}

/** Whether a finger in the middle of it, and near its edges, lands on it and on nothing that lies over it. */
const free = (what: Locator) =>
  what.evaluateAll((all) =>
    all.every((one) => {
      const { left, top, width, height } = one.getBoundingClientRect();
      return [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.15], [0.5, 0.85]].every(([x, y]) => {
        const hit = document.elementFromPoint(left + x * width, top + y * height);
        return hit && (one === hit || one.contains(hit));
      });
    }),
  );

test('a round through the books: one tap each, and at the end what they make of it', async ({ phone }) => {
  await invite(phone).getByRole('link').tap();
  const own = phone.getByRole('textbox');
  await own.fill('I like dystopian science fiction');
  await say(phone, 'On to your books');
  await expect(phone.getByText('What did you think of it?')).toBeVisible();
  await expect.poll(async () => (await snapshot(phone)).memories?.map((m) => m.text)).toEqual(['I like dystopian science fiction']);

  const loved = await answer(phone, 'Loved it');
  await expect(phone.getByText('1 book so far')).toBeVisible();
  // The next fronts lie ready.
  expect(await phone.locator('.pile__card img').evaluateAll((all) => all.every((i) => (i as HTMLImageElement).complete))).toBe(true);
  const not = await answer(phone, 'Not for me');
  const want = await answer(phone, 'Want to read');
  const read = await answer(phone, 'Read it');
  const again = await answer(phone, 'Read it');
  await expect.poll(() => marks(phone)).toEqual({ [loved]: 'read 5', [not]: 'not_for_me', [want]: 'want', [read]: 'read', [again]: 'read' });

  await say(phone, 'That’s enough for now');
  await expect(phone.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expect(phone.getByText(`You loved ${loved}`)).toBeVisible(); // and not what isn't marked so
  const facts = phone.locator('.facts li');
  await expect(facts).toHaveText([/Likes deserts/, /Prefers short books/]);
  await facts.nth(0).getByRole('button', { name: 'Keep' }).tap();
  await facts.nth(1).getByRole('button', { name: 'No' }).tap();
  await expect.poll(async () => (await snapshot(phone)).memories?.map((m) => [m.text, m.by])).toEqual([['I like dystopian science fiction', undefined], ['Likes deserts', 'nell']]);
  await expect(phone.getByRole('link', { name: 'Ask Nell what to read next' })).toHaveAttribute('href', /^\/ask\?q=/);

  // Back there without asking anybody again, with what was kept.
  let asked = 0;
  phone.on('request', (r) => void (r.url().endsWith('/api/taste') && asked++));
  await phone.reload();
  await expect(facts.nth(0).getByRole('button', { name: 'Keep' })).toHaveAttribute('aria-pressed', 'true');
  expect(asked).toBe(0);
});

test('fast tapping marks every book once, and Undo takes them back one by one', async ({ phone }) => {
  await begin(phone);
  const first = await title(phone);
  for (let n = 0; n < 3; n++) await answer(phone, 'Read it');
  await expect(phone.getByText('3 books so far')).toBeVisible();
  await expect.poll(async () => Object.values(await marks(phone))).toEqual(['read', 'read', 'read']);
  for (let n = 0; n < 3; n++) await phone.getByRole('button', { name: 'Undo' }).tap();
  await expect(phone.getByText('What did you think of it?')).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  expect(await title(phone)).toBe(first);
  await expect.poll(() => marks(phone)).toEqual({});
});

test('a double tap is one answer, also when the finger is slow', async ({ phone }) => {
  await begin(phone);
  await look(phone);
  await phone.getByRole('button', { name: 'Loved it', exact: true }).evaluate(async (button: HTMLElement) => {
    for (const wait of [0, 90, 90]) {
      await new Promise((done) => setTimeout(done, wait));
      button.click();
    }
  });
  await expect(phone.getByText('1 book so far')).toBeVisible();
  await answer(phone, 'Not for me');
  await expect(phone.getByText('2 books so far')).toBeVisible();
  await expect.poll(async () => Object.values(await marks(phone)).sort()).toEqual(['not_for_me', 'read 5']);
});

test('nothing lies over anything: a phone on its side, the keyboard, and the end', async ({ phone }) => {
  await invite(phone).getByRole('link').tap();
  const kinds = phone.locator('.kinds button');
  const places = () => kinds.evaluateAll((all) => all.map((b) => [b.getBoundingClientRect().left, b.getBoundingClientRect().width].map(Math.round)));
  await expect(kinds.first()).toBeVisible();
  const before = await places();
  await kinds.first().tap();
  expect(await places()).toEqual(before);
  await look(phone);
  await kinds.first().tap();
  expect(await places()).toEqual(before);

  const { width, height } = phone.viewportSize()!;
  await phone.setViewportSize({ width, height: 420 }); // what the keyboard leaves
  const own = phone.getByRole('textbox');
  await own.tap();
  await own.scrollIntoViewIfNeeded();
  expect(await free(own)).toBe(true);
  await phone.setViewportSize({ width, height });
  await say(phone, 'On to your books');
  await expect(now(phone)).toBeVisible();

  const buttons = phone.locator('.taste__foot button');
  for (const size of [{ width: height, height: width }, { width: 640, height: 360 }, { width: 360, height: 640 }, { width, height }]) {
    await phone.setViewportSize(size);
    await look(phone);
    expect([size, await free(buttons)]).toEqual([size, true]);
    const [bar, cover] = [await phone.locator('.topbar').boundingBox(), await now(phone).boundingBox()];
    expect(cover!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
  }

  for (let n = 0; n < 5; n++) await answer(phone, 'Loved it');
  await say(phone, 'That’s enough for now');
  const keep = phone.locator('.facts').getByRole('button', { name: 'Keep' });
  await expect(keep).toHaveCount(2);
  await phone.setViewportSize({ width: 360, height: 640 });
  for (const one of await keep.all()) {
    await one.scrollIntoViewIfNeeded();
    expect(await free(one)).toBe(true);
  }
});

test('it goes on where it stopped, also after the app was closed', async ({ phone }) => {
  await begin(phone);
  await answer(phone, 'Loved it');
  const skipped = await answer(phone, 'Skip');
  const here = await title(phone);
  await expect.poll(async () => Object.keys(await marks(phone))).toHaveLength(1);

  await openLibrary(phone);
  await expect(invite(phone)).toContainText('1 book so far. Go on where you stopped');
  await invite(phone).getByRole('link').tap();
  await expect(now(phone).getByRole('heading')).toHaveText(here);
  await phone.getByRole('button', { name: 'Undo' }).tap();
  await expect(now(phone).getByRole('heading')).toHaveText(skipped);
  // Back leads out of it, not through the steps of the last time.
  await phone.getByRole('button', { name: 'Back' }).tap();
  await expect(invite(phone)).toBeVisible();
});

test('put away on the first page it stays away, and is still under More', async ({ phone }) => {
  await invite(phone).getByRole('button', { name: 'Put this away' }).tap();
  await expect(invite(phone)).toHaveCount(0);
  await openLibrary(phone);
  await expect(invite(phone)).toHaveCount(0);
  await phone.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }).tap();
  await phone.getByRole('link', { name: 'What your librarians know' }).tap();
  await phone.getByRole('link', { name: INVITE }).tap();
  await expect(phone.getByRole('heading', { name: INVITE })).toBeVisible();
});

test('without a connection it works just the same, and the server hears of it later', async ({ phone, context }) => {
  test.slow(); // the whole app is put on the phone first
  await phone.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await openLibrary(phone);
  await begin(phone);
  const told: string[] = [];
  for (let n = 0; n < 5; n++) told.push(await answer(phone, 'Read it'));
  await say(phone, 'That’s enough for now');
  await expect(phone.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expect(phone.locator('.telling')).toHaveCount(0); // nobody to ask, and nothing said about that
  expect(await marks(phone)).toEqual({});

  await context.setOffline(false);
  await expect.poll(async () => Object.keys(await marks(phone)).sort()).toEqual(told.sort());
});

test('when nobody answers the round ends well without them', async ({ phone }) => {
  await phone.route('**/api/taste', (route) => route.abort());
  await begin(phone);
  for (let n = 0; n < 5; n++) await answer(phone, 'Read it');
  await say(phone, 'That’s enough for now');
  await expect(phone.getByText('You said something about 5 books')).toBeVisible();
  await expect(phone.locator('.telling')).toHaveCount(0);
  await expect(phone.getByRole('alert')).toHaveCount(0);
  await expect(phone.getByRole('link', { name: 'More books' })).toBeVisible();
});
