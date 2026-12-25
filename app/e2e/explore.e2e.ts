import type { Page } from '@playwright/test';
import { atHome, elsewhere, expect, menu, openAfresh, test, whereabouts } from './house';
import { misfits } from './misfits';

type Dot = { x: number; y: number; red: number; green: number; blue: number };

/** The room as it is drawn, without the buttons that lie over it. */
const drawing = (page: Page) => page.locator('canvas:not(.twin__was)').screenshot({ style: '.twin > :not(canvas), .twin > :not(canvas) *, .nav { visibility: hidden; transition: none }' });

/** The same: one dot for every four pixels. */
async function look(page: Page): Promise<Dot[]> {
  const canvas = page.locator('canvas');
  const picture = await drawing(page);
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
    const book = (await look(page)).filter((d) => d.red > 110 && d.red > 1.5 * d.green && d.blue > 1.1 * d.green);
    expect(book.length, 'dots of The Hobbit').toBeGreaterThan(100);
    at = { x: mean(book.map((d) => d.x)), y: mean(book.map((d) => d.y)) };
    expect(at.y).toBeLessThan(height);
  }).toPass({ timeout: 30_000 });
  return at;
}

test('the shelves are there in 3D; a tap takes a book out, and another one opens it', async ({ phone }) => {
  test.slow(); // drawn without a graphics card
  await phone.clock.setFixedTime(new Date(2026, 5, 1, 12)); // late in the evening the room is too dark to count colours in
  await phone.reload();
  await menu(phone, 'Explore').tap();
  await expect(phone.locator('main.is-ready')).toBeVisible({ timeout: 60_000 });
  const room = await look(phone);
  expect(new Set(room.map((d) => `${d.red >> 4} ${d.green >> 4} ${d.blue >> 4}`)).size).toBeGreaterThan(40);
  for (let n = 0; n < 2; n++) await phone.getByRole('button', { name: /^Make it/ }).tap(); // from day to evening, or back
  await expect.poll(async () => brightness((await look(phone)).map((d, n) => ({ ...d, red: Math.abs(d.red - room[n].red), green: Math.abs(d.green - room[n].green), blue: Math.abs(d.blue - room[n].blue) })))).toBeGreaterThan(20);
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

  const inHand = await hobbit(phone, onShelf.y - 50);
  await phone.touchscreen.tap(inHand.x, inHand.y);
  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the left');

  // It was opened here, so the bar still says so. Back it goes step by step: the book, the search, the whole bookcase.
  await expect(menu(phone, 'Explore')).toHaveAttribute('aria-current', 'page');
  await phone.goBack();
  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 2 })).toBeVisible();
  await phone.goBack();
  await expect(phone.getByRole('heading', { name: 'The Hobbit' })).toBeHidden();
  const whole = phone.getByRole('button', { name: 'Whole bookcase' });
  await expect(whole).toBeVisible();
  // What was looked for is still there, also after the page of the book.
  const search = phone.getByRole('searchbox', { name: 'Find a book on the shelves' });
  await expect(search).toHaveValue('hobbit');
  await expect(phone.getByText('1 book here')).toBeVisible();
  await phone.goBack();
  await expect(search).toHaveValue('');
  await phone.goBack();
  await expect(whole).toBeHidden();
  await expect(phone.locator('main.is-ready')).toBeVisible();
});

test('what isn’t on the shelves can be asked about or wished for from the room', async ({ phone }) => {
  test.slow();
  await menu(phone, 'Explore').tap();
  await expect(room(phone)).toBeVisible({ timeout: 60_000 });
  const search = phone.getByRole('searchbox');
  await search.fill('zebra');
  await expect(phone.getByRole('link', { name: 'Ask Nell' })).toHaveAttribute('href', '/ask?q=zebra');
  await phone.getByRole('link', { name: 'Wish list' }).tap();
  await expect(phone.getByRole('textbox', { name: 'Title' })).toHaveValue('zebra');
});

