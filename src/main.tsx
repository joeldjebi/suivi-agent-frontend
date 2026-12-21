import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import i18n from './i18n'
import App from './App.tsx'
import { initMonitoring } from './lib/monitoring'

initMonitoring()

// L'attribut lang et le titre par défaut du document suivent la langue active
// (accessibilité, SEO). Un titre propre à une page (vitrine, vidéo…) n'est pas touché.
const DEFAULT_TITLES = new Set(['fr', 'en'].map((lng) => i18n.t('docTitle', { lng })))
const applyHtmlLang = (lng: string) => {
  document.documentElement.lang = lng
  if (DEFAULT_TITLES.has(document.title)) document.title = i18n.t('docTitle', { lng })
}
applyHtmlLang(i18n.language)
i18n.on('languageChanged', applyHtmlLang)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
