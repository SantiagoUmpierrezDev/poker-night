import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import es from './locales/es.json'

export type Lang = 'en' | 'es'

const stored = localStorage.getItem('lang')
const lng: Lang = stored === 'en' || stored === 'es' ? stored : navigator.language.startsWith('es') ? 'es' : 'en'

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, es: { translation: es } },
  lng,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

const syncHtmlLang = (l: string) => { document.documentElement.lang = l }
syncHtmlLang(i18n.language)
i18n.on('languageChanged', syncHtmlLang)

export function setLang(l: Lang) {
  localStorage.setItem('lang', l)
  return i18n.changeLanguage(l)
}

export default i18n
