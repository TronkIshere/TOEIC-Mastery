import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.TOEIC_E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}/TOEIC-Mastery/`;
const publicShell = process.env.TOEIC_E2E_PUBLIC === '1';
const preview = `node node_modules/vite/bin/vite.js preview${publicShell ? '' : ' --outDir dist-authoring'} --host localhost --port ${port} --strictPort`;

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
    env: { VITE_BASE_PATH: '/TOEIC-Mastery/' },
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: publicShell ? 60_000 : 120_000,
  },
});
