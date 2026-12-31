import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { src: path.resolve(import.meta.dirname, 'src') },
  },
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/schema.ts'],
    restoreMocks: true,
    // Starting the database takes a while when everything does that at once
    hookTimeout: 60_000,
  },
});
