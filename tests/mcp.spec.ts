import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';

async function connect(origin: string, request?: APIRequestContext) {
  const cookies = request ? (await request.storageState()).cookies : [];
  const cookie = cookies.map(({ name, value }) => name + '=' + value).join('; ');
  const client = new Client({ name: 'storefront-integration-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('/api/mcp', origin), {
    requestInit: { headers: cookie ? { cookie } : {} },
  }));
  return client;
}

async function propose(request: APIRequestContext, origin: string) {
  expect((await request.get('/api/storefront')).ok()).toBe(true);
  const response = await request.post('/api/chat', {
    headers: { origin },
    data: { message: 'Add one Fernline Travel Mug' },
  });
  expect(response.ok()).toBe(true);
  const result = await response.json();
  expect(result.kind).toBe('proposal');
  return result.proposal.actionId as string;
}

function decide(request: APIRequestContext, origin: string, actionId: string, decision: string) {
  return request.post('/api/cart-action', { headers: { origin }, data: { actionId, decision } });
}

async function cart(request: APIRequestContext) {
  return (await (await request.get('/api/storefront')).json()).cart;
}

test('search exposes real product data and excludes sold-out and at-ceiling matches', async ({ baseURL }) => {
  const client = await connect(baseURL!);
  try {
    const tools = await client.listTools();
    expect(tools.tools.map(({ name }) => name).sort()).toEqual(['add_to_cart', 'search_catalogue']);
    const result = await client.callTool({
      name: 'search_catalogue',
      arguments: { query: 'mug', maxPriceCents: 3000 },
    });
    expect(result.structuredContent).toEqual({ products: [{
      productId: 'fernline-travel-mug',
      name: 'Fernline Travel Mug',
      priceCents: 2400,
      currency: 'AUD',
      stock: 4,
    }] });
    const exact = await client.callTool({
      name: 'search_catalogue',
      arguments: { query: 'mug', maxPriceCents: 2400 },
    });
    expect(exact.structuredContent).toEqual({ products: [] });
  } finally {
    await client.close();
  }
});

test('keeps the TensorPass catalogue endpoint disabled by default', async ({ request }) => {
  expect((await request.post('/api/mcp/catalogue', { data: {} })).status()).toBe(404);
});

test('direct writes with a pending or cancelled action leave the cart empty', async ({ baseURL, request }) => {
  const actionId = await propose(request, baseURL!);
  const client = await connect(baseURL!, request);
  try {
    const call = { name: 'add_to_cart', arguments: { actionId } };
    expect((await client.callTool(call)).isError).toBe(true);
    const crossOrigin = await decide(request, 'http://other.test', actionId, 'confirm');
    expect(crossOrigin.status()).toBe(403);
    expect((await decide(request, baseURL!, actionId, 'cancel')).ok()).toBe(true);
    expect((await client.callTool(call)).isError).toBe(true);
    expect((await decide(request, baseURL!, actionId, 'confirm')).status()).toBe(409);
    expect(await cart(request)).toEqual({ items: [], itemCount: 0, subtotalCents: 0 });
  } finally {
    await client.close();
  }
});

test('concurrent approvals and MCP replays share one receipt within the owning shopper', async ({ baseURL, request, playwright }) => {
  const actionId = await propose(request, baseURL!);
  const other = await playwright.request.newContext({ baseURL });
  const owner = await connect(baseURL!, request);
  const stranger = await connect(baseURL!);
  try {
    expect((await other.get('/api/storefront')).ok()).toBe(true);
    const otherClient = await connect(baseURL!, other);
    const call = { name: 'add_to_cart', arguments: { actionId } };
    try {
      expect((await decide(other, baseURL!, actionId, 'confirm')).status()).toBe(404);
      const confirmations = await Promise.all([
        decide(request, baseURL!, actionId, 'confirm'),
        decide(request, baseURL!, actionId, 'confirm'),
      ]);
      expect(confirmations.map((response) => response.status())).toEqual([200, 200]);
      const [first, second] = await Promise.all(confirmations.map((response) => response.json()));
      expect(first.receipt).toEqual(second.receipt);
      expect(first.receipt).toMatchObject({ actionId, quantity: 1, priceCents: 2400 });
      expect([first.replayed, second.replayed].sort()).toEqual([false, true]);

      const replays = await Promise.all([owner.callTool(call), owner.callTool(call)]);
      for (const replay of replays) {
        expect(replay.structuredContent).toEqual({ receipt: first.receipt, replayed: true });
      }
      expect((await otherClient.callTool(call)).isError).toBe(true);
      expect((await stranger.callTool(call)).isError).toBe(true);
      expect(await cart(request)).toMatchObject({
        items: [{ productId: 'fernline-travel-mug', quantity: 1, priceCents: 2400 }],
        itemCount: 1,
        subtotalCents: 2400,
      });
      expect((await cart(other)).itemCount).toBe(0);
    } finally {
      await otherClient.close();
    }
  } finally {
    await Promise.all([other.dispose(), owner.close(), stranger.close()]);
  }
});
