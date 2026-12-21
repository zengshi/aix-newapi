import { Check, Copy, RefreshCw, Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  fetchPricing,
  formatPerRequestUsd,
  type PricingItem,
  type PricingVendor,
} from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

interface ReferenceRate {
  input: number
  output: number
}

const PUBLIC_REFERENCE_RATES: Record<string, ReferenceRate> = {
  'glm-5.4': { input: 1.4, output: 4.4 },
  'glm-5.3': { input: 1.4, output: 4.4 },
  'qwen4-max': { input: 1.413, output: 4.24 },
  hy4: { input: 0.83, output: 2.5 },
}

function formatDollar(value: number): string {
  if (!Number.isFinite(value)) return '—'
  if (value === 0) return '$0'
  return `$${value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')}`
}

function extractBillingRate(expression: string | undefined, variable: 'p' | 'c'): number | null {
  if (!expression) return null
  const match = expression.match(new RegExp(`\\b${variable}\\s*\\*\\s*([0-9]+(?:\\.[0-9]+)?)`))
  return match ? Number(match[1]) : null
}

function currentRates(item: PricingItem, groupRatio: number): ReferenceRate | null {
  if (item.billing_mode === 'tiered_expr') {
    const input = extractBillingRate(item.billing_expr, 'p')
    const output = extractBillingRate(item.billing_expr, 'c')
    if (input !== null && output !== null) {
      return { input: input * groupRatio, output: output * groupRatio }
    }
    return null
  }
  return {
    input: item.model_ratio * 2 * groupRatio,
    output: item.model_ratio * (item.completion_ratio || 1) * 2 * groupRatio,
  }
}

function savingsAmount(current: number, reference: number): string {
  if (!Number.isFinite(current) || !Number.isFinite(reference) || reference <= 0) return '—'
  const sign = current <= reference ? '−' : '+'
  return `${sign}${formatDollar(Math.abs(reference - current))}`
}

function savingsLabel(current: number, reference: number): string {
  if (!Number.isFinite(current) || !Number.isFinite(reference) || reference <= 0) return '—'
  const percent = Math.round((1 - current / reference) * 100)
  return percent >= 0 ? `${percent}%` : `${Math.abs(percent)}% higher`
}

function canonicalVendorName(name: string): string {
  if (name === '智谱') return 'Z.AI'
  if (name === '阿里巴巴') return 'Alibaba'
  if (name === 'Tencent TokenHub') return 'Tencent'
  return name
}

function displayVendorName(item: PricingItem, vendorMap: Map<number, string>): string {
  const model = item.model_name.toLowerCase()
  if (model === 'qwen4-max' || model.startsWith('qwen')) return 'Alibaba'
  if (model === 'hy4' || model === 'hy4-flash' || model.startsWith('hunyuan')) return 'Tencent'
  if (model.startsWith('glm-')) return 'Z.AI'
  const vendor = (item.vendor_id && vendorMap.get(item.vendor_id)) || item.owner_by || '-'
  return canonicalVendorName(vendor)
}

function RatePair({ rate }: { rate: ReferenceRate | null }) {
  if (!rate) return <span className="text-[var(--fg-subtle)]">—</span>
  return (
    <div className="space-y-0.5 whitespace-nowrap">
      <div><span className="mr-1 text-[var(--fg-subtle)]">In</span>{formatDollar(rate.input)}</div>
      <div><span className="mr-1 text-[var(--fg-subtle)]">Out</span>{formatDollar(rate.output)}</div>
    </div>
  )
}

