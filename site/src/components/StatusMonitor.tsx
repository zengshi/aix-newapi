import { Activity, AlertTriangle, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { fetchStateMonitorHistory, type StateMonitorBucket, type StateMonitorHistory } from '@/lib/api'
import { pickText, useSiteLang, type SiteLang } from '@/lib/i18n'

const historyRanges = [
  { hours: 6, minutes: 5 },
  { hours: 24, minutes: 20 },
  { hours: 72, minutes: 60 },
  { hours: 720, minutes: 600 },
]
const historyCellCount = 72
const historyCells = Array.from({ length: historyCellCount }, (_, index) => ({
  id: `cell-${index}`,
  index,
}))
const statusBadgeClasses = {
  healthy: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  degraded: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  down: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
  unknown: 'bg-zinc-500/15 text-zinc-500',
}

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

function statusBarColor(status: string, greenMissingHistory = false): string {
  switch (normalizeStatus(status)) {
    case 'healthy':
      return 'bg-emerald-500'
    case 'degraded':
      return 'bg-amber-400'
    case 'down':
      return 'bg-rose-500'
    default:
      return greenMissingHistory ? 'bg-emerald-500/25 dark:bg-emerald-500/30' : 'bg-zinc-400/40 dark:bg-zinc-700'
  }
}

export function StatusMonitor() {
  const [lang] = useSiteLang()
  const [hours, setHours] = useState<number>(24)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [historyData, setHistoryData] = useState<StateMonitorHistory | null>(null)
  const [lastUpdated, setLastUpdated] = useState<string>('')
  const requestId = useRef(0)

  const load = useCallback((rangeHours: number, signal?: AbortSignal) => {
    const currentRequest = ++requestId.current
    const timeout = AbortSignal.timeout(15_000)
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
    return fetchStateMonitorHistory(rangeHours, requestSignal).then((history) => {
      if (signal?.aborted || currentRequest !== requestId.current) return
      setHistoryData(history)
      setLoadError(!history)
      if (history) setLastUpdated(new Date().toLocaleTimeString())
      setLoading(false)
    })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(hours, controller.signal)
    const timer = window.setInterval(() => void load(hours, controller.signal), 60_000)
    return () => {
      window.clearInterval(timer)
      controller.abort()
    }
  }, [hours, load])

  const currentHistory = historyData && (!historyData.enabled || historyData.hours === hours) ? historyData : null
  const summary = currentHistory?.summary
  const groups = currentHistory?.groups ?? []
  const hasDown = Boolean(summary && summary.down > 0)
  const hasDegraded = Boolean(summary && !hasDown && summary.degraded > 0)
  const range = historyRanges.find((item) => item.hours === hours) ?? historyRanges[1]
  const rangeLabel =
    hours === 720
      ? pickText(lang, '近 30 天', 'Last 30 days')
      : pickText(lang, `近 ${hours} 小时`, `Last ${hours} hours`)
  const cellDuration =
    range.minutes < 60
      ? pickText(lang, `${range.minutes} 分钟`, `${range.minutes} minutes`)
      : pickText(lang, `${range.minutes / 60} 小时`, `${range.minutes / 60} hour${range.minutes === 60 ? '' : 's'}`)
  const statusLabels = {
    healthy: pickText(lang, '正常', 'Healthy'),
    degraded: pickText(lang, '波动', 'Degraded'),
    down: pickText(lang, '异常', 'Down'),
    unknown: pickText(lang, '未知', 'Unknown'),
  }
  const isInitialLoading = (loading || !currentHistory) && !loadError && groups.length === 0
  let headline = pickText(lang, '尚无可用探测结果', 'No monitor results yet')
  let bannerClasses = 'border-[var(--border)] bg-[var(--bg-subtle)]'
  let BannerIcon = Activity
  if (loadError) {
    headline = pickText(lang, '暂时无法读取监控历史', 'Unable to load monitor history')
  } else if (isInitialLoading) {
    headline = pickText(lang, '正在加载监控历史', 'Loading monitor history')
  } else if (hasDown) {
    headline = pickText(lang, '部分模型探测异常', 'Partial model outage detected')
    bannerClasses = 'border-rose-500/40 bg-rose-500/5'
    BannerIcon = XCircle
  } else if (hasDegraded) {
    headline = pickText(lang, '部分模型响应波动', 'Degraded latency detected on some models')
    bannerClasses = 'border-amber-500/40 bg-amber-500/5'
    BannerIcon = AlertTriangle
  } else if (summary && summary.total > 0 && summary.healthy === summary.total) {
    headline = pickText(lang, '所有监控模型运行正常', 'All monitored models are operational')
    bannerClasses = 'border-emerald-500/35 bg-emerald-500/5'
    BannerIcon = CheckCircle2
  } else if (summary && summary.healthy > 0) {
    headline = pickText(lang, '部分模型暂无探测结果', 'Some models have no monitor results yet')
  }

  return (
    <div className="space-y-6">
      <div className={`card-surface flex flex-wrap items-center justify-between gap-4 p-5 ${bannerClasses}`}>
        <div className="flex items-center gap-3">
          <BannerIcon className="size-6 shrink-0" />
          <div>
            <p className="text-base font-semibold">{headline}</p>
            <p className="text-xs text-[var(--fg-muted)]">
              {currentHistory && lastUpdated
                ? pickText(
                    lang,
                    `最近更新：${lastUpdated} · 每 60 秒自动刷新`,
                    `Last checked ${lastUpdated} · Auto-refreshes every 60s`
                  )
                : pickText(lang, '从监控历史记录更新', 'Updated from recorded monitor checks')}
            </p>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label={pickText(lang, '历史时间范围', 'History time range')}
        >
          {historyRanges.map(({ hours: h }) => (
            <button
              key={h}
              type="button"
              onClick={() => {
                if (hours === h) return
                setLoading(true)
                setLoadError(false)
                setHours(h)
              }}
              aria-pressed={hours === h}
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
            onClick={() => {
              setLoading(true)
              setLoadError(false)
              void load(hours)
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            {pickText(lang, '刷新', 'Refresh')}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--fg-muted)]">
        <p>
          {rangeLabel} · {pickText(lang, '72 格', '72 cells')} ·{' '}
          {pickText(lang, `每格 ${cellDuration}`, `${cellDuration} per cell`)}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {[
            ['up', pickText(lang, '正常', 'Healthy')],
            ['degraded', pickText(lang, '慢响应或部分失败', 'Slow or partial failure')],
            ['down', pickText(lang, '全部失败', 'All checks failed')],
            ['unknown', pickText(lang, '无数据', 'No data')],
          ].map(([status, label]) => (
            <span key={status} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-2 rounded-sm ${statusBarColor(status, hours === 720)}`} />
              {label}
            </span>
          ))}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="card-surface p-4">
            <p className="text-xs text-[var(--fg-muted)]">{pickText(lang, '监控总数', 'Total')}</p>
            <p className="mt-1 text-2xl font-semibold">{summary.total}</p>
          </div>
          <div className="card-surface p-4">
            <p className="text-xs text-emerald-600 dark:text-emerald-400">{pickText(lang, '健康正常', 'Healthy')}</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">{summary.healthy}</p>
          </div>
          <div className="card-surface p-4">
            <p className="text-xs text-amber-600 dark:text-amber-400">{pickText(lang, '性能波动', 'Degraded')}</p>
            <p className="mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-400">{summary.degraded}</p>
          </div>
          <div className="card-surface p-4">
            <p className="text-xs text-rose-600 dark:text-rose-400">{pickText(lang, '不可用', 'Down')}</p>
            <p className="mt-1 text-2xl font-semibold text-rose-600 dark:text-rose-400">{summary.down}</p>
          </div>
        </div>
      )}

      {isInitialLoading && (
        <div className="space-y-4">
          <div className="card-surface h-40 animate-pulse bg-[var(--bg-subtle)]" />
          <div className="card-surface h-40 animate-pulse bg-[var(--bg-subtle)]" />
        </div>
      )}
      {!isInitialLoading && loadError && (
        <div className="card-surface p-10 text-center">
          <Activity className="mx-auto size-8 text-[var(--fg-subtle)]" />
          <p className="mt-3 text-sm font-medium">
            {pickText(lang, '暂时无法读取监控历史', 'Unable to load monitor history')}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            {pickText(
              lang,
              '请稍后重试，页面不会等待实时探针结束。',
              'Please retry shortly. The page does not wait for live probes.'
            )}
          </p>
        </div>
      )}
      {!isInitialLoading && !loadError && groups.length === 0 && (
        <div className="card-surface p-10 text-center">
          <Activity className="mx-auto size-8 text-[var(--fg-subtle)]" />
          <p className="mt-3 text-sm font-medium">
            {pickText(lang, '后台尚未启用或配置模型状态监控分组', 'No state monitor groups configured yet')}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            {pickText(
              lang,
              '管理员可在控制台「系统设置 → 杂项 → 状态监控」中添加监控模型后自动展示。',
              'Admins can configure monitored models under Console → System Settings → Miscellaneous.'
            )}
          </p>
        </div>
      )}
      {!isInitialLoading && !loadError && groups.length > 0 && (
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
                          {buckets.some((bucket) => (bucket.checks ?? 0) > 0) && typeof item.uptime === 'number' && (
                            <span className="font-medium text-[var(--fg)]">
                              {pickText(lang, '探测成功率 ', 'Check success ')}
                              {(item.uptime <= 1 ? item.uptime * 100 : item.uptime).toFixed(2)}%
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadgeClasses[st]}`}
                          >
                            {statusLabels[st]}
                          </span>
                        </div>
                      </div>

                      <ModelHistory key={hours} buckets={buckets} lang={lang} rangeLabel={rangeLabel} hours={hours} />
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

export function ModelHistory(props: {
  buckets: StateMonitorBucket[]
  lang: SiteLang
  rangeLabel: string
  hours?: number
}) {
  const [selected, setSelected] = useState(historyCellCount - 1)
  const formatter = new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  })
  const descriptions = historyCells.map((cell) => {
    const bucket = props.buckets[cell.index]
    let description = pickText(props.lang, '无数据', 'No data')
    if (!bucket) return { ...cell, description }
    const interval = `${formatter.format(new Date(bucket.start))} – ${formatter.format(new Date(bucket.end))}`
    if (bucket.checks) {
      description = pickText(
        props.lang,
        `${bucket.checks} 次探测 · ${bucket.failed ?? 0} 次失败 · ${bucket.slow ?? 0} 次慢响应`,
        `${bucket.checks} checks · ${bucket.failed ?? 0} failed · ${bucket.slow ?? 0} slow`
      )
    }
    return { ...cell, description: `${interval} · ${description}` }
  })

  return (
    <div className="space-y-2">
      <div
        className="grid h-6 grid-cols-[repeat(72,minmax(0,1fr))] gap-px sm:gap-[2px]"
        role="group"
        aria-label={pickText(props.lang, '探测历史', 'Check history')}
      >
        {descriptions.map(({ id, index, description }) => (
          <button
            key={id}
            type="button"
            aria-label={description}
            aria-pressed={selected === index}
            tabIndex={selected === index ? 0 : -1}
            title={description}
            onClick={() => setSelected(index)}
            onFocus={() => setSelected(index)}
            onKeyDown={(event) => {
              let next = index
              if (event.key === 'ArrowLeft') next = Math.max(0, index - 1)
              else if (event.key === 'ArrowRight') next = Math.min(historyCellCount - 1, index + 1)
              else if (event.key === 'Home') next = 0
              else if (event.key === 'End') next = historyCellCount - 1
              else return
              event.preventDefault()
              const target = event.currentTarget.parentElement?.children[next]
              if (target instanceof HTMLButtonElement) target.focus()
            }}
            className={`min-w-0 rounded-[2px] transition-opacity hover:opacity-100 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fg)] ${selected === index ? 'opacity-100 ring-1 ring-[var(--fg)]' : 'opacity-85'} ${statusBarColor(props.buckets[index]?.status ?? 'unknown', props.hours === 720)}`}
          />
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-[var(--fg-muted)]">
        <span>{props.rangeLabel}</span>
        <span>{pickText(props.lang, '现在', 'Now')}</span>
      </div>
      <p className="text-[11px] leading-relaxed text-[var(--fg-muted)]" aria-live="polite" aria-atomic="true">
        {descriptions[selected].description}
      </p>
    </div>
  )
}
