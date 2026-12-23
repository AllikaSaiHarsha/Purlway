import { expect, test } from '@playwright/test';

function uniqueId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

async function register(page, username) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Purlway' })).toBeVisible();
  await page.getByRole('button', { name: 'Register' }).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill('e2e-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your rooms', exact: true })).toBeVisible();
  await expect(page.getByText(`Welcome back, ${username}.`)).toBeVisible();
}

test('a new member sends a message, quotes it and opens a shared image', async ({ page, isMobile }) => {
  const id = uniqueId();
  const username = `e2e${id}`;
  const room = `e2e-${id}`;
  const message = `A realtime message ${id}`;

  await register(page, username);
  await page.getByRole('button', { name: 'Create or join' }).click();
  await page.getByLabel('New room name').fill(room);
  await page.getByLabel('New room password').fill('room-password-123');
  await page.getByRole('button', { name: 'Create room' }).click();

  await expect(page.getByRole('heading', { name: room, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: `Welcome to #${room}` })).toBeVisible();
  const messages = page.getByRole('log', { name: `Messages in #${room}` });
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill(message);
  if (isMobile) {
    await page.getByRole('button', { name: 'Send' }).click();
  } else {
    await composer.press('Enter');
  }
  await expect(messages.getByText(message)).toBeVisible();
  await expect(composer).toHaveValue('');

  const original = messages.getByRole('article').filter({ hasText: message });
  if (isMobile) await original.getByRole('button', { name: /Message actions for/ }).click();
  else await original.hover();
  await page.getByRole('button', { name: 'Quote reply' }).click();
  const image = new URL('/dusk.svg', page.url());
  await composer.fill(`Here's the cover.\n\n![Poster](${image})`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const reply = messages.getByRole('article').filter({ hasText: "Here's the cover." });
  await expect(reply.locator('blockquote')).toContainText(message);
  await expect(reply.getByRole('img', { name: 'Poster' })).toHaveCount(0);
  await reply.getByRole('button', { name: /Load image from/ }).click();
  const enlarge = reply.getByRole('button', { name: 'Enlarge Poster' });
  await expect(enlarge.locator('img')).toBeVisible();
  await enlarge.click();
  const viewer = page.getByRole('dialog', { name: 'Poster' });
  await expect(viewer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(enlarge).toBeFocused();
});

test('a registered session resumes and the command palette opens and closes by keyboard', async ({ page }) => {
  const username = `e2e${uniqueId()}`;

  await register(page, username);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your rooms', exact: true })).toBeVisible();
  await expect(page.getByText(`Welcome back, ${username}.`)).toBeVisible();

  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await expect(palette).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(palette).toBeHidden();
});

test('room drafts retain a cancellable quote and survive a directory round trip', async ({ page, isMobile }) => {
  const id = uniqueId();
  await register(page, 'pin' + id);
  const room = 'draft-' + id;
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Create or join').click();
  await page.getByLabel('New room name').fill(room);
  await page.getByLabel('New room password').fill('room-password-123');
  await button('Create room').click();
  await button('Pin #' + room).click();
  await expect(button('Pin #' + room)).toHaveAttribute('aria-pressed', 'true');

  const entry = page.getByRole('textbox', { name: 'Message', exact: true });
  await entry.fill('Can we use the blue cover?');
  await button('Send').click();
  const first = page.getByRole('article').filter({ hasText: 'Can we use the blue cover?' });
  await expect(first).toBeVisible();
  if (isMobile) await first.getByRole('button', { name: /Message actions for/ }).click();
  else await first.hover();
  await button('Quote reply').click();
  await expect(entry).toBeFocused();
  await entry.fill('Yes, please.');
  if (isMobile) await button('Back to rooms').click();
  await page.getByRole('navigation', { name: 'Your rooms' }).getByRole('button', { name: 'general' }).click();
  await expect(page.getByRole('heading', { name: 'general', exact: true })).toBeVisible();
  await expect(entry).toHaveValue('');
  if (isMobile) await button('Back to rooms').click();
  await button('Room directory').click();
  await button('Drafts').click();
  await expect(button('general')).toBeHidden();
  await button(room + ' Draft').click();
  await expect(entry).toHaveValue('Yes, please.');
  await button('Cancel reply').click();
  await expect(entry).toHaveValue('Yes, please.');
  await button('Insert emoji').click();
  await button('Insert 👍').click();
  await expect(entry).toHaveValue('Yes, please.👍');
  await button('Send').click();
  await expect(page.getByRole('log').getByText('Yes, please.👍')).toBeVisible();
});

test('a reaction, search and Catch up lead back to the original message', async ({ page, isMobile }) => {
  const id = uniqueId();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await register(page, 'msg' + id);
  const button = name => page.getByRole('button', { name, exact: true });
  await button('general').click();
  const entry = page.getByRole('textbox', { name: 'Message', exact: true });
  const text = 'The spine is 8 mm ' + id;
  await entry.fill(text);
  await button('Send').click();
  const row = page.getByRole('article').filter({ hasText: text });
  await expect(row).toBeVisible();
  if (isMobile) {
    await row.getByRole('button', { name: /Message actions for/ }).click();
    await button('Add reaction').click();
  } else {
    await row.hover();
    await row.getByRole('button', { name: 'Add reaction', exact: true }).click();
  }
  await button('React 🎉').click();
  await expect(row.getByRole('button', { name: /🎉 by/ })).toHaveAttribute('aria-pressed', 'true');
  await button('Find in recent messages').click();
  await page.getByRole('searchbox').fill(id);
  await expect(page.getByRole('search').getByRole('status')).toHaveText('1 / 1');
  await button('Close search').click();

  await button('Catch me up').click();
  const panel = page.getByRole(isMobile ? 'dialog' : 'complementary', { name: 'Catch me up' });
  await expect(panel).toBeVisible();
  expect(await panel.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
  await panel.getByRole('button', { name: 'You', exact: true }).click();
  await expect(panel.getByRole('gridcell')).toHaveCount(84);
  await panel.getByRole('button', { name: new RegExp('Jump to message.*' + id) }).click();
  await expect(row).toBeFocused();
  if (isMobile) await expect(panel).toBeHidden();
  else {
    await expect(panel).toBeVisible();
    await button('Close catch up').click();
    await expect(button('Catch me up')).toBeFocused();
  }
  await expect(page.getByRole('log')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
