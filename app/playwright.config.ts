import { defineConfig } from '@playwright/test';

/** Browser tests of the whole app against the real server; e2e/setup.ts says how that is made. */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts', // *.test.ts belongs to vitest
  globalSetup: './e2e/setup.ts',
  outputDir: 'node_modules/.tmp/e2e', // pictures of what went wrong
  reporter: 'list',
  workers: 2,
  timeout: 90_000, // a test takes a few seconds, unless the machine is busy
  expect: { timeout: 15_000 },
  use: {
    viewport: { width: 412, height: 860 },
    hasTouch: true,
    isMobile: true,
    contextOptions: { reducedMotion: 'reduce' },
    serviceWorkers: 'block', // only the tests without a connection need it
    screenshot: 'only-on-failure',
    // The rooms in 3D, on a machine without a graphics card.
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
});
