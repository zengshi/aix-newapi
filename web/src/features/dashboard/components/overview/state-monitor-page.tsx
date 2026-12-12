import { Activity, ChevronDown, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  getStateMonitorHistory,
  getStateMonitorStatus,
} from '@/features/dashboard/api'
import type {
  MonitorModelStatus,
  StateMonitorHistory,
} from '@/features/dashboard/types'
import { toIntlLocale } from '@/i18n/languages'
import { cn } from '@/lib/utils'

const hoursOptions = [8, 24, 168, 720]

const statusClasses: Record<string, string> = {
  up: 'bg-emerald-500',
  healthy: 'bg-emerald-500',
  degraded: 'bg-amber-500',
  down: 'bg-red-500',
  failed: 'bg-red-500',
  unknown: 'bg-muted-foreground/20',
  pending: 'bg-muted-foreground/20',
}

function statusClass(status: MonitorModelStatus | string | undefined) {
  return (
    statusClasses[String(status ?? 'unknown').toLowerCase()] ??
    statusClasses.unknown
  )
}

function formatBucketTime(value: string, hours: number, locale: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat(
    locale,
    hours > 48
      ? { month: 'numeric', day: 'numeric' }
      : { hour: 'numeric', minute: '2-digit' }
  ).format(date)
}

function filterLabel(
  filter: 'all' | 'up' | 'degraded' | 'down',
  t: (key: string) => string
) {
  if (filter === 'all') return t('All')
  if (filter === 'up') return t('Operational')
  if (filter === 'degraded') return t('Slow')
  return t('Incident')
}

export function StateMonitorPage() {
  const { t, i18n } = useTranslation()
  const [hours, setHours] = useState(24)
  const [data, setData] = useState<StateMonitorHistory | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<'all' | 'up' | 'degraded' | 'down'>(
    'all'
  )
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language) || 'en-US'

  const load = useCallback(
    (refresh = false) => {
      setRefreshing(refresh)
      void getStateMonitorHistory(hours)
        .then((result) => {
          setData(result.data)
          setLoading(false)
          return getStateMonitorStatus()
        })
        .then(() => getStateMonitorHistory(hours))
        .then((result) => setData(result.data))
        .catch(() => {})
        .finally(() => {
          setLoading(false)
          setRefreshing(false)
        })
    },
    [hours]
  )

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const intervalMs = data?.intervalMs
    if (!intervalMs || intervalMs < 1000) return
    const timer = window.setInterval(() => {
      void load(true)
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [data?.intervalMs, load])

  useEffect(() => {
    const intervalMs = Math.max(1000, data?.intervalMs ?? 180000)
    const timer = window.setInterval(() => {
      void load(true)
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [data?.intervalMs, load])

  const visibleGroups = useMemo(
    () =>
      data?.groups
        .map((group) => ({
          ...group,
          models: group.models.filter(
            (model) =>
              filter === 'all' || String(model.status).toLowerCase() === filter
          ),
        }))
        .filter((group) => group.models.length) ?? [],
    [data, filter]
  )
  const allBuckets =
    data?.groups.flatMap((group) =>
      group.models.flatMap((model) => model.buckets)
    ) ?? []
  const labels = allBuckets.map((bucket) =>
    formatBucketTime(bucket.start, hours, locale)
  )
  const uniqueLabels = labels.filter(
    (label, index) => labels.indexOf(label) === index
  )
  const isEmpty = !data?.enabled || !visibleGroups.length

  return (
    <main className='bg-background min-h-screen p-4 sm:p-8'>
      <div className='mx-auto max-w-7xl space-y-6'>
        <header className='flex flex-col justify-between gap-4 md:flex-row md:items-end'>
          <div>
            <div className='text-primary mb-2 flex items-center gap-2 text-sm font-medium'>
              <Activity className='size-4' />
              {t('Status monitor')}
            </div>
            <h1 className='text-2xl font-semibold tracking-tight'>
              {t('Model status')}
            </h1>
            <p className='text-muted-foreground mt-1 text-sm'>
              {t('Model availability and response latency')}
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            {hoursOptions.map((option) => {
              const label =
                option < 48
                  ? `${option} ${t('hours')}`
                  : `${option / 24} ${t('days')}`
              return (
                <Button
                  key={option}
                  size='sm'
                  variant={hours === option ? 'default' : 'outline'}
                  onClick={() => setHours(option)}
                >
                  {label}
                </Button>
              )
            })}
            <Button
              size='sm'
              variant='outline'
              onClick={() => load(true)}
              disabled={refreshing}
            >
              <RefreshCw
                className={cn('mr-2 size-4', refreshing && 'animate-spin')}
              />
              {t('Refresh')}
            </Button>
          </div>
        </header>

        <div className='flex flex-wrap items-center gap-2 border-y py-3'>
          {(['all', 'up', 'degraded', 'down'] as const).map((item) => (
            <Button
              key={item}
              size='sm'
              variant={filter === item ? 'secondary' : 'ghost'}
              onClick={() => setFilter(item)}
            >
              {filterLabel(item, t)}
            </Button>
          ))}
        </div>

        {loading && (
          <div className='text-muted-foreground py-20 text-center'>
            {t('Loading monitoring data')}
          </div>
        )}
        {!loading && isEmpty && (
          <div className='text-muted-foreground rounded-lg border py-20 text-center'>
            {t('No model monitoring configured')}
          </div>
        )}
        {!loading && !isEmpty && (
          <section className='bg-card overflow-hidden rounded-xl border shadow-sm'>
            <div className='overflow-x-auto'>
              <div className='min-w-[760px]'>
                <div className='text-muted-foreground grid grid-cols-[minmax(220px,1fr)_repeat(12,minmax(28px,1fr))] gap-1 border-b px-4 py-3 text-xs'>
                  <div>{t('Model')}</div>
                  {uniqueLabels.slice(-12).map((label) => (
                    <div key={label} className='text-center'>
                      {label}
                    </div>
                  ))}
                </div>
                {visibleGroups.map((group) => (
                  <Collapsible key={group.id ?? group.name} defaultOpen>
                    <CollapsibleTrigger className='bg-muted/30 hover:bg-muted/50 flex w-full items-center justify-between px-4 py-2 text-left text-xs font-semibold tracking-wide uppercase'>
                      <span>{group.name}</span>
                      <ChevronDown className='size-4' />
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      {group.models.map((model) => (
                        <div
                          key={model.name ?? model.model}
                          className='grid grid-cols-[minmax(220px,1fr)_repeat(12,minmax(28px,1fr))] items-center gap-1 border-b px-4 py-3 last:border-b-0'
                        >
                          <div className='min-w-0'>
                            <div className='truncate text-sm font-medium'>
                              {model.name ?? model.model}
                            </div>
                            <div className='text-muted-foreground text-xs'>
                              {model.latencyMs ?? '-'} ms ·{' '}
                              {model.uptime == null
                                ? '-'
                                : `${(model.uptime * 100).toFixed(1)}%`}
                            </div>
                          </div>
                          {model.buckets.slice(-12).map((bucket) => (
                            <div
                              key={bucket.start}
                              title={`${formatBucketTime(bucket.start, hours, locale)} · ${bucket.latencyMs ?? '-'} ms`}
                              className={cn(
                                'h-7 rounded-sm transition-opacity hover:opacity-70',
                                statusClass(bucket.status)
                              )}
                            />
                          ))}
                        </div>
                      ))}
                    </CollapsibleContent>
                  </Collapsible>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
