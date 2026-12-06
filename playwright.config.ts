import { defineConfig } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

const port = 3317;
const origin = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: './tests',
  workers: 2,
  use: {
    baseURL: origin,
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      testMatch: 'storefront.spec.ts',
      use: { viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'narrow',
      testMatch: 'storefront.spec.ts',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    { name: 'mcp', testMatch: 'mcp.spec.ts' },
  ],
  webServer: {
    command: 'npm run dev -- --port ' + port,
    url: origin,
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      STOREFRONT_ORIGIN: origin,
      STOREFRONT_DB: resolve('.data', 'playwright-' + randomUUID() + '.sqlite'),
      STOREFRONT_DIST_DIR: '.next-playwright',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
});
