import { chatInputSchema } from '@/lib/contracts';
import { json, readInput, requireShopper, routeError, validateSite } from '@/lib/http';
import { respondToChat } from '@/lib/scripted-chat';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    validateSite(request, true);
    const shopperId = requireShopper(request);
    const { message } = await readInput(request, chatInputSchema);
    return json(await respondToChat(shopperId, message));
  } catch (error) {
    return routeError(error);
  }
}
