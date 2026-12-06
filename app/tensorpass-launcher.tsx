'use client';

import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';

const CataloguePanel = dynamic(() => import('./tensorpass-panel'), {
  ssr: false,
  loading: () => <p role="status">Loading TensorPass…</p>,
});

export function TensorPassLauncher() {
  const [open, setOpen] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);

  function closePanel() {
    setOpen(false);
    launcher.current?.focus();
  }

  return (
    <div className="tensorpass-launcher">
      <button
        ref={launcher}
        className="secondary-button"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Search with TensorPass
      </button>
      {open && <CataloguePanel onClose={closePanel} />}
    </div>
  );
}
