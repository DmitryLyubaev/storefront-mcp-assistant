import { NextResponse } from 'next/server';
import type { z } from 'zod';
import { actionIdSchema } from './contracts';
import { shopperExists } from './database';
import { StorefrontError } from './storefront-error';

export const shopperCookie = 'storefront_shopper';
export const storefrontOrigin = new URL(process.env.STOREFRONT_ORIGIN ?? 'http://127.0.0.1:3000');

export function validateSite(request: Request, requireOrigin = false) {
  const origin = request.headers.get('origin');
  if (request.headers.get('host') !== storefrontOrigin.host ||
      ((origin !== null || requireOrigin) && origin !== storefrontOrigin.origin)) {
    throw new StorefrontError(403, 'This request must come from the local storefront.');
  }
}

export function getShopper(request?: Request) {
  const prefix = shopperCookie + '=';
  const value = request?.headers.get('cookie')?.split(';')
    .map((part) => part.trim()).find((part) => part.startsWith(prefix))?.slice(prefix.length);
  const parsed = actionIdSchema.safeParse(value);
  return parsed.success && shopperExists(parsed.data) ? parsed.data : undefined;
}

export function requireShopper(request?: Request) {
  const shopperId = getShopper(request);
  if (!shopperId) throw new StorefrontError(401, 'Open the storefront to start a shopper session.');
  return shopperId;
}

export async function readInput<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const payload: unknown = await request.json().catch(() => null);
  const input = schema.safeParse(payload);
  if (!input.success) throw new StorefrontError(400, 'The request has invalid input.');
  return input.data;
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function routeError(error: unknown) {
  if (error instanceof StorefrontError) return json({ error: error.message }, error.status);
  console.error(error);
  return json({ error: 'The storefront could not complete the request.' }, 500);
}
