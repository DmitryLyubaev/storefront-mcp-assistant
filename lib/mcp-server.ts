import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { searchInputSchema, searchResultSchema, writeInputSchema, writeResultSchema } from './contracts';
import { addApprovedItem, searchCatalogue } from './database';
import { requireShopper } from './http';
import { StorefrontError } from './storefront-error';

function createCatalogueServer() {
  const server = new McpServer({ name: 'fernline-storefront', version: '0.1.0' });

  server.registerTool('search_catalogue', {
    description: 'Find in-stock products below an exclusive price ceiling.',
    inputSchema: searchInputSchema,
    outputSchema: searchResultSchema,
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, (input) => {
    const result = { products: searchCatalogue(input) };
    return { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] };
  });

  return server;
}

export const catalogueMcpHandler = createMcpHandler(createCatalogueServer);

export const mcpHandler = createMcpHandler(({ requestInfo }) => {
  const server = createCatalogueServer();
  server.registerTool('add_to_cart', {
    description: 'Add one item using an action ID already confirmed by the current shopper.',
    inputSchema: writeInputSchema,
    outputSchema: writeResultSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, ({ actionId }) => {
    try {
      const result = addApprovedItem(requireShopper(requestInfo), actionId);
      return { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] };
    } catch (error) {
      if (!(error instanceof StorefrontError)) throw error;
      return { isError: true, content: [{ type: 'text', text: error.message }] };
    }
  });

  return server;
});
