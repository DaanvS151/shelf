import type { Page } from '@playwright/test';
import { expect, test } from './house';

/** The librarians say what the test wants, one answer to a question; without `end` the line drops. */
async function answers(page: Page, ...said: { text: string; end?: false }[]) {
  await page.route('**/api/ask', (route) => {
    const { text, end } = said.shift()!;
    const events = [{ text }, ...(end === false ? [] : [{ books: [], done: true }])];
    return route.fulfill({ contentType: 'application/x-ndjson', body: events.map((e) => `${JSON.stringify(e)}\n`).join('') });
  });
}

async function talkTo(page: Page, ...who: string[]) {
  await page.evaluate((keys) => localStorage.setItem('librarian', keys), who.join(','));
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
  await expect(phone.getByRole('main')).toContainText('The answer broke off halfway.');
  await phone.getByRole('button', { name: 'Try again' }).tap();
  await expect(phone.locator('.said')).toHaveText(/on the top shelf\./);
  await expect(phone.locator('.mine')).toHaveCount(1);
  await expect(phone.getByRole('button', { name: 'Try again' })).toBeHidden();
});

test.describe('in the book club', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('the second one takes a moment before joining in', async ({ phone }) => {
    await answers(phone, { text: 'Vimes: No.\nGranny: That depends on who is asking.' });
    await talkTo(phone, 'vimes', 'granny');
    await ask(phone, 'Is it any good?');
    await expect(phone.getByLabel('Granny is about to speak')).toBeVisible();
    await expect(phone.locator('.said').first()).toContainText('No.');
    await expect(phone.locator('.said').last()).toContainText('That depends on who is asking.');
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
});
