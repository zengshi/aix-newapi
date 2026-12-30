import { siteConfig } from '@/config/site.config'

export interface PublicStatusData {
  system_name?: string
  logo?: string
  server_address?: string
  version?: string
  footer_html?: string
  quota_per_unit?: number
  display_in_currency?: boolean
  quota_display_type?: string
  price?: number
  privacy_policy_enabled?: boolean
  user_agreement_enabled?: boolean
  state_monitor_enabled?: boolean
}

export interface UserSelfData {
  id: number
  username: string
  display_name?: string
  role?: number
  quota?: number
  group?: string
}

export interface PricingVendor {
  id: number
  name: string
  description?: string
  icon?: string
}

export interface PricingItem {
  model_name: string
  description?: string
  icon?: string
  tags?: string
  vendor_id?: number
  quota_type: number // 0: token-based, 1: per-request
  model_ratio: number
  model_price: number
  owner_by?: string
  completion_ratio: number
  enable_groups?: string[]
  supported_endpoint_types?: string[]
  billing_mode?: string
  billing_expr?: string
  cache_ratio?: number | null
  create_cache_ratio?: number | null
  image_ratio?: number | null
  audio_ratio?: number | null
  audio_completion_ratio?: number | null
  billing_usage_schema?: Record<string, unknown>
  billing_plugin_variants?: unknown[]
  ordinary_pricing?: boolean
}

export interface PricingResponse {
  success: boolean
  data: PricingItem[]
  vendors?: PricingVendor[]
  group_ratio?: Record<string, number>
  usable_group?: Record<string, string>
  quota_per_unit?: number
}

export interface StateMonitorModel {
  name?: string
  model?: string
  status: string | number
  latencyMs?: number | null
  uptime?: number | null
  checkedAt?: string | null
  statusCode?: number | null
  error?: string | null
}

export interface StateMonitorGroup {
  id?: number | string
  name: string
  models: StateMonitorModel[]
}

export interface StateMonitorSummary {
  total: number
  healthy: number
  degraded: number
  down: number
}

export interface StateMonitorStatus {
  intervalMs?: number
  groups: StateMonitorGroup[]
  summary?: StateMonitorSummary
}

export interface StateMonitorBucket {
  start: string
  end: string
  status: string
  latencyMs?: number | null
  checks?: number
  failed?: number
  slow?: number
  error?: string | null
}

export interface StateMonitorHistoryModel extends StateMonitorModel {
  buckets: StateMonitorBucket[]
}

export interface StateMonitorHistoryGroup {
  id?: number | string
  name: string
  models: StateMonitorHistoryModel[]
}

export interface StateMonitorHistory {
  enabled: boolean
  intervalMs?: number
  hours: number
  bucketMinutes: number
  bucketCount?: number
  groups: StateMonitorHistoryGroup[]
  summary?: StateMonitorSummary
}

export interface CampaignCoupon {
  id: number
  key: string
  quota: number
  status: number
  expired_time: number
}

async function fetchJson<T>(
  path: string,
  signal?: AbortSignal
): Promise<T | null> {
  try {
    const res = await fetch(path, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

export async function fetchPublicStatus(
  signal?: AbortSignal
): Promise<PublicStatusData | null> {
  const res = await fetchJson<{ success?: boolean; data?: PublicStatusData }>(
    '/api/status',
    signal
  )
  return res?.success ? (res.data ?? null) : null
}

export async function fetchCurrentUser(
  signal?: AbortSignal
): Promise<UserSelfData | null> {
  const res = await fetchJson<{ success?: boolean; data?: UserSelfData }>(
    '/api/user/self',
    signal
  )
  return res?.success && res.data?.id ? res.data : null
}

export async function fetchPricing(
  signal?: AbortSignal
): Promise<PricingResponse | null> {
  try {
    const response = await fetch('/api/pricing', {
      credentials: 'omit',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!response.ok) return null
    const pricing = (await response.json()) as PricingResponse
    return pricing.success && Array.isArray(pricing.data) ? pricing : null
  } catch {
    return null
  }
}

export async function fetchStateMonitorStatus(
  signal?: AbortSignal
): Promise<StateMonitorStatus | null> {
  const res = await fetchJson<{ success?: boolean; data?: StateMonitorStatus }>(
    '/api/state-monitor/status',
    signal
  )
  return res?.success ? (res.data ?? null) : null
}

export async function fetchStateMonitorHistory(
  hours = 24,
  signal?: AbortSignal
): Promise<StateMonitorHistory | null> {
  const res = await fetchJson<{
    success?: boolean
    data?: StateMonitorHistory
  }>(
    `/api/state-monitor/history?hours=${encodeURIComponent(String(hours))}&buckets=72`,
    signal
  )
  const history = res?.success ? (res.data ?? null) : null
  // An older backend cannot provide the requested resolution. Show the retry
  // state during a staggered rollout instead of relabeling hourly data.
  if (
    history?.enabled &&
    (history.bucketCount !== 72 || history.bucketMinutes !== (hours * 60) / 72)
  ) {
    return null
  }
  return history
}

export async function fetchCampaignCoupons(
  campaign: string,
  signal?: AbortSignal
): Promise<{
  success: boolean
  message?: string
  data: CampaignCoupon[]
} | null> {
  const query = campaign ? `?campaign=${encodeURIComponent(campaign)}` : ''
  return fetchJson<{
    success: boolean
    message?: string
    data: CampaignCoupon[]
  }>(`/api/coupon${query}`, signal)
}

export async function fetchLegalDocument(
  endpoint: '/api/privacy-policy' | '/api/user-agreement',
  signal?: AbortSignal
): Promise<string | null> {
  const res = await fetchJson<{ success?: boolean; data?: string }>(
    endpoint,
    signal
  )
  return res?.success && typeof res.data === 'string' && res.data.trim()
    ? res.data
    : null
}

export function getRuntimeApiBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location.origin) {
    return `${window.location.origin}/v1`
  }
  return siteConfig.brand.apiBaseUrl
}

export function withAffiliateParam(path: string): string {
  if (typeof window === 'undefined') return path
  try {
    const aff = window.localStorage.getItem('aff')?.trim()
    if (!aff) return path
    const sep = path.includes('?') ? '&' : '?'
    return `${path}${sep}aff=${encodeURIComponent(aff)}`
  } catch {
    return path
  }
}

export function formatUsdPerMillion(
  modelRatio: number,
  groupRatio = 1
): string {
  const price = modelRatio * 2 * groupRatio
  if (price === 0) return '$0.00'
  if (price < 0.01) return `$${price.toFixed(4)}`
  return `$${price.toFixed(2)}`
}

export function formatPerRequestUsd(
  modelPrice: number,
  groupRatio = 1
): string {
  const price = modelPrice * groupRatio
  if (price === 0) return '$0.00'
  if (price < 0.01) return `$${price.toFixed(4)}`
  return `$${price.toFixed(3)}`
}