export function PricingExplorer() {
  const [lang] = useSiteLang()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [models, setModels] = useState<PricingItem[]>([])
  const [vendors, setVendors] = useState<PricingVendor[]>([])
  const [groupRatios, setGroupRatios] = useState<Record<string, number>>({})

  const selectedGroup = 'default'
  const [selectedVendor, setSelectedVendor] = useState<string>('all')
  const [billingFilter, setBillingFilter] = useState<'all' | 'token' | 'fixed'>('all')
  const [query, setQuery] = useState('')
  const [copiedModel, setCopiedModel] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    const data = await fetchPricing()
    if (!data) {
      setError(true)
      setLoading(false)
      return
    }
    setModels(data.data ?? [])
    setVendors(data.vendors ?? [])
    const ratios = data.group_ratio ?? {}
    setGroupRatios(ratios)
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [])

  const vendorMap = useMemo(() => {
    const map = new Map<number, string>()
    for (const v of vendors) {
      map.set(v.id, v.name)
    }
    return map
  }, [vendors])

  const vendorOptions = useMemo(
    () => [...new Set(vendors.map((vendor) => canonicalVendorName(vendor.name)))],
    [vendors]
  )
  const activeGroupRatio = groupRatios.default ?? 1

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase()
    return models.filter((item) => {
      if (
        item.enable_groups &&
        item.enable_groups.length > 0 &&
        !item.enable_groups.includes(selectedGroup) &&
        !item.enable_groups.includes('all')
      ) {
        return false
      }
      if (selectedVendor !== 'all') {
        if (displayVendorName(item, vendorMap) !== selectedVendor) return false
      }
      if (billingFilter === 'token' && item.quota_type !== 0) return false
      if (billingFilter === 'fixed' && item.quota_type !== 1) return false
      if (q) {
        const hay = `${item.model_name} ${item.owner_by ?? ''} ${item.tags ?? ''} ${item.description ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [models, selectedGroup, selectedVendor, billingFilter, query, vendorMap])

  const copyModel = async (name: string) => {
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
      <div className="card-surface p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--fg-subtle)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={pickText(
                lang,
                '搜索模型名、厂商或标签，例如 claude / gpt / gemini...',
                'Search models, vendors, or tags...'
              )}
              className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={selectedVendor}
              onChange={(e) => setSelectedVendor(e.target.value)}
              className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm outline-none focus:border-[var(--accent)]"
            >
              <option value="all">{pickText(lang, '全部厂商', 'All vendors')}</option>
              {vendorOptions.map((vendor) => (
                <option key={vendor} value={vendor}>
                  {vendor}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={billingFilter}
              onChange={(e) => setBillingFilter(e.target.value as 'all' | 'token' | 'fixed')}
              className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm outline-none focus:border-[var(--accent)]"
            >
              <option value="all">{pickText(lang, '全部计费', 'All billing')}</option>
              <option value="token">{pickText(lang, '按 Token', 'Per token')}</option>
              <option value="fixed">{pickText(lang, '按次计费', 'Per request')}</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 md:col-span-2">
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            >
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              {pickText(lang, '刷新', 'Refresh')}
            </button>
          </div>
        </div>

      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="card-surface h-32 animate-pulse bg-[var(--bg-subtle)]"
            />
          ))}
        </div>
      ) : error ? (
        <div className="card-surface p-10 text-center">
          <p className="text-sm font-medium">
            {pickText(
              lang,
              '暂无法连接到实时定价接口 (/api/pricing)',
              'Unable to reach live pricing endpoint (/api/pricing)'
            )}
          </p>
          <p className="mt-1.5 text-xs text-[var(--fg-muted)]">
            {pickText(
              lang,
              '请确认 Nginx 已将 /api/ 反向代理至 aix-newapi 后端服务。',
              'Make sure Nginx proxies /api/ to your aix-newapi backend service.'
            )}
          </p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--fg)] px-4 text-xs font-medium text-[var(--bg)]"
          >
            <RefreshCw className="size-3.5" />
            {pickText(lang, '重新加载', 'Retry')}
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
            <span>
              {pickText(
                lang,
                `共匹配 ${filteredModels.length} 个模型（USD / 百万 Token）`,
                `Showing ${filteredModels.length} models (USD / 1M tokens)`
              )}
            </span>
          </div>

          {filteredModels.length === 0 ? (
            <div className="card-surface p-10 text-center text-sm text-[var(--fg-muted)]">
              {pickText(lang, '没有找到符合条件的模型。', 'No models matched your filter.')}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs text-[var(--fg-muted)]">
                    <tr>
                      <th className="px-4 py-3 font-medium">
                        {pickText(lang, '模型名称', 'Model')}
                      </th>
                      <th className="px-4 py-3 font-medium">
                        {pickText(lang, '厂商', 'Vendor')}
                      </th>
                      <th className="px-4 py-3 font-medium">
                        {pickText(lang, '计费模式', 'Billing')}
                      </th>
                      <th className="px-4 py-3 font-medium">
                        {pickText(lang, 'AixRelay 费率（输入 / 输出）', 'AixRelay rates (In / Out)')}
                      </th>
                      <th className="px-4 py-3 font-medium">
                        {pickText(lang, '原价（输入 / 输出）', 'Reference (In / Out)')}
                      </th>
                      <th className="px-4 py-3 font-medium">
                        {pickText(lang, '节省', 'Savings')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredModels.map((item) => {
                      const vendorName = displayVendorName(item, vendorMap)
                      const current = currentRates(item, activeGroupRatio)
                      const reference = PUBLIC_REFERENCE_RATES[item.model_name.toLowerCase()] ?? null
                      return (
                        <tr
                          key={item.model_name}
                          className="transition-colors hover:bg-[var(--bg-subtle)]/70"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="code-block font-medium">
                                {item.model_name}
                              </span>
                              <button
                                type="button"
                                onClick={() => void copyModel(item.model_name)}
                                className="rounded p-1 text-[var(--fg-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                                title={pickText(lang, '复制模型名', 'Copy model ID')}
                              >
                                {copiedModel === item.model_name ? (
                                  <Check className="size-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="size-3.5" />
                                )}
                              </button>
                            </div>
                            {item.description && (
                              <p className="mt-0.5 max-w-md truncate text-xs text-[var(--fg-subtle)]">
                                {item.description}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--fg-muted)]">
                            {vendorName}
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                              {item.quota_type === 1
                                ? pickText(lang, '按次', 'Per request')
                                : pickText(lang, '按量', 'Per token')}
                            </span>
                          </td>
                          <td className="code-block px-4 py-3 text-xs font-medium">
                            {item.quota_type === 1 ? (
                              `${formatPerRequestUsd(item.model_price, activeGroupRatio)} / req`
                            ) : (
                              <RatePair rate={current} />
                            )}
                          </td>
                          <td className="code-block px-4 py-3 text-xs font-medium">
                            <RatePair rate={item.quota_type === 1 ? null : reference} />
                          </td>
                          <td className="px-4 py-3 align-top text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            {item.quota_type === 1 || !reference || !current ? (
                              '—'
                            ) : (
                              <div className="space-y-0.5 whitespace-nowrap">
                                <div>
                                  In {savingsAmount(current.input, reference.input)} ({savingsLabel(current.input, reference.input)})
                                </div>
                                <div>
                                  Out {savingsAmount(current.output, reference.output)} ({savingsLabel(current.output, reference.output)})
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <p className="text-xs leading-6 text-[var(--fg-subtle)]">
            {pickText(
              lang,
              '费率按每百万 Token 计。原价仅在可对应的公开参考价中展示；未核实的型号显示为 —。',
              'Rates are per 1M tokens. Public reference prices are shown only where a matching rate is available; unverified models show —.'
            )}
            {' '}
            <a className="underline hover:text-[var(--fg)]" href="https://www.alibabacloud.com/help/en/model-studio/model-pricing" target="_blank" rel="noreferrer">Alibaba</a>
            {' · '}
            <a className="underline hover:text-[var(--fg)]" href="https://docs.z.ai/guides/overview/pricing" target="_blank" rel="noreferrer">Z.AI</a>
          </p>
        </>
      )}
    </div>
  )
}
