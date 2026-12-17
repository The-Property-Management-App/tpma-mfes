/// <reference types='vitest' />
import { defineConfig } from 'vite';
import angular from '@analogjs/vite-plugin-angular';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/short-term-booking',
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [angular()],
  // Uncomment this if you are using workers.
  // worker: {
  //  plugins: [],
  // },
  test: {
    name: 'short-term-booking',
    watch: false,
    // jsdom + axe + Angular first render are CPU-heavy; CI shares the runner with coverage and parallel Nx tasks.
    testTimeout: 15_000,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    passWithNoTests: false,
    setupFiles: ['src/test-setup.ts'],
    reporters: ['default'],
    coverage: {
      enabled: !!process.env["CI"],
      reportsDirectory: '../../coverage/apps/short-term-booking',
      provider: 'v8' as const,
      reporter: ['text', 'lcov']
    }
  },
}));
