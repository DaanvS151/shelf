import type { Page } from '@playwright/test';
import { atHome, choosePhoto, elsewhere, expect, menu, openAfresh, openBook, searchBox, secondHobbit, test, whereabouts } from './house';
import { misfits } from './misfits';

test('a photo of a book in the hand: we have it, and there it stands', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-hand');
  const answer = phone.getByRole('article');
  await expect(answer).toContainText('You have it');
  await expect(answer).toContainText('Study · left');
  await answer.getByRole('link', { name: 'Show me where' }).tap();
  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the left');
});

test('a shelf in a shop: what fills a gap, what is new, what is at home already', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
  await expect(phone.getByRole('heading', { name: '3 books, 2 you don’t have' })).toBeVisible();
  const answers = phone.getByRole('article');
  await expect(answers.nth(0)).toContainText('Fills a gap in a series');
  await expect(answers.nth(0)).toContainText('Children of Dune');
  await expect(answers.nth(0)).toContainText(/You have .*1 and 2/);
  await expect(answers.nth(1)).toContainText(/Not (found )?in your library/);
  await expect(answers.nth(1)).toContainText('Piranesi');
  // Ours are only counted, until somebody wants to see them.
  await expect(answers).toHaveCount(2);
  const dune = phone.locator('.verdicts').getByRole('link', { name: /^Dune/ });
  await expect(dune).toHaveCount(0);
  await phone.getByRole('button', { name: 'You have the other one' }).tap();
  await expect(dune).toBeVisible();

  await answers.nth(1).getByRole('button', { name: 'I bought it' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Where will Piranesi stand?' });
  await sheet.getByRole('button', { name: 'right section', exact: true }).tap();
  await sheet.getByRole('button', { name: 'Put it here: right section' }).tap();
  await expect(answers.nth(1)).toContainText('You have it');

  // A look at another book, and back: what was done is still known.
  await dune.tap();
  await expect(whereabouts(phone)).toBeVisible();
  await phone.goBack();
  await expect(dune).toBeVisible();
  await expect(answers.nth(1)).toContainText('You have it');
  await expect(answers.nth(1).getByRole('button', { name: 'I bought it' })).toHaveCount(0);

  // The eye is for the next book.
  await menu(phone, 'Library').tap();
  await menu(phone, 'Scan').tap();
  await expect(phone.getByText('Choose a photo')).toBeVisible();
  await expect(answers).toHaveCount(0);

  await openAfresh(phone);
  await openBook(phone, 'Piranesi');
  await expect(whereabouts(phone)).toContainText('Right section');
});

test('a tab that is tapped while it is open goes to its start, on every one of them', async ({ phone }) => {
  let camera = 0;
  phone.on('filechooser', () => camera++);
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-hand');
  await expect(phone.getByRole('article')).toContainText('You have it');
  const chosen = camera;
  await menu(phone, 'Scan').dblclick();
  await expect(phone.getByText('Choose a photo')).toBeVisible();
  await expect(phone.getByRole('article')).toHaveCount(0);
  expect(camera).toBe(chosen); // it doesn't open the camera of the phone
  // What was looked up isn't gone.
  await phone.getByRole('link', { name: 'Your history' }).tap();
  await expect(phone.getByRole('main')).toContainText('The Hobbit');
  await menu(phone, 'Scan').tap();
  await expect(phone.getByText('Choose a photo')).toBeVisible();

  await menu(phone, 'Library').tap();
  await searchBox(phone).fill('emma');
  await expect(phone.getByRole('link', { name: /^Emma/ }).first()).toBeVisible();
  await menu(phone, 'Library').tap();
  await expect(searchBox(phone)).toHaveValue('');

  await menu(phone, 'More').tap();
  await phone.getByRole('link', { name: 'Wish list' }).tap();
  await expect(phone.getByRole('button', { name: 'Wish for a book' })).toBeVisible();
  await menu(phone, 'More').tap();
  await expect(phone.getByRole('heading', { name: 'More', level: 1 })).toBeVisible();

  // A question that is half typed stays.
  await menu(phone, 'Librarian').tap();
  const question = phone.getByRole('textbox');
  await question.fill('Which one did I');
  await question.blur();
  await menu(phone, 'Librarian').tap();
  await expect(question).toHaveValue('Which one did I');
});

test('a new photo starts afresh, whatever was picked in the last one', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
  await phone.getByRole('button', { name: /^Dune:/ }).tap();
  await expect(phone.locator('.mark.is-marked')).toHaveCount(1);
  // Without a live camera this opens the phone's own.
  await choosePhoto(phone.getByRole('button', { name: 'Next photo' }), 'in-the-shop');
  await expect(phone.getByRole('article')).toHaveCount(2);
  await expect(phone.locator('.mark.is-marked')).toHaveCount(0);
});

