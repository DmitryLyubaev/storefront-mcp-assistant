import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { writeResultSchema } from './contracts';
import type { Cart, CartItem, Decision, Product, Proposal, SearchInput, WriteResult } from './contracts';
import { StorefrontError } from './storefront-error';

const approvalLifetimeMs = 5 * 60_000;

const inventory = [
  ['fernline-travel-mug', 'Fernline Travel Mug', 'mug drinkware', 2400, 4],
  ['cinder-clay-mug', 'Cinder Clay Mug', 'mug drinkware', 1800, 0],
  ['banksia-studio-mug', 'Banksia Studio Mug', 'mug drinkware', 3000, 7],
  ['dune-insulated-mug', 'Dune Insulated Mug', 'mug drinkware', 3800, 3],
  ['quiet-ridge-notebook', 'Quiet Ridge Notebook', 'notebook stationery', 1600, 8],
  ['silt-canvas-tote', 'Silt Canvas Tote', 'bag tote', 3200, 5],
] as const;

type Action = Proposal & {
  status: 'pending' | 'approved' | 'cancelled' | 'consumed';
  expiresAt: number;
  receipt: string | null;
};

function initializeDatabase() {
  const path = resolve(/* turbopackIgnore: true */ process.env.STOREFRONT_DB ?? '.data/storefront.sqlite');
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS shoppers (
      id TEXT PRIMARY KEY
    );
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      keywords TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      stock INTEGER NOT NULL CHECK (stock >= 0)
    );
    CREATE TABLE IF NOT EXISTS cart (
      shopper_id TEXT NOT NULL REFERENCES shoppers(id),
      product_id TEXT NOT NULL REFERENCES products(id),
      name TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      PRIMARY KEY (shopper_id, product_id, price_cents)
    );
    CREATE TABLE IF NOT EXISTS cart_actions (
      id TEXT PRIMARY KEY,
      shopper_id TEXT NOT NULL REFERENCES shoppers(id),
      product_id TEXT NOT NULL REFERENCES products(id),
      name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity = 1),
      price_cents INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'cancelled', 'consumed')),
      receipt TEXT,
      CHECK ((status = 'consumed') = (receipt IS NOT NULL))
    );
  `);
  const insert = db.prepare('INSERT OR IGNORE INTO products VALUES (?, ?, ?, ?, ?)');
  for (const item of inventory) insert.run(...item);
  return db;
}

const shared = globalThis as typeof globalThis & { storefrontDatabase?: DatabaseSync };

function database() {
  return shared.storefrontDatabase ??= initializeDatabase();
}

function transaction<T>(operation: (db: DatabaseSync) => T): T {
  const db = database();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation(db);
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function createShopper() {
  const shopperId = randomUUID();
  database().prepare('INSERT INTO shoppers (id) VALUES (?)').run(shopperId);
  return shopperId;
}

export function shopperExists(shopperId: string) {
  return Boolean(database().prepare('SELECT 1 FROM shoppers WHERE id = ?').get(shopperId));
}

export function searchCatalogue({ query, maxPriceCents }: SearchInput): Product[] {
  return database().prepare(`
    SELECT id AS productId, name, price_cents AS priceCents, 'AUD' AS currency, stock
    FROM products
    WHERE stock > 0 AND price_cents < ?
      AND instr(lower(name || ' ' || keywords), lower(?)) > 0
    ORDER BY price_cents, name
    LIMIT 12
  `).all(maxPriceCents, query) as Product[];
}

export function readCart(shopperId: string): Cart {
  const items = database().prepare(`
    SELECT product_id AS productId, name, price_cents AS priceCents, 'AUD' AS currency, quantity
    FROM cart WHERE shopper_id = ?
    ORDER BY name, price_cents
  `).all(shopperId) as CartItem[];

  return {
    items,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotalCents: items.reduce((total, item) => total + item.quantity * item.priceCents, 0),
  };
}

export function proposeCartAction(shopperId: string, productName: string): Proposal {
  const db = database();
  const product = db.prepare(`
    SELECT id AS productId, name, price_cents AS priceCents, 'AUD' AS currency, stock
    FROM products WHERE id = ? OR lower(name) = lower(?)
  `).get(productName, productName) as Product | undefined;
  if (!product) throw new StorefrontError(404, 'Use the full name from a catalogue match.');
  if (product.stock === 0) throw new StorefrontError(409, 'This product is out of stock.');

  const { productId, name, priceCents, currency } = product;
  const actionId = randomUUID();
  db.prepare(`
    INSERT INTO cart_actions (id, shopper_id, product_id, name, quantity, price_cents, expires_at, status)
    VALUES (?, ?, ?, ?, 1, ?, ?, 'pending')
  `).run(actionId, shopperId, productId, name, priceCents, Date.now() + approvalLifetimeMs);

  return { actionId, productId, name, priceCents, currency, quantity: 1 };
}

function readAction(db: DatabaseSync, shopperId: string, actionId: string): Action {
  const action = db.prepare(`
    SELECT id AS actionId, product_id AS productId, name, quantity, price_cents AS priceCents,
      'AUD' AS currency, expires_at AS expiresAt, status, receipt
    FROM cart_actions WHERE id = ? AND shopper_id = ?
  `).get(actionId, shopperId) as Action | undefined;

  if (!action) throw new StorefrontError(404, 'Cart action was not found for this shopper.');
  return action;
}

export function recordDecision(shopperId: string, actionId: string, decision: Decision) {
  transaction((db) => {
    const action = readAction(db, shopperId, actionId);
    const status = decision === 'confirm' ? 'approved' : 'cancelled';
    if (action.status === status || (decision === 'confirm' && action.status === 'consumed')) return;
    if (action.status !== 'pending' || action.expiresAt <= Date.now()) {
      throw new StorefrontError(409, 'This cart action is no longer awaiting confirmation.');
    }
    db.prepare('UPDATE cart_actions SET status = ? WHERE id = ?').run(status, actionId);
  });
}

export function addApprovedItem(shopperId: string, actionId: string): WriteResult {
  const result = transaction((db) => {
    const action = readAction(db, shopperId, actionId);
    if (action.status === 'consumed' && action.receipt) {
      return writeResultSchema.parse({ receipt: JSON.parse(action.receipt), replayed: true });
    }
    if (action.status !== 'approved' || action.expiresAt <= Date.now()) {
      throw new StorefrontError(409, 'This cart action requires a current shopper approval.');
    }

    const { productId, name, quantity, priceCents, currency } = action;
    const product = db.prepare('SELECT name, stock, price_cents AS priceCents FROM products WHERE id = ?')
      .get(productId);
    const current = db.prepare(`
      SELECT coalesce(sum(quantity), 0) AS quantity FROM cart WHERE shopper_id = ? AND product_id = ?
    `).get(shopperId, productId);

    if (!product || product.priceCents !== priceCents || product.name !== name ||
        Number(current?.quantity) + quantity > Number(product.stock)) {
      db.prepare("UPDATE cart_actions SET status = 'cancelled' WHERE id = ?").run(actionId);
      return undefined;
    }

    db.prepare(`
      INSERT INTO cart (shopper_id, product_id, name, price_cents, quantity) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (shopper_id, product_id, price_cents) DO UPDATE SET quantity = cart.quantity + excluded.quantity
    `).run(shopperId, productId, name, priceCents, quantity);

    const receipt = { actionId, productId, name, quantity, priceCents, currency };
    db.prepare("UPDATE cart_actions SET status = 'consumed', receipt = ? WHERE id = ?")
      .run(JSON.stringify(receipt), actionId);

    return { receipt, replayed: false };
  });
  if (!result) throw new StorefrontError(409, 'The price or availability changed. Ask for a new cart action.');
  return result;
}
