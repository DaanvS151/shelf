import { defineConfig } from 'vitest/config';

/** Unit tests stand next to what they test. The browser tests in e2e/ are run by Playwright. */
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], testTimeout: 20_000 }, // enough for a busy machine
});
