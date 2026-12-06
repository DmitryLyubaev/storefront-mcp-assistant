'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Cart, ChatResult, Decision, DecisionResult, Product, Proposal } from '@/lib/contracts';

const example = 'Find a mug under $30';
const emptyCart: Cart = { items: [], itemCount: 0, subtotalCents: 0 };
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'AUD' });
const formatPrice = (cents: number) => money.format(cents / 100);

type Entry =
  | { kind: 'shopper'; text: string }
  | { kind: 'notice'; text: string }
  | ChatResult;

class StorefrontRequestError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

async function storefrontRequest<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch(path, data === undefined ? { cache: 'no-store' } : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) {
    throw new StorefrontRequestError(response.status, result.error || 'The storefront could not complete the request.');
  }
  return result;
}

export function Storefront() {
  const [cart, setCart] = useState(emptyCart);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [pending, setPending] = useState<Proposal>();
  const [receipt, setReceipt] = useState<Proposal>();
  const [error, setError] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const shopperSession = useRef<Promise<{ cart: Cart }> | null>(null);

  useEffect(() => {
    let active = true;
    shopperSession.current ??= storefrontRequest<{ cart: Cart }>('/api/storefront');
    shopperSession.current.then(({ cart }) => {
      if (!active) return;
      setCart(cart);
      setReady(true);
    }).catch(() => {
      if (active) setError('Could not start your shopper session. Reload to try again.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [entries, error]);

  async function send(message: string) {
    if (!message || busy || !ready || pending) return;
    setBusy(true);
    setError('');
    setText('');
    setEntries((previous) => [...previous, { kind: 'shopper', text: message }]);
    try {
      const result = await storefrontRequest<ChatResult>('/api/chat', { message });
      if (result.kind === 'proposal') setPending(result.proposal);
      setEntries((previous) => [...previous, result]);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Chat request failed.');
    } finally {
      setBusy(false);
    }
  }

  async function decide(actionId: string, decision: Decision) {
    setBusy(true);
    setError('');
    try {
      const result = await storefrontRequest<DecisionResult>('/api/cart-action', { actionId, decision });
      setCart(result.cart);
      setPending(undefined);
      let text = 'Cancelled. Cart unchanged.';
      if (result.kind === 'confirmed') {
        setReceipt(result.receipt);
        text = result.replayed ? 'Original receipt returned. Cart unchanged.' : 'Added to your cart.';
      }
      setEntries((previous) => [...previous, { kind: 'notice', text }]);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Cart request failed.');
      if (error instanceof StorefrontRequestError && (error.status === 404 || error.status === 409)) {
        setPending(undefined);
        await storefrontRequest<{ cart: Cart }>('/api/storefront')
          .then(({ cart }) => setCart(cart))
          .catch(() => undefined);
      }
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(text.trim());
  }

  return (
    <div className="storefront-grid">
      <section className="panel chat-panel" aria-labelledby="chat-heading">
        <div className="panel-heading">
          <span className="chat-icon" aria-hidden="true" />
          <h2 id="chat-heading">Shopping assistant</h2>
        </div>
        <div className="conversation" ref={log} role="log" aria-label="Conversation" aria-busy={busy}>
          <div className="assistant-message">
            <p>What are you looking for?</p>
            {entries.length === 0 && (
              <button className="prompt" type="button" disabled={!ready || busy} onClick={() => void send(example)}>
                {example} <span aria-hidden="true">↗</span>
              </button>
            )}
          </div>

          {entries.map((entry, index) => {
            switch (entry.kind) {
              case 'shopper':
                return <p className="shopper-message" key={index}>{entry.text}</p>;
              case 'message':
                return <p className="assistant-message" key={index}>{entry.text}</p>;
              case 'notice':
                return <p className="notice" key={index}>{entry.text}</p>;
              case 'search':
                return <ProductMatches key={index} products={entry.products}
                  disabled={busy || Boolean(pending)} onSelect={(product) => void send('Add one ' + product.name)} />;
              case 'proposal':
                return pending?.actionId === entry.proposal.actionId ? (
                  <Confirmation key={index} proposal={entry.proposal} busy={busy} onDecision={decide} />
                ) : null;
            }
          })}

          {error && <p className="error" role="alert">{error}</p>}
          {receipt && !pending && (
            <div className="receipt-area">
              <div className="receipt" role="group" aria-label="Cart receipt">
                <h3>Cart receipt</h3>
                <div className="receipt-details">
                  <div><strong>{receipt.name}</strong><span className="secondary">Quantity {receipt.quantity}</span></div>
                  <strong>{formatPrice(receipt.priceCents)}</strong>
                </div>
                <code>{receipt.actionId}</code>
              </div>
              <button className="retry" type="button" disabled={busy} onClick={() => void decide(receipt.actionId, 'confirm')}>
                Retry same request
              </button>
            </div>
          )}
        </div>
        <form className="composer" onSubmit={submit}>
          <label className="sr-only" htmlFor="message">Message</label>
          <input
            id="message" value={text} onChange={(event) => setText(event.target.value)}
            maxLength={180} placeholder="Ask for a product"
            disabled={!ready || busy || Boolean(pending)}
          />
          <button className="primary" type="submit" disabled={!ready || busy || Boolean(pending) || !text.trim()}>
            Send
          </button>
        </form>
      </section>

      <section className="panel cart-panel" aria-labelledby="cart-heading">
        <div className="panel-heading cart-heading">
          <h2 id="cart-heading">Your cart</h2>
          <span className="item-count" aria-live="polite">
            {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'}
          </span>
        </div>
        {cart.items.length === 0 ? (
          <div className="empty-state">
            <div className="bag-badge" aria-hidden="true"><span className="bag" /></div>
            <p>Your cart is empty</p>
          </div>
        ) : (
          <ul className="cart-items" aria-label="Cart items">
            {cart.items.map((item) => (
              <li key={item.productId + '-' + item.priceCents} className="cart-line">
                <div>
                  <strong>{item.name}</strong>
                  <span className="secondary">Quantity {item.quantity}</span>
                </div>
                <strong>{formatPrice(item.priceCents * item.quantity)}</strong>
              </li>
            ))}
          </ul>
        )}
        <div className="subtotal"><span>Subtotal</span><strong>{formatPrice(cart.subtotalCents)}</strong></div>
      </section>
    </div>
  );
}

function ProductMatches({ products, disabled, onSelect }: {
  products: Product[];
  disabled: boolean;
  onSelect: (product: Product) => void;
}) {
  if (products.length === 0) return <p className="assistant-message">No in-stock products matched that search.</p>;

  return (
    <ul className="matches" aria-label="Catalogue matches">
      {products.map((product) => (
        <li className="product" key={product.productId}>
          <div>
            <strong>{product.name}</strong>
            <div className="product-facts">
              <span>{formatPrice(product.priceCents)}</span>
              <span className="stock">{product.stock} in stock</span>
            </div>
          </div>
          <button className="secondary-button" type="button" disabled={disabled} onClick={() => onSelect(product)}>
            Ask to add
          </button>
        </li>
      ))}
    </ul>
  );
}

function Confirmation({ proposal, busy, onDecision }: {
  proposal: Proposal;
  busy: boolean;
  onDecision: (actionId: string, decision: Decision) => Promise<void>;
}) {
  return (
    <div className="confirmation" role="group" aria-label="Confirm cart action">
      <h3>Review your cart addition</h3>
      <div className="confirmation-details">
        <div><strong>{proposal.name}</strong><span className="secondary">Quantity {proposal.quantity}</span></div>
        <strong>{formatPrice(proposal.priceCents)}</strong>
      </div>
      <div className="actions">
        <button className="primary" type="button" disabled={busy} onClick={() => void onDecision(proposal.actionId, 'confirm')}>Add to cart</button>
        <button className="secondary-button" type="button" disabled={busy} onClick={() => void onDecision(proposal.actionId, 'cancel')}>Cancel</button>
      </div>
    </div>
  );
}
