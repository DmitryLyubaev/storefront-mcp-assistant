import { createShopper, readCart } from '@/lib/database';
import { getShopper, json, routeError, shopperCookie, storefrontOrigin, validateSite } from '@/lib/http';

export const runtime = 'nodejs';

export function GET(request: Request) {
  try {
    validateSite(request);
    const existingShopper = getShopper(request);
    const shopperId = existingShopper ?? createShopper();
    const response = json({ cart: readCart(shopperId) });

    if (!existingShopper) {
      response.cookies.set(shopperCookie, shopperId, {
        httpOnly: true,
        sameSite: 'strict',
        secure: storefrontOrigin.protocol === 'https:',
        path: '/',
      });
    }

    return response;
  } catch (error) {
    return routeError(error);
  }
}
