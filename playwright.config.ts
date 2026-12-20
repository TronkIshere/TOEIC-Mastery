import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.TOEIC_E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}/TOEIC-Mastery/`;
const publicShell = process.env.TOEIC_E2E_PUBLIC === '1';
const preview = `node tools/preview.mjs${publicShell ? '' : ' --authoring'}`;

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
    command: publicShell ? preview : `npm run build:authoring && ${preview}`,
    env: { TOEIC_E2E_PORT: String(port), SITE_BASE_PATH: '/TOEIC-Mastery/' },
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: publicShell ? 60_000 : 300_000,
  },
});
