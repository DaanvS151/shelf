import { choosePhoto, expect, menu, openAfresh, openBook, searchBox, test, whereabouts } from './house';

test('a photo of a book in the hand: we have it, and there it stands', async ({ phone }) => {
  await menu(phone, 'Lens: show me a book').tap();
  await choosePhoto(phone.getByLabel('Choose a photo'), 'in-the-hand');
  const answer = phone.getByRole('article');
  await expect(answer).toContainText('You have it');
  await expect(answer).toContainText('Study · left');
  await answer.getByRole('link', { name: 'Show me where' }).tap();
  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the left');
});

test('a shelf in a shop: what fills a gap, what is new, what is at home already', async ({ phone }) => {
  await menu(phone, 'Lens: show me a book').tap();
  await choosePhoto(phone.getByLabel('Choose a photo'), 'in-the-shop');
  await expect(phone.getByRole('heading', { name: '3 books, 1 of them yours' })).toBeVisible();
  const answers = phone.getByRole('article');
  await expect(answers.nth(0)).toContainText('Fills a gap');
  await expect(answers.nth(0)).toContainText('Children of Dune');
  await expect(answers.nth(0)).toContainText(/You have .*1 and 2/);
  await expect(answers.nth(1)).toContainText('Not in your library');
  await expect(answers.nth(1)).toContainText('Piranesi');
  await expect(answers.nth(2)).toContainText('You have it');

  await answers.nth(1).getByRole('button', { name: 'I bought it' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Where will it stand?' });
  await sheet.getByRole('button', { name: 'right section', exact: true }).tap();
  await sheet.getByRole('button', { name: 'Right section', exact: true }).tap();
  await expect(answers.nth(1)).toContainText('Now in your library');
  await openAfresh(phone);
  await openBook(phone, 'Piranesi');
  await expect(whereabouts(phone)).toContainText('Right section');
});

test('looking for a book: which way to go, and then which one it is', async ({ phone }) => {
  await openBook(phone, 'The Hobbit');
  await phone.getByRole('link', { name: 'Find it with the camera' }).tap();
  await expect(phone.getByRole('main')).toContainText('It should be in the Study');
  await choosePhoto(phone.getByLabel('Choose a photo'), 'right-shelf');
  await expect(phone.getByRole('heading', { name: 'Same height, to the left' })).toBeVisible();

  await phone.getByRole('button', { name: 'Another shelf' }).tap();
  await choosePhoto(phone.getByLabel('Choose a photo'), 'left-shelf');
  await expect(phone.getByRole('heading', { name: 'There it is' })).toBeVisible();
  await expect(phone.getByRole('main')).toContainText('Between Dune and Emma');
  await expect(phone.locator('.pointer__line')).toBeInViewport({ ratio: 1 });
  await phone.getByRole('button', { name: 'Take it out' }).tap();
  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Off the shelf');
});

test('the librarian answers bit by bit, and the book it names can be opened', async ({ phone, request }) => {
  const question = `Dune was good. What now? I have ${Date.now()} minutes.`; // nobody else asks this
  await searchBox(phone).fill(question);
  await phone.getByRole('link', { name: 'Ask about it' }).tap();
  const screen = phone.getByRole('main');
  await expect(screen).toContainText('the shorter book of the two.');
  await expect(screen).not.toContainText('It is called'); // it is still talking

  await request.post('/e2e/go-on', { data: { question } });
  await expect(screen).toContainText('It is called Dune Messiah and you have it at home.');
  await phone.getByRole('link', { name: 'Dune Messiah' }).tap();
  await expect(phone.getByRole('heading', { name: 'Dune Messiah', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Right section: far left');
});
