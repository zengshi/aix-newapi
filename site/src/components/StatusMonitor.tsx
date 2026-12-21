import { Activity, AlertTriangle, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import {
  fetchStateMonitorHistory,
  type StateMonitorHistory,
} from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

function normalizeStatus(raw: string | number): 'healthy' | 'degraded' | 'down' | 'unknown' {
  if (typeof raw === 'number') {
    if (raw === 1) return 'healthy'
    if (raw === 2) return 'degraded'
    if (raw === 0) return 'down'
    return 'unknown'
  }
  const s = String(raw).toLowerCase()
  if (s === 'healthy' || s === 'up' || s === 'ok' || s === 'online') return 'healthy'
  if (s === 'degraded' || s === 'slow' || s === 'warning') return 'degraded'
  if (s === 'down' || s === 'error' || s === 'failed' || s === 'offline') return 'down'
  return 'unknown'
}

function statusBarColor(status: string): string {
  switch (normalizeStatus(status)) {
    case 'healthy':
      return 'bg-emerald-500'
    case 'degraded':
      return 'bg-amber-400'
    case 'down':
      return 'bg-rose-500'
    default:
      return 'bg-zinc-400/40 dark:bg-zinc-700'
  }
}

export function StatusMonitor() {
  const [lang] = useSiteLang()
  const [hours, setHours] = useState<number>(720)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [historyData, setHistoryData] = useState<StateMonitorHistory | null>(null)
  const [lastUpdated, setLastUpdated] = useState<string>('')
  const requestId = useRef(0)

  const load = useCallback(async (rangeHours: number) => {
    const currentRequest = ++requestId.current
    setLoading(true)
    setLoadError(false)
    const history = await fetchStateMonitorHistory(rangeHours, AbortSignal.timeout(15_000))
    if (currentRequest !== requestId.current) return
    setHistoryData(history)
    setLoadError(!history)
    setLastUpdated(new Date().toLocaleTimeString())
    setLoading(false)
  }, [])

  useEffect(() => {
    void load(hours)
    const timer = window.setInterval(() => void load(hours), 60_000)
    return () => {
      window.clearInterval(timer)
      requestId.current++
    }
  }, [hours, load])

  const summary = historyData?.summary
  const groups = historyData?.groups ?? []
  const hasDown = Boolean(summary && summary.down > 0)
  const hasDegraded = Boolean(summary && !hasDown && summary.degraded > 0)

  return (
    <div className="space-y-6">
      <div
        className={`card-surface flex flex-wrap items-center justify-between gap-4 p-5 ${
          hasDown
            ? 'border-rose-500/40 bg-rose-500/5'
            : hasDegraded
              ? 'border-amber-500/40 bg-amber-500/5'
              : 'border-emerald-500/35 bg-emerald-500/5'
        }`}
      >
        <div className="flex items-center gap-3">
          {hasDown ? (
            <XCircle className="size-6 text-rose-500" />
          ) : hasDegraded ? (
            <AlertTriangle className="size-6 text-amber-500" />
          ) : (
            <CheckCircle2 className="size-6 text-emerald-500" />
          )}
          <div>
            <p className="text-base font-semibold">
              {!summary
                ? pickText(lang, '正在加载监控历史', 'Loading monitor history')
                : hasDown
                  ? pickText(lang, '部分模型探测异常', 'Partial model outage detected')
                  : hasDegraded
                    ? pickText(lang, '部分模型响应波动', 'Degraded latency detected on some models')
                    : pickText(lang, '所有监控模型运行正常', 'All monitored models are operational')}
            </p>
            <p className="text-xs text-[var(--fg-muted)]">
              {lastUpdated
                ? pickText(lang, `最近更新：${lastUpdated} · 每 60 秒自动刷新`, `Last checked ${lastUpdated} · Auto-refreshes every 60s`)
                : pickText(lang, '从监控历史记录更新', 'Updated from recorded monitor checks')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {[6, 24, 72, 720].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHours(h)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                hours === h
                  ? 'bg-[var(--fg)] text-[var(--bg)]'
                  : 'border border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              {h === 720 ? '30d' : `${h}h`}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load(hours)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            {pickText(lang, '刷新', 'Refresh')}
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="card-surface p-4">
            <p className="text-xs text-[var(--fg-muted)]">{pickText(lang, '监控总数', 'Total')}</p>
            <p className="mt-1 text-2xl font-semibold">{summary.total}</p>
          </div>
          <div className="card-surface p-4">
            <p className="text-xs text-emerald-600 dark:text-emerald-400">
              {pickText(lang, '健康正常', 'Healthy')}
            </p>
            <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
              {summary.healthy}
            </p>
          </div>
          <div className="card-surface p-4">
            <p className="text-xs text-amber-600 dark:text-amber-400">
              {pickText(lang, '性能波动', 'Degraded')}
            </p>
            <p className="mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-400">
              {summary.degraded}
            </p>
          </div>
          <div className="card-surface p-4">
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {pickText(lang, '不可用', 'Down')}
            </p>
            <p className="mt-1 text-2xl font-semibold text-rose-600 dark:text-rose-400">
              {summary.down}
            </p>
          </div>
        </div>
      )}

      {loading && groups.length === 0 ? (
        <div className="space-y-4">
          <div className="card-surface h-40 animate-pulse bg-[var(--bg-subtle)]" />
          <div className="card-surface h-40 animate-pulse bg-[var(--bg-subtle)]" />
        </div>
      ) : loadError ? (
        <div className="card-surface p-10 text-center">
          <Activity className="mx-auto size-8 text-[var(--fg-subtle)]" />
          <p className="mt-3 text-sm font-medium">
            {pickText(lang, '暂时无法读取监控历史', 'Unable to load monitor history')}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            {pickText(lang, '请稍后重试，页面不会等待实时探针结束。', 'Please retry shortly. The page does not wait for live probes.')}
          </p>
        </div>
      ) : groups.length === 0 ? (
        <div className="card-surface p-10 text-center">
          <Activity className="mx-auto size-8 text-[var(--fg-subtle)]" />
          <p className="mt-3 text-sm font-medium">
            {pickText(
              lang,
              '后台尚未启用或配置模型状态监控分组',
              'No state monitor groups configured yet'
            )}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            {pickText(
              lang,
              '管理员可在控制台「系统设置 → 杂项 → 状态监控」中添加监控模型后自动展示。',
              'Admins can configure monitored models under Console → System Settings → Miscellaneous.'
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={String(group.id ?? group.name)} className="card-surface overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-3">
                <h3 className="text-sm font-semibold">{group.name}</h3>
                <span className="text-xs text-[var(--fg-muted)]">
                  {group.models.length} {pickText(lang, '个模型', 'models')}
                </span>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {group.models.map((item) => {
                  const label = item.name || item.model || 'unknown'
                  const st = normalizeStatus(item.status)
                  const buckets = 'buckets' in item && Array.isArray(item.buckets) ? item.buckets : []
                  return (
                    <div key={label} className="space-y-2.5 px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className={`size-2.5 rounded-full ${statusBarColor(String(item.status))}`} />
                          <span className="code-block text-sm font-medium">{label}</span>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-[var(--fg-muted)]">
                          {typeof item.latencyMs === 'number' && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="size-3.5" />
                              {Math.round(item.latencyMs)} ms
                            </span>
                          )}
                          {typeof item.uptime === 'number' && (
                            <span className="font-medium text-[var(--fg)]">
                              {(item.uptime <= 1 ? item.uptime * 100 : item.uptime).toFixed(2)}%
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              st === 'healthy'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : st === 'degraded'
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : st === 'down'
                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                    : 'bg-zinc-500/15 text-zinc-500'
                            }`}
                          >
                            {st === 'healthy'
                              ? pickText(lang, '正常', 'Healthy')
                              : st === 'degraded'
                                ? pickText(lang, '波动', 'Degraded')
                                : st === 'down'
                                  ? pickText(lang, '异常', 'Down')
                                  : pickText(lang, '未知', 'Unknown')}
                          </span>
                        </div>
                      </div>

                      {buckets.length > 0 && (
                        <div className="flex h-6 items-end gap-[2px]" aria-label="Uptime history">
                          {buckets.map((bucket, idx) => (
                            <div
                              key={`${bucket.start}-${idx}`}
                              className={`h-full flex-1 rounded-[2px] opacity-85 transition-opacity hover:opacity-100 ${statusBarColor(bucket.status)}`}
                              title={`${bucket.start} · ${bucket.status}${bucket.latencyMs ? ` (${Math.round(bucket.latencyMs)}ms)` : ''}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
