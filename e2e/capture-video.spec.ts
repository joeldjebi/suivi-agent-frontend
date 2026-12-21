import path from 'node:path'
import { expect, test } from '@playwright/test'
import { PASSWORD } from './helpers'

/**
 * Capture des écrans WEB (back-office) en ANGLAIS pour la vidéo de démo (video/public/img/en/).
 * Reproduit web-en-direct (carte temps réel) et web-rapport (bilan du jour) avec les données de
 * démo seedées (tenant « Démo Abidjan », admin Awa Koné). Lancer :
 *   DATABASE_HOST=<IP Mac> npx playwright test e2e/capture-video.spec.ts
 */
const OUT = path.resolve(import.meta.dirname, '../../../video/public/img/en')

test('captures web en anglais pour la vidéo', async ({ page }) => {
  // Interface en anglais dès le premier chargement.
  await page.addInitScript(() => localStorage.setItem('performx.lang', 'en'))
  // Format « ordinateur » (16:10) comme la maquette de la vidéo.
  await page.setViewportSize({ width: 1456, height: 910 })

  // Connexion. La page de login est en anglais (langue du navigateur) ; après connexion,
  // la langue ENREGISTRÉE sur le compte l'emporte — on bascule donc explicitement en anglais
  // via le sélecteur, ce qui persiste le choix (PATCH /auth/me) pour toutes les pages suivantes.
  await page.goto('/login')
  await page.getByLabel('Email or phone').fill('admin@demo.ci')
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).not.toHaveURL(/\/login/)

  // Sélecteur de langue → English (persiste la langue du compte).
  // L'UI est en français après connexion : l'option « anglais » s'appelle « Anglais ».
  await page.getByRole('button', { name: /Langue|Language/ }).first().click()
  await page.waitForTimeout(400)
  await page.getByRole('menuitem', { name: /Anglais|English/ }).click()
  await page.waitForTimeout(1200) // i18n + PATCH /auth/me

  // En direct · carte temps réel.
  await page.goto('/map')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(3500) // tuiles Leaflet
  await page.screenshot({ path: `${OUT}/web-en-direct.png` })

  // Rapports · bilan du jour.
  await page.goto('/report')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${OUT}/web-rapport.png` })
})
