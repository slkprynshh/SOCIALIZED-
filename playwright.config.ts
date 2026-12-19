import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: [
    {
      command: 'npx tsx server/src/index.ts',
      url: 'http://localhost:4400/api/v1/health',
      env: {
        PORT: '4400',
      },
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: 'npx vite --port 4173',
      url: 'http://localhost:4173',
      env: {
        VITE_API_BASE_URL: 'http://localhost:4400',
      },
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
