import { defineConfig } from '@playwright/test';

const PORT = 3100;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // In the build workspace the preinstalled Chromium is older than this Playwright; CI installs its own.
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [
    { name: 'pages', testIgnore: /story\.spec\.ts/ },
    // The story changes the demo (starts tasks, accepts reviews), so it runs after the page tests and resets around itself.
    { name: 'story', testMatch: /story\.spec\.ts/, dependencies: ['pages'] },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { DEMO_PASSWORD: 'demo-pass', LLM_MODE: 'mock' },
  },
});
