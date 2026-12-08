import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: '/tap-quiz/',
  plugins: [react()],
  resolve: {
    alias: process.env.TAPQUIZ_E2E_MOCK_PEER === 'true'
      ? { peerjs: fileURLToPath(new URL('./tests/e2e/mocks/peerjs.ts', import.meta.url)) }
      : {},
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
