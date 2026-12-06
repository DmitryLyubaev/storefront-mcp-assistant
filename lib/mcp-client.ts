import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { z } from 'zod';
import { shopperCookie, storefrontOrigin } from './http';
import { StorefrontError } from './storefront-error';

export async function callStorefrontTool<T>(
  shopperId: string,
  name: 'search_catalogue' | 'add_to_cart',
  args: Record<string, string | number>,
  resultSchema: z.ZodType<T>,
): Promise<T> {
  const client = new Client({ name: 'scripted-storefront-chat', version: '0.1.0' });
  const transport = new StreamableHTTPClientTransport(new URL('/api/mcp', storefrontOrigin), {
    requestInit: { headers: { cookie: shopperCookie + '=' + shopperId }, redirect: 'error' },
  });

  try {
    await client.connect(transport);
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) {
      const message = result.content?.find((part) => part.type === 'text')?.text;
      throw new StorefrontError(409, message ?? 'The storefront tool declined the action.');
    }
    return resultSchema.parse(result.structuredContent);
  } catch (error) {
    if (error instanceof StorefrontError) throw error;
    throw new StorefrontError(502, 'The local storefront tool did not respond as expected.');
  } finally {
    await client.close();
  }
}
