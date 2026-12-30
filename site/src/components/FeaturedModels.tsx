import { ArrowRight, Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import {
  fetchPricing,
  formatPerRequestUsd,
  formatUsdPerMillion,
  type PricingItem,
} from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

const FALLBACK_PREVIEW: PricingItem[] = [
  { model_name: 'claude-opus-4-6', owner_by: 'Anthropic', quota_type: 0, model_ratio: 7.5, completion_ratio: 5, model_price: 0 },
  { model_name: 'claude-sonnet-4-6', owner_by: 'Anthropic', quota_type: 0, model_ratio: 1.5, completion_ratio: 5, model_price: 0 },
  { model_name: 'gpt-5.4', owner_by: 'OpenAI', quota_type: 0, model_ratio: 1.25, completion_ratio: 4, model_price: 0 },
  { model_name: 'gpt-5-mini', owner_by: 'OpenAI', quota_type: 0, model_ratio: 0.15, completion_ratio: 4, model_price: 0 },
  { model_name: 'gemini-2.5-pro', owner_by: 'Google', quota_type: 0, model_ratio: 0.625, completion_ratio: 8, model_price: 0 },
  { model_name: 'deepseek-chat', owner_by: 'DeepSeek', quota_type: 0, model_ratio: 0.14, completion_ratio: 2, model_price: 0 },
]

export function FeaturedModels() {
  const [lang] = useSiteLang()
  const [items, setItems] = useState<PricingItem[]>(FALLBACK_PREVIEW)
  const [live, setLive] = useState(false)
  const [copiedModel, setCopiedModel] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    void fetchPricing(controller.signal).then((res) => {
      if (!res?.data || res.data.length === 0) return
      const byName = new Map(res.data.map((m) => [m.model_name.toLowerCase(), m]))
      const picked: PricingItem[] = []
      for (const hint of siteConfig.featuredModelHints) {
        const hit = byName.get(hint.toLowerCase())
        if (hit) picked.push(hit)
      }
      for (const item of res.data) {
        if (picked.length >= 6) break
        if (!picked.some((p) => p.model_name === item.model_name)) {
          picked.push(item)
        }
      }
      if (picked.length > 0) {
        setItems(picked.slice(0, 6))
        setLive(true)
      }
    })
    return () => controller.abort()
  }, [])

  const copyName = async (name: string) => {
    try {
      await navigator.clipboard.writeText(name)
      setCopiedModel(name)
      window.setTimeout(() => setCopiedModel(''), 1500)
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
            {live
              ? pickText(lang, '实时同步自后台模型定价', 'Live synced from gateway pricing')
              : pickText(lang, '主流模型目录预览', 'Frontier Model Directory')}
          </span>
          <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {pickText(lang, '透明定价，即用即付', 'Transparent, Pay-As-You-Go Pricing')}
          </h2>
        </div>
        <a
          href="/model-pricing"
          className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] hover:underline"
        >
          {pickText(lang, '查看全部模型定价', 'Explore full pricing table')}
          <ArrowRight className="size-4" />
        </a>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div
            key={item.model_name}
            className="card-surface card-surface-hover flex flex-col justify-between p-5"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                  {item.owner_by || pickText(lang, '统一网关', 'Unified')}
                </span>
                <button
                  type="button"
                  onClick={() => void copyName(item.model_name)}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-[var(--fg-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                  title={pickText(lang, '复制模型名', 'Copy model ID')}
                >
                  {copiedModel === item.model_name ? (
                    <Check className="size-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                </button>
              </div>
              <p className="code-block mt-3 truncate text-sm font-semibold">
                {item.model_name}
              </p>
              {item.description && (
                <p className="mt-1.5 line-clamp-2 text-xs text-[var(--fg-muted)]">
                  {item.description}
                </p>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs">
              {item.quota_type === 1 ? (
                <div className="flex w-full items-center justify-between">
                  <span className="text-[var(--fg-muted)]">
                    {pickText(lang, '按次计费', 'Per request')}
                  </span>
                  <span className="code-block font-semibold">
                    {formatPerRequestUsd(item.model_price)} / req
                  </span>
                </div>
              ) : (
                <>
                  <div>
                    <span className="text-[var(--fg-subtle)]">
                      {pickText(lang, '输入 ', 'In ')}
                    </span>
                    <span className="code-block font-semibold">
                      {formatUsdPerMillion(item.model_ratio)}
                    </span>
                    <span className="text-[10px] text-[var(--fg-subtle)]">/1M</span>
                  </div>
                  <div>
                    <span className="text-[var(--fg-subtle)]">
                      {pickText(lang, '输出 ', 'Out ')}
                    </span>
                    <span className="code-block font-semibold">
                      {formatUsdPerMillion(item.model_ratio * (item.completion_ratio || 1))}
                    </span>
                    <span className="text-[10px] text-[var(--fg-subtle)]">/1M</span>
                  </div>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
