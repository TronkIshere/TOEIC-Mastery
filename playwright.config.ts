import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.TOEIC_E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}/TOEIC-Mastery/`;
const publicShell = process.env.TOEIC_E2E_PUBLIC === '1';

export default defineConfig({
  testDir: './e2e',
  testMatch: publicShell ? 'public.spec.ts' : 'study.spec.ts',
  fullyParallel: true,
  workers: 2,
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
  webServer: {
    command: `node node_modules/vite/bin/vite.js ${publicShell ? 'preview' : '--mode authoring'} --host localhost --port ${port} --strictPort`,
    env: { VITE_BASE_PATH: '/TOEIC-Mastery/' },
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
