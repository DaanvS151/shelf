import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import { choosePhoto, choosePhotos, expect, menu, openBook, searchBox, test, whereabouts } from './house';

test('a shelf is scanned with a photo, the report tells what changed, and it can be undone', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await phone.getByRole('button', { name: 'Start scanning' }).tap();
  await choosePhoto(phone.getByText('Choose photos'), 'left-shelf-later'); // without Emma, with Piranesi
  await phone.getByRole('button', { name: 'Done' }).tap();

  await expect(phone.getByRole('heading', { name: '1 new book', level: 1 })).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByRole('link', { name: 'Piranesi' })).toContainText('New');
  await expect(phone.getByRole('link', { name: 'Emma' })).toContainText('Not there any more');

  await phone.getByRole('button', { name: 'Undo this scan' }).tap();
  await phone.getByRole('button', { name: 'Yes, undo it' }).tap();
  await expect(phone.getByRole('heading', { name: 'Undone' })).toBeInViewport();
  await expect(phone.getByRole('link', { name: 'Piranesi' })).toHaveCount(0);
  await expect(phone.getByRole('status')).toContainText('The shelves are back to how they were');
  await openBook(phone, 'Emma');
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the right');
  await phone.goto('/?q=piranesi');
  await expect(phone.getByRole('heading', { name: 'No “piranesi” on your shelves' })).toBeVisible();
});

test('a book the reader was unsure about gets its name from a person', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await phone.getByRole('link', { name: '1 book needs a quick look' }).tap();
  await expect(phone.getByRole('heading', { name: 'Shantaram' })).toBeVisible();
  await phone.getByRole('button', { name: "Yes, that's it" }).tap();
  await expect(phone.getByRole('heading', { name: 'All done' })).toBeVisible();

  await phone.getByRole('link', { name: 'To the library' }).tap();
  await expect(searchBox(phone)).toHaveAttribute('placeholder', 'Search 7 books');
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
  await expect(searchBox(phone)).toHaveAttribute('placeholder', 'Search 7 books');
  await expect(phone.getByText('One book needs a quick look')).toHaveCount(0);
});

test('photos that are still being sent belong to the scan when it is opened again', async ({ phone }) => {
  let sent = 0;
  await phone.route('**/api/scans/*/photos', async (route) => {
    if (sent++) await new Promise((done) => setTimeout(done, 2500));
    await route.continue();
  });
  const photos = phone.getByRole('button', { name: /^Photo:/ });
  await menu(phone, 'Scan').tap();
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
  await menu(phone, 'Scan').tap();
  await phone.getByRole('button', { name: 'Start scanning' }).tap();
  await choosePhoto(phone.getByText('Choose photos'), 'left-shelf');
  await phone.getByRole('button', { name: 'Close' }).tap();
  await expect(phone.getByRole('link', { name: 'Photos are still on their way' })).toBeVisible();
  await expect(phone.getByRole('link', { name: '1 photo, not finished yet' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Photos are still on their way' })).toHaveCount(0);
});

test.describe(() => {
  test.use({ forgiven: /503/ }); // no signal
  test('a photo that was still waiting when the app was closed is sent later', async ({ phone }) => {
    await phone.route('**/api/scans/*/photos', (route) => route.fulfill({ status: 503 }));
    await menu(phone, 'Scan').tap();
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
    await menu(phone, 'Scan').tap();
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

test('a wrong suggestion is replaced by the right book', async ({ phone }) => {
  await phone.goto('/review');
  await phone.getByRole('button', { name: 'Another book' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Which book is it?' });
  await sheet.getByRole('textbox', { name: 'Title' }).fill('Piranesi');
  await sheet.getByRole('button', { name: 'Piranesi Susanna Clarke' }).tap();
  await phone.getByRole('link', { name: 'To the library' }).tap();
  await expect(searchBox(phone)).toHaveAttribute('placeholder', 'Search 7 books');
  await openBook(phone, 'Piranesi');
  await expect(whereabouts(phone)).toContainText('Right section: 2nd from the right');
  await phone.goto('/books');
  await expect(phone.getByRole('link', { name: 'Saturday' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Shantaram' })).toHaveCount(0);
});

test('a new bookcase is added from a photo, and its books are in the library', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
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

  await expect(phone.getByRole('heading', { name: '3 new books', level: 1 })).toBeVisible({ timeout: 60_000 });
  // Back leads out of the steps that are done, not into an empty form.
  await phone.getByRole('button', { name: 'Back' }).tap();
  await expect(phone.getByRole('heading', { name: 'A new place' })).toHaveCount(0);
  await openBook(phone, 'Fiela se Kind');
  await expect(whereabouts(phone)).toContainText('Bedroom, White bookcase');
  await expect(whereabouts(phone)).toContainText('Left section');
});

// ------------------------------------------------------------------ all the ways a phone can behave

const photosOf = (phone: Page) => phone.getByRole('button', { name: /^Photo:/ });
const read = (phone: Page) => phone.getByRole('button', { name: /^Photo: \d/ });
async function startScanning(phone: Page) {
  await menu(phone, 'Scan').tap();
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
/** The photo of the left shelf as another camera would have made it. */
const remade = (python: string) =>
  execFileSync('.venv/bin/python', ['-c', `import io, sys, pillow_heif; from PIL import Image; im = Image.open(sys.argv[1]); out = io.BytesIO(); pillow_heif.register_heif_opener(); ${python}; sys.stdout.buffer.write(out.getvalue())`, `${process.env.SHELF_E2E_PHOTOS}/left-shelf.jpg`], {
    cwd: fileURLToPath(new URL('../../backend', import.meta.url)),
    maxBuffer: 1e8,
  });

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
