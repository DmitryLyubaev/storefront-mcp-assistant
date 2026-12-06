import { Storefront } from './storefront';

export default function Home() {
  return (
    <main className="shell">
      <header className="topbar">
        <div className="wordmark"><span className="brand-mark" aria-hidden="true" />Fernline Goods</div>
        <span className="mode"><span aria-hidden="true" />Offline demo</span>
      </header>

      <div className="intro">
        <h1>Shop with an assistant.</h1>
        <p>Find an in-stock product under your budget. Review the price and quantity before adding it to your cart.</p>
      </div>

      <Storefront />
    </main>
  );
}
