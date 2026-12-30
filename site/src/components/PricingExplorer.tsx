import { Check, Copy, RefreshCw, Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import type { PricingItem, PricingVendor, UserSelfData } from '@/lib/api'
import { useSiteLang, useSiteTranslation } from '@/lib/i18n'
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
  const { t } = useSiteTranslation()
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
        const description = item.description || ''
        const haystack =
          `${item.model_name} ${displayVendorName(item, vendorMap)} ${item.tags ?? ''} ${description} ${t(description, { defaultValue: description })}`.toLowerCase()
        return !search || haystack.includes(search)
      })
      .sort(
        (a, b) =>
          a.model_name.localeCompare(b.model_name, 'en', {
            sensitivity: 'base',
          }) || a.model_name.localeCompare(b.model_name, 'en')
      )
  }, [
    models,
    selectedGroup,
    selectedVendor,
    billingFilter,
    query,
    vendorMap,
    t,
  ])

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
              aria-label={t('Search models')}
              placeholder={t('Search models, vendors, or tags...')}
              className='h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] pr-3 pl-9 text-sm outline-none focus:border-[var(--accent)]'
            />
          </div>
          <select
            value={selectedVendor}
            onChange={(event) => setSelectedVendor(event.target.value)}
            aria-label={t('Vendor')}
            className='h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm lg:col-span-2'
          >
            <option value='all'>{t('All vendors')}</option>
            {vendorOptions.map((vendor) => (
              <option key={vendor} value={vendor}>
                {vendor}
              </option>
            ))}
          </select>
          <select
            value={selectedGroup}
            onChange={(event) => setSelectedGroup(event.target.value)}
            aria-label={t('Billing group')}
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
            aria-label={t('Billing mode')}
            className='h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm lg:col-span-2'
          >
            <option value='all'>{t('All billing')}</option>
            <option value='token'>{t('Per token')}</option>
            <option value='fixed'>{t('Per request')}</option>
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
            {t('Refresh')}
          </button>
        </div>
        <p className='text-xs leading-5 text-[var(--fg-muted)]'>
          {t(
            'Displayed rates include the selected group multiplier. Token prices are in USD per million tokens.'
          )}
          {!viewer && (
            <>
              {' '}
              <a href='/sign-in' className='underline'>
                {t('Sign in for your account rates')}
              </a>
            </>
          )}
        </p>
        {viewer && (viewer.role ?? 0) >= 10 && (
          <a
            href='/pricing'
            className='inline-block text-xs font-medium text-[var(--accent)] underline'
          >
            {t('New API pricing (administrator)')}
          </a>
        )}
      </div>

      {loading && (
        <div
          role='status'
          className='card-surface p-10 text-center text-sm text-[var(--fg-muted)]'
        >
          {t('Loading current prices...')}
        </div>
      )}
      {!loading && error && (
        <div role='alert' className='card-surface p-10 text-center'>
          <p className='text-sm'>
            {t(
              'Current prices could not be loaded. Retry or sign in to continue.'
            )}
          </p>
          <button
            type='button'
            onClick={refresh}
            className='mt-4 rounded-lg bg-[var(--fg)] px-4 py-2 text-xs font-medium text-[var(--bg)]'
          >
            {t('Retry')}
          </button>
        </div>
      )}
      {!loading && !error && (
        <>
          <p className='text-xs text-[var(--fg-muted)]' role='status'>
            {t('Models found: {{count}}', { count: filteredModels.length })} ·{' '}
            {groupLabels[selectedGroup] || selectedGroup}
          </p>
          {!filteredModels.length ? (
            <div className='card-surface p-10 text-center text-sm text-[var(--fg-muted)]'>
              {t('No models matched your filter.')}
            </div>
          ) : (
            <div className='card-surface overflow-hidden'>
              <p className='border-b border-[var(--border)] px-4 py-2 text-xs text-[var(--fg-muted)] sm:hidden'>
                {t('Swipe horizontally to see all rates')}
              </p>
              <div
                className='overflow-x-auto'
                role='region'
                tabIndex={0}
                aria-label={t('Model prices, scroll horizontally')}
              >
                <table className='w-full min-w-[960px] text-left text-sm'>
                  <caption className='sr-only'>
                    {t(
                      'Model input, output and cache prices in USD per million tokens'
                    )}
                  </caption>
                  <thead className='bg-[var(--bg-subtle)] text-xs text-[var(--fg-muted)]'>
                    <tr>
                      {[
                        t('Model'),
                        t('Vendor'),
                        t('Input'),
                        t('Output'),
                        t('Cache read'),
                        t('Cache write'),
                        t('Savings vs official'),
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
                          aria-label={`${t('Copy model ID')} ${item.model_name}`}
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
            {t(
              'Prices and cache rules use the current New API billing configuration. Cache charges depend on usage reported by the provider; “—” means no separate rate is configured. Tiers and additional conditions apply to each request. Historical logs retain their original pricing snapshots; final charges also depend on actual usage and quota rounding.'
            )}{' '}
            {t(
              'Savings compare the selected group’s input/output rates with official standard USD rates, excluding cache, batch and additional conditions. Ranges reflect input/output or official time-based differences. Click a percentage for its source. Qwen uses international-region rates. References checked on 2026-12-30; “—” means no verified comparison.'
            )}
          </p>
          <p className='text-xs leading-6 text-[var(--fg-subtle)]'>
            {t(
              'MiniMax M3 uses the current Standard rates after the permanent discount, matched to each context tier.'
            )}{' '}
            {t(
              'HY prices are converted from CNY at 1 USD = 6.6726 CNY (2026-12-29). HY4 includes the official 50% promotion through 2026-12-31 23:59:59 (UTC+8), then uses list prices. Negative savings mean a higher price than the official rate.'
            )}{' '}
            <a
              href='https://api.frankfurter.dev/v1/2026-12-29?base=USD&symbols=CNY'
              target='_blank'
              rel='noreferrer'
              className='underline'
            >
              {t('Exchange-rate source')}
            </a>
          </p>
        </>
      )}
    </div>
  )
}
