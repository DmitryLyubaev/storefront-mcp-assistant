import { defineConfig } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

export function storefrontTests(tensorpass = false) {
  const port = tensorpass ? 3319 : 3317;
  const origin = 'http://127.0.0.1:' + port;
  const browserTests = tensorpass ? 'tensorpass-panel.spec.ts' : 'storefront.spec.ts';
  return defineConfig({
    testDir: './tests',
    outputDir: tensorpass ? 'test-results/tensorpass' : 'test-results/offline',
    workers: 2,
    use: {
      baseURL: origin,
      browserName: 'chromium',
      trace: 'retain-on-failure',
    },
    projects: [
      {
        name: 'desktop',
        testMatch: browserTests,
        use: { viewport: { width: 1440, height: 900 } },
      },
      {
        name: 'narrow',
        testMatch: browserTests,
        use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
      },
      { name: 'mcp', testMatch: tensorpass ? 'tensorpass-mcp.spec.ts' : 'mcp.spec.ts' },
    ],
    webServer: {
      command: (tensorpass ? 'npm run start' : 'npm run dev') + ' -- --port ' + port,
      url: origin,
      reuseExistingServer: false,
      timeout: 90_000,
      env: {
        STOREFRONT_ORIGIN: origin,
        STOREFRONT_TENSORPASS: tensorpass ? '1' : '0',
        STOREFRONT_DB: resolve('.data', 'playwright-' + randomUUID() + '.sqlite'),
        STOREFRONT_DIST_DIR: tensorpass ? '.next' : '.next-playwright',
        NEXT_TELEMETRY_DISABLED: '1',
      },
    },
  });
}

export default storefrontTests();
