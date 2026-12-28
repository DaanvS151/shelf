import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import { atHome, choosePhoto, choosePhotos, expect, menu, myShelves, openBook, searchBox, test, whereabouts } from './house';

test('a shelf is scanned with a photo, the report tells what changed, and it can be undone', async ({ phone }) => {
  await myShelves(phone);
  await phone.getByRole('button', { name: 'Start scanning' }).tap();
  await choosePhoto(phone.getByText('Choose photos'), 'left-shelf-later'); // without Emma, with Piranesi
  await phone.getByRole('button', { name: 'Done' }).tap();

  await expect(phone.getByRole('heading', { name: '1 book recognised', level: 1 })).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByRole('link', { name: 'Piranesi' })).toContainText('Recognised');
  await expect(phone.getByRole('link', { name: 'Emma' })).toContainText('Not there any more');
  await expect(phone.getByText("6 books in this scan: 1 recognised, 5 were there already. 1 book isn't there any more.")).toBeVisible();

  await phone.getByRole('button', { name: 'Undo this scan' }).tap();
  await phone.getByRole('button', { name: 'Yes, undo it' }).tap();
  await expect(phone.getByRole('heading', { name: 'Undone' })).toBeInViewport();
  await expect(phone.getByRole('link', { name: 'Piranesi' })).toHaveCount(0);
  await expect(phone.getByRole('status')).toContainText('The shelves are back to how they were');
  await openBook(phone, 'Emma');
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the right');
  await phone.goto('/?q=piranesi');
  await expect(phone.getByRole('heading', { name: 'Nothing found for “piranesi”' })).toBeVisible();
});

test('a scan that is ready says so, wherever they are by then', async ({ phone }) => {
  let reading = true;
  let ours = '';
  await phone.route(/\/api\/scans(\/[\w-]+)?$/, async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    if (route.request().method() === 'POST') ours = json.id;
    const still = <T extends { id: string; status: string }>(scan: T): T => (reading && scan.id === ours && scan.status === 'done' ? { ...scan, status: 'processing' } : scan);
    await route.fulfill({ response, json: Array.isArray(json) ? json.map(still) : still(json) });
  });
  await myShelves(phone);
  await phone.getByRole('button', { name: 'Start scanning' }).tap();
  await choosePhoto(phone.getByText('Choose photos'), 'left-shelf-later');
  await phone.getByRole('button', { name: 'Done' }).tap();
  await phone.getByRole('link', { name: 'Back to the library' }).tap({ timeout: 30_000 });
  await expect(phone.getByRole('link', { name: 'Reading your photos' })).toBeVisible();
  await menu(phone, 'Books').tap();
  reading = false;
  await expect(phone.getByRole('status')).toContainText('Your scan is ready', { timeout: 30_000 });
  await menu(phone, 'Home').tap();
  await phone.getByRole('link', { name: 'Your scan is ready' }).tap();
  await expect(phone.getByRole('heading', { name: '1 book recognised', level: 1 })).toBeVisible();
  await phone.getByRole('button', { name: 'Back' }).tap();
  await expect(searchBox(phone)).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Your scan is ready' })).toHaveCount(0);
  await phone.unrouteAll({ behavior: 'ignoreErrors' }); // the page may still be asking
});

test('a book the reader was unsure about gets its name from a person', async ({ phone }) => {
  await myShelves(phone);
  await phone.getByRole('link', { name: '1 book to check' }).tap();
  await expect(phone.getByRole('heading', { name: 'Shantaram' })).toBeVisible();
  await phone.getByRole('button', { name: "Yes, that's it" }).tap();
  await expect(phone.getByRole('heading', { name: 'All done' })).toBeVisible();

  await phone.getByRole('link', { name: 'To the library' }).tap();
  await openBook(phone, 'Shantaram');
  await expect(whereabouts(phone)).toContainText('Right section: 2nd from the right');
});

