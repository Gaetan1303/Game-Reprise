import { defineConfig } from '@playwright/test';

const PORT = 8000;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    headless: true,
  },
  webServer: [
    {
      command: 'npx tsx apps/api/src/server.mjs',
      url: 'http://127.0.0.1:3001/health',
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `node e2e/static-server.mjs ${PORT}`,
      url: `http://127.0.0.1:${PORT}/`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