test('the second half of a double tap does not press what the first one put there', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
  const card = phone.getByRole('article').filter({ hasText: 'Piranesi' });
  const wish = card.getByRole('button', { name: 'Wish list' });
  await wish.scrollIntoViewIfNeeded();
  const at = (await wish.boundingBox())!;
  for (const _ of [1, 2]) await phone.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
  await expect(card).toContainText('On your wish list');
  await phone.waitForTimeout(400); // longer than a double tap lasts
  await expect(phone.getByRole('dialog')).toHaveCount(0);
  await expect(card).toContainText('On your wish list');
});

test('a button in the list stays under the finger, and a tap beside it picks the book', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
  const card = phone.getByRole('listitem').filter({ hasText: 'Piranesi' });
  const bought = card.getByRole('button', { name: 'I bought it' });
  await bought.scrollIntoViewIfNeeded();
  const at = (await bought.boundingBox())!;
  const finger = await phone.context().newCDPSession(phone);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x + at.width / 2, y: at.y + at.height / 2 }] });
  await phone.waitForTimeout(120); // as long as a finger stays down
  expect(await bought.boundingBox()).toEqual(at);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(phone.getByRole('dialog', { name: 'Where will Piranesi stand?' })).toBeVisible();
  await phone.goBack();
  await expect(phone.locator('.mark.is-marked')).toHaveCount(0);

  await card.getByRole('heading').tap();
  await expect(phone.locator('.mark.is-marked')).toHaveCount(1);
  await expect(card.getByRole('button', { name: 'Tell me about it' })).toBeVisible();
});

test('a book that the server refuses is not said to be in the library', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
  const card = phone.getByRole('article').filter({ hasText: 'Piranesi' });
  await phone.route('**/api/ops', async (route) => {
    const { ops } = route.request().postDataJSON();
    await route.fulfill({ json: { results: ops.map(({ id }: { id: string }) => ({ id, ok: false, error: 'That shelf doesn’t exist' })) } });
  });
  await card.getByRole('button', { name: 'I bought it' }).tap();
  await phone.getByRole('button', { name: 'Decide later' }).tap();
  await expect(phone.getByRole('status').filter({ hasText: 'That shelf doesn’t exist' })).toBeVisible();
  await expect(card).toContainText(/Not (found )?in your library/);
  await phone.unroute('**/api/ops');
  await card.getByRole('button', { name: 'I bought it' }).tap();
  await phone.getByRole('button', { name: 'Decide later' }).tap();
  await expect(card).toContainText('You have it');
});

test('a book that was bought and then taken out again can be bought once more', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
  const card = phone.getByRole('article').filter({ hasText: 'Piranesi' });
  await card.getByRole('button', { name: 'I bought it' }).tap();
  await phone.getByRole('button', { name: 'Decide later' }).tap();
  await expect(card).toContainText('You have it');
  await card.getByRole('link', { name: 'Open' }).tap();
  await phone.getByRole('button', { name: 'More', exact: true }).tap();
  await phone.getByText("We don't have this any more").tap();
  await expect(phone.locator('.lens')).toBeVisible();
  await expect(card).toContainText(/Not (found )?in your library/);
  await expect(card.getByRole('button', { name: 'I bought it' })).toBeVisible();
});

