import { defineConfig } from 'vitest/config';

// Component tests (#73). Playwright's browser tests in tests/ are run separately with `npm run test:e2e`.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    setupFiles: ['./src/test-setup.js']
  }
});
