import { expect, menu, openAfresh, openBook, remembered, searchBox, test, whereabouts } from './house';

test('a book is found in spite of a typing mistake, with the place where it stands', async ({ phone }) => {
  await searchBox(phone).fill('hobit');
  const hit = phone.locator('.results').getByRole('link', { name: 'The Hobbit' });
  await expect(hit).toContainText('Study · left');
  await hit.tap();

  await expect(phone.getByRole('heading', { name: 'The Hobbit', level: 1 })).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Study, Tall bookcase');
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the left');
  const picture = whereabouts(phone).getByRole('img', { name: 'The Hobbit on the shelf' });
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
  await phone.getByRole('button', { name: 'Lend' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Who is borrowing it?' });
  await sheet.getByRole('textbox', { name: 'Name' }).fill('The neighbours');
  await sheet.getByRole('button', { name: 'Lend' }).tap();
  await expect(whereabouts(phone)).toContainText('Lent to The neighbours, today');

  await menu(phone, 'More').tap();
  await phone.getByRole('link', { name: 'Off the shelves' }).tap();
  const lent = phone.getByRole('link', { name: 'Saturday' });
  await expect(lent).toContainText('Lent to The neighbours, today');
  await lent.tap();
  await phone.getByRole('button', { name: "It's back" }).tap();
  await expect(whereabouts(phone)).toContainText('Right section: 2nd from the left');
  await expect(phone.getByText('Lent to')).toHaveCount(0);

  await phone.goto('/lent');
  await expect(phone.getByRole('heading', { name: 'Everything is where it belongs' })).toBeVisible();
  await expect.poll(() => remembered(phone, 'Saturday')).toEqual(['placed', 'lent', 'returned']);
});

test('a book that was moved is found in its new place', async ({ phone }) => {
  await openBook(phone, 'Emma');
  await phone.getByRole('button', { name: 'Move' }).tap();
  const sheet = phone.getByRole('dialog', { name: 'Where does it stand now?' });
  await sheet.getByRole('button', { name: 'right section', exact: true }).tap();
  await sheet.getByRole('button', { name: 'Right section', exact: true }).tap();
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
  await sheet.getByRole('button', { name: 'Right section', exact: true }).tap();
  await phone.getByRole('status').getByRole('button', { name: 'Undo' }).tap();
  await expect.poll(() => remembered(phone, 'Emma')).toEqual(['placed', 'moved', 'undone']);
  await expect(whereabouts(phone)).toContainText('Left section: 2nd from the right');
  await expect(whereabouts(phone).getByRole('img', { name: 'Emma on the shelf' })).toBeVisible();
});

test('a rating is still there when the app is opened again', async ({ phone }) => {
  await openBook(phone, 'Dune');
  const star = (n: string) => phone.getByRole('group', { name: 'Your rating' }).getByRole('button', { name: n });
  await Promise.all([phone.waitForResponse('**/api/ops'), star('4 stars').tap()]);
  await expect(star('4 stars')).toHaveAttribute('aria-pressed', 'true');
  await openAfresh(phone);
  await expect(star('4 stars')).toHaveAttribute('aria-pressed', 'true');
  await expect(star('5 stars')).toHaveAttribute('aria-pressed', 'false');
});
