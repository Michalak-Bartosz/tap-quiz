import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: '/tap-quiz/',
  // The e2e mock server swaps a dependency, so it needs its own optimized-deps cache.
  cacheDir: process.env.TAPQUIZ_E2E_MOCK_PEER === 'true' ? 'node_modules/.vite-mock' : 'node_modules/.vite',
  plugins: [react()],
  resolve: {
    alias: process.env.TAPQUIZ_E2E_MOCK_PEER === 'true'
      ? { trystero: fileURLToPath(new URL('./tests/e2e/mocks/trystero.ts', import.meta.url)) }
      : {},
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