test('two librarians show them round, and the tour waits for whoever does something else', async ({ phone }) => {
  test.slow(); // drawn without a graphics card
  let n = 0;
  await phone.route('**/api/club', async (route) => {
    const { what, books = '', who } = route.request().postDataJSON() as { what: string; books?: string; who: string };
    if (what === 'after') return route.fulfill({ json: { left: [] } });
    if (what !== 'plan') return route.fulfill({ json: { say: `${who} says number ${++n}.`, wants: 1 } });
    const [first, second] = books.split('\n').map((line, k) => ({ n: k + 1, title: '', first: 'Vimes', Vimes: ['loves', 'the dog'], Granny: ['dislikes', 'the hat'], line }));
    return route.fulfill({ json: { stops: [first, second] } });
  });
  await phone.evaluate(() => localStorage.setItem('company', 'vimes,granny'));
  await phone.reload();
  await menu(phone, 'Explore').tap();
  await phone.getByRole('button', { name: 'Tour', exact: true }).tap({ timeout: 60_000 });
  await phone.getByRole('button', { name: 'Start' }).tap();
  const tour = phone.getByRole('region', { name: 'A tour of your shelves' });
  const next = tour.getByRole('button', { name: /^(?:Next|Next book|Finish)$/ });
  await expect(tour).toContainText('vimes says number 1.');
  await expect(tour).toContainText('1/2');
  expect(await misfits(phone)).toEqual([]);
  await next.tap();
  await expect(tour).toContainText('granny says number 2.');
  await phone.goBack();
  await expect(tour).toBeHidden();
  await phone.getByRole('button', { name: 'Back to the tour' }).tap();
  await expect(tour).toContainText('granny says number 2.');
  await next.tap();
  await expect(tour).toContainText('2/2');
  await expect(async () => {
    await next.tap({ timeout: 1000 }); // some stops are shorter than others
    await expect(tour).toContainText('That was the last one', { timeout: 300 });
  }).toPass();
});

test('an ornament is found like a book: the room goes there, and it plays', async ({ phone }) => {
  test.slow();
  const { library } = await atHome(phone, 'Emma');
  const owl = library.items.find((i) => !i.copy && i.kind !== 'prop')!;
  expect((await phone.request.post(`/api/items/${owl.id}/not-a-book`, { data: { label: 'owl' } })).ok()).toBe(true);
  await openAfresh(phone);
  await menu(phone, 'Explore').tap();
  await expect(room(phone)).toBeVisible({ timeout: 60_000 });
  await phone.getByRole('searchbox').fill('owl');
  await expect(phone.getByText('1 ornament here')).toBeVisible();
  await phone.getByRole('searchbox').press('Enter');
  await expect(phone.getByRole('button', { name: 'Once more' })).toBeVisible();
  await phone.getByRole('link', { name: 'More about it' }).tap();
  await expect(phone.getByRole('heading', { name: 'owl', exact: false, level: 1 })).toBeVisible();
  await phone.goBack();
  await expect(phone.getByRole('button', { name: 'Once more' })).toBeVisible();
});

const room = (page: Page) => page.locator('main.is-ready');
const chosen = (page: Page) => page.getByRole('tab', { selected: true });

/** A second bookcase in another room, with one book on it. */
async function attic(page: Page) {
  const place = { name: 'Low bookcase', room: 'Attic', rows: [1], width_mm: 900, height_mm: 500 };
  const made = await page.request.post('/api/units', { multipart: { place: JSON.stringify(place) } });
  expect(made.ok(), await made.text()).toBe(true);
  const { unit } = await made.json();
  const { library } = await atHome(page, 'Emma');
  const shelf = library.units.find((u) => u.id === unit)!.compartments[0].id;
  await elsewhere(page, { kind: 'add_book', book: { source: 'manual', title: 'Persuasion', authors: ['Jane Austen'] }, shelf });
  await openAfresh(page);
  return { shelf, study: library.units.find((u) => u.id !== unit)!.id };
}

