import { useEffect, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import { fetchPublicStatus, type PublicStatusData } from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

export function SiteFooter() {
  const [lang] = useSiteLang()
  const [status, setStatus] = useState<PublicStatusData | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void fetchPublicStatus(controller.signal).then((data) => {
      if (data) setStatus(data)
    })
    return () => controller.abort()
  }, [])

  const brandName = status?.system_name?.trim() || siteConfig.brand.name
  const year = new Date().getFullYear()
  const yearLabel =
    year > siteConfig.legal.copyrightStartYear
      ? `${siteConfig.legal.copyrightStartYear}-${year}`
      : String(year)

  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg-subtle)]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3 sm:col-span-2 lg:col-span-1">
            <div className="flex items-center gap-2 font-semibold">
              <span className="flex size-7 items-center justify-center rounded-md bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-500 text-[11px] font-bold text-white">
                {siteConfig.brand.monogram}
              </span>
              <span>{brandName}</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
              {siteConfig.brand.tagline[lang]}
            </p>
            {siteConfig.links.email && (
              <a
                href={`mailto:${siteConfig.links.email}`}
                className="inline-block text-xs text-[var(--fg-subtle)] hover:text-[var(--fg)]"
              >
                {siteConfig.links.email}
              </a>
            )}
          </div>

          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-[var(--fg)]">
              {pickText(lang, '产品与服务', 'Product')}
            </p>
            <ul className="space-y-2 text-[var(--fg-muted)]">
              <li>
                <a href="/model-pricing" className="hover:text-[var(--fg)]">
                  {pickText(lang, '模型与实时定价', 'Models & Pricing')}
                </a>
              </li>
              <li>
                <a href="/model-status" className="hover:text-[var(--fg)]">
                  {pickText(lang, '实时健康监控', 'Live Model Status')}
                </a>
              </li>
              <li>
                <a href="/coupon" className="hover:text-[var(--fg)]">
                  {pickText(lang, '领券与活动', 'Promotions & Coupons')}
                </a>
              </li>
              <li>
                <a
                  href={siteConfig.consoleRoutes.playground}
                  className="hover:text-[var(--fg)]"
                >
                  {pickText(lang, '在线调试 Playground', 'API Playground')}
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-[var(--fg)]">
              {pickText(lang, '开发者', 'Developers')}
            </p>
            <ul className="space-y-2 text-[var(--fg-muted)]">
              <li>
                <a href="/docs" className="hover:text-[var(--fg)]">
                  {pickText(lang, '快速接入指南', 'Quickstart Docs')}
                </a>
              </li>
              <li>
                <a
                  href={siteConfig.consoleRoutes.keys}
                  className="hover:text-[var(--fg)]"
                >
                  {pickText(lang, 'API 密钥管理', 'API Keys')}
                </a>
              </li>
              <li>
                <a
                  href={siteConfig.consoleRoutes.wallet}
                  className="hover:text-[var(--fg)]"
                >
                  {pickText(lang, '钱包与账单', 'Wallet & Billing')}
                </a>
              </li>
              <li>
                <a
                  href={siteConfig.consoleRoutes.dashboard}
                  className="hover:text-[var(--fg)]"
                >
                  {pickText(lang, '控制台总览', 'Console Dashboard')}
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-xs">
            <p className="font-semibold text-[var(--fg)]">
              {pickText(lang, '条款与合规', 'Legal')}
            </p>
            <ul className="space-y-2 text-[var(--fg-muted)]">
              <li>
                <a href="/terms" className="hover:text-[var(--fg)]">
                  {pickText(lang, '服务条款', 'Terms of Service')}
                </a>
              </li>
              <li>
                <a href="/privacy" className="hover:text-[var(--fg)]">
                  {pickText(lang, '隐私政策', 'Privacy Policy')}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[var(--border)] pt-6 text-xs text-[var(--fg-subtle)] sm:flex-row sm:items-center">
          <p>
            © {yearLabel} {brandName}.{' '}
            {pickText(lang, '保留所有权利。', 'All rights reserved.')}
            {siteConfig.legal.icp ? ` · ${siteConfig.legal.icp}` : ''}
          </p>
          <p className="text-[11px]">
            {pickText(
              lang,
              '同源无缝直连后台控制台与推理网关',
              'Same-origin integrated with API Console & Gateway'
            )}
          </p>
        </div>
      </div>
    </footer>
  )
}
