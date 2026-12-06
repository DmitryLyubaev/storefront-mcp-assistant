import type { NextConfig } from 'next';

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: false,
  poweredByHeader: false,
  distDir: process.env.STOREFRONT_DIST_DIR ?? '.next',
};

export default config;
