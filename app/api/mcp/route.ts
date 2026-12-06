import { routeError, validateSite } from '@/lib/http';
import { mcpHandler } from '@/lib/mcp-server';

export const runtime = 'nodejs';

async function handle(request: Request) {
  try {
    validateSite(request);
    return await mcpHandler.fetch(request);
  } catch (error) {
    return routeError(error);
  }
}

export { handle as GET, handle as POST, handle as DELETE };
