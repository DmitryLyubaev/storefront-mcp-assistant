import { z } from 'zod';

const cents = z.number().int().nonnegative();

export const actionIdSchema = z.uuid();
export const searchInputSchema = z.object({
  query: z.string().trim().max(100).describe('Product name or category text. Empty searches all products.'),
  maxPriceCents: cents.max(1_000_000).describe('Exclusive price ceiling in Australian cents.'),
}).strict();

const productDetails = z.object({
  productId: z.string(),
  name: z.string(),
  priceCents: cents,
  currency: z.literal('AUD'),
});

const productSchema = productDetails.extend({ stock: z.number().int().positive() });
export const searchResultSchema = z.object({ products: z.array(productSchema) });
export const writeInputSchema = z.object({ actionId: actionIdSchema }).strict();
const cartItemSchema = productDetails.extend({ quantity: z.number().int().positive() });
const proposalSchema = cartItemSchema.extend({ actionId: actionIdSchema });
export const writeResultSchema = z.object({ receipt: proposalSchema, replayed: z.boolean() });

export const chatInputSchema = z.object({ message: z.string().trim().min(1).max(180) }).strict();
export const decisionInputSchema = writeInputSchema.extend({ decision: z.enum(['confirm', 'cancel']) });

export type Product = z.infer<typeof productSchema>;
export type CartItem = z.infer<typeof cartItemSchema>;
export type Proposal = z.infer<typeof proposalSchema>;
export type WriteResult = z.infer<typeof writeResultSchema>;
export type Decision = z.infer<typeof decisionInputSchema>['decision'];
export type SearchInput = z.infer<typeof searchInputSchema>;
export type Cart = { items: CartItem[]; itemCount: number; subtotalCents: number };

export type ChatResult =
  | { kind: 'search'; products: Product[] }
  | { kind: 'proposal'; proposal: Proposal }
  | { kind: 'message'; text: string };

export type DecisionResult =
  | { kind: 'cancelled'; cart: Cart }
  | ({ kind: 'confirmed'; cart: Cart } & WriteResult);
