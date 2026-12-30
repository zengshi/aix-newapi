import { createInstance } from 'i18next'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  convertDetectedLanguage,
  INTERFACE_LANGUAGE_OPTIONS,
  normalizeInterfaceLanguage,
  toIntlLocale,
  type InterfaceLanguageCode,
} from '../../../web/src/i18n/languages'
import { siteConfig } from '../config/site.config'
import resources from '../i18n/catalogs.json'

export { INTERFACE_LANGUAGE_OPTIONS, toIntlLocale }
export type SiteLang = InterfaceLanguageCode | 'zh'

const defaultLanguage = normalizeSiteLanguage(siteConfig.defaults.lang)
export const siteI18n = createInstance()
void siteI18n.init({
  resources,
  lng: defaultLanguage,
  fallbackLng: 'en',
  supportedLngs: INTERFACE_LANGUAGE_OPTIONS.map((language) => language.code),
  initAsync: false,
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
})

function normalizeSiteLanguage(value: string): InterfaceLanguageCode {
  const detected = convertDetectedLanguage(value)
  return normalizeInterfaceLanguage(
    detected.split('-')[0]
  ) as InterfaceLanguageCode
}

export function getInitialLang(): InterfaceLanguageCode {
  if (typeof window === 'undefined') return defaultLanguage
  try {
    const saved =
      window.localStorage.getItem('i18nextLng') ||
      window.localStorage.getItem('site-lang')
    if (saved) return normalizeSiteLanguage(saved)
  } catch {
    // Browser preferences still work when storage is unavailable.
  }
  return normalizeSiteLanguage(
    window.navigator.languages?.[0] || window.navigator.language || 'en'
  )
}

export function updateDocumentLanguage(): void {
  if (typeof document === 'undefined') return
  const language = siteI18n.language
  document.documentElement.lang = toIntlLocale(language) || 'en'
  document.documentElement.dataset.locale = language
  // Existing bilingual Astro pages retain their current fallback until migrated.
  document.documentElement.dataset.lang = language === 'zhCN' ? 'zh' : 'en'
  const titleKey = document.documentElement.dataset.titleEn
  const descriptionKey = document.documentElement.dataset.descriptionEn
  if (titleKey) {
    const fallback =
      language === 'zhCN' ? document.documentElement.dataset.titleZh : titleKey
    const title = `${siteI18n.t(titleKey, { defaultValue: fallback || titleKey })} · ${siteConfig.brand.name}`
    document.title = title
    document
      .querySelector('meta[property="og:title"]')
      ?.setAttribute('content', title)
  }
  if (descriptionKey) {
    const fallback =
      language === 'zhCN'
        ? document.documentElement.dataset.descriptionZh
        : descriptionKey
    const description = siteI18n.t(descriptionKey, {
      defaultValue: fallback || descriptionKey,
    })
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', description)
    document
      .querySelector('meta[property="og:description"]')
      ?.setAttribute('content', description)
  }
}

siteI18n.on('languageChanged', updateDocumentLanguage)

export function setSiteLang(language: SiteLang): void {
  const normalized = normalizeSiteLanguage(language)
  void siteI18n.changeLanguage(normalized)
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem('i18nextLng', normalized)
    window.localStorage.setItem('site-lang', normalized)
  } catch {
    // Language switching remains usable with blocked storage.
  }
}

export function useSiteLang(): [
  InterfaceLanguageCode,
  (language: SiteLang) => void,
] {
  const [language, setLanguage] =
    useState<InterfaceLanguageCode>(defaultLanguage)
  useEffect(() => {
    const onLanguageChanged = (value: string) =>
      setLanguage(normalizeSiteLanguage(value))
    const syncPreference = () => {
      const initial = getInitialLang()
      if (siteI18n.language !== initial) void siteI18n.changeLanguage(initial)
      onLanguageChanged(initial)
      updateDocumentLanguage()
    }
    siteI18n.on('languageChanged', onLanguageChanged)
    window.addEventListener('storage', syncPreference)
    syncPreference()
    return () => {
      siteI18n.off('languageChanged', onLanguageChanged)
      window.removeEventListener('storage', syncPreference)
    }
  }, [])
  return [language, setSiteLang]
}

export function useSiteTranslation(language?: SiteLang) {
  // Each Astro island must hydrate with its server language, even after an
  // earlier island has already restored the browser's saved preference.
  const [currentLanguage] = useSiteLang()
  return useTranslation('translation', {
    i18n: siteI18n,
    lng: language === 'zh' ? 'zhCN' : language || currentLanguage,
  })
}

export function pickText(language: SiteLang, zh: string, en: string): string {
  if (language === 'zh' || language === 'zhCN') return zh
  return siteI18n.t(en, { lng: language, defaultValue: en })
}
