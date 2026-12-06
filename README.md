# Fernline Goods

A synthetic storefront with scripted chat and shopper-confirmed cart writes. The chat driver calls the local MCP endpoint over Streamable HTTP. The app uses seeded SQLite data and runs without a model or wallet account.

## Run locally

Use Node.js 24.14 or later in the Node.js 24 release line.

```sh
npm ci
npx playwright install chromium
npm run dev
```

Open [the storefront](http://127.0.0.1:3000). The server listens on loopback. A new browser session starts with an empty cart. The local database is created in `.data/`.

## One-minute demo

1. Choose **Find a mug under $30**. The catalogue returns Fernline Travel Mug at A$24.00 with four in stock.
2. Choose **Ask to add**, or type `Add one Fernline Travel Mug`. Check the name, quantity and price, then choose **Add to cart**.
3. Choose **Retry same request**. Compare the receipt and check that the cart still has one item.

Run `npm run demo` for the same sequence in a headed Playwright browser with a fresh database.

## Optional TensorPass catalogue

The scripted storefront is the default. To enable the TensorPass panel for a local run, start the server from PowerShell with the flag set.

```powershell
$env:STOREFRONT_TENSORPASS = '1'
npm run dev
```

Choose **Search with TensorPass**. The panel loads the TensorPass client on demand and connects to AI Wallet. The catalogue cards use the tool's product data. The same-origin `/api/mcp/catalogue` endpoint registers only `search_catalogue`. The browser's tool client omits shopper cookies. The scripted storefront continues to handle cart actions.

Stop the server and clear the flag with `Remove-Item Env:STOREFRONT_TENSORPASS` to restore the default startup.

## MCP contract

| Tool | Input | Result |
| --- | --- | --- |
| `search_catalogue` | `query`, `maxPriceCents` | `products` with product ID, name, price in cents, AUD currency and stock count. The ceiling is exclusive. |
| `add_to_cart` | `actionId` | `receipt` and `replayed`, or a tool error. |

The browser gets an opaque shopper session in an HTTP-only, SameSite cookie. A proposal records the shopper, product, quantity and price. The storefront checks the request origin and approves or cancels the proposal. On a confirmed write, the MCP tool checks the shopper and quote, then changes the cart, consumes the approval and records the receipt in one SQLite transaction. A same-action retry returns the saved receipt. Pending approvals expire after five minutes. Stock is checked against each shopper's cart and stays available to other shoppers.

## Checks

```sh
npm run typecheck
npm run build
npm test
npm run test:tensorpass
```

Playwright starts a local server with a new SQLite file. Browser tests use the storefront, while MCP tests use the official SDK client against the same HTTP endpoint.
The search, confirmation and retry sequence was also checked against the production build at both viewport sizes.

The TensorPass suite builds the production app and uses `McpToolSource` against the enabled route for discovery and search. Its browser tests use a scripted provider with the real MCP tool client and exercise panel layout at both viewport sizes without connecting a real wallet.

| Browser | Viewport | Environment |
| --- | --- | --- |
| Playwright Chromium 159.0.8154.6 | 1440 × 900 | Windows 10 Pro x64, desktop viewport |
| Playwright Chromium 159.0.8154.6 | 390 × 844 | Same Windows host, mobile viewport with touch emulation |

Device coverage is limited to the Windows host and Playwright viewports. Live wallet sign-in and physical device testing are deferred.
