# TensorPass catalogue design

Add an opt-in TensorPass search panel to the synthetic storefront. The scripted shopping demo is the default and keeps its current cart confirmation flow.

The browser loads the TensorPass panel on demand. Its same-origin MCP route advertises only `search_catalogue` and shares the existing query, schemas and JSON text results. Display price and stock from validated tool results.

Verify the actual TensorPass MCP client and enabled layout locally without connecting a wallet. Verify the default demo with its existing Playwright suite. Live testing requires separate approval and a dedicated test account.