test('an answer that is slow to arrive is not asked for again', async ({ phone }) => {
  await phone.route('**/api/items/*/accept', async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await phone.goto('/review');
  await phone.getByRole('button', { name: "Yes, that's it" }).tap();
  await phone.getByRole('link', { name: 'To the library' }).tap();
  await expect(searchBox(phone)).toBeVisible();
  await expect(phone.getByText('1 book to check')).toHaveCount(0);
});

test('photos that are still being sent belong to the scan when it is opened again', async ({ phone }) => {
  let sent = 0;
  await phone.route('**/api/scans/*/photos', async (route) => {
    if (sent++) await new Promise((done) => setTimeout(done, 2500));
    await route.continue();
  });
  const photos = phone.getByRole('button', { name: /^Photo:/ });
  await myShelves(phone);
  await phone.getByRole('button', { name: 'Start scanning' }).tap();
  await Promise.all([phone.waitForResponse('**/photos'), choosePhotos(phone.getByText('Choose photos'), 'left-shelf', 'right-shelf', 'left-shelf-later')]);
  await expect(photos).toHaveCount(3);
  await phone.getByRole('button', { name: 'Close' }).tap();
  await phone.getByRole('link', { name: 'not finished yet' }).tap();
  await expect(photos).toHaveCount(3);
  await phone.getByRole('button', { name: 'Done' }).tap();
  await expect(phone.getByRole('button', { name: 'Undo this scan' })).toBeVisible({ timeout: 60_000 });
  const [scan] = await (await phone.request.get('/api/scans')).json();
  expect(scan.photos).toBe(3);
});

test('a scan that photos are still on their way to can be found back at once', async ({ phone }) => {
  await phone.route('**/api/scans/*/photos', async (route) => {
    await new Promise((done) => setTimeout(done, 4000));
    await route.continue();
  });
  await myShelves(phone);
  await phone.getByRole('button', { name: 'Start scanning' }).tap();
  await choosePhoto(phone.getByText('Choose photos'), 'left-shelf');
  await phone.getByRole('button', { name: 'Close' }).tap();
  await expect(phone.getByRole('link', { name: 'Photos are still on their way' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'not finished yet' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Photos are still on their way' })).toHaveCount(0);
});

test.describe(() => {
  test.use({ forgiven: /503/ }); // no signal
  test('a photo that was still waiting when the app was closed is sent later', async ({ phone }) => {
    await phone.route('**/api/scans/*/photos', (route) => route.fulfill({ status: 503 }));
    await myShelves(phone);
    await phone.getByRole('button', { name: 'Start scanning' }).tap();
    await choosePhoto(phone.getByText('Choose photos'), 'left-shelf');
    await expect(phone.getByText('No signal')).toBeVisible();
    await phone.unroute('**/api/scans/*/photos');
    await phone.reload();
    await expect(phone.getByRole('button', { name: /^Photo: \d/ })).toBeVisible({ timeout: 60_000 });
  });
});

test.describe(() => {
  test.use({ forgiven: /409/ }); // what the test is about
  test('photos that came too late for a scan go to a new one', async ({ phone }) => {
    let go = () => {};
    const finished = new Promise<void>((done) => (go = done));
    let sent = 0;
    await phone.route('**/api/scans/*/photos', async (route) => {
      if (++sent === 2) await finished;
      await route.continue();
    });
    await myShelves(phone);
    await phone.getByRole('button', { name: 'Start scanning' }).tap();
    await choosePhotos(phone.getByText('Choose photos'), 'left-shelf', 'right-shelf');
    await expect.poll(() => sent).toBe(2);
    await phone.request.post(`${new URL(phone.url()).pathname.replace('/scan/', '/api/scans/')}/finish`); // on another phone
    go();
    await expect(phone.getByText('1 photo came too late for this scan.')).toBeVisible({ timeout: 60_000 });
    await phone.getByRole('button', { name: 'Read it in a new scan' }).tap();
    await expect(phone.getByRole('button', { name: /^Photo: \d/ })).toBeVisible({ timeout: 60_000 });
  });
});

/** Asks to stop. What is tapped at once after it counts as the second half of a double tap (lib/taps.ts). */
async function stopScan(phone: Page) {
  await phone.getByRole('button', { name: 'Stop this scan' }).tap();
  await expect(phone.getByRole('dialog', { name: 'Stop this scan?' })).toBeVisible();
  await phone.waitForTimeout(500);
}

/** How many photos of the latest scan have been read. */
async function photosRead(phone: Page): Promise<number> {
  const [{ id }] = await (await phone.request.get('/api/scans')).json();
  const scan = await (await phone.request.get(`/api/scans/${id}`)).json();
  return scan.captures.filter((c: { status: string }) => c.status === 'done').length;
}

test('a scan is stopped halfway: what was read is kept, and the rest is read later or not at all', async ({ phone }) => {
  await myShelves(phone);
  await phone.getByRole('button', { name: 'Start scanning' }).tap();
  await expect(phone.getByRole('button', { name: 'Stop this scan' })).toHaveCount(0);
  await choosePhotos(phone.getByText('Choose photos'), 'left-shelf-later', 'slow-shelf');
  await expect.poll(() => photosRead(phone), { timeout: 60_000 }).toBe(1);
  await phone.getByRole('button', { name: 'Done' }).tap();
  await expect(phone.getByRole('heading', { name: '1 of 2 photos read' })).toBeVisible();
  await stopScan(phone);
  const sheet = phone.getByRole('dialog', { name: 'Stop this scan?' });
  await expect(sheet).toContainText('6 books read so far, on 1 of 2 photos. Do you want to keep them?');
  await sheet.getByRole('button', { name: 'Close' }).tap(); // no, it goes on
  await expect(phone.getByRole('heading', { name: '1 of 2 photos read' })).toBeVisible();
  await phone.waitForTimeout(500);
  await stopScan(phone);
  await sheet.getByRole('button', { name: 'Keep what was read' }).tap();

  await expect(phone.getByRole('heading', { name: '1 book recognised', level: 1 })).toBeVisible({ timeout: 30_000 });
  await expect(phone.getByRole('heading', { name: "1 photo wasn't read" })).toBeVisible();
  const scans = async () => (await (await phone.request.get('/api/scans')).json()) as { status: string; overview: boolean; photos: number }[];
  const before = (await scans()).length;
  await phone.getByRole('button', { name: 'Read it now' }).tap();
  await expect(phone.getByRole('heading', { name: 'Reading your photo' })).toBeVisible();
  await stopScan(phone);
  await expect(sheet).toContainText('Nothing has been read yet. Do you want to keep the photo for later?');
  await sheet.getByRole('button', { name: 'Throw this scan away' }).tap();
  await expect(phone.getByRole('status')).toContainText('This scan is thrown away');
  await expect(phone.getByRole('heading', { name: 'Scan shelves' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Reading your photos' })).toHaveCount(0);
  expect(await scans()).toHaveLength(before); // that of the photo is not among them
  await openBook(phone, 'Piranesi');
});

test.describe(() => {
  test.use({ forgiven: /409/ }); // the photo that comes after it
  test('a scan is thrown away while its photos are still being sent, and none of it comes back', async ({ phone }) => {
    let go = () => {};
    const stopped = new Promise<void>((done) => (go = done));
    let sent = 0;
    await phone.route('**/api/scans/*/photos', async (route) => {
      if (++sent === 2) await stopped;
      await route.continue().catch(() => {});
    });
    await myShelves(phone);
    const before = await (await phone.request.get('/api/scans')).json();
    await phone.getByRole('button', { name: 'Start scanning' }).tap();
    await choosePhotos(phone.getByText('Choose photos'), 'left-shelf-later', 'right-shelf');
    await expect.poll(() => photosRead(phone), { timeout: 60_000 }).toBe(1);
    await phone.getByRole('button', { name: 'Done' }).tap(); // it waits for the last photo
    await stopScan(phone);
    await phone.getByRole('button', { name: 'Throw this scan away' }).tap();
    await expect(phone.getByRole('heading', { name: 'Scan shelves' })).toBeVisible();
    go();
    await phone.waitForTimeout(1500);
    await phone.reload();
    await expect(phone.getByRole('heading', { name: 'Scan shelves' })).toBeVisible();
    await expect(phone.getByRole('link', { name: /on their way|too late|isn't done yet/ })).toHaveCount(0);
    expect(await (await phone.request.get('/api/scans')).json()).toEqual(before);
    expect((await atHome(phone, 'Emma')).copies).toHaveLength(1);
  });
});

test.describe(() => {
  test.use({ forgiven: /503/ }); // no signal
  test('without a connection a scan can’t be stopped, and it says so', async ({ phone }) => {
    await myShelves(phone);
    await phone.getByRole('button', { name: 'Start scanning' }).tap();
    await choosePhoto(phone.getByText('Choose photos'), 'slow-shelf');
    await phone.route('**/api/scans/*/stop', (route) => route.fulfill({ status: 503 }));
    await stopScan(phone);
    await phone.getByRole('button', { name: 'Throw this scan away' }).tap();
    await expect(phone.getByRole('dialog').getByRole('alert')).toContainText('No connection, so the scan couldn’t be stopped');
    await phone.unroute('**/api/scans/*/stop');
    await phone.getByRole('button', { name: 'Throw this scan away' }).tap();
    await expect(phone.getByRole('heading', { name: 'Scan shelves' })).toBeVisible();
  });
});

test('a question that is left for later counts as done for now, and can be answered after all', async ({ phone }) => {
  await phone.goto('/review');
  await expect(phone.getByText('1 to go')).toBeVisible();
  await phone.getByRole('button', { name: 'Later' }).tap();
  await expect(phone.getByRole('heading', { name: '1 book left for later' })).toBeVisible();
  await expect(phone.getByText(/to go/)).toHaveCount(0);
  await phone.waitForTimeout(500);
  await phone.getByRole('button', { name: 'Check it now' }).tap();
  await expect(phone.getByText('1 to go')).toBeVisible();
  await phone.getByRole('button', { name: "Yes, that's it" }).tap();
  await expect(phone.getByText('1 book checked. Thank you.')).toBeVisible();
});

test('a double tap answers one question, not the next one as well', async ({ phone }) => {
  await phone.route('**/api/snapshot*', async (route) => {
    const response = await route.fetch({ headers: { ...route.request().headers(), 'if-none-match': '' } });
    const home = await response.json();
    const asked = home.items.find((i: { question?: object }) => i.question);
    const other = home.items.find((i: { kind: string; copy?: string }) => i.kind === 'book' && i.copy);
    Object.assign(other, { question: { ...asked.question, candidate: { ...asked.question.candidate, title: 'The other one' } }, copy: undefined });
    await route.fulfill({ response, json: home });
  });
  const answers: string[] = [];
  await phone.route('**/api/items/*/accept', (route) => (answers.push(route.request().url()), route.fulfill({ json: {} })));
  await phone.goto('/scan');
  await phone.getByRole('link', { name: '2 books to check' }).tap();
  await expect(phone.getByText('2 to go')).toBeVisible();
  const { x, y, width, height } = (await phone.getByRole('button', { name: "Yes, that's it" }).boundingBox())!;
  await phone.waitForTimeout(800); // somebody looks at it
  await phone.touchscreen.tap(x + width / 2, y + height / 2);
  await phone.waitForTimeout(300);
  await phone.touchscreen.tap(x + width / 2, y + height / 2);
  await phone.waitForTimeout(800);
  await expect(phone.getByText('1 to go')).toBeVisible();
  expect(answers).toHaveLength(1);
});

test('a wrong suggestion is replaced by the right book', async ({ phone }) => {
  await phone.goto('/review');
  await phone.getByRole('button', { name: 'Another book' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Which book is it?' });
  await sheet.getByRole('textbox', { name: 'Title' }).fill('Piranesi');
  await sheet.getByRole('button', { name: 'Piranesi Susanna Clarke' }).tap();
  await phone.getByRole('link', { name: 'To the library' }).tap();
  await openBook(phone, 'Piranesi');
  await expect(whereabouts(phone)).toContainText('Right section: 2nd from the right');
  await phone.goto('/books');
  await expect(phone.getByRole('link', { name: 'Saturday' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Shantaram' })).toHaveCount(0);
});

test('a new bookcase is added from a photo, and its books are in the library', async ({ phone }) => {
  await myShelves(phone);
  await phone.getByRole('link', { name: 'Add a bookcase or another place' }).tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'second-bookcase');

  await expect(phone.getByRole('heading', { name: 'Mark the four corners' })).toBeVisible();
  const front = await phone.getByRole('img', { name: 'The bookcase' }).boundingBox();
  const drag = async (corner: string, x: number, y: number) => {
    await phone.getByRole('button', { name: corner }).hover();
    await phone.mouse.down();
    await phone.mouse.move(front!.x + x * front!.width, front!.y + y * front!.height, { steps: 4 });
    await phone.mouse.up();
  };
  await drag('Top left corner', 0.12, 0.16);
  await drag('Top right corner', 0.9, 0.1);
  await drag('Bottom right corner', 0.88, 0.86);
  await drag('Bottom left corner', 0.14, 0.9);
  await phone.getByRole('button', { name: 'Next' }).tap();

  await expect(phone.getByRole('heading', { name: 'How many shelves?' })).toBeVisible();
  for (let shelves = 5; shelves > 1; shelves--) await phone.getByRole('button', { name: 'Fewer: Shelves' }).tap();
  await phone.getByRole('button', { name: 'More: Sections side by side' }).tap();
  await phone.getByRole('button', { name: 'Next' }).tap();

  await phone.getByRole('textbox', { name: 'Name' }).fill('White bookcase');
  await phone.getByRole('button', { name: 'Another room' }).tap();
  await phone.getByRole('textbox', { name: 'Name of the room' }).fill('Bedroom');
  await phone.getByRole('button', { name: 'Add it and read the photo' }).tap();

  await expect(phone.getByRole('heading', { name: '3 books recognised', level: 1 })).toBeVisible({ timeout: 60_000 });
  // Back leads out of the steps that are done, not into an empty form.
  await phone.getByRole('button', { name: 'Back' }).tap();
  await expect(phone.getByRole('heading', { name: 'A new place' })).toHaveCount(0);
  await openBook(phone, 'Fiela se Kind');
  await expect(whereabouts(phone)).toContainText('Bedroom, White bookcase');
  await expect(whereabouts(phone)).toContainText('Left section');
});

/** The tall bookcase once more, from a little to the side, and the way to where its photo is asked for. */
const wholeAgain = () => jpeg(python('import sys; from tests.e2e_server import HOME, on_a_wall; sys.stdout.buffer.write(on_a_wall(HOME))'));
const titles = (phone: Page) => phone.request.get('/api/snapshot').then(async (r) => ((await r.json()).items as { copy?: string }[]).filter((i) => i.copy).length);
async function toBetterPhoto(phone: Page) {
  const { units } = await (await phone.request.get('/api/snapshot')).json();
  await phone.goto(`/unit/${units[0].id}`);
  await phone.getByRole('link', { name: 'Take a better photo of it' }).tap();
  await expect(phone.getByRole('heading', { name: 'A better photo' })).toBeVisible();
}
const atUnit = (phone: Page) => expect(phone.getByRole('heading', { name: 'Tall bookcase', level: 1 })).toBeVisible();

test('a better photo of a bookcase finds its own place, and leaves what was scanned from close by', async ({ phone }) => {
  const before = await titles(phone);
  await toBetterPhoto(phone);
  await press(phone.getByText('Choose a photo'), [wholeAgain()]);
  await expect(phone.getByText('What you scanned from close by is as it was.')).toBeVisible({ timeout: 60_000 });
  expect(await titles(phone)).toBe(before);
  // Back leads to the bookcase, not to a step that is done.
  await phone.getByRole('button', { name: 'Back' }).tap();
  await atUnit(phone);
});

test('a photo in which the bookcase is not found asks for its corners, and can be of something else', async ({ phone }) => {
  const before = await titles(phone);
  await toBetterPhoto(phone);
  await press(phone.getByText('Choose a photo'), [jpeg(python("import cv2, sys; import numpy as np; sys.stdout.buffer.write(cv2.imencode('.jpg', np.random.default_rng(1).integers(0, 255, (900, 1200, 3), np.uint8))[1].tobytes())"))]);
  await expect(phone.getByRole('heading', { name: 'Mark the four corners' })).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByText("I can't tell where Tall bookcase is in this photo.")).toBeVisible();
  await expect(phone.locator('.stage__line')).toHaveCount(2); // its shelves
  await phone.goBack();
  await expect(phone.getByRole('heading', { name: 'A better photo' })).toBeVisible();
  await phone.goForward();
  await phone.getByRole('button', { name: 'Read this photo' }).dblclick();
  await expect(phone.getByRole('heading', { name: 'No books on this photo' })).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByText('Was this a photo of something else? Then undo this scan.')).toBeVisible();
  await expect(phone.getByText('remove Tall bookcase')).toHaveCount(0);
  await phone.getByRole('button', { name: 'Undo this scan' }).tap();
  await phone.getByRole('button', { name: 'Yes, undo it' }).tap();
  await expect(phone.getByRole('heading', { name: 'Undone' })).toBeVisible();
  expect(await titles(phone)).toBe(before);
  expect((await (await phone.request.get('/api/scans')).json()).filter((s: { overview: boolean }) => s.overview)).toHaveLength(2); // one of them is from when they moved in
  await phone.getByRole('button', { name: 'Back' }).tap();
  await atUnit(phone);
});

test.describe(() => {
  test.use({ forgiven: /503/ }); // no signal
  test('a better photo that did not arrive is sent again without taking it again', async ({ phone }) => {
    await toBetterPhoto(phone);
    await phone.route('**/api/units/*/photo', (route) => route.fulfill({ status: 503 }));
    await press(phone.getByText('Choose a photo'), [wholeAgain()]);
    await expect(phone.getByText("This photo hasn't arrived yet.")).toBeVisible();
    await expect(phone.getByText('No connection to the library at home')).toBeVisible();
    await phone.unroute('**/api/units/*/photo');
    await phone.getByRole('button', { name: 'Send it again' }).tap();
    await expect(phone.getByText('What you scanned from close by is as it was.')).toBeVisible({ timeout: 60_000 });
  });
});

test('whoever walks away while a better photo is sent hears where it went', async ({ phone }) => {
  await toBetterPhoto(phone);
  let arrive = () => {};
  const held = new Promise<void>((done) => (arrive = done));
  await phone.route('**/api/units/*/photo', async (route) => (await held, route.continue()));
  await press(phone.getByText('Choose a photo'), [wholeAgain()]);
  await expect(phone.getByRole('heading', { name: 'Sending the photo' })).toBeVisible();
  await phone.goBack();
  await atUnit(phone);
  arrive();
  await expect(phone.getByText('The photo of Tall bookcase is being read')).toBeVisible({ timeout: 30_000 });
  await atUnit(phone); // nobody is taken away from where they are
  await phone.getByRole('button', { name: 'Show it' }).tap();
  await expect(phone.getByText('What you scanned from close by is as it was.')).toBeVisible({ timeout: 60_000 });
});

test.describe(() => {
  test.use({ forgiven: /503/ }); // no signal
  test('whoever walks away from a better photo that does not arrive can still send it', async ({ phone }) => {
    await toBetterPhoto(phone);
    let answer = () => {};
    const held = new Promise<void>((done) => (answer = done));
    await phone.route('**/api/units/*/photo', async (route) => (await held, route.fulfill({ status: 503 })));
    await press(phone.getByText('Choose a photo'), [wholeAgain()]);
    await expect(phone.getByRole('heading', { name: 'Sending the photo' })).toBeVisible();
    await phone.goBack();
    await atUnit(phone);
    answer();
    await expect(phone.getByText("The photo of Tall bookcase hasn't arrived.")).toBeVisible();
    await phone.unroute('**/api/units/*/photo');
    await phone.getByRole('button', { name: 'Send it again' }).tap();
    await expect(phone.getByText('The photo of Tall bookcase is being read')).toBeVisible({ timeout: 30_000 });
  });
});

test('the report of a better photo only offers what can still be done', async ({ phone }) => {
  await toBetterPhoto(phone);
  await press(phone.getByText('Choose a photo'), [wholeAgain()]);
  await expect(phone.getByText('What you scanned from close by is as it was.')).toBeVisible({ timeout: 60_000 });
  let more = {};
  await phone.route('**/api/scans/*', async (route) => route.fulfill({ json: { ...(await (await route.fetch()).json()), counts: {}, entries: [], ...more } }));
  // Spines without a name that were seen again are books all the same.
  await phone.reload();
  await expect(phone.getByRole('heading', { name: 'Nothing has changed' })).toBeVisible();
  more = { books: 0 };
  await phone.reload();
  await expect(phone.getByRole('heading', { name: 'No books on this photo' })).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Undo this scan' })).toHaveCount(1);
  more = { books: 0, undoable: false };
  await phone.reload();
  await expect(phone.getByRole('heading', { name: 'No books on this photo' })).toBeVisible();
  await expect(phone.getByText('undo this scan')).toHaveCount(0);
});

test('the scan page says where a photo helps most, and how much, and one tap photographs that shelf', async ({ phone }) => {
  await phone.goto('/scan'); // not past the lens, which would have found out that there is no live camera
  await expect(phone.getByText("2 of its 4 books aren't recognised yet")).toBeVisible();
  await phone.getByRole('button', { name: 'Best shelf to photograph: the right section' }).tap();
  await expect(phone.getByRole('button', { name: 'Right section', exact: true })).toBeVisible();
});

test('a shelf with books without a name has the camera at hand, and that shelf is the one to be photographed', async ({ phone }) => {
  const { units } = await (await phone.request.get('/api/snapshot')).json();
  await phone.goto(`/shelf/${units[0].compartments[1].id}`);
  await phone.getByRole('link', { name: '1 book to check' }).tap();
  await expect(phone.getByRole('button', { name: "Yes, that's it" })).toBeVisible();
  await phone.goBack();
  await expect(phone.getByText("1 book here isn't recognised yet.")).toBeVisible();
  await phone.getByRole('button', { name: 'Take a closer photo' }).tap();
  await expect(phone.getByRole('button', { name: 'Right section', exact: true })).toBeVisible();
});

test('a book without a name gets one in the round from the bookcases, as a volume of a set, with one way back', async ({ phone }) => {
  const nameless = phone.getByRole('link', { name: 'Name books yourself' });
  await phone.goto('/bookcases');
  await nameless.tap();
  await phone.getByRole('link', { name: 'Go through them one at a time' }).tap();
  await expect(phone.getByText('2 to go')).toBeVisible();
  await phone.getByRole('button', { name: 'Later' }).tap(); // the one with a suggestion
  await phone.getByRole('button', { name: 'Part of a set' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Which books are the set?' });
  const name = async (first: string) => {
    await sheet.getByRole('textbox', { name: 'Title of the set' }).fill('collected plays');
    await sheet.getByRole('textbox', { name: 'Number of the first one' }).fill(first);
    await sheet.getByRole('button', { name: 'Name 1 book' }).tap();
    await expect(phone.getByRole('heading', { name: '1 book left for later' })).toBeVisible();
  };
  await name('3');
  await phone.getByRole('button', { name: 'Previous question' }).tap();
  await phone.getByRole('button', { name: 'Part of a set' }).tap();
  await name('4');
  await expect(async () => {
    const { copies } = await (await phone.request.get('/api/snapshot')).json();
    expect(copies.filter((c: { set?: string }) => c.set).map((c: { volume: string }) => c.volume)).toEqual(['4']);
  }).toPass();
  await phone.getByRole('link', { name: 'To the library' }).tap();
  await phone.waitForTimeout(500); // sooner on the same spot is a double tap (lib/taps.ts)
  await phone.getByRole('link', { name: 'Bookcases' }).tap();
  await expect(nameless).toContainText('1 book without a name');
});

test('all books without a name are on one page, where one gets its name and the way back works', async ({ phone }) => {
  await phone.goto('/unnamed');
  const rows = phone.getByRole('button', { name: /^Name book \d/ });
  await expect(rows).toHaveCount(2);
  await rows.last().tap();
  const sheet = phone.getByRole('dialog', { name: 'Which book is it?' });
  await expect(sheet).toBeVisible();
  await phone.keyboard.press('Escape');
  await phone.getByRole('button', { name: /is not a book$/ }).first().tap();
  await expect(rows).toHaveCount(1);
  await phone.getByRole('status').getByRole('button', { name: 'Undo' }).tap();
  await expect(rows).toHaveCount(2);
});

test.describe(() => {
  test.use({ forgiven: /409/ }); // what the test is about
  test('spines without a name are looked at again, where the server can', async ({ phone }) => {
    const { units } = await (await phone.request.get('/api/snapshot')).json();
    const [left, right] = units[0].compartments.map((c: { id: string }) => `/shelf/${c.id}`);
    const again = phone.getByRole('button', { name: 'Look at these spines again' });
    await phone.goto(right);
    await expect(phone.getByRole('button', { name: 'Take a closer photo' })).toBeVisible();
    await expect(again).toHaveCount(0); // no model was chosen for it
    await phone.route('**/api/about', (route) => route.fulfill({ json: { version: '1', voice: false, hearing: false, models: { detective: 'one' } } }));
    await phone.reload();
    await again.tap();
    await expect(phone.getByText('No model was chosen for looking again')).toBeVisible(); // what the server itself says
    let sent = 0;
    await phone.route('**/api/shelves/*/look-again', (route) => (sent++, route.fulfill({ json: { ok: true } })));
    await phone.waitForTimeout(500);
    await again.dblclick();
    await expect(phone.getByText("I'm looking at these spines again")).toBeVisible();
    expect(sent).toBe(1);
    await phone.getByRole('link', { name: 'Previous shelf: left section' }).tap();
    await expect(phone).toHaveURL(new RegExp(left));
    await expect(phone.getByText("I'm looking at these spines again")).toHaveCount(0);
    await expect(again).toHaveCount(0); // everything here has a name
    // The next day it can be asked again: there may be new spines.
    await phone.clock.setFixedTime(Date.now() + 24 * 3_600_000);
    await phone.getByRole('link', { name: 'Next shelf: right section' }).tap();
    await expect(again).toBeVisible();
  });
});

// ------------------------------------------------------------------ all the ways a phone can behave

const photosOf = (phone: Page) => phone.getByRole('button', { name: /^Photo:/ });
const read = (phone: Page) => phone.getByRole('button', { name: /^Photo: \d/ });
async function startScanning(phone: Page) {
  await phone.goto('/scan'); // not past the lens, which would have found out that there is no live camera
  await phone.getByRole('button', { name: 'Start scanning' }).tap();
}
/** Presses a button for photos. Says whether it asks for the camera app, and hands over these files, or none. */
async function press(button: Locator, files?: { name: string; mimeType: string; buffer: Buffer }[]) {
  const [chooser] = await Promise.all([button.page().waitForEvent('filechooser'), button.tap()]);
  const camera = await chooser.element().evaluate((input) => (input as HTMLInputElement).hasAttribute('capture'));
  if (files) await chooser.setFiles(files);
  return camera;
}
const shelf = (name = 'left-shelf') => readFileSync(`${process.env.SHELF_E2E_PHOTOS}/${name}.jpg`);
const jpeg = (buffer: Buffer, name = 'photo.jpg') => ({ name, mimeType: 'image/jpeg', buffer });
const python = (code: string, ...given: string[]) => execFileSync('.venv/bin/python', ['-c', code, ...given], { cwd: fileURLToPath(new URL('../../backend', import.meta.url)), maxBuffer: 1e8 });
/** The photo of the left shelf as another camera would have made it. */
const remade = (code: string) =>
  python(`import io, sys, pillow_heif; from PIL import Image; im = Image.open(sys.argv[1]); out = io.BytesIO(); pillow_heif.register_heif_opener(); ${code}; sys.stdout.buffer.write(out.getvalue())`, `${process.env.SHELF_E2E_PHOTOS}/left-shelf.jpg`);

test('without a live camera there is always a way to a photo', async ({ phone }) => {
  await startScanning(phone);
  const take = phone.getByText('Take a photo', { exact: true });
  await expect(phone.getByText('Choose photos', { exact: true })).toBeVisible();
  await expect(phone.getByText("Camera doesn't open? Take the photos with your camera app, then choose them here.")).toBeVisible();
  expect(await press(take)).toBe(true); // nothing opens, or it is closed again
  expect(await press(take, [jpeg(Buffer.alloc(0))])).toBe(false);
  await expect(phone.getByRole('alert').or(phone.getByRole('status'))).toContainText("That photo couldn't be read");
  expect(await press(take, [jpeg(shelf())])).toBe(false);
  await expect(photosOf(phone)).toHaveCount(1);
  expect(await press(take)).toBe(false); // the camera app has given nothing here, so it isn't asked again
  await phone.reload();
  expect(await press(take, [jpeg(shelf('right-shelf'))])).toBe(true);
  await expect(photosOf(phone)).toHaveCount(2);
  expect(await press(take)).toBe(true); // it works on this phone
});

test('where the camera is refused it says so, and what to do', async ({ phone }) => {
  await phone.addInitScript(() => void (navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'))));
  await phone.reload();
  await startScanning(phone);
  await expect(phone.getByText('The camera is blocked for this page. Allow it in the settings of your browser, then open Shelf again.')).toBeVisible();
  await expect(phone.getByText('Take a photo', { exact: true })).toBeVisible();
});

test('a browser that never answers about its camera is not waited for, and may still answer', async ({ phone }) => {
  await phone.addInitScript(() => {
    const canvas = document.createElement('canvas');
    let n = 0;
    setInterval(() => canvas.getContext('2d')!.fillRect(n++ % 99, 0, 9, 9), 50); // something to film
    navigator.mediaDevices.getUserMedia = () => new Promise((done) => Object.assign(window, { answer: () => done(canvas.captureStream()) }));
  });
  await phone.reload();
  await startScanning(phone);
  await expect(phone.getByRole('button', { name: 'Take the photo' })).toBeDisabled();
  await expect(phone.getByText('Take a photo', { exact: true })).toBeVisible();
  await phone.evaluate(() => (window as unknown as { answer: () => void }).answer());
  await expect(phone.getByRole('button', { name: 'Take the photo' })).toBeEnabled();
});

test('twenty photos at once, some of them twice or empty, are all read', async ({ phone }) => {
  await startScanning(phone);
  // The same picture with another ending is another file, but the same photo once the server has it.
  const many = Array.from({ length: 20 }, (_, n) => jpeg(n === 7 ? Buffer.alloc(0) : shelf(n % 2 ? 'left-shelf' : 'right-shelf'), `${n}.jpg`));
  await press(phone.getByText('Choose photos'), many);
  await expect(photosOf(phone).first()).toBeVisible();
  await expect(read(phone)).toHaveCount(2, { timeout: 60_000 });
  await expect(photosOf(phone)).toHaveCount(2);
  await phone.getByRole('button', { name: 'Done' }).tap();
  await expect(phone.getByRole('button', { name: 'Undo this scan' })).toBeVisible({ timeout: 60_000 });
});

test('a photo of a hundred megapixels and a HEIC are read like any other', async ({ phone }) => {
  await startScanning(phone);
  const large = remade("im.resize((12000, 12000 * im.height // im.width)).save(out, 'JPEG', quality=80)");
  await press(phone.getByText('Choose photos'), [jpeg(Buffer.concat([large, Buffer.alloc(Math.max(0, 13_000_000 - large.length))]))]);
  await expect(read(phone)).toHaveCount(1, { timeout: 60_000 });
  await press(phone.getByText('Choose photos'), [{ name: '20261222_101500.heic', mimeType: 'image/heic', buffer: remade("im.save(out, 'HEIF')") }]);
  await expect(read(phone)).toHaveCount(2, { timeout: 60_000 });
  const widths = await phone.locator('.shots img').evaluateAll((all) => all.map((img) => (img as HTMLImageElement).naturalWidth));
  expect(Math.min(...widths)).toBeGreaterThan(0); // both are shown
  expect(Math.max(...widths)).toBeLessThanOrEqual(4096);
});

test('a photo that is left out is gone from the strip', async ({ phone }) => {
  await startScanning(phone);
  await choosePhotos(phone.getByText('Choose photos'), 'left-shelf', 'right-shelf');
  await expect(read(phone)).toHaveCount(2, { timeout: 60_000 });
  await photosOf(phone).first().tap();
  await phone.getByRole('button', { name: 'Leave this photo out' }).tap();
  await expect(photosOf(phone)).toHaveCount(1);
  await expect(phone.getByText('Sending')).toHaveCount(0);
});

test.describe(() => {
  test.use({ forgiven: /500|404/ }); // what these tests are about
  test('a photo that the server had trouble with is sent again with a tap', async ({ phone }) => {
    await phone.route('**/api/scans/*/photos', (route) => route.fulfill({ status: 500 }));
    await startScanning(phone);
    await choosePhoto(phone.getByText('Choose photos'), 'left-shelf');
    const unsent = phone.getByRole('button', { name: 'Photo: Not sent' });
    await expect(unsent).toBeVisible({ timeout: 30_000 });
    await phone.unroute('**/api/scans/*/photos');
    await unsent.tap();
    await expect(read(phone)).toBeVisible({ timeout: 60_000 });
  });

  test('photos of a scan that is gone can be left out', async ({ phone }) => {
    await phone.route('**/api/scans/*/photos', (route) => route.fulfill({ status: 404 }));
    await startScanning(phone);
    await expect(phone.getByText('Choose photos')).toBeVisible();
    await phone.route('**/api/scans/*', (route) => route.fulfill({ status: 404, json: { detail: "That scan doesn't exist" } }));
    await choosePhoto(phone.getByText('Choose photos'), 'left-shelf');
    await phone.getByRole('button', { name: 'Close' }).tap();
    const late = phone.getByRole('link', { name: 'Some photos came too late for their scan' });
    await late.tap();
    await expect(phone.getByRole('heading', { name: "This scan can't be opened" })).toBeVisible();
    await expect(phone.getByRole('button', { name: 'Read it in a new scan' })).toBeVisible();
    await phone.getByRole('button', { name: 'Leave it out' }).tap();
    await phone.getByRole('button', { name: 'Back' }).tap();
    await expect(phone.getByRole('heading', { name: 'Scan shelves' })).toBeVisible();
    await expect(late).toHaveCount(0);
  });
});

// ------------------------------------------------------------------------------ one tap to the camera

test('the next shelf is only a suggestion, and the report leads on', async ({ phone }) => {
  await phone.goto('/scan'); // not past the lens, which would have found out that there is no live camera
  await phone.getByRole('button', { name: 'left section', exact: true }).tap();
  await expect(phone.getByRole('heading', { name: 'Photograph this shelf' })).toBeVisible();
  await choosePhoto(phone.getByText('Choose photos'), 'left-shelf');
  await expect(phone.getByRole('heading', { name: 'Next: the right section' })).toBeVisible();
  await phone.getByRole('button', { name: 'Choose it myself' }).tap();
  await phone.getByRole('dialog').getByRole('button', { name: 'right section', exact: true }).tap();
  await phone.getByRole('button', { name: 'This shelf: right section' }).tap();
  await expect(phone.getByRole('heading', { name: 'Photograph this shelf' })).toBeVisible();
  await phone.getByRole('button', { name: 'Done' }).tap();
  await expect(phone.getByText('Next: the right section.')).toBeVisible({ timeout: 60_000 });
  const sent = phone.waitForRequest('**/photos');
  await press(phone.getByRole('button', { name: 'Photograph the next shelf' }), [jpeg(shelf('right-shelf'))]);
  expect((await sent).postDataBuffer()?.toString('latin1') ?? '').not.toContain('name="shelf"'); // nobody chose it
  await expect(read(phone)).toHaveCount(1, { timeout: 60_000 });
  await phone.getByRole('button', { name: 'Close' }).tap();
  await expect(phone.getByText('Next: the right section.')).toBeVisible(); // back is where the tap was
  await press(phone.getByRole('button', { name: 'Photograph the next shelf' }), [jpeg(shelf('right-shelf'))]);
  await phone.getByRole('button', { name: 'Done' }).tap();
  await expect(phone.getByRole('heading', { name: 'Right section' })).toBeVisible({ timeout: 60_000 });
  await phone.getByRole('button', { name: 'Done' }).tap();
  await expect(phone.getByRole('heading', { name: 'Scan shelves' })).toBeVisible(); // and not the report before it
});

test('while a photo is being read, the shelf after that one comes next', async ({ phone }) => {
  const { units } = await (await phone.request.get('/api/snapshot')).json();
  const [left, right] = units[0].compartments.map((c: { id: string }) => c.id);
  // On the left is one without a name as well.
  await phone.route('**/api/snapshot*', async (route) => {
    const response = await route.fetch({ headers: { ...route.request().headers(), 'if-none-match': '' } });
    const home = await response.json();
    delete home.items.find((i: { shelf: string; kind: string }) => i.shelf === left && i.kind === 'book').copy;
    await route.fulfill({ response, json: home });
  });
  const { id } = await (await phone.request.post('/api/scans')).json();
  await phone.goto(`/scan/${id}?near=${right}`);
  await expect(phone.getByRole('heading', { name: 'Next: the right section' })).toBeVisible({ timeout: 10_000 });
  await phone.route('**/api/scans/*/photos', async (route) => {
    await new Promise((done) => setTimeout(done, 3000));
    await route.continue();
  });
  await choosePhoto(phone.getByText('Choose photos'), 'right-shelf');
  await expect(phone.getByRole('heading', { name: 'Next: the left section' })).toBeVisible();
});

/** To the Scan page, on a phone that has turned out to have no live camera. */
async function withoutLiveCamera(phone: Page) {
  await startScanning(phone);
  await expect(phone.getByText('Take a photo', { exact: true })).toBeVisible();
  await phone.getByRole('button', { name: 'Close' }).tap();
  return phone.getByRole('button', { name: 'right section', exact: true });
}

test('without a live camera a tap on a shelf opens the camera, and the scan begins with the photo', async ({ phone }) => {
  const scans = async () => (await (await phone.request.get('/api/scans')).json()).length;
  const before = await scans();
  const right = await withoutLiveCamera(phone);
  expect(await press(right)).toBe(true);
  await expect(phone.getByRole('heading', { name: 'Scan shelves' })).toBeVisible();
  expect(await scans()).toBe(before); // whoever changes their mind leaves nothing behind
  await phone.waitForTimeout(500);
  await press(right, [jpeg(shelf('right-shelf'))]);
  await expect(read(phone)).toHaveCount(1, { timeout: 60_000 });
  expect(await scans()).toBe(before + 1);
  await phone.getByRole('button', { name: 'Close' }).tap();
  await expect(right).toBeVisible(); // back is where the tap was
});

test.describe(() => {
  test.use({ forgiven: /503/ }); // no signal
  test('a photo taken when no scan could begin is kept until one can', async ({ phone }) => {
    const right = await withoutLiveCamera(phone);
    await phone.route('**/api/scans', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 503 }) : route.continue()));
    await press(right, [jpeg(shelf('right-shelf'))]);
    const kept = phone.getByRole('button', { name: 'A photo you took is still waiting' });
    await expect(kept).toBeVisible();
    await phone.unroute('**/api/scans');
    await phone.reload();
    await kept.tap();
    await expect(read(phone)).toHaveCount(1, { timeout: 60_000 });
  });
});
