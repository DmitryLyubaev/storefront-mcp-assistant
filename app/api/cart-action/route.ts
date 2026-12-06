import { decisionInputSchema, writeResultSchema } from '@/lib/contracts';
import type { DecisionResult } from '@/lib/contracts';
import { readCart, recordDecision } from '@/lib/database';
import { json, readInput, requireShopper, routeError, validateSite } from '@/lib/http';
import { callStorefrontTool } from '@/lib/mcp-client';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    validateSite(request, true);
    const shopperId = requireShopper(request);
    const { actionId, decision } = await readInput(request, decisionInputSchema);
    recordDecision(shopperId, actionId, decision);

    if (decision === 'cancel') {
      return json({ kind: 'cancelled', cart: readCart(shopperId) } satisfies DecisionResult);
    }
    const result = await callStorefrontTool(shopperId, 'add_to_cart', { actionId }, writeResultSchema);
    return json({ kind: 'confirmed', ...result, cart: readCart(shopperId) } satisfies DecisionResult);
  } catch (error) {
    return routeError(error);
  }
}
