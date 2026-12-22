import { choosePhoto, choosePhotos, expect, menu, openBook, searchBox, test, whereabouts } from './house';

test('a shelf is scanned with a photo, the report tells what changed, and it can be undone', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await phone.getByRole('button', { name: 'Start scanning' }).tap();
  await choosePhoto(phone.getByLabel('Choose photos'), 'left-shelf-later'); // without Emma, with Piranesi
  await phone.getByRole('button', { name: 'Done' }).tap();

  await expect(phone.getByRole('heading', { name: '1 new book', level: 1 })).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByRole('link', { name: 'Piranesi' })).toContainText('New');
  await expect(phone.getByRole('link', { name: 'Emma' })).toContainText('Not there any more');

  await phone.getByRole('button', { name: 'Undo this scan' }).tap();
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
  await Promise.all([phone.waitForResponse('**/photos'), choosePhotos(phone.getByLabel('Choose photos'), 'left-shelf', 'right-shelf', 'left-shelf-later')]);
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
  await choosePhoto(phone.getByLabel('Choose photos'), 'left-shelf');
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
    await choosePhoto(phone.getByLabel('Choose photos'), 'left-shelf');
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
    await choosePhotos(phone.getByLabel('Choose photos'), 'left-shelf', 'right-shelf');
    await expect.poll(() => sent).toBe(2);
    await phone.request.post(`${new URL(phone.url()).pathname.replace('/scan/', '/api/scans/')}/finish`); // on another phone
    go();
    await expect(phone.getByText('1 photo came after this scan was finished.')).toBeVisible({ timeout: 60_000 });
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
