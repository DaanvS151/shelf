import type { Locator, Page } from '@playwright/test';
import { atHome, expect, menu, test } from './house';
import { misfits } from './misfits';

/** The librarians say what the test wants, one answer to a question; without `end` the line drops. */
async function answers(page: Page, ...said: { text: string; end?: false; loan?: { book: string; to?: string }; more?: object[] }[]) {
  await page.route('**/api/ask', (route) => {
    const { text, end, loan, more = [] } = said.shift()!;
    const events = [{ text }, ...(loan ? [{ loan }] : []), ...more, ...(end === false ? [] : [{ books: [], done: true }])];
    return route.fulfill({ contentType: 'application/x-ndjson', body: events.map((e) => `${JSON.stringify(e)}\n`).join('') });
  });
}

async function talkTo(page: Page, ...who: string[]) {
  await page.evaluate((keys) => localStorage.setItem('company', keys), who.join(','));
  await page.goto('/ask');
}

async function ask(page: Page, question: string) {
  const field = page.getByRole('textbox', { name: 'Your question' });
  await field.fill(question);
  await field.press('Enter');
}

test('a long answer never pushes the question out of sight', async ({ phone }) => {
  await answers(phone, { text: 'It goes on and on, and then it goes on some more. '.repeat(60) });
  await talkTo(phone, 'gandalf');
  await ask(phone, 'Is it a long story?');
  await expect(phone.locator('.said')).toContainText('some more');
  await expect(phone.locator('.mine')).toBeInViewport({ ratio: 1 });
  const [top, question] = await Promise.all([phone.locator('.chat__top').boundingBox(), phone.locator('.mine').boundingBox()]);
  expect(question!.y).toBeGreaterThanOrEqual(top!.y + top!.height); // and not under the name either
});

test('an answer that broke off can be asked for again', async ({ phone }) => {
  await answers(phone, { text: 'The blue room, on the', end: false }, { text: 'The blue room, on the top shelf.' });
  await talkTo(phone, 'nell');
  await ask(phone, 'Where is Dune?');
  await expect(phone.getByRole('main')).toContainText('The answer stopped halfway.');
  await phone.getByRole('button', { name: 'Ask again' }).tap();
  await expect(phone.locator('.said')).toHaveText(/on the top shelf\./);
  await expect(phone.locator('.mine')).toHaveCount(1);
  await expect(phone.getByRole('button', { name: 'Ask again' })).toBeHidden();
});

test('a loan they tell about is noted with one tap, and can be taken back', async ({ phone }) => {
  const { work } = await atHome(phone, 'Emma');
  await answers(phone, { text: 'Emma. Brave of you.', loan: { book: work.id, to: 'maria' } });
  await talkTo(phone, 'nell');
  await ask(phone, 'I lent Emma to Maria');
  const lend = phone.getByRole('button', { name: 'Lend Emma to Maria' });
  await expect(lend).toBeVisible();
  expect((await atHome(phone, 'Emma')).copies[0].status).toBe('on_shelf'); // not before the tap
  await lend.tap();
  await expect(phone.locator('.wished')).toContainText('Lent to Maria');
  await expect.poll(async () => (await atHome(phone, 'Emma')).copies[0].loan?.to).toBe('Maria');
  await phone.getByRole('button', { name: 'Undo' }).tap();
  await expect(lend).toBeVisible();
});

test('what they tell about themselves is noted once, and can be taken back', async ({ phone }) => {
  const { work } = await atHome(phone, 'Emma');
  await answers(phone, { text: 'Then Emma did its work.', more: [{ remember: 'likes short books' }, { mark: { book: work.id, as: 'loved' } }] }, { text: 'Half an ans', more: [{ remember: 'Reads in bed' }], end: false });
  await talkTo(phone, 'nell');
  await ask(phone, 'I like short books, and I loved Emma');
  const noted = phone.locator('.noted');
  await expect(noted).toContainText('Noted: likes short books');
  await expect(noted).toContainText('Noted: you loved Emma');
  await expect(noted).toContainText('You can see and change this under Settings.');
  const known = async () => (await atHome(phone, 'Emma')).library.memories ?? [];
  const emma = async () => (await atHome(phone, 'Emma')).library.states.find((s) => s.work === work.id);
  await expect.poll(known).toMatchObject([{ text: 'Likes short books', by: 'nell' }]);
  await expect.poll(emma).toMatchObject({ status: 'read', rating: 5 });
  await phone.getByRole('button', { name: 'Undo: you loved Emma' }).tap();
  await expect(noted).toContainText('Forgotten: you loved Emma');
  await expect.poll(async () => (await emma())?.rating).toBeUndefined();
  await phone.reload();
  await expect(noted).toContainText('Noted: likes short books'); // still there, and not noted again
  await ask(phone, 'And I read in bed');
  await expect(phone.getByRole('main')).toContainText('The answer stopped halfway.');
  expect(await known()).toHaveLength(1);
  await noted.getByRole('link', { name: 'likes short books' }).tap();
  await expect(phone.getByRole('heading', { name: 'What your librarians know' })).toBeVisible();
});

