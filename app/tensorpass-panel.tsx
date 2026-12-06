'use client';

import { AiConnect } from '@tensorpass/aiconnect';
import { McpToolSource } from '@tensorpass/aiconnect/mcp';
import { AiConnectProvider, useAiChat, useAiConnect } from '@tensorpass/aiconnect-react';
import type { ChatTurn } from '@tensorpass/aiconnect-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { searchResultSchema } from '@/lib/contracts';
import type { Product } from '@/lib/contracts';
import { ProductMatches } from './catalogue-matches';

// The launcher loads this module only when the browser opens the panel.
const client = new AiConnect();
const system = [
  'You search the Fernline Goods catalogue for in-stock products.',
  'Use search_catalogue with the product query and strict price ceiling in Australian cents.',
  'Ask for a budget if it is missing. Keep the shopper’s budget when there are no matches.',
].join(' ');

export default function TensorPassPanel({ onClose }: { onClose: () => void }) {
  return (
    <AiConnectProvider client={client}>
      <CatalogueChat onClose={onClose} />
    </AiConnectProvider>
  );
}

function CatalogueChat({ onClose }: { onClose: () => void }) {
  const [tools] = useState(() => new McpToolSource('/api/mcp/catalogue', 'Fernline Goods', {
    fetch: (url, init) => fetch(url, { ...init, credentials: 'omit' }),
  }));
  const { state } = useAiConnect();
  const { turns, send, stop, busy, error } = useAiChat({ system, tools });
  const [question, setQuestion] = useState('');
  const results = useRef<HTMLDivElement>(null);
  const connected = state.status === 'connected' && !state.account;
  const walletMissing = state.status === 'noWallet' || (state.status === 'connected' && !!state.account);

  useEffect(() => () => { stop(); }, [stop]);
  useEffect(() => {
    if (results.current) results.current.scrollTop = results.current.scrollHeight;
  }, [turns, error]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connected || busy || !question.trim()) return;
    void send(question.trim());
    setQuestion('');
  }

  return (
    <section className="panel tensorpass-panel" aria-labelledby="tensorpass-heading">
      <div className="panel-heading tensorpass-heading">
        <h2 id="tensorpass-heading">TensorPass catalogue</h2>
        <button className="secondary-button" aria-label="Close TensorPass" type="button" onClick={onClose}>
          Close
        </button>
      </div>
      {connected ? (
        <>
          <div ref={results} className="tensorpass-results" role="log" aria-label="TensorPass searches" aria-busy={busy}>
            {turns.map((turn, index) => (
              <div className="tensorpass-turn" key={index}>
                <p className="shopper-message">{turn.question}</p>
                <CatalogueReply turn={turn} settled={index < turns.length - 1 || (!busy && !error)} />
              </div>
            ))}
            {busy && <p role="status">Searching the catalogue…</p>}
            {error && <p className="error" role="alert">{error}</p>}
          </div>
          <form className="composer" onSubmit={submit}>
            <label className="sr-only" htmlFor="tensorpass-question">Catalogue question</label>
            <input
              id="tensorpass-question" maxLength={180} placeholder="Find a mug under A$30"
              value={question} onChange={(event) => setQuestion(event.target.value)}
            />
            <button className="primary" disabled={busy || !question.trim()} type="submit">Search</button>
          </form>
        </>
      ) : (
        <div className="tensorpass-connect">
          {walletMissing ? (
            <>
              <p>AI Wallet is required for TensorPass search.</p>
              <a className="secondary-button" href={client.installUrl} target="_blank" rel="noreferrer">Get AI Wallet</a>
            </>
          ) : (
            <button
              className="primary" type="button" onClick={() => void client.connect()}
              disabled={state.status === 'checking' || state.status === 'connecting'}
            >
              {state.status === 'connecting' ? 'Connecting…' : 'Connect wallet'}
            </button>
          )}
          {state.status === 'error' && <p className="error" role="alert">{state.message}</p>}
        </div>
      )}
    </section>
  );
}

function CatalogueReply({ turn, settled }: { turn: ChatTurn; settled: boolean }) {
  const searches = turn.tools.filter(({ call, visible }) => call.name === 'search_catalogue' && visible !== false);
  if (searches.length === 0) {
    return settled && <p className="assistant-message">Try including an item and a price ceiling.</p>;
  }

  const matches = new Map<string, Product>();
  let succeeded = false;
  let failed = false;
  for (const { result } of searches) {
    if (result === null) continue;
    const response = parseSearchResult(result);
    if (!response) {
      failed = true;
      continue;
    }
    succeeded = true;
    for (const product of response.products) matches.set(product.productId, product);
  }

  return (
    <>
      {succeeded && <ProductMatches products={[...matches.values()]} />}
      {failed && <p className="error" role="alert">A catalogue search could not return results.</p>}
    </>
  );
}

function parseSearchResult(text: string) {
  try {
    const result = searchResultSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}