test('a book that is tapped once more in the photo comes back into the list', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
  const list = phone.locator('.verdicts');
  await list.evaluate((ul) => (ul.style.maxHeight = '120px')); // a small phone
  const mark = phone.locator('.mark').last();
  const card = phone.locator('.verdicts .is-marked');
  await mark.tap();
  await expect(card).toBeInViewport();
  await list.evaluate((ul, down) => ul.scrollTo({ top: down ? ul.scrollHeight : 0, behavior: 'instant' }), (await card.getAttribute('data-n')) === (await list.locator('li').first().getAttribute('data-n')));
  await expect(card).not.toBeInViewport();
  await mark.tap();
  await expect(card).toBeInViewport();
});

test('back closes the talk before the photo, also when the photo came last', async ({ phone }) => {
  await menu(phone, 'Scan').tap();
  // A large photo takes a while to open.
  await phone.evaluate(() => {
    const open = window.createImageBitmap.bind(window) as (photo: ImageBitmapSource) => Promise<ImageBitmap>;
    const ready = new Promise<void>((done) => window.addEventListener('ready', () => done()));
    window.createImageBitmap = (async (photo: ImageBitmapSource) => (await ready, open(photo))) as typeof createImageBitmap;
  });
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
  await phone.getByRole('button', { name: /^(Ask|Tap to ask)/ }).tap();
  await expect(phone.locator('.answer')).toBeVisible();
  await phone.evaluate(() => window.dispatchEvent(new Event('ready')));
  await expect(phone.locator('.shot')).toBeVisible();

  await phone.goBack();
  await expect(phone.locator('.answer')).toHaveCount(0);
  await expect(phone.getByRole('article')).toHaveCount(2);
  await phone.goBack();
  await expect(phone.locator('.shot')).toHaveCount(0);
  await expect(phone).toHaveURL(/\/lens$/);
  await phone.goBack();
  await expect(phone).not.toHaveURL(/\/lens/);
});

test('a wish can be bought, and a book that was away is back, with the first button', async ({ phone }) => {
  await openBook(phone, 'Dune');
  await phone.getByRole('button', { name: 'Take out' }).tap();
  await expect(whereabouts(phone)).toContainText('Off the shelf');
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
  const wish = phone.getByRole('article').filter({ hasText: 'Piranesi' });
  await wish.getByRole('button', { name: 'Wish list' }).tap();
  await expect(wish).toContainText('On your wish list');
  await expect(wish.getByRole('button').first()).toHaveText('I bought it');
  await wish.getByRole('button', { name: 'Take it off the list' }).tap();
  await expect(wish.getByRole('button').first()).toHaveText('Wish list');

  // Tapped in the photo, one of ours opens in the list.
  await phone.getByRole('button', { name: /^Dune:/ }).tap();
  const ours = phone.getByRole('article').filter({ hasText: 'You have it' });
  await expect(ours).toContainText('Off the shelf');
  await ours.getByRole('button').first().tap();
  await expect(ours.getByRole('link', { name: 'Show me where' })).toBeVisible();
});

test.describe('without an answer', () => {
  test.use({ forgiven: /Failed to load resource/ });
  test('nothing to read, or no connection: the title can be typed at once', async ({ phone }) => {
    await menu(phone, 'Scan').tap();
    await choosePhoto(phone.getByText('Choose a photo'), 'second-bookcase');
    await expect(phone.getByRole('button', { name: 'New photo' })).toBeVisible();
    await phone.getByRole('button', { name: 'Type the title' }).tap();
    await expect(typeBox(phone)).toBeFocused();

    await menu(phone, 'Scan').tap();
    await phone.route('**/api/lens*', (route) => route.abort());
    await choosePhoto(phone.getByText('Choose a photo'), 'in-the-shop');
    await expect(phone.getByRole('heading', { name: 'No connection' })).toBeVisible();
    await expect(phone.locator('.lens__next .button:not(.button--soft)')).toHaveText(['Type the title']);
    await phone.waitForTimeout(400); // the photo was chosen in this very spot: any faster is a double tap
    await phone.getByRole('button', { name: 'Type the title' }).tap();
    await expect(typeBox(phone)).toBeFocused();
    await typeBox(phone).fill('dune');
    await expect(phone.getByRole('article').filter({ hasText: 'You have it' })).toContainText('Study');

    // The photo was kept, and is read once there is a connection.
    await phone.unroute('**/api/lens*');
    await phone.getByRole('link', { name: 'Your photo has been read: look at it' }).tap({ timeout: 30_000 });
    await expect(phone.getByRole('article')).toHaveCount(2);
    await expect(phone.locator('.nav__lens .nav__badge--news')).toHaveCount(0);
  });
});

