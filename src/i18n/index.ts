import { Locale } from '@suivi/shared'
import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import enApprovals from './locales/en/approvals.json'
import enAudit from './locales/en/audit.json'
import enAuth from './locales/en/auth.json'
import enBranding from './locales/en/branding.json'
import enBroadcasts from './locales/en/broadcasts.json'
import enCommon from './locales/en/common.json'
import enFormStats from './locales/en/formStats.json'
import enHistory from './locales/en/history.json'
import enLanding from './locales/en/landing.json'
import enLegal from './locales/en/legal.json'
import enLive from './locales/en/live.json'
import enMissions from './locales/en/missions.json'
import enNav from './locales/en/nav.json'
import enOnboarding from './locales/en/onboarding.json'
import enOrders from './locales/en/orders.json'
import enOutlets from './locales/en/outlets.json'
import enPayroll from './locales/en/payroll.json'
import enPhotoAi from './locales/en/photoAi.json'
import enPresentation from './locales/en/presentation.json'
import enProducts from './locales/en/products.json'
import enReport from './locales/en/report.json'
import enSetup from './locales/en/setup.json'
import enSettings from './locales/en/settings.json'
import enShared from './locales/en/shared.json'
import enStats from './locales/en/stats.json'
import enSubscription from './locales/en/subscription.json'
import enSupport from './locales/en/support.json'
import enTeams from './locales/en/teams.json'
import enUsers from './locales/en/users.json'
import enVanSales from './locales/en/van-sales.json'
import enZones from './locales/en/zones.json'
import frApprovals from './locales/fr/approvals.json'
import frAudit from './locales/fr/audit.json'
import frAuth from './locales/fr/auth.json'
import frBranding from './locales/fr/branding.json'
import frBroadcasts from './locales/fr/broadcasts.json'
import frCommon from './locales/fr/common.json'
import frFormStats from './locales/fr/formStats.json'
import frHistory from './locales/fr/history.json'
import frLanding from './locales/fr/landing.json'
import frLegal from './locales/fr/legal.json'
import frLive from './locales/fr/live.json'
import frMissions from './locales/fr/missions.json'
import frNav from './locales/fr/nav.json'
import frOnboarding from './locales/fr/onboarding.json'
import frOrders from './locales/fr/orders.json'
import frOutlets from './locales/fr/outlets.json'
import frPayroll from './locales/fr/payroll.json'
import frPhotoAi from './locales/fr/photoAi.json'
import frPresentation from './locales/fr/presentation.json'
import frProducts from './locales/fr/products.json'
import frReport from './locales/fr/report.json'
import frSetup from './locales/fr/setup.json'
import frSettings from './locales/fr/settings.json'
import frShared from './locales/fr/shared.json'
import frStats from './locales/fr/stats.json'
import frSubscription from './locales/fr/subscription.json'
import frSupport from './locales/fr/support.json'
import frTeams from './locales/fr/teams.json'
import frUsers from './locales/fr/users.json'
import frVanSales from './locales/fr/van-sales.json'
import frZones from './locales/fr/zones.json'

/**
 * Langues de l'interface. On suit la langue du navigateur ; l'anglais est le repli
 * par défaut quand la langue détectée n'est ni le français ni l'anglais.
 */
export const SUPPORTED_LOCALES = Object.values(Locale) as Locale[]
export const DEFAULT_LOCALE: Locale = Locale.En

/**
 * Chaque domaine fonctionnel a son « namespace » (fichier de traduction), pour charger
 * et maintenir les textes par écran : common (partagé), auth (connexion/inscription)…
 */
export const resources = {
  fr: {
    common: frCommon,
    approvals: frApprovals,
    audit: frAudit,
    auth: frAuth,
    branding: frBranding,
    broadcasts: frBroadcasts,
    landing: frLanding,
    legal: frLegal,
    nav: frNav,
    onboarding: frOnboarding,
    orders: frOrders,
    users: frUsers,
    settings: frSettings,
    setup: frSetup,
    shared: frShared,
    zones: frZones,
    missions: frMissions,
    outlets: frOutlets,
    payroll: frPayroll,
    photoAi: frPhotoAi,
    presentation: frPresentation,
    products: frProducts,
    teams: frTeams,
    live: frLive,
    history: frHistory,
    report: frReport,
    stats: frStats,
    formStats: frFormStats,
    subscription: frSubscription,
    support: frSupport,
    vanSales: frVanSales,
  },
  en: {
    common: enCommon,
    approvals: enApprovals,
    audit: enAudit,
    auth: enAuth,
    branding: enBranding,
    broadcasts: enBroadcasts,
    landing: enLanding,
    legal: enLegal,
    nav: enNav,
    onboarding: enOnboarding,
    orders: enOrders,
    users: enUsers,
    settings: enSettings,
    setup: enSetup,
    shared: enShared,
    zones: enZones,
    missions: enMissions,
    outlets: enOutlets,
    payroll: enPayroll,
    photoAi: enPhotoAi,
    presentation: enPresentation,
    products: enProducts,
    teams: enTeams,
    live: enLive,
    history: enHistory,
    report: enReport,
    stats: enStats,
    formStats: enFormStats,
    subscription: enSubscription,
    support: enSupport,
    vanSales: enVanSales,
  },
} as const

export const I18N_STORAGE_KEY = 'performx.lang'

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: SUPPORTED_LOCALES,
    // Sans région : « en-US » et « en-GB » retombent sur « en ».
    load: 'languageOnly',
    ns: [
      'common',
      'approvals',
      'audit',
      'auth',
      'branding',
      'broadcasts',
      'landing',
      'legal',
      'nav',
      'onboarding',
      'orders',
      'users',
      'settings',
      'setup',
      'shared',
      'zones',
      'missions',
      'outlets',
      'payroll',
      'photoAi',
      'presentation',
      'products',
      'teams',
      'live',
      'history',
      'report',
      'stats',
      'formStats',
      'subscription',
      'support',
      'vanSales',
    ],
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    detection: {
      // Choix mémorisé en local ; sinon la langue du navigateur ; sinon l'anglais.
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: I18N_STORAGE_KEY,
      caches: ['localStorage'],
    },
  })

export default i18n
