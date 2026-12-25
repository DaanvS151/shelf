import type { Page } from '@playwright/test';
import { atHome, elsewhere, expect, menu, openAfresh, openBook, remembered, searchBox, secondHobbit, test, whereabouts } from './house';

test('a book is found in spite of a typing mistake, with the place where it stands', async ({ phone }) => {
  await searchBox(phone).fill('hobit');
  const hit = phone.locator('.results').getByRole('link', { name: 'The Hobbit' });
  await expect(hit).toContainText('Study · left');
  await hit.tap();

  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Study, Tall bookcase');
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the left');
  const picture = phone.getByRole('img', { name: 'The Hobbit on the shelf' });
  await expect(picture.locator('img').first()).toBeVisible();
  await expect(picture).not.toHaveClass(/is-waiting/);
});

test('the Library button ends a search', async ({ phone }) => {
  await searchBox(phone).fill('dune');
  await expect(phone.getByRole('link', { name: 'Dune Messiah' })).toBeVisible();
  await menu(phone, 'Library').tap();
  await expect(phone.getByRole('heading', { name: 'Home' })).toBeVisible();
  await expect(searchBox(phone)).toHaveValue('');
});

test('a book is lent out, stands on the list, and comes back', async ({ phone }) => {
  await openBook(phone, 'Saturday');
  await phone.getByRole('button', { name: 'Lend' }).dblclick(); // the second one is beside the sheet, and doesn't close it
  const sheet = phone.getByRole('dialog', { name: 'Who is borrowing it?' });
  await sheet.getByRole('textbox', { name: 'Name' }).fill('The neighbours');
  await sheet.getByRole('button', { name: 'Lend' }).tap();
  await expect(whereabouts(phone)).toContainText('Lent to the neighbours, today');

  await menu(phone, 'More').tap();
  await phone.getByRole('link', { name: 'Off the shelves' }).tap();
  const lent = phone.getByRole('link', { name: 'Saturday' });
  await expect(lent).toContainText('Lent to the neighbours, today');
  await phone.getByRole('button', { name: 'Saturday is back' }).tap();
  await expect(phone.getByRole('heading', { name: 'Everything is where it belongs' })).toBeVisible();
  await phone.getByRole('status').getByRole('button', { name: 'Undo' }).tap();
  await lent.tap();
  await phone.locator('.actions button').first().tap(); // what somebody mostly comes for
  await expect(whereabouts(phone)).toContainText('Right section: 2nd from the left');
  await expect(phone.getByText('Lent to')).toHaveCount(0);

  await phone.goto('/lent');
  await expect(phone.getByRole('heading', { name: 'Everything is where it belongs' })).toBeVisible();
  await expect.poll(() => remembered(phone, 'Saturday')).toEqual(['placed', 'lent', 'returned', 'lent', 'returned']);

  // Whoever borrowed something before is one tap the next time.
  await openBook(phone, 'Emma');
  await phone.getByRole('button', { name: 'Lend' }).tap();
  await sheet.getByRole('button', { name: 'The neighbours' }).tap();
  await expect(whereabouts(phone)).toContainText('Lent to the neighbours, today');
});

