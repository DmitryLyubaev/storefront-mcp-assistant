import type { Product } from '@/lib/contracts';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'AUD' });
export const formatPrice = (cents: number) => money.format(cents / 100);

export function ProductMatches({ products, disabled, onSelect }: {
  products: Product[];
  disabled?: boolean;
  onSelect?: (product: Product) => void;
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
          {onSelect && (
            <button className="secondary-button" type="button" disabled={disabled} onClick={() => onSelect(product)}>
              Ask to add
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
