import { ArrowRight, Globe, Menu, Moon, Sun, User, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import {
  fetchCurrentUser,
  fetchPublicStatus,
  withAffiliateParam,
  type PublicStatusData,
  type UserSelfData,
} from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

interface SiteHeaderProps {
  currentPath?: string
}

export function SiteHeader({ currentPath = '/' }: SiteHeaderProps) {
  const [lang, setLang] = useSiteLang()
  const [dark, setDark] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [user, setUser] = useState<UserSelfData | null>(null)
  const [status, setStatus] = useState<PublicStatusData | null>(null)
  const [signUpHref, setSignUpHref] = useState<string>(siteConfig.consoleRoutes.signUp)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
    setSignUpHref(withAffiliateParam(siteConfig.consoleRoutes.signUp))

    const controller = new AbortController()
    void fetchPublicStatus(controller.signal).then((data) => {
      if (data) setStatus(data)
    })
    void fetchCurrentUser(controller.signal).then((u) => {
      if (u) setUser(u)
    })
    return () => controller.abort()
  }, [])

  const toggleTheme = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    try {
      window.localStorage.setItem('site-theme', next ? 'dark' : 'light')
    } catch {
      // ignore storage errors
    }
  }

  const toggleLang = () => {
    setLang(lang === 'zh' ? 'en' : 'zh')
  }

  const brandName = status?.system_name?.trim() || siteConfig.brand.name
  const logoSrc = status?.logo?.trim() || siteConfig.brand.logoUrl

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <a href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={brandName}
              className="size-8 rounded-lg border border-[var(--border)] object-cover"
            />
          ) : (
            <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-500 text-xs font-bold text-white shadow-sm">
              {siteConfig.brand.monogram}
            </span>
          )}
          <span className="text-[15px]">{brandName}</span>
        </a>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {siteConfig.navigation.map((item) => {
            const href: string = item.href
            const active =
              currentPath === href ||
              (href !== '/' && currentPath.startsWith(href))
            return (
              <a
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                    : 'text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]'
                }`}
              >
                {item.label[lang]}
              </a>
            )
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--fg-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            aria-label={pickText(lang, '切换语言', 'Switch language')}
          >
            <Globe className="size-3.5" />
            {lang === 'zh' ? 'EN' : '中文'}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            aria-label={pickText(lang, '切换深浅主题', 'Toggle color theme')}
          >
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          {user ? (
            <a
              href={siteConfig.consoleRoutes.dashboard}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--fg)] px-3.5 text-xs font-medium text-[var(--bg)] transition-opacity hover:opacity-90"
            >
              <User className="size-3.5" />
              <span className="max-w-[96px] truncate">
                {user.display_name || user.username}
              </span>
              <ArrowRight className="size-3.5" />
            </a>
          ) : (
            <>
              <a
                href={siteConfig.consoleRoutes.signIn}
                className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-[var(--fg-muted)] transition-colors hover:text-[var(--fg)]"
              >
                {pickText(lang, '登录', 'Sign in')}
              </a>
              <a
                href={signUpHref}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--fg)] px-3.5 text-xs font-medium text-[var(--bg)] transition-opacity hover:opacity-90"
              >
                {pickText(lang, '免费开始', 'Get started')}
                <ArrowRight className="size-3.5" />
              </a>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 md:hidden">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex h-8 items-center rounded-lg border border-[var(--border)] px-2 text-xs text-[var(--fg-muted)]"
          >
            {lang === 'zh' ? 'EN' : '中'}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg-muted)]"
            aria-label="Toggle theme"
          >
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg)]"
            aria-label="Menu"
          >
            {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[var(--border)] bg-[var(--bg)] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {siteConfig.navigation.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
              >
                {item.label[lang]}
              </a>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 border-t border-[var(--border)] pt-3">
            {user ? (
              <a
                href={siteConfig.consoleRoutes.dashboard}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--fg)] text-sm font-medium text-[var(--bg)]"
              >
                {pickText(lang, '进入控制台', 'Open Console')}
                <ArrowRight className="size-4" />
              </a>
            ) : (
              <>
                <a
                  href={siteConfig.consoleRoutes.signIn}
                  className="flex h-9 flex-1 items-center justify-center rounded-lg border border-[var(--border)] text-sm font-medium"
                >
                  {pickText(lang, '登录', 'Sign in')}
                </a>
                <a
                  href={signUpHref}
                  className="flex h-9 flex-1 items-center justify-center rounded-lg bg-[var(--fg)] text-sm font-medium text-[var(--bg)]"
                >
                  {pickText(lang, '免费开始', 'Get started')}
                </a>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
