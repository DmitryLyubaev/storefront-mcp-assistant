import { expect, test } from '@playwright/test';
import type { WalletChatParams, WalletProvider } from '@tensorpass/aiconnect';

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (route) => {
    return new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort();
  });
});

test('opens the optional panel and returns to the offline assistant without a wallet', async ({ page }) => {
  await page.goto('/');
  const panel = page.getByRole('region', { name: 'TensorPass catalogue' });
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: 'Search with TensorPass' }).click();
  await expect(panel.getByText('AI Wallet is required for TensorPass search.')).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Get AI Wallet' })).toHaveAttribute('href', /^https:\/\//);
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  const box = (await panel.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  await panel.getByRole('button', { name: 'Close TensorPass' }).click();
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Find a mug under $30' }).click();
  await expect(page.getByRole('list', { name: 'Catalogue matches' })).toContainText('Fernline Travel Mug');
});

test('renders facts from multiple MCP searches and handles a missing budget', async ({ page }) => {
  await page.addInitScript(() => {
    const wallet: WalletProvider = {
      isAIWallet: true,
      host: 'extension',
      onLink: () => () => {},
      async request(method, value) {
        if (method === 'status') return { connected: false };
        if (method === 'connect') return { connected: true, providerName: 'Scripted provider', model: 'catalogue-test' };
        if (method !== 'chat') throw new Error('Unexpected wallet request: ' + method);
        const { messages, tools } = value as WalletChatParams;
        const questionIndex = messages.findLastIndex((message) => message.role === 'user');
        const question = messages[questionIndex]?.content;
        if (question === 'Find a mug') {
          return { message: { role: 'assistant', content: 'What is your budget?' }, finishReason: 'stop', model: 'catalogue-test' };
        }
        if (messages.slice(questionIndex + 1).some((message) => message.role === 'tool')) {
          return { message: { role: 'assistant', content: 'Search complete.' }, finishReason: 'stop', model: 'catalogue-test' };
        }
        if (tools?.map((tool) => tool.name).join(',') !== 'search_catalogue') {
          throw new Error('Expected one read-only tool.');
        }
        return {
          message: { role: 'assistant', content: '', toolCalls: ['mug', 'notebook', 'umbrella'].map((query) => ({
            id: 'catalogue-test-' + query,
            name: 'search_catalogue',
            arguments: { query, maxPriceCents: 3000 },
          })) },
          finishReason: 'toolCalls',
          model: 'catalogue-test',
        };
      },
    };
    Object.defineProperty(window, 'aiwallet', { value: wallet });
  });
  const requests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/mcp')) requests.push(request.url());
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Search with TensorPass' }).click();
  const panel = page.getByRole('region', { name: 'TensorPass catalogue' });
  await panel.getByRole('button', { name: 'Connect wallet' }).click();
  const question = panel.getByRole('textbox', { name: 'Catalogue question' });
  const search = panel.getByRole('button', { name: 'Search', exact: true });
  await question.fill('Find a mug');
  expect(requests).toEqual([]);
  await search.click();
  await expect(panel.getByText('Try including an item and a price ceiling.')).toBeVisible();
  await question.fill('Find a mug and a notebook under A$30');
  await search.click();
  const items = panel.getByRole('list', { name: 'Catalogue matches' });
  await expect(items.getByRole('listitem')).toHaveCount(2);
  await expect(items).toContainText('Fernline Travel Mug');
  await expect(items).toContainText('A$24.00');
  await expect(items).toContainText('4 in stock');
  await expect(items).toContainText('Quiet Ridge Notebook');
  await expect(panel.getByRole('button', { name: /add/i })).toHaveCount(0);
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.every((url) => new URL(url).pathname === '/api/mcp/catalogue')).toBe(true);
  await expect(page.getByRole('region', { name: 'Your cart' })).toContainText('Your cart is empty');
});
