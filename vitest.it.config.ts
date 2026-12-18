import { defineConfig } from 'vitest/config';

// Live tests against the public EspoCRM demo. Needs `make browsers` once, and network access.
export default defineConfig({
  test: {
    include: ['tests/integration/**/*.it.test.ts'],
    testTimeout: 90_000,
    hookTimeout: 60_000,
  },
});
