import { Check, Copy, RefreshCw, Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  fetchPricing,
  formatPerRequestUsd,
  formatUsdPerMillion,
  type PricingItem,
  type PricingVendor,
} from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

export function PricingExplorer() {
  const [lang] = useSiteLang()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [models, setModels] = useState<PricingItem[]>([])
  const [vendors, setVendors] = useState<PricingVendor[]>([])
  const [groupRatios, setGroupRatios] = useState<Record<string, number>>({})
  const [usableGroups, setUsableGroups] = useState<Record<string, string>>({})

  const [selectedGroup, setSelectedGroup] = useState<string>('default')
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
    const groups = data.usable_group ?? {}
    setGroupRatios(ratios)
    setUsableGroups(groups)
    const groupKeys = Object.keys(groups)
    if (groupKeys.length > 0 && !groups[selectedGroup]) {
      setSelectedGroup(groupKeys.includes('default') ? 'default' : groupKeys[0])
    }
    setLoading(false)
  }, [selectedGroup])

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

  const groupKeys = useMemo(() => {
    const keys = Object.keys(usableGroups)
    if (keys.length > 0) return keys
    return Object.keys(groupRatios)
  }, [usableGroups, groupRatios])

  const activeGroupRatio = groupRatios[selectedGroup] ?? 1

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase()
    return models.filter((item) => {
      if (
        selectedGroup &&
        item.enable_groups &&
        item.enable_groups.length > 0 &&
        !item.enable_groups.includes(selectedGroup) &&
        !item.enable_groups.includes('all')
      ) {
        return false
      }
      if (selectedVendor !== 'all') {
        const vName = item.vendor_id ? vendorMap.get(item.vendor_id) : item.owner_by
        if (String(item.vendor_id ?? '') !== selectedVendor && vName !== selectedVendor) {
          return false
        }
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
              {vendors.map((v) => (
                <option key={v.id} value={String(v.id)}>
                  {v.name}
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

        {groupKeys.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3.5">
            <span className="text-xs font-medium text-[var(--fg-muted)]">
              {pickText(lang, '计费分组：', 'Group tier:')}
            </span>
            {groupKeys.map((g) => {
              const ratio = groupRatios[g] ?? 1
              const active = g === selectedGroup
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGroup(g)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--fg)] text-[var(--bg)]'
                      : 'border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {usableGroups[g] || g}
                  <span className="ml-1 opacity-75">({ratio}x)</span>
                </button>
              )
            })}
          </div>
        )}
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
                `共匹配 ${filteredModels.length} 个模型（当前分组倍率 ${activeGroupRatio}x）`,
                `Showing ${filteredModels.length} models (group multiplier ${activeGroupRatio}x)`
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
                <table className="w-full min-w-[680px] text-left text-sm">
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
                      <th className="px-4 py-3 text-right font-medium">
                        {pickText(lang, '输入价格 / 1M', 'Input / 1M')}
                      </th>
                      <th className="px-4 py-3 text-right font-medium">
                        {pickText(lang, '输出价格 / 1M', 'Output / 1M')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredModels.map((item) => {
                      const vendorName =
                        (item.vendor_id && vendorMap.get(item.vendor_id)) ||
                        item.owner_by ||
                        '-'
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
                          <td className="code-block px-4 py-3 text-right text-xs font-medium">
                            {item.quota_type === 1
                              ? `${formatPerRequestUsd(item.model_price, activeGroupRatio)} / req`
                              : formatUsdPerMillion(item.model_ratio, activeGroupRatio)}
                          </td>
                          <td className="code-block px-4 py-3 text-right text-xs font-medium">
                            {item.quota_type === 1
                              ? '—'
                              : formatUsdPerMillion(
                                  item.model_ratio * (item.completion_ratio || 1),
                                  activeGroupRatio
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
        </>
      )}
    </div>
  )
}
