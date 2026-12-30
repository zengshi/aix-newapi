import { Check, Copy, RefreshCw, Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import type { PricingItem, PricingVendor, UserSelfData } from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'
import { fetchViewerPricing, type ViewerPricing } from '@/lib/pricing-api'

import { ModelPricingRows } from './ModelPricingRows'

function canonicalVendorName(name: string): string {
  if (name === '智谱') return 'Z.AI'
  if (name === '阿里巴巴') return 'Alibaba'
  if (name === 'Tencent TokenHub') return 'Tencent'
  return name
}

function displayVendorName(
  item: PricingItem,
  vendorMap: Map<number, string>
): string {
  const model = item.model_name.toLowerCase()
  if (model.startsWith('qwen')) return 'Alibaba'
  if (model === 'hy4' || model === 'hy4-flash' || model.startsWith('hunyuan')) {
    return 'Tencent'
  }
  if (model.startsWith('glm-')) return 'Z.AI'
  const vendor =
    (item.vendor_id && vendorMap.get(item.vendor_id)) || item.owner_by || '—'
  return canonicalVendorName(vendor)
}

export function PricingExplorer() {
  const [lang] = useSiteLang()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [models, setModels] = useState<PricingItem[]>([])
  const [vendors, setVendors] = useState<PricingVendor[]>([])
  const [groupRatios, setGroupRatios] = useState<Record<string, number>>({})
  const [groupLabels, setGroupLabels] = useState<Record<string, string>>({})
  const [quotaPerUnit, setQuotaPerUnit] = useState(0)
  const [viewer, setViewer] = useState<UserSelfData | null>(null)
  const [selectedGroup, setSelectedGroup] = useState('default')
  const [selectedVendor, setSelectedVendor] = useState(() =>
    typeof window === 'undefined'
      ? 'all'
      : (new URLSearchParams(window.location.search).get('vendor') ?? 'all')
  )
  const [billingFilter, setBillingFilter] = useState('all')
  const [query, setQuery] = useState(() =>
    typeof window === 'undefined'
      ? ''
      : (new URLSearchParams(window.location.search).get('search') ?? '')
  )
  const [copiedModel, setCopiedModel] = useState('')

  const applyPricing = useCallback((result: ViewerPricing | null) => {
    if (!result) {
      setError(true)
      setLoading(false)
      return
    }
    const data = result.pricing
    setModels(data.data ?? [])
    setVendors(data.vendors ?? [])
    setViewer(result.viewer)
    setQuotaPerUnit(data.quota_per_unit ?? 0)
    const ratios = data.group_ratio ?? {}
    setGroupRatios(ratios)
    setGroupLabels(data.usable_group ?? {})
    setSelectedGroup((current) =>
      Object.hasOwn(ratios, current) ? current : (Object.keys(ratios)[0] ?? '')
    )
    setLoading(false)
  }, [])

  useEffect(() => {
    void fetchViewerPricing().then(applyPricing)
  }, [applyPricing])

  const refresh = () => {
    setLoading(true)
    setError(false)
    void fetchViewerPricing().then(applyPricing)
  }

  const vendorMap = useMemo(
    () => new Map(vendors.map((vendor) => [vendor.id, vendor.name])),
    [vendors]
  )
  const vendorOptions = useMemo(
    () =>
      [
        ...new Set(models.map((item) => displayVendorName(item, vendorMap))),
      ].sort(),
    [models, vendorMap]
  )
  const activeGroupRatio = groupRatios[selectedGroup]

  const filteredModels = useMemo(() => {
    const search = query.trim().toLowerCase()
    return models
      .filter((item) => {
        if (
          item.enable_groups?.length &&
          !item.enable_groups.includes(selectedGroup) &&
          !item.enable_groups.includes('all')
        ) {
          return false
        }
        if (
          selectedVendor !== 'all' &&
          displayVendorName(item, vendorMap) !==
            canonicalVendorName(selectedVendor)
        ) {
          return false
        }
        if (billingFilter === 'token' && item.quota_type !== 0) return false
        if (billingFilter === 'fixed' && item.quota_type !== 1) return false
        const haystack =
          `${item.model_name} ${displayVendorName(item, vendorMap)} ${item.tags ?? ''} ${item.description ?? ''}`.toLowerCase()
        return !search || haystack.includes(search)
      })
      .sort(
        (a, b) =>
          a.model_name.localeCompare(b.model_name, 'en', {
            sensitivity: 'base',
          }) || a.model_name.localeCompare(b.model_name, 'en')
      )
  }, [models, selectedGroup, selectedVendor, billingFilter, query, vendorMap])

  const copyModel = async (name: string) => {
    try {
      await navigator.clipboard.writeText(name)
      setCopiedModel(name)
    } catch {
      setCopiedModel('')
    }
  }

  return (
    <div className='space-y-6' aria-busy={loading}>
      <div className='card-surface space-y-3 p-4 sm:p-5'>
        <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-12'>
          <div className='relative sm:col-span-2 lg:col-span-4'>
            <Search
              aria-hidden='true'
              className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--fg-subtle)]'
            />
            <input
              type='search'
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={pickText(lang, '搜索模型', 'Search models')}
              placeholder={pickText(
                lang,
                '搜索模型名、厂商或标签...',
                'Search models, vendors, or tags...'
              )}
              className='h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] pr-3 pl-9 text-sm outline-none focus:border-[var(--accent)]'
            />
          </div>
          <select
            value={selectedVendor}
            onChange={(event) => setSelectedVendor(event.target.value)}
            aria-label={pickText(lang, '厂商', 'Vendor')}
            className='h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm lg:col-span-2'
          >
            <option value='all'>
              {pickText(lang, '全部厂商', 'All vendors')}
            </option>
            {vendorOptions.map((vendor) => (
              <option key={vendor} value={vendor}>
                {vendor}
              </option>
            ))}
          </select>
          <select
            value={selectedGroup}
            onChange={(event) => setSelectedGroup(event.target.value)}
            aria-label={pickText(lang, '计费分组', 'Billing group')}
            disabled={loading || !Object.keys(groupRatios).length}
            className='h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm lg:col-span-2'
          >
            {Object.keys(groupRatios).map((group) => (
              <option key={group} value={group}>
                {groupLabels[group] || group}
              </option>
            ))}
          </select>
          <select
            value={billingFilter}
            onChange={(event) => setBillingFilter(event.target.value)}
            aria-label={pickText(lang, '计费方式', 'Billing mode')}
            className='h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm lg:col-span-2'
          >
            <option value='all'>
              {pickText(lang, '全部计费', 'All billing')}
            </option>
            <option value='token'>
              {pickText(lang, '按 Token', 'Per token')}
            </option>
            <option value='fixed'>
              {pickText(lang, '按次计费', 'Per request')}
            </option>
          </select>
          <button
            type='button'
            onClick={refresh}
            disabled={loading}
            className='inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--fg-muted)] disabled:opacity-50 lg:col-span-2'
          >
            <RefreshCw
              aria-hidden='true'
              className={`size-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            {pickText(lang, '刷新', 'Refresh')}
          </button>
        </div>
        <p className='text-xs leading-5 text-[var(--fg-muted)]'>
          {pickText(
            lang,
            '显示所选分组的实际单价，已包含分组倍率。Token 价格单位为 USD / 百万 Token。',
            'Displayed rates include the selected group multiplier. Token prices are in USD per million tokens.'
          )}
          {!viewer && (
            <>
              {' '}
              <a href='/sign-in' className='underline'>
                {pickText(
                  lang,
                  '登录以查看账号适用费率',
                  'Sign in for your account rates'
                )}
              </a>
            </>
          )}
        </p>
        {viewer && (viewer.role ?? 0) >= 10 && (
          <a
            href='/pricing'
            className='inline-block text-xs font-medium text-[var(--accent)] underline'
          >
            {pickText(
              lang,
              'New API 原生价格页（管理员）',
              'New API pricing (administrator)'
            )}
          </a>
        )}
      </div>

      {loading && (
        <div
          role='status'
          className='card-surface p-10 text-center text-sm text-[var(--fg-muted)]'
        >
          {pickText(lang, '正在同步当前价格...', 'Loading current prices...')}
        </div>
      )}
      {!loading && error && (
        <div role='alert' className='card-surface p-10 text-center'>
          <p className='text-sm'>
            {pickText(
              lang,
              '暂时无法加载当前价格，请重试或登录后查看。',
              'Current prices could not be loaded. Retry or sign in to continue.'
            )}
          </p>
          <button
            type='button'
            onClick={refresh}
            className='mt-4 rounded-lg bg-[var(--fg)] px-4 py-2 text-xs font-medium text-[var(--bg)]'
          >
            {pickText(lang, '重新加载', 'Retry')}
          </button>
        </div>
      )}
      {!loading && !error && (
        <>
          <p className='text-xs text-[var(--fg-muted)]' role='status'>
            {pickText(
              lang,
              `共匹配 ${filteredModels.length} 个模型`,
              `Showing ${filteredModels.length} models`
            )}{' '}
            · {groupLabels[selectedGroup] || selectedGroup}
          </p>
          {!filteredModels.length ? (
            <div className='card-surface p-10 text-center text-sm text-[var(--fg-muted)]'>
              {pickText(
                lang,
                '没有找到符合条件的模型。',
                'No models matched your filter.'
              )}
            </div>
          ) : (
            <div className='card-surface overflow-hidden'>
              <p className='border-b border-[var(--border)] px-4 py-2 text-xs text-[var(--fg-muted)] sm:hidden'>
                {pickText(
                  lang,
                  '左右滑动查看全部费率',
                  'Swipe horizontally to see all rates'
                )}
              </p>
              <div
                className='overflow-x-auto'
                role='region'
                tabIndex={0}
                aria-label={pickText(
                  lang,
                  '模型价格表，可横向滚动',
                  'Model prices, scroll horizontally'
                )}
              >
                <table className='w-full min-w-[960px] text-left text-sm'>
                  <caption className='sr-only'>
                    {pickText(
                      lang,
                      '模型输入、输出与缓存价格，单位 USD / 百万 Token',
                      'Model input, output and cache prices in USD per million tokens'
                    )}
                  </caption>
                  <thead className='bg-[var(--bg-subtle)] text-xs text-[var(--fg-muted)]'>
                    <tr>
                      {[
                        pickText(lang, '模型', 'Model'),
                        pickText(lang, '厂商', 'Vendor'),
                        pickText(lang, '输入', 'Input'),
                        pickText(lang, '输出', 'Output'),
                        pickText(lang, '缓存读取', 'Cache read'),
                        pickText(lang, '缓存写入', 'Cache write'),
                        pickText(lang, '比官方优惠', 'Savings vs official'),
                      ].map((label) => (
                        <th
                          scope='col'
                          key={label}
                          className='px-4 py-3 font-medium whitespace-nowrap'
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  {filteredModels.map((item) => (
                    <ModelPricingRows
                      key={item.model_name}
                      item={item}
                      vendor={displayVendorName(item, vendorMap)}
                      quotaPerUnit={quotaPerUnit}
                      groupRatio={activeGroupRatio}
                      lang={lang}
                      copyButton={
                        <button
                          type='button'
                          onClick={() => void copyModel(item.model_name)}
                          className='ml-1 inline-flex rounded p-1 align-middle text-[var(--fg-subtle)] hover:bg-[var(--bg-subtle)]'
                          aria-label={`${pickText(lang, '复制模型名', 'Copy model ID')} ${item.model_name}`}
                        >
                          {copiedModel === item.model_name ? (
                            <Check
                              aria-hidden='true'
                              className='size-3.5 text-emerald-500'
                            />
                          ) : (
                            <Copy aria-hidden='true' className='size-3.5' />
                          )}
                        </button>
                      }
                    />
                  ))}
                </table>
              </div>
            </div>
          )}
          <p className='text-xs leading-6 text-[var(--fg-subtle)]'>
            {pickText(
              lang,
              '价格与缓存规则实时读取自 New API 当前计费配置。缓存按上游实际返回的用量计费；“—”表示未单独配置。附加条件与阶梯按请求实际情况生效。历史日志使用调用当时保存的计费快照，最终金额还取决于实际用量及额度取整。',
              'Prices and cache rules use the current New API billing configuration. Cache charges depend on usage reported by the provider; “—” means no separate rate is configured. Tiers and additional conditions apply to each request. Historical logs retain their original pricing snapshots; final charges also depend on actual usage and quota rounding.'
            )}{' '}
            {pickText(
              lang,
              '优惠比例根据所选分组与官方常规输入、输出单价估算，不含缓存、批量与附加条件。区间表示输入、输出或官方时段费率不同；点击比例查看官方来源。参考美元报价（千问采用国际区），核对日期为 2026-12-30；无可靠参考价时显示“—”。',
              'Savings compare the selected group’s input/output rates with official standard USD rates, excluding cache, batch and additional conditions. Ranges reflect input/output or official time-based differences. Click a percentage for its source. Qwen uses international-region rates. References checked on 2026-12-30; “—” means no verified comparison.'
            )}
          </p>
        </>
      )}
    </div>
  )
}
