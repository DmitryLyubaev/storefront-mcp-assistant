import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function searchAndPropose(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Search with TensorPass' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Find a mug under $30' }).click();

  const match = page.getByRole('list', { name: 'Catalogue matches' });
  await expect(match.getByRole('listitem')).toHaveCount(1);
  await expect(match).toContainText('Fernline Travel Mug');
  await expect(match).toContainText('A$24.00');
  await expect(match).toContainText('4 in stock');

  await page.getByRole('button', { name: 'Ask to add' }).click();
  const confirmation = page.getByRole('group', { name: 'Confirm cart action' });
  await expect(confirmation).toContainText('Fernline Travel Mug');
  await expect(confirmation).toContainText('Quantity 1');
  await expect(confirmation).toContainText('A$24.00');
  return confirmation;
}

test('searches, confirms an item once, and replays the same request', async ({ page, browser }, testInfo) => {
  const confirmation = await searchAndPropose(page);
  const cart = page.getByRole('region', { name: 'Your cart' });
  await expect(cart).toContainText('Your cart is empty');

  await confirmation.getByRole('button', { name: 'Add to cart' }).click();
  await expect(cart).toContainText('1 item');
  await expect(cart).toContainText('Fernline Travel Mug');
  await expect(cart).toContainText('A$24.00');
  const receipt = page.getByRole('group', { name: 'Cart receipt' });
  await expect(receipt).toContainText('Fernline Travel Mug');
  await expect(receipt).toContainText('Quantity 1');
  await expect(receipt).toContainText('A$24.00');
  await expect(receipt).toContainText(/[a-f0-9]{8}-[a-f0-9-]{27}/);
  const originalReceipt = await receipt.innerText();

  await page.getByRole('button', { name: 'Retry same request' }).click();
  await expect(page.getByRole('log')).toContainText('Original receipt returned. Cart unchanged.');
  await expect(receipt).toHaveText(originalReceipt, { useInnerText: true });
  await expect(cart).toContainText('1 item');
  await expect(cart.getByRole('listitem')).toHaveCount(1);

  const viewport = page.viewportSize()!;
  const chatBox = (await page.getByRole('region', { name: 'Shopping assistant' }).boundingBox())!;
  const cartBox = (await cart.boundingBox())!;
  if (testInfo.project.name === 'narrow') {
    expect(cartBox.y).toBeGreaterThanOrEqual(chatBox.y + chatBox.height);
  } else {
    expect(cartBox.x).toBeGreaterThanOrEqual(chatBox.x + chatBox.width);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  console.log('Chromium ' + browser.version() + ' at ' + viewport.width + ' x ' + viewport.height);

  await page.reload();
  await expect(cart).toContainText('1 item');
});

test('cancels the proposal and keeps the cart empty', async ({ page }) => {
  const confirmation = await searchAndPropose(page);
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('log')).toContainText('Cancelled. Cart unchanged.');
  await expect(page.getByRole('region', { name: 'Your cart' })).toContainText('Your cart is empty');
  await expect(confirmation).toHaveCount(0);
});

test('can search again after stock prevents a confirmed addition', async ({ page, baseURL }) => {
  const request = page.request;
  const headers = { origin: baseURL! };
  expect((await request.get('/api/storefront')).ok()).toBe(true);
  for (let item = 0; item < 4; item++) {
    const response = await request.post('/api/chat', {
      headers,
      data: { message: 'Add one Fernline Travel Mug' },
    });
    const { proposal } = await response.json();
    const confirmation = await request.post('/api/cart-action', {
      headers,
      data: { actionId: proposal.actionId, decision: 'confirm' },
    });
    expect(confirmation.ok()).toBe(true);
  }

  const proposal = await searchAndPropose(page);
  await proposal.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByRole('log').getByRole('alert')).toContainText('availability changed');
  await expect(page.getByRole('region', { name: 'Your cart' })).toContainText('4 items');
  const message = page.getByRole('textbox', { name: 'Message' });
  await expect(message).toBeEnabled();
  await message.fill('Show me an in-stock notebook under A$20');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('list', { name: 'Catalogue matches' }).last()).toContainText('Quiet Ridge Notebook');
});
