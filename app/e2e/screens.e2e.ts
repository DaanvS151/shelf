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
    ['/', 'What shall I read next?'],
    ['/find', 'Choose a book.'],
    ['/popups', 'Pop-up books'],
    ['/bookcases', 'Add a bookcase'],
    ['/genres', 'Family stories'],
    ['/genre/family', 'Pick one for me'],
    ['/surprise', 'Another one'],
    ['/blind', 'Blind date'],
    ['/colours', 'By colour'],
    ['/years', 'Through time'],
    ['/books', '6 titles'],
    ['/books', 'Which book do you have?', tap('Add a book')],
    ['/?q=children', 'Not here, number 3'],
    [`/book/${id}`, 'Want to read'],
    [`/book/${id}`, 'Gave up', tap('Stars, notes and more')],
    [`/book/${id}`, "We don't have this any more", tap('Change')],
    [`/book/${id}`, 'Which book is it?', tap('Change', 'Correct the title or author')],
    [`/book/${id}`, 'Where it has been', tap('Change', 'Where it has been')],
    [`/book/${id}`, 'Who is borrowing it?', tap('Lend')],
    [`/book/${id}`, 'Where does it stand now?', tap('Move')],
    ['/?q=nothing like it', 'Nothing found for “nothing like it”'],
    ['/series', 'With gaps'],
    [`/series/${series[0].id}`, 'You have numbers 1 and 2. Look for 3.'],
    ['/?q=dune', 'Look for 3.'],
    ['/?q=lent out', 'Lent out and away'],
    [`/author/${authors[0]}`, '2 books on your shelves'],
    [`/unit/${units[0].id}`, 'About this place'],
    [`/shelf/${units[0].compartments[0].id}`, 'The Guernsey Literary and Potato Peel Pie Society'],
    [`/item/${unread.id}`, "If you know the book, tell me."],
    ['/scan', 'Earlier scans'],
    ['/chats', 'No chats yet'],
    ['/scan', 'Photograph this shelf', tap('left section')],
    [`/scan/${scan.id}`, 'Take a closer photo'],
    ['/review', 'Shantaram'],
    ['/review', 'What do you know about it?', tap('Give a hint')],
    ['/unnamed', 'Go through them one at a time'],
    ['/lens', 'Ask Nell'],
    ['/lens/type?q=the hobbit', 'You have it'],
    ['/lens/type', 'Vladimir Nabokov', (at) => at.getByRole('searchbox').fill('Lolita')],
    ['/lens/type', 'Photograph the front', (at) => at.getByRole('searchbox').fill('9781485701156')],
    ['/lens', '3 books, 2 you don’t have', (at) => choosePhoto(at.getByText('Choose a photo'), 'in-the-shop')],
    ['/ask', (at) => at.getByRole('textbox', { name: 'Your question' })],
    ['/taste?step=kinds', 'Tell your librarian what you like'],
    ['/taste?step=books', 'What did you think of it?'],
    ['/taste?step=end', 'No books this time'],
    ['/next', 'Another'],
    ['/librarians', 'Who looks after your books?'],
    ['/more', 'Books are read by'],
    ['/more', 'The key is shown only once', connect],
    ['/you', 'They use this when they choose a book for you'],
    ['/wishes', 'To complete a series'],
    ['/wishes', 'Which book would you like?', tap('Wish for a book')],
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

test('two fingers never zoom the page itself: in a 3D room there would be no way back', async ({ phone }) => {
  const touch = await phone.context().newCDPSession(phone);
  const pinch = async (on: Locator, first = 40) => {
    const { x, y, width, height } = (await on.boundingBox())!;
    const fingers = (apart: number) => [-1, 1].map((side, id) => ({ x: x + width / 2 + (side * apart) / 2, y: y + height / 2, id }));
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(first) });
    for (let apart = first; apart > 40; apart -= 15) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(apart) });
    for (let apart = 55; apart <= 175; apart += 15) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(apart) });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await phone.waitForTimeout(200);
    return phone.evaluate(() => visualViewport!.scale);
  };
  await phone.goto('/');
  await expect(phone.getByRole('navigation', { name: 'Main' })).toBeVisible();
  const bar = phone.getByRole('navigation', { name: 'Main' });
  expect(await pinch(bar.getByRole('link', { name: 'Home' }))).toBe(1);
  expect(await pinch(phone.getByRole('main'))).toBe(1);
  expect(await pinch(phone.getByRole('main'), 100)).toBe(1); // together first, and then apart
});