test('you can see, change, remove and write down what the librarians know', async ({ phone }) => {
  await phone.goto('/more');
  await phone.getByRole('link', { name: 'What they know about you' }).tap();
  const facts = phone.getByRole('list', { name: 'What they know' }).getByRole('listitem');
  await expect(phone.getByRole('main')).toContainText('Nothing yet.');
  const line = phone.getByRole('textbox', { name: 'Tell them something about you' });
  for (const text of ['Reads in bed', 'Likes long books']) {
    await line.fill(text);
    await phone.getByRole('button', { name: 'Add' }).tap();
    await expect(line).toHaveValue('');
  }
  await expect(facts).toHaveText([/^Likes long booksWritten by you, today/, /^Reads in bed/]);
  // What is half typed is there again, also after a tap on the tab.
  await line.fill('Not after ten');
  await menu(phone, 'Librarian').tap();
  await expect(line).toHaveCount(0);
  await phone.goBack();
  await expect(line).toHaveValue('Not after ten');
  await line.fill('reads in bed.');
  await line.press('Enter');
  await expect(phone.getByRole('alert')).toHaveText('They know that already');
  await phone.getByRole('button', { name: 'Change: Likes long books' }).tap();
  await phone.getByRole('textbox', { name: 'Change the words' }).fill('Likes short books');
  await phone.getByRole('button', { name: 'Save' }).tap();
  await expect(facts.first()).toContainText('Likes short books');
  await phone.getByRole('button', { name: 'Remove: Reads in bed' }).tap();
  await expect(facts).toHaveCount(1);
  await phone.getByRole('button', { name: 'Undo' }).tap();
  await expect(facts).toHaveCount(2);
  await phone.reload();
  await expect(facts).toHaveText([/^Likes short books/, /^Reads in bed/]);
});

test('every chat is in one list: to read, go on with, search and throw away', async ({ phone }) => {
  await answers(phone, { text: 'Not very.' }, { text: 'Shorter than you think.' });
  await talkTo(phone, 'nell');
  await ask(phone, 'Is Dune scary?');
  await expect(phone.locator('.said')).toContainText('Not very.');
  await phone.getByRole('button', { name: 'New chat' }).tap();
  await expect(phone.getByRole('region', { name: 'Earlier chats' })).toContainText('Is Dune scary?');
  await phone.waitForTimeout(600); // the button now stands where "New chat" was: any faster is a double tap
  await phone.getByRole('link', { name: 'All your chats' }).tap();
  const today = phone.getByRole('region', { name: 'Today' });
  await today.getByRole('button', { name: /^Is Dune scary/ }).tap();
  await expect(phone.locator('.said')).toContainText('Not very.');
  const sent = phone.waitForRequest('**/api/ask');
  await ask(phone, 'And long?');
  expect((await sent).postData()).toContain('Not very.'); // so they know what was said
  await expect(phone.locator('.said').last()).toContainText('Shorter than you think.');
  await phone.getByRole('link', { name: 'All your chats' }).tap();
  await expect(today.getByRole('listitem')).toHaveCount(1);
  expect(await misfits(phone)).toEqual([]);
  await today.getByRole('button', { name: /^Delete the chat/ }).tap();
  await expect(phone.getByRole('heading', { name: 'No chats yet' })).toBeVisible();
  await phone.getByRole('button', { name: 'Undo' }).tap();
  await expect(today).toContainText('Is Dune scary?');
});

test.describe('in the book club', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('one answers, and another who has something to say to that joins in', async ({ phone }) => {
    await answers(phone, { text: 'It is dull.' });
    const replies = ['It depends on who is asking.', ''];
    await phone.route('**/api/club', (route) => route.fulfill({ json: { say: replies.shift() ?? '', wants: 4 } }));
    await talkTo(phone, 'vimes', 'granny');
    await ask(phone, 'Vimes, is it any good?');
    await expect(phone.locator('.said').first()).toContainText('It is dull.');
    await expect(phone.locator('.said').last()).toContainText('It depends on who is asking.');
    await expect(phone.locator('.said--soon')).toHaveCount(0);
    await expect(phone.locator('.said')).toHaveCount(2);
  });

  test('a question for one of them doesn’t need the others', async ({ phone }) => {
    await answers(phone, { text: 'In the study.' });
    await phone.route('**/api/club', (route) => route.fulfill({ json: { say: '', wants: 0 } }));
    await talkTo(phone, 'vimes', 'granny');
    await ask(phone, 'Granny, where is Dune?');
    await expect(phone.locator('.said').last()).toContainText('In the study.');
    await expect(phone.locator('.said')).toHaveCount(1);
  });
});

