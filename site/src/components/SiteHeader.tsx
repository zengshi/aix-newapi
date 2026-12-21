import { useEffect, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import {
  withAffiliateParam,
} from '@/lib/api'

export function SiteHeader() {
  const [signUpHref, setSignUpHref] = useState<string>(siteConfig.consoleRoutes.signUp)

  useEffect(() => {
    setSignUpHref(withAffiliateParam(siteConfig.consoleRoutes.signUp))
  }, [])

  return (
    <header className="sticky top-0 z-50 border-b border-blue-200/50 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-5 px-4 sm:px-6 lg:px-8">
        <a href="/" className="flex items-center gap-2.5 font-semibold tracking-tight" aria-label="AixRelay home">
          <img
            src={siteConfig.brand.logoUrl}
            alt={siteConfig.brand.name}
            className="h-8 w-8 object-contain"
            width="32"
            height="32"
          />
          <span className="text-[15px] text-[#0d1b3e]">{siteConfig.brand.name}</span>
        </a>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {siteConfig.navigation.map((item) => {
            return (
              <a
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#0d1b3e]/65 transition hover:bg-blue-50 hover:text-[#0d1b3e]"
              >
                {item.label.en}
              </a>
            )
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <a
            href={siteConfig.consoleRoutes.signIn}
            className="rounded-lg px-3 py-2 text-sm font-medium text-[#0d1b3e]/65 transition hover:text-[#0d1b3e]"
          >
            Sign in
          </a>
          <a
            href={signUpHref}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#1D6FFB] to-[#0BB5FF] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_44px_rgba(29,111,251,0.22)] transition hover:scale-[1.02]"
          >
            Get API Key <span aria-hidden="true">→</span>
          </a>
        </div>

        <div className="flex items-center gap-3 md:hidden">
          <a href="/docs" className="text-sm font-medium text-[#0d1b3e]/65">
            Docs
          </a>
          <a
            href={signUpHref}
            className="inline-flex items-center rounded-full bg-gradient-to-r from-[#1D6FFB] to-[#0BB5FF] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_44px_rgba(29,111,251,0.22)]"
          >
            Get API Key
          </a>
        </div>
      </div>
    </header>
  )
}
