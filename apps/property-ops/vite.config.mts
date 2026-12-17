/// <reference types='vitest' />
import { defineConfig } from 'vite';
import angular from '@analogjs/vite-plugin-angular';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/property-ops',
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [angular()],
  // Uncomment this if you are using workers.
  // worker: {
  //  plugins: [],
  // },
  test: {
    name: 'property-ops',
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
      reportsDirectory: '../../coverage/apps/property-ops',
      provider: 'v8' as const,
      reporter: ['text', 'lcov']
    }
  },
}));