test('another design is put on at once, and is still there the next time', async ({ phone }) => {
  await phone.goto('/more');
  const designs = phone.getByRole('group', { name: 'Design' });
  const root = phone.locator('html');
  for (const [name, key] of [
    ['Lamplight', 'lamplight'],
    ['Garden', 'garden'],
    ['Paper', 'paper'],
    ['Karoo', 'karoo'],
    ['Simple', 'simple'],
  ]) {
    await designs.getByRole('button', { name }).tap();
    await expect(root).toHaveAttribute('data-look', key);
    // Nothing sticks out at the side.
    expect(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await phone.reload();
  await expect(root).toHaveAttribute('data-look', 'simple');
  await designs.getByRole('button', { name: 'Rooftops' }).tap();
  await expect(root).toHaveAttribute('data-look', 'study');
});

for (const look of ['study', 'lamplight', 'garden', 'paper', 'karoo', 'simple'])
  test(`what stands on the drawings can be read: ${look}`, async ({ phone }) => {
    test.slow();
    if (look !== 'study') await phone.addInitScript((key) => localStorage.setItem('look', key), look);
    const found: string[] = [];
    for (const path of ['/', '/ask', '/lens', '/scan', '/more', '/wishes', '/?q=nothing like it']) {
      await phone.goto(path);
      await expect(phone.locator('html')).toHaveAttribute('data-look', look);
      await expect(phone.getByRole('main')).toBeVisible();
      await phone.waitForLoadState('networkidle');
      for (const fault of await misfits(phone, { pictures: true })) found.push(`${path}: ${fault}`);
    }
    expect(found).toEqual([]);
  });

for (const look of ['study', 'lamplight', 'garden', 'paper', 'karoo', 'simple'])
  test(`on a small phone nothing covers what somebody has to read: ${look}`, async ({ phone }) => {
    test.slow();
    await phone.setViewportSize({ width: 384, height: 678 });
    if (look !== 'study') await phone.addInitScript((key) => localStorage.setItem('look', key), look);
    const get = async (path: string) => (await phone.request.get(path)).json();
    const box = async (at: Locator) => (await at.boundingBox())!;

    // What they could ask about a book stands above the field.
    const { works } = await get('/api/snapshot');
    const { id } = works.find((w: { title: string }) => w.title === 'Dune');
    await phone.goto(`/book/${id}`);
    await phone.getByRole('button', { name: 'Ask about it' }).tap();
    const question = await box(phone.locator('.opening .chips > *').first());
    expect.soft(question.y + question.height).toBeLessThan((await box(phone.locator('.composer'))).y);

    // What came of a scan stands clear of the bar and what hangs under it.
    const [scan] = await get('/api/scans');
    await phone.goto(`/scan/${scan.id}`);
    const heading = phone.locator('.report h1');
    await expect(heading).toBeVisible();
    const hem = await phone.locator('.report > .topbar').evaluate((bar) => {
      const { content, top, height } = getComputedStyle(bar, '::after');
      return bar.getBoundingClientRect().top + (content === 'none' ? bar.clientHeight : parseFloat(top) + Math.min(26, parseFloat(height)));
    });
    expect.soft((await box(heading)).y).toBeGreaterThanOrEqual(hem);

    // Why it may be that book, all of it.
    await phone.goto('/review');
    const hint = await box(phone.getByRole('button', { name: 'Give a hint' }));
    expect.soft(hint.y + hint.height).toBeLessThanOrEqual((await box(phone.locator('.review__foot'))).y);

    await phone.goto('/history');
    await phone.locator('.earlier__open small').first().evaluate((el) => (el.textContent = 'Shelf scan · 95 recognised, 3 moved here, 18 to check · 22:54')); // a long one
    expect.soft(await phone.locator('.earlier__open small').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent))).toEqual([]);

    await phone.goto('/scan');
    await phone.getByRole('button', { name: 'Start scanning' }).tap();
    await choosePhoto(phone.getByText('Choose photos'), 'left-shelf-later');
    await expect(phone.locator('.shots li img')).toHaveCount(1);
    expect.soft((await misfits(phone, { pictures: true })).filter((fault) => fault.startsWith('Hard to read'))).toEqual([]);
  });