test('a very long name makes no page wider than the phone, and Undo stays within reach', async ({ phone }) => {
  const { page } = await secondHobbit(phone); // with two copies the name is in their list as well
  await phone.goto(page);
  await phone.getByRole('button', { name: 'Lend' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Who is borrowing it?' });
  await sheet.getByRole('textbox', { name: 'Name' }).fill('Zoë 😀 ' + 'x'.repeat(100));
  await sheet.getByRole('button', { name: 'Lend' }).tap();
  await expect(phone.getByRole('main')).toContainText('Lent to Zoë 😀');
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(phone.viewportSize()!.width);
  await expect(phone.getByRole('button', { name: 'Undo' })).toBeInViewport({ ratio: 1 });
});

test('from a bookcase to a shelf, a book and the ones beside it, and back to where you were', async ({ phone }) => {
  const { library } = await atHome(phone, 'Emma');
  const { id } = library.units[0];
  await phone.goto(`/unit/${id}`);
  await phone.getByRole('button', { name: 'Left section', exact: true }).dblclick();
  await expect(phone.getByRole('heading', { name: 'Left section', level: 1 })).toBeVisible();
  await phone.locator('.row').getByRole('button', { name: 'Emma' }).tap();
  await expect(phone.getByRole('heading', { name: 'Emma', level: 1 })).toBeVisible();
  // A look at something else in between, and the book is still part of the library.
  await menu(phone, 'Scan').tap();
  await expect(menu(phone, 'Library')).not.toHaveAttribute('aria-current', 'page');
  await phone.goBack();
  await expect(phone.getByRole('heading', { name: 'Emma', level: 1 })).toBeVisible();
  await expect(menu(phone, 'Library')).toHaveAttribute('aria-current', 'page');
  const beside = phone.getByRole('navigation', { name: 'Beside it' });
  const next = (await beside.getByRole('link').last().getAttribute('aria-label'))!.replace('Next: ', '');
  await beside.getByRole('link').last().tap();
  await expect(phone.getByRole('heading', { name: next, level: 1 })).toBeVisible();
  await beside.getByRole('link', { name: 'Before: Emma' }).tap();
  await expect(phone.getByRole('heading', { name: 'Emma', level: 1 })).toBeVisible();
  // One step back, however far somebody went along; the shelf points out the book they opened there.
  await phone.goBack();
  await expect(phone.locator('.row .is-marked')).toHaveAccessibleName('Emma');
  await phone.getByRole('link', { name: 'Tall bookcase, Study' }).tap();
  await expect(phone.getByText('Tap a shelf to see what stands on it.')).toBeVisible();
});

test('a book with a suggestion gets its name on its own page, and that becomes the page of the book', async ({ phone }) => {
  const { library } = await atHome(phone, 'Emma');
  const item = library.items.find((i) => i.question?.candidate)!;
  const title = item.question!.candidate!.title;
  await phone.goto(`/item/${item.id}`);
  await expect(phone.getByRole('heading', { name: 'Is it this one?' })).toBeVisible();
  await phone.getByRole('button', { name: "Yes, that's it" }).tap();
  await expect(phone.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  await phone.getByRole('status').getByRole('button', { name: 'Undo' }).tap();
  await expect(phone.getByRole('heading', { name: 'Is it this one?' })).toBeVisible();
});

test('a book that was moved is found in its new place', async ({ phone }) => {
  await openBook(phone, 'Emma');
  await phone.getByRole('button', { name: 'Move' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Where does it stand now?' });
  await sheet.getByRole('button', { name: 'right section', exact: true }).tap();
  await sheet.getByRole('button', { name: 'Put it here: right section' }).tap();
  await expect(whereabouts(phone)).toContainText('Right section');
  await expect.poll(() => remembered(phone, 'Emma')).toEqual(['placed', 'moved']);

  await phone.goto('/?q=emma');
  await expect(phone.locator('.results').getByRole('link', { name: 'Emma' })).toContainText('Study · right');
});

test('moving a book by mistake can be undone', async ({ phone }) => {
  await openBook(phone, 'Emma');
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the right');
  await phone.getByRole('button', { name: 'Move' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Where does it stand now?' });
  await sheet.getByRole('button', { name: 'right section', exact: true }).tap();
  await sheet.getByRole('button', { name: 'Put it here: right section' }).tap();
  await phone.getByRole('status').getByRole('button', { name: 'Undo' }).tap();
  await expect.poll(() => remembered(phone, 'Emma')).toEqual(['placed', 'moved', 'undone']);
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the right');
  await expect(phone.getByRole('img', { name: 'Emma on the shelf' })).toBeVisible();
});

test('a rating is still there when the app is opened again', async ({ phone }) => {
  await openBook(phone, 'Dune');
  const star = (n: string) => phone.getByRole('group', { name: 'Your rating' }).getByRole('button', { name: n });
  await phone.getByRole('button', { name: 'Stars, notes and more' }).tap();
  await Promise.all([phone.waitForResponse('**/api/ops'), star('4 stars').tap()]);
  await expect(star('4 stars')).toHaveAttribute('aria-pressed', 'true');
  await openAfresh(phone);
  await expect(star('4 stars')).toHaveAttribute('aria-pressed', 'true');
  await expect(star('5 stars')).toHaveAttribute('aria-pressed', 'false');
});

test('two changes shortly after one another both stay on the screen, on a slow line too', async ({ phone }) => {
  await openBook(phone, 'Dune');
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  await phone.route('**/api/snapshot', async (route) => (await wait(1500), route.continue()));
  await phone.route('**/api/ops', async (route) => (await wait(300), route.continue()));
  const read = phone.getByRole('button', { name: 'Read', exact: true });
  const four = phone.getByRole('group', { name: 'Your rating' }).getByRole('button', { name: '4 stars' });
  await read.tap();
  await wait(500);
  await four.tap();
  for (let n = 0; n < 25; n++) {
    expect([await read.getAttribute('aria-pressed'), await four.getAttribute('aria-pressed')]).toEqual(['true', 'true']);
    await wait(200);
  }
});

/** A thousand books more than the house has. */
async function manyBooks(page: Page) {
  await page.route('**/api/snapshot', async (route) => {
    const response = await route.fetch({ headers: { ...route.request().headers(), 'if-none-match': '' } });
    const home = await response.json();
    for (let n = 0; n < 1000; n++) {
      const title = `${String.fromCharCode(65 + (n % 26))}${'aeiou'[n % 5]}rdvark number ${n}${n % 3 ? '' : ', with a title so long that it goes on to a second line of the list'}`;
      home.works.push({ id: `w${n}`, title });
      home.copies.push({ id: `c${n}`, work: `w${n}`, status: 'on_shelf' });
    }
    await route.fulfill({ json: home });
  });
  await openAfresh(page);
}

test('in a long list a letter is found at once, and back leads to the same book', async ({ phone }) => {
  await manyBooks(phone);
  await phone.getByRole('link', { name: 'Titles' }).tap();
  await expect(phone.getByRole('heading', { name: '1,006 titles' })).toBeVisible();
  const { x, y, width, height } = (await phone.locator('.letters').boundingBox())!;
  await phone.touchscreen.tap(x + width / 2, y + height * (18.5 / 26));
  const heading = phone.getByRole('heading', { name: 'S', exact: true });
  await expect(heading).toBeInViewport();
  expect((await heading.boundingBox())!.y).toBeLessThan(130); // right under the ways to sort

  // Not everything is drawn, or the list would be slow.
  expect(await phone.locator('.bookrow').count()).toBeLessThan(200);

  const book = phone.locator('.bookrow').filter({ hasText: 'number 408' });
  await book.scrollIntoViewIfNeeded();
  await phone.evaluate(() => new Promise((done) => setTimeout(done, 300)));
  const before = (await book.boundingBox())!.y;
  await book.tap();
  await expect(phone.getByRole('heading', { level: 1 })).toContainText('number 408');
  await phone.goBack();
  await expect(book).toBeInViewport();
  expect(Math.abs((await book.boundingBox())!.y - before)).toBeLessThan(2);
});

test('a list opens the copy it is about, not another one of the same book', async ({ phone }) => {
  const { right, second } = await secondHobbit(phone);
  await phone.goto(`/shelf/${right}`);
  await phone.locator('.bookrow', { hasText: 'The Hobbit' }).tap();
  await expect(whereabouts(phone)).toContainText('Right section');

  await elsewhere(phone, { kind: 'lend', copy: second, to: 'Sannie' });
  await phone.goto('/lent');
  const row = phone.getByRole('link', { name: 'The Hobbit' });
  await expect(row).toContainText('Lent to Sannie, today');
  await row.tap();
  await expect(phone.getByRole('button', { name: "It's back" })).toBeVisible();
});

test('a note written on another phone survives a look at the book on this one', async ({ phone }) => {
  await openBook(phone, 'Dune');
  const { work } = await atHome(phone, 'Dune');
  const notes = phone.getByRole('textbox', { name: 'Your notes' });
  const onServer = async () => (await atHome(phone, 'Dune')).library.states.find((s) => s.work === work.id)?.notes;
  await elsewhere(phone, { kind: 'reading', work: work.id, notes: 'Written on the tablet' });
  await phone.getByRole('button', { name: 'Reading', exact: true }).tap(); // brings the news as well
  await expect(notes).toHaveValue('Written on the tablet');
  await phone.getByRole('button', { name: 'Back' }).tap();
  await expect(searchBox(phone)).toBeVisible();
  await phone.evaluate(() => new Promise((done) => setTimeout(done, 1000)));
  expect(await onServer()).toBe('Written on the tablet');

  // What is typed here is kept, on the way out too.
  await openBook(phone, 'Dune');
  await notes.fill('And read on the phone');
  await phone.goBack();
  await expect.poll(onServer).toBe('And read on the phone');
  await openBook(phone, 'Dune');
  await notes.fill('');
  await phone.goBack();
  await expect.poll(onServer).toBeUndefined();
});

test('a book you want to read, and one that is not for you, are in the lists of all books', async ({ phone }) => {
  const mark = async (title: string, as: string) => {
    await openBook(phone, title);
    if (as === 'Not for me') await phone.getByRole('button', { name: 'Stars, notes and more' }).tap();
    const button = phone.getByRole('group', { name: 'Have you read it?' }).getByRole('button', { name: as, exact: true });
    await button.tap();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await phone.getByRole('button', { name: 'Back' }).tap();
  };
  await mark('Dune', 'Want to read');
  await mark('The Hobbit', 'Not for me');
  await phone.goto('/books');
  await phone.getByRole('button', { name: /^Want to read/ }).tap();
  await expect(phone.locator('.bookrow')).toHaveCount(1);
  await expect(phone.locator('.bookrow').filter({ hasText: 'Dune' }).getByRole('img', { name: 'You want to read it' })).toBeVisible();
  await phone.getByRole('button', { name: /^Not for me/ }).tap();
  await expect(phone.locator('.bookrow').filter({ hasText: 'The Hobbit' }).getByRole('img', { name: 'Not for you' })).toBeVisible();
});

test('a book belongs to the tab it was opened from, not to one that was looked at before', async ({ phone }) => {
  await searchBox(phone).fill('dune');
  await menu(phone, 'More').tap();
  await expect(phone.getByRole('link', { name: /^Your reading/ })).toBeVisible();
  await phone.goBack();
  await phone.locator('.results .bookrow').first().tap();
  await expect(phone.getByRole('heading', { level: 1, name: 'Dune' })).toBeVisible();
  await expect(menu(phone, 'Library')).toHaveAttribute('aria-current', 'page');
});

test('a search always leads on: to Nell, to the wish list, or to putting it in by hand', async ({ phone }) => {
  await searchBox(phone).fill('dune');
  await expect(phone.locator('.results .bookrow').first()).toContainText('Dune');
  await expect(phone.getByRole('link', { name: 'Ask Nell' })).toHaveAttribute('href', '/ask?q=dune');
  await expect(phone.getByRole('link', { name: 'Wish list' })).toHaveAttribute('href', '/wishes?add=dune');
  await searchBox(phone).fill('dume');
  await expect(phone.getByRole('heading', { name: 'Perhaps one of these' })).toBeVisible();
  await searchBox(phone).fill('zebra');
  await expect(phone.getByRole('heading', { name: 'Nothing found for “zebra”' })).toBeVisible();
  await phone.getByRole('button', { name: 'Add a book' }).tap();
  await expect(phone.getByRole('dialog', { name: 'Which book do you have?' }).getByRole('textbox', { name: 'Title' })).toHaveValue('zebra');
});

test('a title and its writer, typed in one go, go to their own fields, with a way back', async ({ phone }) => {
  await searchBox(phone).fill('piranesi clarke');
  await phone.getByRole('link', { name: 'Wish list' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Which book would you like?' });
  const [title, author] = ['Title', 'Author'].map((name) => sheet.getByRole('textbox', { name }));
  await expect(title).toHaveValue('Piranesi');
  await expect(author).toHaveValue('Susanna Clarke');
  await sheet.getByRole('button', { name: 'Back to what I typed' }).tap();
  await expect(title).toHaveValue('piranesi clarke');
  await expect(author).toHaveValue('');
  await expect(sheet.getByRole('button', { name: 'Use what I typed' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Piranesi Susanna Clarke' }).tap();
  await expect(phone.getByRole('status')).toContainText('Piranesi is on the wish list');
});

test('a volume that is missing goes from a search to the wish list, by its own name', async ({ phone }) => {
  await searchBox(phone).fill('dune 3');
  await phone.locator('.results').getByRole('button', { name: 'Add Children of Dune to the wish list' }).tap();
  await expect(phone.getByRole('status')).toContainText('Children of Dune is on the wish list');
  await expect(phone.locator('.results .bookrow', { hasText: 'Children of Dune' })).toContainText('On the wish list, number 3');
  await expect.poll(async () => (await atHome(phone, 'Dune')).library.wishlist.map((w) => [w.title, w.authors])).toContainEqual(['Children of Dune', ['Frank Herbert']]);
});

test('a wish that was bought goes next to its series', async ({ phone }) => {
  await phone.goto('/wishes');
  await phone.getByRole('button', { name: 'Children of Dune' }).tap();
  await phone.getByRole('button', { name: 'I bought it' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Where will Children of Dune stand?' });
  await expect(sheet).toContainText('Number 1 of Dune stands here');
  await sheet.getByRole('button', { name: 'Put it here: ' }).tap();
  await expect(phone.getByRole('status')).toContainText('Children of Dune is in your library');
  await menu(phone, 'Library').tap();
  await searchBox(phone).fill('children of dune');
  await expect(phone.locator('.results .bookrow')).toContainText('left section');
});

test('a wish is asked for once, not again on the way back', async ({ phone }) => {
  await searchBox(phone).fill('Piranesi');
  await phone.getByRole('link', { name: 'Wish list' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Which book would you like?' });
  await sheet.getByRole('button', { name: 'Piranesi Susanna Clarke' }).tap();
  await expect(sheet).toHaveCount(0);
  await phone.getByRole('link', { name: 'All series' }).tap();
  await expect(phone.getByRole('heading', { name: 'With gaps' })).toBeVisible();
  await phone.goBack();
  await expect(phone.getByRole('button', { name: 'Take Piranesi off the list' })).toBeVisible();
  await expect(sheet).toHaveCount(0);
});

test('a book goes from the shelf to read, with the day, and the day can be changed', async ({ phone }) => {
  await openBook(phone, 'Saturday');
  await phone.getByRole('button', { name: 'Take out' }).tap();
  await phone.getByRole('status').getByRole('button', { name: "I'm reading it" }).tap();
  await expect(phone.getByRole('button', { name: 'Started today' })).toBeVisible();
  await phone.getByRole('button', { name: "It's back" }).tap();
  await phone.getByRole('dialog', { name: 'Have you finished it?' }).getByRole('button', { name: 'Finished it' }).tap();
  await phone.getByRole('button', { name: 'Finished today' }).tap();
  const when = phone.getByRole('dialog', { name: 'When did you finish it?' });
  await when.getByRole('combobox', { name: 'Year' }).selectOption('2019');
  await when.getByRole('combobox', { name: 'Month' }).selectOption('May');
  await when.getByRole('button', { name: 'Save' }).tap();
  await expect(phone.getByRole('button', { name: 'Finished in May 2019' })).toBeVisible();
  await openAfresh(phone);
  await expect(phone.getByRole('button', { name: 'Finished in May 2019' })).toBeVisible();
});

test('a removed book is put back later', async ({ phone }) => {
  await openBook(phone, 'Saturday');
  await phone.getByRole('button', { name: 'More', exact: true }).tap();
  await phone.getByRole('button', { name: "We don't have this any more" }).tap();
  await expect(phone.getByRole('status')).toContainText('Saturday is out of the library');
  await openAfresh(phone);
  await menu(phone, 'More').tap();
  await phone.getByRole('link', { name: 'Off the shelves' }).tap();
  await phone.getByRole('button', { name: 'Put Saturday back in the library' }).tap();
  await expect(phone.getByRole('heading', { name: 'Removed' })).toHaveCount(0);
  await openBook(phone, 'Saturday');
  await expect(phone.getByRole('button', { name: 'Take out' })).toBeVisible();
});

test('somebody changes their name', async ({ phone }) => {
  await phone.goto('/people');
  await phone.getByRole('button', { name: 'Change your name' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'What is your name?' });
  await sheet.getByRole('textbox', { name: 'Your name' }).fill('anna');
  await sheet.getByRole('button', { name: 'Save' }).tap();
  await expect(phone.getByRole('heading', { name: 'Anna' })).toBeVisible();
  await menu(phone, 'More').tap(); // not by its address: the sheet that closes may still be on its way back
  await expect(phone.getByText('You are Anna.')).toBeVisible();
});
