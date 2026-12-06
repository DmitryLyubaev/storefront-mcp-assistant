# Offline storefront design

Build a synthetic shopping demo in a private personal repository. Search by item and price in chat, then explicitly confirm one cart addition. A retry must show the original receipt and leave the cart quantity unchanged.

Use one Next.js app, Node.js SQLite, and the official TypeScript MCP SDK over Streamable HTTP. React lays out chat beside the cart on desktop and stacks them on a narrow viewport. A scripted driver calls the real local HTTP endpoint and renders the returned product names, currency, prices and stock. The core runs without model or wallet accounts.

The catalogue tool takes a query and exclusive price ceiling in minor units. The cart tool takes an action ID. A server-side shopper session owns the action, which records the exact product, quantity and quoted price. Same-origin storefront requests approve or cancel the action. The MCP write verifies shopper and approval, rechecks availability and price, then consumes approval and stores the cart change and receipt in one SQLite transaction. Replays return the stored receipt.

Verify search, cancellation, approval, direct unapproved writes, shopper isolation and replay over HTTP. Run the shopper flow on desktop and narrow Chromium viewports. Use only invented data. The flow ends at the cart. Wallet integration and live testing are deferred.
