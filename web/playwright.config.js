import { defineConfig } from '@playwright/test';

// Set E2E_URL (and VITE_API_URL) to test a website that is already being served.
const url = process.env.E2E_URL ?? 'http://localhost:5173';

export default defineConfig({
  testDir: './tests',
  use: { baseURL: url, trace: 'retain-on-failure' },
  webServer: process.env.E2E_URL ? undefined : {
    command: 'npm run preview -- --host localhost --port 5173 --strictPort',
    url
  }
});
