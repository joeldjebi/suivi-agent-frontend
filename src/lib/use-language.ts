import { Locale } from '@suivi/shared'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import { useOptionalAuth } from './auth'
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '@/i18n'

/**
 * Langue active et changement de langue. Change l'interface tout de suite (et le mémorise
 * en local via le détecteur) ; si une session est ouverte, enregistre aussi le choix sur le
 * compte pour le retrouver sur les autres appareils. Utilisable avant connexion (page de login).
 */
export function useLanguage() {
  const { i18n } = useTranslation()
  const me = useOptionalAuth()?.me ?? null

  // Langue réellement servie : « fr-FR » détecté sur le navigateur donne « fr ».
  const current = (SUPPORTED_LOCALES.find((l) => l === i18n.resolvedLanguage) ?? DEFAULT_LOCALE) as Locale

  const change = useCallback(
    async (locale: Locale) => {
      if (locale === current) return
      await i18n.changeLanguage(locale)
      // L'échec de l'enregistrement serveur ne doit pas annuler le changement local.
      if (me) await api.patch('/auth/me', { locale }).catch(() => undefined)
    },
    [i18n, me, current],
  )

  return { current, change, locales: SUPPORTED_LOCALES }
}
