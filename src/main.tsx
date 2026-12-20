import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import i18n from './i18n'
import App from './App.tsx'
import { initMonitoring } from './lib/monitoring'

initMonitoring()

// L'attribut lang du document suit la langue active (accessibilité, SEO).
const applyHtmlLang = (lng: string) => {
  document.documentElement.lang = lng
}
applyHtmlLang(i18n.language)
i18n.on('languageChanged', applyHtmlLang)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
