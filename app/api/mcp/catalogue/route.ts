import { json, routeError, validateSite } from '@/lib/http';
import { catalogueMcpHandler } from '@/lib/mcp-server';
import { tensorPassEnabled } from '@/lib/tensorpass-config';

export const runtime = 'nodejs';

async function handle(request: Request) {
  if (!tensorPassEnabled()) return json({ error: 'Catalogue route is unavailable.' }, 404);

  try {
    validateSite(request);
    return await catalogueMcpHandler.fetch(request);
  } catch (error) {
    return routeError(error);
  }
}

export { handle as GET, handle as POST, handle as DELETE };