/** Where the title is typed, for whoever can't use the camera. */
const typeBox = (phone: Page) => phone.getByRole('searchbox', { name: 'Title, writer or ISBN' });

test('a title is typed: what we have is there at once, and what we don’t is looked up', async ({ phone }) => {
  const asked: string[] = [];
  phone.on('request', (r) => void (r.url().includes('/api/catalogue') && asked.push(r.url())));
  await menu(phone, 'Scan').tap();
  await phone.getByRole('link', { name: 'Type the title' }).tap();
  await expect(typeBox(phone)).toBeFocused();
  const answer = phone.getByRole('article');

  await typeBox(phone).fill('the hobbit');
  await expect(answer).toContainText('You have it');
  await expect(answer).toContainText('Study · left');
  await answer.getByRole('link', { name: 'Show me where' }).tap();
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the left');
  await phone.goBack();
  await expect(typeBox(phone)).toHaveValue('the hobbit');

  await typeBox(phone).fill('Children of Dune');
  await expect(answer).toContainText('Fills a gap in a series');
  await expect(answer).toContainText(/You have .*1 and 2/);
  await typeBox(phone).fill('Tolkien'); // a writer is no book: what is by him is a list, without a "You have it"
  await expect(phone.getByRole('list', { name: 'From your library' })).toContainText('The Hobbit');
  await expect(answer).toHaveCount(0);
  await typeBox(phone).fill('dune 3');
  await expect(answer).toContainText('No. 3 of Dune');
  await phone.waitForTimeout(1000);
  expect(asked).toEqual([]); // all of it was here

  await typeBox(phone).fill('Lolita');
  await expect(phone.getByText(/^Not among your \d+ books that have a name\./)).toBeVisible();
  await expect(answer).toContainText('Vladimir Nabokov');
  await expect(answer).toContainText(/Not (found )?in your library/);
  await answer.getByRole('button', { name: 'Wish list' }).tap();
  await expect(answer).toContainText('On your wish list');
  await answer.getByRole('button', { name: 'I bought it' }).tap();
  await phone.getByRole('dialog').getByRole('button', { name: 'Decide later' }).tap();
  await expect(answer).toContainText('You have it');
  expect(asked).toHaveLength(1);

  // One tap on Back is enough to be with the camera again, however much was typed.
  await phone.getByRole('button', { name: 'Back' }).tap();
  await expect(phone.getByText('Choose a photo')).toBeVisible();
});

