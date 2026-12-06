import { searchInputSchema, searchResultSchema } from './contracts';
import type { ChatResult } from './contracts';
import { proposeCartAction } from './database';
import { callStorefrontTool } from './mcp-client';

const addRequest = /^add (?:one|1|a|an)\s+(.+?)(?:\s+to (?:my |the )?cart)?[.!]?$/i;
const searchRequest = /^(.*?)\s+under\s+(?:A?\$\s*)?(\d{1,5})(?:\.(\d{1,2}))?[.!?]?$/i;

export async function respondToChat(shopperId: string, message: string): Promise<ChatResult> {
  const add = addRequest.exec(message);
  if (add) return { kind: 'proposal', proposal: proposeCartAction(shopperId, add[1].trim()) };

  const search = searchRequest.exec(message);
  if (search) {
    const query = search[1]
      .replace(/^(?:please\s+)?(?:(?:find|show)(?:\s+me)?|search for|i need|i want|i'm looking for)\s+/i, '')
      .replace(/^(?:a|an|any|some)\s+/i, '')
      .replace(/^in[- ]stock\s+/i, '')
      .trim();
    const maxPriceCents = Number(search[2]) * 100 + Number((search[3] ?? '').padEnd(2, '0'));
    const input = searchInputSchema.safeParse({ query: /^items?$/i.test(query) ? '' : query, maxPriceCents });
    if (input.success) {
      const { products } = await callStorefrontTool(shopperId, 'search_catalogue', input.data, searchResultSchema);
      return { kind: 'search', products };
    }
  }

  return { kind: 'message', text: 'Try “Find a mug under $30” or “Add one Fernline Travel Mug”.' };
}