test('the room you chose stays, whatever happens in the library and wherever a book took you', async ({ phone }) => {
  test.slow();
  const { shelf, study } = await attic(phone);
  await phone.goto(`/explore?unit=${study}`);
  await expect(room(phone)).toBeVisible({ timeout: 60_000 });
  await phone.getByRole('tab', { name: 'Attic' }).tap();
  await expect(room(phone)).toBeVisible({ timeout: 60_000 });

  // Another phone changes something, which shows in what can be found here.
  await phone.getByRole('searchbox').fill('austen');
  await expect(phone.getByText('1 book here')).toBeVisible();
  await elsewhere(phone, { kind: 'add_book', book: { source: 'manual', title: 'Lady Susan', authors: ['Jane Austen'] }, shelf });
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(phone.getByText('2 books here')).toBeVisible();
  await expect(chosen(phone)).toHaveText(/^Attic/);

  await phone.getByRole('button', { name: 'Persuasion' }).tap();
  await expect(phone.getByRole('heading', { name: 'Persuasion' })).toBeVisible();
  await phone.goBack();
  await expect(phone.getByRole('heading', { name: 'Persuasion' })).toBeHidden();
  await expect(chosen(phone)).toHaveText(/^Attic/);

  // The librarian names a book in the other room while one is in your hand.
  await phone.getByRole('button', { name: 'Persuasion' }).tap();
  await expect(phone.getByRole('heading', { name: 'Persuasion' })).toBeVisible();
  const { work } = await atHome(phone, 'Dune Messiah');
  await phone.route('**/api/ask', (route) => route.fulfill({ body: [{ text: 'Try this one. ' }, { book: work.id }, { books: [work.id], done: true }].map((e) => `${JSON.stringify(e)}\n`).join('') }));
  await phone.getByRole('button', { name: 'Talk to Nell' }).tap();
  await phone.getByRole('button', { name: 'Type a question' }).tap();
  await phone.getByRole('textbox', { name: 'Your question' }).fill('What after Dune?');
  await phone.keyboard.press('Enter');
  // The one in your hand stays, so "it" is still that one; the card brings the other, wherever it stands.
  await expect(phone.locator('.answer')).toContainText('Try this one.');
  await expect(chosen(phone)).toHaveText(/^Attic/);
  const next = phone.waitForRequest('**/api/ask');
  await phone.getByRole('textbox', { name: 'Your question' }).fill('Is it long?');
  await phone.keyboard.press('Enter');
  expect((await next).postData()).toContain('On their screen: the book Persuasion');
  await phone.getByRole('link', { name: 'Dune Messiah' }).tap();
  await expect(chosen(phone)).toHaveText(/^Study/);
  // Once it is in your hand its card opens it; back leads to the talk again.
  await phone.getByRole('link', { name: 'Dune Messiah' }).tap();
  await expect(phone).toHaveURL(/\/book\//);
  await phone.goBack();
  await expect(phone.locator('.answer')).toContainText('Try this one.');

  // Back closes the talk, then puts the book back; the room is still there.
  await phone.goBack();
  await expect(phone.locator('.twin__talk')).toBeHidden();
  await expect(phone.getByRole('heading', { name: 'Dune Messiah' })).toBeVisible();
  await phone.goBack();
  await expect(phone.getByRole('heading', { name: 'Dune Messiah' })).toBeHidden();
  await expect(phone).toHaveURL(/\/explore\?unit=/);
  await expect(chosen(phone)).toHaveText(/^Study/);

  // Into an empty hand the book she names comes by itself.
  await phone.getByRole('button', { name: 'Talk to Nell' }).tap();
  await phone.getByRole('button', { name: 'Type a question' }).tap();
  await phone.getByRole('textbox', { name: 'Your question' }).fill('And now?');
  await phone.keyboard.press('Enter');
  await expect(phone.locator('.answer')).toContainText('Try this one.');
  await phone.getByRole('button', { name: 'Stop talking' }).tap();
  await expect(phone.getByRole('heading', { name: 'Dune Messiah' })).toBeVisible();

  // A new talk is about what is in your hand now, not about what was named before.
  await phone.getByRole('searchbox').fill('emma');
  await phone.getByRole('searchbox').press('Enter');
  await expect(phone.getByRole('heading', { name: 'Emma' })).toBeVisible();
  await phone.locator('.twin__card').getByRole('button', { name: 'Ask Nell' }).tap();
  await expect(phone.locator('.twin__talk')).toBeVisible();
  await expect(phone.locator('.answer')).toBeEmpty();
  await phone.getByRole('button', { name: 'Stop talking' }).tap();
  await expect(phone.getByRole('heading', { name: 'Emma' })).toBeVisible();
});

test.describe('with a connection that comes and goes', () => {
  test.use({ forgiven: /Failed to (fetch|load resource)/ });

  test('a room that didn’t load can be asked for again, in the light that was chosen meanwhile', async ({ phone }) => {
    test.slow();
    let off = true;
    await phone.route('**/rooms/**', (route) => (off ? route.abort() : route.continue()));
    await menu(phone, 'Explore').tap();
    await expect(phone.getByRole('heading', { name: 'The room didn’t load' })).toBeVisible({ timeout: 60_000 });
    await phone.getByRole('button', { name: 'Try again' }).tap();
    await expect(phone.getByRole('heading', { name: 'The room didn’t load' })).toBeVisible();
    off = false;
    let arrive = () => {};
    const spines = new Promise<void>((done) => (arrive = done));
    await phone.route('**/spines', async (route) => (await spines, route.continue()));
    await phone.evaluate(() => dispatchEvent(new Event('online'))); // or by itself
    await expect(phone.getByText('Loading', { exact: true })).toBeAttached();
    const light = phone.getByRole('button', { name: /^Make it/ });
    const was = (await light.getAttribute('aria-label'))!;
    await light.tap();
    arrive();
    await expect(room(phone)).toBeVisible({ timeout: 60_000 });
    const first = brightness(await look(phone));
    await expect(light).not.toHaveAttribute('aria-label', was); // it is as late as was chosen
    for (let n = 0; n < 2; n++) await light.tap(); // half a day later
    await expect.poll(async () => Math.abs(brightness(await look(phone)) - first)).toBeGreaterThan(20);
  });
});

test.describe('on a screen with fine dots', () => {
  test.use({ deviceScaleFactor: 2.5 });

  /** In how many colours of its dots one drawing clearly differs from another. */
  const changed = (page: Page, ...drawings: Buffer[]) =>
    page.evaluate(
      async (drawings) => {
        const [one, two] = await Promise.all(
          drawings.map(async (drawing) => {
            const image = new Image();
            image.src = `data:image/png;base64,${drawing}`;
            await image.decode();
            const pen = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
            pen.drawImage(image, 0, 0);
            return pen.getImageData(0, 0, image.width, image.height).data;
          }),
        );
        return one.filter((v, n) => Math.abs(v - two[n]) > 25).length;
      },
      drawings.map((drawing) => drawing.toString('base64')),
    );
  /** The drawing once nothing moves any more. */
  async function atRest(page: Page) {
    let now = await drawing(page);
    await expect(async () => {
      const before = now;
      await page.waitForTimeout(2000); // it sharpens out of sight first
      now = await drawing(page);
      expect(now.equals(before)).toBe(true);
    }).toPass({ timeout: 30_000 });
    return now;
  }

  test('spines are sharp close by, also after the browser took the drawing away, and calm from afar', async ({ phone }) => {
    test.slow();
    await phone.clock.setFixedTime(new Date(2026, 5, 1, 12)); // at dusk the light changes every minute
    await phone.reload();
    await menu(phone, 'Explore').tap();
    await expect(room(phone)).toBeVisible({ timeout: 60_000 });
    await phone.touchscreen.tap(206, 130); // on the wall: then the hint is gone, which moves the picture a little
    const whole = await atRest(phone);

    let sharp = 0;
    phone.on('requestfinished', (request) => void (request.url().includes('/media/') && sharp++));
    await phone.getByRole('searchbox').fill('hobbit');
    await expect(phone.getByText('1 book here')).toBeVisible();
    await phone.getByRole('button', { name: 'Clear' }).tap();
    await phone.locator('canvas').focus();
    for (let n = 0; n < 3; n++) await phone.keyboard.press('+');
    await expect.poll(() => sharp).toBeGreaterThan(3); // the books on this shelf
    const near = await atRest(phone);

    await phone.locator('canvas').evaluate(async (canvas) => {
      const drawn = (canvas as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
      const heard = (name: string) => new Promise((done) => canvas.addEventListener(name, done, { once: true }));
      const lost = heard('webglcontextlost');
      drawn.loseContext();
      await lost;
      await new Promise((done) => setTimeout(done)); // it can only be given back after everybody heard
      const restored = heard('webglcontextrestored');
      drawn.restoreContext();
      await restored;
    });
    expect(await changed(phone, near, await atRest(phone))).toBeLessThan(20);
    await phone.getByRole('button', { name: 'Whole bookcase' }).tap();
    await atRest(phone); // a second tap at once would be a double tap on a button that has changed, and does nothing
    await phone.getByRole('button', { name: 'See the room' }).tap();
    expect(await changed(phone, whole, await atRest(phone))).toBeLessThan(400);
  });
});

const isLost = (canvas: Node) => (canvas as HTMLCanvasElement).getContext('webgl2')!.isContextLost();

test('the room is as you left it, whatever you did elsewhere', async ({ phone }) => {
  test.slow();
  // A spine nobody could read turns out to be an owl.
  const { library } = await atHome(phone, 'Emma');
  const owl = library.items.find((i) => !i.copy && i.kind !== 'prop')!;
  expect((await phone.request.post(`/api/items/${owl.id}/not-a-book`, { data: { label: 'owl' } })).ok()).toBe(true);
  await openAfresh(phone);
  await menu(phone, 'Explore').tap();
  await expect(room(phone)).toBeVisible({ timeout: 60_000 });

  // A thumb still rests on the picture while the other hand taps the menu.
  const thumb = await phone.context().newCDPSession(phone);
  await thumb.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y: 660, id: 1 }] });
  await menu(phone, 'Library').evaluate((link: HTMLElement) => link.click());
  await expect(phone.locator('canvas')).toBeHidden();
  await thumb.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  const visit = (path: string) =>
    phone.evaluate((to) => {
      history.pushState(null, '', to);
      dispatchEvent(new PopStateEvent('popstate')); // without loading the app again, which would forget the room
    }, path);
  // The page of an ornament draws in 3D too. A phone can only do that so many times, so it gives back what it used.
  await visit(`/item/${owl.id}`);
  await expect(phone.locator('.figure.is-ready canvas')).toBeVisible();
  await phone.locator('.figure canvas').tap(); // only possible if it feels a finger
  const used = (await phone.locator('.figure canvas').elementHandle())!;
  await visit('/lent');
  await expect(phone.locator('.figure')).toBeHidden();
  expect(await used.evaluate(isLost)).toBe(true);

  // And a book came to the shelf.
  await elsewhere(phone, { kind: 'add_book', book: { source: 'manual', title: 'Lady Susan', authors: ['Jane Austen'] }, shelf: library.units[0].compartments[1].id });
  const now = await atHome(phone, 'Lady Susan');
  await visit(`/book/${now.work.id}`);
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(phone.getByRole('heading', { name: 'Lady Susan', level: 1 })).toBeVisible();
  await visit(`/explore?item=${now.library.items.find((i) => i.copy === now.copies[0].id)!.id}`);
  await expect(room(phone)).toBeVisible({ timeout: 1_000 }); // not loaded again
  await expect(phone.getByRole('heading', { name: 'Lady Susan' })).toBeVisible();
  const red = async () => (await look(phone)).filter((d) => d.y < 460 && d.red > 1.8 * d.green && d.red > 1.8 * d.blue).length; // its cloth; on the shelf it is lower and small
  await expect.poll(red).toBeGreaterThan(800);
  await phone.touchscreen.tap(206, 340); // the book in your hand
  await expect(phone.getByRole('heading', { name: 'Lady Susan', level: 1 })).toBeVisible();

  // The browser took the room away while it was out of sight: it is made again.
  await visit(`/explore?unit=${library.units[0].id}`);
  const before = (await phone.locator('canvas').elementHandle())!;
  await menu(phone, 'More').tap();
  await expect(phone.locator('canvas')).toBeHidden();
  await before.evaluate((canvas) => (canvas as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await menu(phone, 'Explore').tap();
  await expect(room(phone)).toBeVisible({ timeout: 60_000 });
  expect(await phone.getByRole('application').evaluate(isLost)).toBe(false); // the last picture of the old one may still lie over it
});

test.describe('where things may move', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('the first screen is the room itself: you step into it, and the next time its picture is there at once', async ({ phone }) => {
    test.slow();
    const live = phone.locator('.hero__live.is-ready canvas');
    await expect(live).toBeVisible({ timeout: 60_000 });
    const view = async () => (await atHome(phone, 'Emma')).library.units[0].view;
    await expect.poll(async () => Object.keys((await view()) ?? {}), { timeout: 60_000 }).toHaveLength(1);

    await live.evaluate((canvas) => (canvas.id = 'same')); // nothing is made or loaded again
    await phone.getByRole('link', { name: 'Step into the study' }).tap();
    await expect(phone.locator('main.is-ready canvas#same')).toBeVisible();
    await phone.goBack();
    await expect(phone.locator('.hero__live.is-ready canvas#same')).toBeVisible();

    await openAfresh(phone);
    const picture = phone.locator('.hero__room img');
    await expect(picture).toHaveAttribute('src', /views/);
    await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1440);
    await phone.getByRole('searchbox').fill('emma');
    await expect(phone.locator('.hero, canvas')).toHaveCount(0);
    await expect(phone.locator('.results').getByRole('link', { name: 'Emma' })).toBeVisible();
  });
});
