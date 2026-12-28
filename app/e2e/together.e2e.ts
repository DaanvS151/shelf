import { expect, openBook, test, whereabouts } from './house';

test('what one person does, the other sees on coming back to the app', async ({ phone, partner }) => {
  await openBook(partner, 'Dune');
  await openBook(phone, 'Dune');
  await phone.getByRole('group', { name: 'Have you read it?' }).getByRole('button', { name: 'Read', exact: true }).tap();
  await phone.getByRole('group', { name: 'Your rating' }).getByRole('button', { name: '4 stars' }).tap();
  await phone.getByRole('button', { name: 'I took it out' }).tap();
  await expect(whereabouts(phone)).toContainText('Belongs in the study');
  await expect(whereabouts(partner)).not.toContainText('Belongs in the');

  await expect
    .poll(async () => {
      await partner.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // the app is looked at again
      return whereabouts(partner).textContent();
    })
    .toContain('Belongs in the study');
  await expect(partner.getByText('Owner has read it and gave it 4 stars')).toBeVisible();
  await partner.getByRole('button', { name: 'Stars, notes and more' }).tap();
  await expect(partner.getByRole('group', { name: 'Your rating' }).getByRole('button', { name: '4 stars' })).toHaveAttribute('aria-pressed', 'false');
});

test('books that come in at the same moment share their author', async ({ phone }) => {
  const author = `Ali ${Date.now()}`; // nobody has a book by them yet
  const add = (title: string) => {
    const op = { kind: 'add_book', id: crypto.randomUUID(), at: new Date().toISOString(), book: { source: 'manual', title, authors: [author] } };
    return phone.request.post('/api/ops', { data: { ops: [op] } });
  };
  for (const answer of await Promise.all(['Autumn', 'Winter', 'Spring', 'Summer'].map(add))) expect((await answer.json()).results[0].ok).toBe(true);
  await openBook(phone, 'Winter');
  await phone.getByRole('link', { name: author }).tap();
  await expect(phone.getByRole('heading', { name: author })).toBeVisible();
  await expect(phone.getByRole('heading', { name: '4 books on your shelves' })).toBeVisible({ timeout: 5000 });
});