test('the screen stays on while they talk, and no longer', async ({ phone }) => {
  await phone.addInitScript(() => {
    let locks = 0;
    const show = () => void (document.documentElement.dataset.locks = String(locks));
    const request = async () => (locks++, show(), { release: async () => (locks--, show()) });
    Object.defineProperty(navigator, 'wakeLock', { value: { request } });
    // A phone that hears nothing until it is told to stop.
    const Silent = class {
      onend?: () => void;
      start() {}
      stop() {}
      abort() {}
    };
    Object.assign(window, { SpeechRecognition: Silent, webkitSpeechRecognition: Silent });
  });
  await talkTo(phone, 'nell');
  const page = phone.locator('html');
  await phone.getByRole('button', { name: 'Ask aloud' }).tap();
  await expect(page).toHaveAttribute('data-locks', '1');
  await phone.getByRole('button', { name: 'Listening' }).tap();
  await expect(page).toHaveAttribute('data-locks', '0');
  await expect(phone.getByText('I didn’t hear anything.')).toBeVisible();

  // Back stops the listening, and nothing else.
  await phone.getByRole('button', { name: 'Ask aloud' }).tap();
  await expect(page).toHaveAttribute('data-locks', '1');
  await phone.goBack();
  await expect(page).toHaveAttribute('data-locks', '0');
  await expect(phone).toHaveURL(/\/ask/);
  await expect(phone.locator('.mine')).toHaveCount(0);
});

test('holding the librarian in the menu is for choosing who answers, and how you talk', async ({ phone }) => {
  await phone.evaluate(() => localStorage.removeItem('company'));
  const librarian = phone.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Librarian' });
  const hold = async (link: Locator) => {
    const { x, y, width, height } = (await link.boundingBox())!;
    const finger = await phone.context().newCDPSession(phone);
    const touchPoints = [{ x: x + width / 2, y: y + height / 2 }];
    await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
    await expect(phone.getByRole('dialog', { name: 'Who do you want to talk to?' })).toBeVisible();
    await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await hold(librarian);
  const sheet = phone.getByRole('dialog', { name: 'Who do you want to talk to?' });
  await phone.waitForTimeout(700); // letting go of it changes nothing
  await expect(sheet).toBeVisible();
  await expect(phone).not.toHaveURL(/ask/);
  await sheet.getByRole('button', { name: 'The book club', exact: true }).tap();
  await expect(sheet.getByRole('button', { name: 'Sam Vimes' })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: 'Hercule Poirot' }).tap();
  await expect(sheet.getByText(/^Tap somebody to add or remove them/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Talk to the book club' }).tap();
  await expect(phone).toHaveURL(/\/ask$/);
  await expect(phone.getByRole('heading', { name: 'The book club', exact: true })).toBeVisible();

  // From the top of the talk the same sheet opens.
  await phone.getByRole('button', { name: /^The book club/ }).tap();
  await sheet.getByRole('button', { name: 'One librarian' }).tap();
  await sheet.getByRole('button', { name: 'Jo March' }).tap();
  await phone.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(phone.getByRole('heading', { name: 'Jo March', level: 1 })).toBeVisible();
});

test('where the page has no microphone, voice goes by the one on the keyboard, and the answer is said aloud', async ({ phone }) => {
  await phone.addInitScript(() => {
    for (const ears of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, ears, { value: undefined });
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined });
  });
  await talkTo(phone, 'nell');
  await phone.getByRole('button', { name: 'Nell Your librarian' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Who do you want to talk to?' });
  await sheet.getByRole('button', { name: 'Voice' }).tap();
  await expect(sheet.getByRole('button', { name: 'Voice' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByText(/microphone key on your phone’s keyboard/)).toBeVisible();
  await sheet.getByRole('button', { name: /^Talk to/ }).tap();
  await phone.getByRole('button', { name: 'Tap to talk' }).tap();
  const field = phone.getByRole('textbox', { name: 'Your question' });
  await expect(field).toBeFocused();
  await answers(phone, { text: 'Read *Emma* first.' });
  await field.fill('What shall I read?');
  await field.press('Enter');
  await expect(phone.getByText('first.')).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Tap to ask more' })).toBeVisible({ timeout: 20_000 }); // it stays with voice
  await phone.getByRole('button', { name: 'Type instead' }).tap();
  await expect(field).toBeFocused();
});

test('everybody in the picture of the club can be tapped, and is asked by name', async ({ phone }) => {
  await phone.addInitScript(() => localStorage.setItem('company', 'vimes,gandalf,atticus,poirot,granny,nemo'));
  await phone.goto('/ask');
  const field = phone.getByRole('textbox', { name: 'Your question' });
  for (const [name, called] of [
    ['Sam Vimes', 'Vimes'],
    ['Granny Weatherwax', 'Granny'],
  ]) {
    await phone.getByRole('button', { name: `Ask ${name}` }).tap();
    await expect(field).toHaveValue(new RegExp(`^${called},`));
    await field.fill('');
    await field.blur();
  }
});
