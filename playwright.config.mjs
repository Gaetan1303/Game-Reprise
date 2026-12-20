import { defineConfig } from '@playwright/test';

const PORT = process.env.GAME_REPRISE_E2E_PORT ?? '3001';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 30_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    headless: true,
    ...(process.env.GAME_REPRISE_BROWSER ? { channel: process.env.GAME_REPRISE_BROWSER } : {}),
  },
});
