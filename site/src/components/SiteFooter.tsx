import { useEffect, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import { fetchPublicStatus, type PublicStatusData } from '@/lib/api'
import { useSiteTranslation } from '@/lib/i18n'

export function SiteFooter() {
  const { t } = useSiteTranslation()
  const [status, setStatus] = useState<PublicStatusData | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void fetchPublicStatus(controller.signal).then((data) => {
      if (data) setStatus(data)
    })
    return () => controller.abort()
  }, [])

  const brandName = status?.system_name?.trim() || siteConfig.brand.name
  const [year] = useState(() => new Date().getFullYear())
  const yearLabel =
    year > siteConfig.legal.copyrightStartYear
      ? `${siteConfig.legal.copyrightStartYear}-${year}`
      : String(year)

  return (
    <footer className='border-t border-[var(--border)] bg-[var(--bg-subtle)]'>
      <div className='mx-auto max-w-6xl px-4 py-12 sm:px-6'>
        <div className='grid gap-8 sm:grid-cols-2 lg:grid-cols-4'>
          <div className='space-y-3 sm:col-span-2 lg:col-span-1'>
            <div className='flex items-center gap-2 font-semibold'>
              <span className='flex size-7 items-center justify-center rounded-md bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-500 text-[11px] font-bold text-white'>
                {siteConfig.brand.monogram}
              </span>
              <span>{brandName}</span>
            </div>
            <p className='text-xs leading-relaxed text-[var(--fg-muted)]'>
              {t('Unified API Gateway for Open-Weight Models')}
            </p>
            {siteConfig.links.email && (
              <a
                href={`mailto:${siteConfig.links.email}`}
                className='inline-block text-xs text-[var(--fg-subtle)] hover:text-[var(--fg)]'
              >
                {siteConfig.links.email}
              </a>
            )}
          </div>

          <div className='space-y-2.5 text-xs'>
            <p className='font-semibold text-[var(--fg)]'>{t('Product')}</p>
            <ul className='space-y-2 text-[var(--fg-muted)]'>
              <li>
                <a href='/model-pricing' className='hover:text-[var(--fg)]'>
                  {t('Models & Pricing')}
                </a>
              </li>
              <li>
                <a href='/model-status' className='hover:text-[var(--fg)]'>
                  {t('Live Model Status')}
                </a>
              </li>
              <li>
                <a href='/coupon' className='hover:text-[var(--fg)]'>
                  {t('Promotions & Coupons')}
                </a>
              </li>
              <li>
                <a
                  href={siteConfig.consoleRoutes.playground}
                  className='hover:text-[var(--fg)]'
                >
                  {t('API Playground')}
                </a>
              </li>
            </ul>
          </div>

          <div className='space-y-2.5 text-xs'>
            <p className='font-semibold text-[var(--fg)]'>{t('Developers')}</p>
            <ul className='space-y-2 text-[var(--fg-muted)]'>
              <li>
                <a href='/docs' className='hover:text-[var(--fg)]'>
                  {t('Quickstart Docs')}
                </a>
              </li>
              <li>
                <a
                  href={siteConfig.consoleRoutes.keys}
                  className='hover:text-[var(--fg)]'
                >
                  {t('API Keys')}
                </a>
              </li>
              <li>
                <a
                  href={siteConfig.consoleRoutes.wallet}
                  className='hover:text-[var(--fg)]'
                >
                  {t('Wallet & Billing')}
                </a>
              </li>
              <li>
                <a
                  href={siteConfig.consoleRoutes.dashboard}
                  className='hover:text-[var(--fg)]'
                >
                  {t('Console Dashboard')}
                </a>
              </li>
            </ul>
          </div>

          <div className='space-y-2.5 text-xs'>
            <p className='font-semibold text-[var(--fg)]'>{t('Legal')}</p>
            <ul className='space-y-2 text-[var(--fg-muted)]'>
              <li>
                <a href='/terms' className='hover:text-[var(--fg)]'>
                  {t('Terms of Service')}
                </a>
              </li>
              <li>
                <a href='/privacy' className='hover:text-[var(--fg)]'>
                  {t('Privacy Policy')}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className='mt-10 flex flex-col items-start justify-between gap-3 border-t border-[var(--border)] pt-6 text-xs text-[var(--fg-subtle)] sm:flex-row sm:items-center'>
          <p>
            © {yearLabel} {brandName}. {t('All rights reserved.')}
            {siteConfig.legal.icp ? ` · ${siteConfig.legal.icp}` : ''}
          </p>
          <p className='text-[11px]'>
            {t('Same-origin integrated with API Console & Gateway')}
          </p>
        </div>
      </div>
    </footer>
  )
}
