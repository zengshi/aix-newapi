import { Languages } from 'lucide-react'
import { useSyncExternalStore } from 'react'

import { siteConfig } from '@/config/site.config'
import { withAffiliateParam } from '@/lib/api'
import {
  INTERFACE_LANGUAGE_OPTIONS,
  useSiteLang,
  useSiteTranslation,
} from '@/lib/i18n'

export function SiteHeader() {
  const [language, setLanguage] = useSiteLang()
  const { t } = useSiteTranslation()
  const signUpHref = useSyncExternalStore(
    subscribeAffiliatePreference,
    () => withAffiliateParam(siteConfig.consoleRoutes.signUp),
    () => siteConfig.consoleRoutes.signUp
  )

  return (
    <header className='sticky top-0 z-50 border-b border-blue-200/50 bg-white/85 backdrop-blur-xl'>
      <div className='mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-6 lg:px-8'>
        <a
          href='/'
          className='flex shrink-0 items-center gap-2.5 font-semibold tracking-tight'
          aria-label={t('AixRelay home')}
        >
          <img
            src={siteConfig.brand.logoUrl}
            alt={siteConfig.brand.name}
            className='size-8 object-contain'
            width={32}
            height={32}
          />
          <span className='hidden text-[15px] text-[#0d1b3e] sm:inline'>
            {siteConfig.brand.name}
          </span>
        </a>
        <nav
          className='order-last flex w-full items-center gap-1 overflow-x-auto lg:order-none lg:w-auto'
          aria-label={t('Primary navigation')}
        >
          {siteConfig.navigation.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className='shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-[#0d1b3e]/65 transition hover:bg-blue-50 hover:text-[#0d1b3e]'
            >
              {t(item.label.en)}
            </a>
          ))}
        </nav>
        <div className='flex items-center gap-2'>
          <label className='relative flex h-9 w-28 items-center sm:w-32'>
            <Languages
              aria-hidden='true'
              className='pointer-events-none absolute left-2 size-4 text-[#0d1b3e]/65'
            />
            <span className='sr-only'>{t('Change language')}</span>
            <select
              value={language}
              onChange={(event) =>
                setLanguage(event.target.value as typeof language)
              }
              className='h-9 w-full rounded-lg border border-blue-200 bg-white pl-7 text-xs text-[#0d1b3e] outline-none focus-visible:ring-2 focus-visible:ring-blue-500'
            >
              {INTERFACE_LANGUAGE_OPTIONS.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <a
            href={siteConfig.consoleRoutes.signIn}
            className='hidden rounded-lg px-3 py-2 text-sm font-medium text-[#0d1b3e]/65 transition hover:text-[#0d1b3e] xl:inline-flex'
          >
            {t('Sign in')}
          </a>
          <a
            href={signUpHref}
            className='inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#1D6FFB] to-[#0BB5FF] px-3 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-[0_0_44px_rgba(29,111,251,0.22)] transition hover:scale-[1.02] sm:px-4 sm:text-sm'
          >
            {t('Get API Key')} <span aria-hidden='true'>→</span>
          </a>
        </div>
      </div>
    </header>
  )
}

function subscribeAffiliatePreference(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener('popstate', onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener('popstate', onChange)
  }
}
