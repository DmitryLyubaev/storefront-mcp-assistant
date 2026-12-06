import { McpToolSource } from '@tensorpass/aiconnect/mcp';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect, test } from '@playwright/test';

test('TensorPass discovers only the catalogue search and reads the real price and stock', async ({ baseURL }) => {
  const tools = new McpToolSource(new URL('/api/mcp/catalogue', baseURL));
  expect((await tools.listTools()).map(({ name }) => name)).toEqual(['search_catalogue']);
  const text = await tools.callTool('search_catalogue', { query: 'mug', maxPriceCents: 3000 });
  expect(JSON.parse(text)).toEqual({ products: [{
    productId: 'fernline-travel-mug',
    name: 'Fernline Travel Mug',
    priceCents: 2400,
    currency: 'AUD',
    stock: 4,
  }] });
  const noMatches = await tools.callTool('search_catalogue', { query: 'mug', maxPriceCents: 2400 });
  expect(JSON.parse(noMatches)).toEqual({ products: [] });
});

test('the catalogue route rejects a direct write even with the owning shopper cookie', async ({ request, baseURL }) => {
  const before = await request.get('/api/storefront');
  const { cart } = await before.json();
  const response = await request.post('/api/chat', {
    headers: { origin: baseURL! },
    data: { message: 'Add one Fernline Travel Mug' },
  });
  expect(response.ok()).toBe(true);
  const { proposal } = await response.json();

  const { cookies } = await request.storageState();
  const cookie = cookies.map(({ name, value }) => name + '=' + value).join('; ');
  const client = new Client({ name: 'catalogue-boundary-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('/api/mcp/catalogue', baseURL), {
    requestInit: { headers: { cookie } },
  }));
  try {
    await expect(client.callTool({ name: 'add_to_cart', arguments: { actionId: proposal.actionId } }))
      .rejects.toThrow('Tool add_to_cart not found');
    expect((await (await request.get('/api/storefront')).json()).cart).toEqual(cart);
  } finally {
    await client.close();
  }
});
