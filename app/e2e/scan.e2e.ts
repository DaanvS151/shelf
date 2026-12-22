import { choosePhoto, expect, menu, openBook, searchBox, test, whereabouts } from './house';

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
