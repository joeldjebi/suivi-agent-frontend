import { defineConfig, devices } from '@playwright/test'

/**
 * Config dédiée à la capture des écrans web pour la vidéo (e2e/capture-video.spec.ts).
 * Pas de webServer ni de seed automatique : le backend (port alternatif) et le web sont
 * démarrés à la main, et la base de démo est seedée séparément. Évite le conflit de port 3000.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: /capture-video\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    timezoneId: 'Africa/Abidjan',
  },
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
})
