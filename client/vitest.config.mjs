import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Kept separate from vite.config.mjs so tests don't start mkcert or the https dev server.
export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['src/proto/**', '**/node_modules/**'],
    setupFiles: ['./src/setupTests.ts'],
    restoreMocks: true,
    // Leaves time for a failing property test to find its simplest counterexample
    testTimeout: 30000,
  },
});
