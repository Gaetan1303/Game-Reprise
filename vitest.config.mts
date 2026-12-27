import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: ['**/node_modules/**', 'e2e/**', 'test-results/**', 'build/**'],
    // The full suite intentionally runs many stateful integration tests in
    // parallel; busy CI workers can exceed Vitest's 5s default without a hang.
    testTimeout: 15_000,
  },
});
