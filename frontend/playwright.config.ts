import { defineConfig, devices } from '@playwright/test'

// System under test: `docker compose --profile e2e up -d --build --wait` (app on :8080). Point E2E_BASE_URL elsewhere to test a deployment.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    locale: 'en-US',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'], contextOptions: { reducedMotion: 'reduce' } } },
  ],
})
