// Playwright E2E configuration (run after installing @playwright/test in CI or locally)
export default {
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  },
  projects: [
    { name: 'mobile-android', use: { viewport: { width: 390, height: 844 } } },
    { name: 'desktop-chrome', use: { viewport: { width: 1280, height: 800 } } }
  ]
};
