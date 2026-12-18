import { useEffect, useState } from 'react'
import { siteConfig } from '@/config/site.config'

export type SiteLang = 'zh' | 'en'

const LANG_KEY = 'site-lang'
const LANG_EVENT = 'aix-site-lang-change'

export function getInitialLang(): SiteLang {
  if (typeof window === 'undefined') return siteConfig.defaults.lang
  try {
    const saved = window.localStorage.getItem(LANG_KEY)
    if (saved === 'zh' || saved === 'en') return saved
    const nav = window.navigator.language?.toLowerCase() ?? ''
    return nav.startsWith('zh') ? 'zh' : 'en'
  } catch {
    return siteConfig.defaults.lang
  }
}

export function setSiteLang(lang: SiteLang): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LANG_KEY, lang)
  } catch {
    // ignore storage errors
  }
  document.documentElement.setAttribute('data-lang', lang)
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  window.dispatchEvent(new CustomEvent<SiteLang>(LANG_EVENT, { detail: lang }))
}

export function useSiteLang(): [SiteLang, (lang: SiteLang) => void] {
  const [lang, setLang] = useState<SiteLang>(siteConfig.defaults.lang)

  useEffect(() => {
    const initial = getInitialLang()
    setLang(initial)
    document.documentElement.setAttribute('data-lang', initial)
    const onChange = (event: Event) => {
      const custom = event as CustomEvent<SiteLang>
      if (custom.detail === 'zh' || custom.detail === 'en') {
        setLang(custom.detail)
      }
    }
    window.addEventListener(LANG_EVENT, onChange)
    return () => window.removeEventListener(LANG_EVENT, onChange)
  }, [])

  return [lang, setSiteLang]
}

export function pickText(lang: SiteLang, zh: string, en: string): string {
  return lang === 'zh' ? zh : en
}
