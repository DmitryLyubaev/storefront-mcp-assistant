import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './storefront.css';

export const metadata: Metadata = {
  title: 'Fernline Goods | Shopping assistant',
  description: 'An offline storefront demo with confirmed cart actions.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en-AU"><body>{children}</body></html>;
}
