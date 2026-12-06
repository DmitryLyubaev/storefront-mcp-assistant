import { Storefront } from './storefront';
import { tensorPassEnabled } from '@/lib/tensorpass-config';
import { TensorPassLauncher } from './tensorpass-launcher';

export const dynamic = 'force-dynamic';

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

      {tensorPassEnabled() && <TensorPassLauncher />}
      <Storefront />
    </main>
  );
}