test.describe('typed without a connection', () => {
  test.use({ forgiven: /Failed to load resource|ERR_/ });
  test('our own books are there, and the rest waits', async ({ phone }) => {
    await menu(phone, 'Scan').tap();
    await phone.getByRole('link', { name: 'Type the title' }).tap();
    await phone.context().setOffline(true);
    await typeBox(phone).fill('emma');
    await expect(phone.getByRole('article')).toContainText('You have it');
    await typeBox(phone).fill('Lolita');
    await expect(phone.getByText('No connection, so I can’t look up which book this is.')).toBeVisible();
    const plain = phone.getByRole('list', { name: 'As you typed it' }).getByRole('article');
    await plain.getByRole('button', { name: 'Wish list' }).tap();
    await expect(phone.getByRole('article')).toContainText('On your wish list');
    await phone.getByRole('article').getByRole('button', { name: 'Take it off the list' }).tap();
    await phone.context().setOffline(false);
    await expect(phone.getByRole('article')).toContainText('Vladimir Nabokov', { timeout: 30_000 });
  });
  test('after trouble it is one tap to try again', async ({ phone }) => {
    let asked = 0;
    await phone.route('**/api/catalogue*', (route) => (asked++ ? route.continue() : route.fulfill({ status: 502, json: { detail: 'The catalogue is away' } })));
    await menu(phone, 'Scan').tap();
    await phone.getByRole('link', { name: 'Type the title' }).tap();
    await typeBox(phone).fill('Lolita');
    await phone.getByRole('button', { name: 'Try again' }).tap();
    await expect(phone.getByRole('article')).toContainText('Vladimir Nabokov');
    await expect(phone.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    expect(asked).toBe(2);
  });
  test('asked for another book when there is none, it says so', async ({ phone }) => {
    await phone.route('**/api/catalogue*', (route) => route.fulfill({ json: [] }));
    await menu(phone, 'Scan').tap();
    await phone.getByRole('link', { name: 'Type the title' }).tap();
    await typeBox(phone).fill('hobb');
    await phone.getByRole('button', { name: 'It’s another book: look it up' }).tap();
    await expect(phone.getByText('I found no other book by that name.')).toBeVisible();
    await expect(phone.getByRole('list', { name: 'From your library' })).toContainText('The Hobbit');
  });
});

test('a number nobody knows: the front is photographed, and the next time the number is enough', async ({ phone }) => {
  const number = '9781485701156';
  await menu(phone, 'Scan').tap();
  await phone.getByRole('link', { name: 'Type the title' }).tap();
  await typeBox(phone).fill('978148570');
  await expect(phone.getByText('This one isn’t complete yet')).toBeVisible();
  await typeBox(phone).fill('978-1-4857-0115-6');
  await phone.getByRole('button', { name: 'Photograph the front' }).tap();
  await expect(phone.getByRole('heading', { name: 'Now the front cover' })).toBeVisible();
  await expect(phone.getByRole('main')).toContainText(`ISBN ${number} stays with it`);
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-hand');
  await expect(phone.getByRole('article')).toContainText('You have it');
  const { books } = await (await phone.request.post('/api/lens', { multipart: { isbn: number } })).json();
  expect(books[0].title).toBe('The Hobbit');
  await phone.goto(`/lens/type?q=${number}`);
  await expect(phone.getByRole('article')).toContainText('The Hobbit');
});

test('looking for a book: which way to go, and then which one it is', async ({ phone }) => {
  await openBook(phone, 'The Hobbit');
  await phone.getByRole('link', { name: 'Find it with the camera' }).tap();
  await expect(phone.getByRole('main')).toContainText('It should be in the Study');
  await choosePhoto(phone.getByText('Choose a photo'), 'right-shelf');
  await expect(phone.getByRole('heading', { name: 'Same height, to the left' })).toBeVisible();

  await choosePhoto(phone.getByRole('button', { name: 'Another shelf' }), 'left-shelf');
  await expect(phone.getByRole('heading', { name: 'There it is' })).toBeVisible();
  await expect(phone.getByRole('main')).toContainText('Between Dune and Emma');
  await expect(phone.locator('.pointer__line')).toBeInViewport({ ratio: 0.99 });
  await phone.getByRole('button', { name: 'Take it out' }).tap();
  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Off the shelf');
});

test('the librarian answers bit by bit, and the book it names can be opened', async ({ phone, request }) => {
  const question = `Dune was good. What now? I have ${Date.now()} minutes.`; // nobody else asks this
  await searchBox(phone).fill(question);
  await phone.getByRole('link', { name: 'Ask Nell' }).tap();
  const screen = phone.getByRole('main');
  await expect(screen).toContainText('the shorter book of the two.');
  await expect(screen).not.toContainText('It is called'); // it is still talking

  await request.post('/e2e/go-on', { data: { question } });
  await expect(screen).toContainText('It is called Dune Messiah and you have it at home.');
  await phone.getByRole('link', { name: 'Dune Messiah' }).tap();
  await expect(phone.getByRole('heading', { name: 'Dune Messiah', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Right section: far left');
});

test('of two copies the one that is in the photo is taken out', async ({ phone }) => {
  const { page, first, second } = await secondHobbit(phone);
  await phone.goto(`${page}?copy=${second}`);
  await phone.getByRole('link', { name: 'Find it with the camera' }).tap();
  await expect(phone.getByRole('main')).toContainText('It should be in the Study · right');
  await choosePhoto(phone.getByText('Choose a photo'), 'left-shelf');
  await phone.getByRole('button', { name: 'Take it out' }).tap();
  await expect(whereabouts(phone)).toContainText('Off the shelf');
  await expect(whereabouts(phone)).toContainText('Left section');
  await expect.poll(async () => Object.fromEntries((await atHome(phone, 'The Hobbit')).copies.map((c) => [c.id, c.status]))).toEqual({ [first]: 'out', [second]: 'on_shelf' });
});

test('a photo in which nothing can be read is not a no', async ({ phone }) => {
  await openBook(phone, 'The Hobbit');
  await phone.getByRole('link', { name: 'Find it with the camera' }).tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'second-bookcase');
  await expect(phone.getByRole('heading', { name: 'I couldn’t read this photo' })).toBeVisible();
  await expect(phone.getByRole('main')).toContainText('It should be in the Study · left');
});

test('when the photo does not tell which copy it is, the person does', async ({ phone }) => {
  const { page, first, second } = await secondHobbit(phone);
  await elsewhere(phone, { kind: 'lend', copy: second, to: 'Sannie' });
  await phone.goto(page);
  await phone.getByRole('link', { name: 'Find it with the camera' }).tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-hand');
  await phone.getByRole('button', { name: 'Which copy is it?' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Which copy is it?' });
  await expect(sheet.getByRole('button', { name: 'Left section' })).toBeVisible();
  expect(await misfits(phone)).toEqual([]);
  await sheet.getByRole('button', { name: 'Lent to Sannie' }).tap();
  await expect(whereabouts(phone)).toContainText('Right section');
  await expect.poll(async () => Object.fromEntries((await atHome(phone, 'The Hobbit')).copies.map((c) => [c.id, c.status]))).toEqual({ [first]: 'on_shelf', [second]: 'on_shelf' });
});

test('what was looked up is in the history of this person, and opens again with its photo', async ({ phone, partner }) => {
  await menu(phone, 'Scan').tap();
  await choosePhoto(phone.getByText('Choose a photo'), 'in-the-hand');
  await expect(phone.getByRole('article')).toContainText('You have it');
  await choosePhoto(phone.getByRole('button', { name: 'Next book' }), 'in-the-shop');
  await expect(phone.getByRole('article')).toHaveCount(2);
  await phone.getByRole('button', { name: 'Back to the camera' }).tap();
  await phone.getByRole('link', { name: 'Your history' }).tap();

  await expect(phone.getByRole('heading', { name: 'History', level: 1 })).toBeVisible();
  const pile = phone.getByRole('button', { name: /^(?!Remove).*and 2 more/ });
  await expect(pile).toContainText('3 books, 2 you don’t have');
  await expect(phone.getByRole('button', { name: /^(?!Remove).*The Hobbit/ })).toContainText('You have it');
  await expect(phone.getByRole('link', { name: /Shelf scan/ }).first()).toBeVisible();

  // Opened again: the photo, the books on it, and everything that can be done with them.
  await pile.tap();
  await expect(phone.locator('.shot img')).toBeVisible();
  await expect(phone.getByRole('article')).toHaveCount(2);
  await phone.getByRole('article').filter({ hasText: 'Piranesi' }).getByRole('button', { name: 'Wish list' }).tap();
  await expect(phone.getByRole('article').filter({ hasText: 'Piranesi' })).toContainText('On your wish list');
  await phone.goBack();
  await expect(pile).toBeVisible();

  await phone.getByRole('button', { name: /^Remove The Hobbit/ }).tap();
  await expect(phone.getByRole('button', { name: /The Hobbit/ })).toHaveCount(0);
  await phone.getByRole('button', { name: 'Undo' }).tap();
  await expect(phone.getByRole('button', { name: /^Remove The Hobbit/ })).toBeVisible();

  // The other person has a history of their own.
  await menu(partner, 'More').tap();
  await partner.getByRole('link', { name: /^History/ }).tap();
  await expect(partner.getByRole('link', { name: /Shelf scan/ }).first()).toBeVisible();
  await expect(partner.getByRole('button', { name: /^Remove/ })).toHaveCount(0);

  await phone.getByRole('button', { name: 'Delete all looked-up books' }).tap();
  await phone.getByRole('button', { name: 'Delete them' }).tap();
  await expect(phone.getByRole('button', { name: /^Remove/ })).toHaveCount(0);
});
