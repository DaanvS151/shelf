import { expect, searchBox, test } from './house';

// Until somebody is signed in the library stays shut, and the browser writes that in its log.
test.use({ forgiven: /401 \(Unauthorized\)|403 \(Forbidden\)/ });

test('a new phone comes in with a link, and stays signed in', async ({ page, house }) => {
  await page.goto(house.links.Owner);
  await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible();
  await page.getByLabel('Name of this phone').fill('Kitchen phone');
  await page.getByRole('button', { name: 'Open the library' }).tap();
  await expect(searchBox(page)).toBeVisible();
  await page.goto('/more');
  await expect(page.getByText(/You are Owner\./)).toBeVisible();

  await page.goto('/people');
  await expect(page.getByText('Kitchen phone')).toBeVisible();
});

test('the owner adds a phone for the other person, and its link lets in one phone only', async ({ phone, browser }) => {
  await phone.goto('/people');
  const partner = phone.locator('.section', { has: phone.getByRole('heading', { name: 'Partner' }) });
  await partner.getByRole('button', { name: 'Add a phone' }).tap();
  const link = await phone.getByRole('dialog', { name: 'A phone for Partner' }).locator('code').innerText();
  const join = async () => {
    const page = await (await browser.newContext()).newPage();
    await page.goto(link);
    await page.getByRole('button', { name: 'Open the library' }).tap();
    return page;
  };

  const theirs = await join();
  await expect(searchBox(theirs)).toBeVisible();
  await theirs.goto('/more');
  await expect(theirs.getByText(/You are Partner\./)).toBeVisible();
  await theirs.context().close();

  const stranger = await join();
  await expect(stranger.getByText('This link has been used or has expired')).toBeVisible();
  await stranger.goto('/');
  await expect(stranger.getByRole('textbox', { name: 'Link' })).toBeVisible();
  await expect(searchBox(stranger)).toHaveCount(0);
  await stranger.context().close();
});

test('a phone that got lost is signed out, and shows nothing of the library any more', async ({ phone, partner }) => {
  await phone.goto('/people');
  const theirs = phone.locator('.section', { has: phone.getByRole('heading', { name: 'Partner' }) });
  await theirs.getByRole('button', { name: 'Sign out Test phone' }).tap();
  await phone.getByRole('dialog', { name: 'Sign out Test phone?' }).getByRole('button', { name: 'Sign it out' }).tap();
  await expect(theirs.getByText('No phone signed in yet')).toBeVisible();

  await partner.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // somebody finds it
  await expect(partner.getByRole('textbox', { name: 'Link' })).toBeVisible();
  await partner.reload();
  await expect(partner.getByRole('textbox', { name: 'Link' })).toBeVisible();
  await expect(searchBox(partner)).toHaveCount(0);
});
