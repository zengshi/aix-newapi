import { Activity, ChevronDown, RotateCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { IconBadge } from '@/components/ui/icon-badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  getStateMonitorHistory,
  getStateMonitorStatus,
} from '@/features/dashboard/api'
import type {
  StateMonitorGroup,
  StateMonitorModel,
  StateMonitorStatus,
} from '@/features/dashboard/types'
import { cn } from '@/lib/utils'

import { PanelWrapper } from '../ui/panel-wrapper'

const STATUS_STYLES: Record<string, string> = {
  up: 'bg-emerald-500',
  healthy: 'bg-emerald-500',
  degraded: 'bg-amber-500',
  down: 'bg-red-500',
  unknown: 'bg-muted-foreground/40',
}

function ModelStatusDot(props: { status: string }) {
  const status = String(props.status)
  return (
    <span
      className={cn(
        'inline-block size-2 rounded-full',
        STATUS_STYLES[status.toLowerCase()] ?? STATUS_STYLES.unknown
      )}
      aria-label={status}
    />
  )
}

function ModelRow(props: { model: StateMonitorModel }) {
  const { t } = useTranslation()
  const latency = props.model.latencyMs
  return (
    <div className='hover:bg-muted/40 flex items-center justify-between gap-3 border-b px-3 py-2.5 transition-colors last:border-b-0 sm:px-5'>
      <div className='flex min-w-0 items-center gap-2.5'>
        <ModelStatusDot status={String(props.model.status)} />
        <span className='truncate text-sm'>
          {props.model.name ?? props.model.model}
        </span>
      </div>
      <div className='text-muted-foreground flex shrink-0 items-center gap-3 text-xs tabular-nums'>
        {latency != null && <span>{latency} ms</span>}
        {props.model.uptime != null && (
          <span>{(props.model.uptime * 100).toFixed(1)}%</span>
        )}
        {props.model.error && (
          <span
            className='text-destructive max-w-32 truncate'
            title={props.model.error}
          >
            {t('Error')}
          </span>
        )}
      </div>
    </div>
  )
}

function Group(props: { group: StateMonitorGroup }) {
  return (
    <Collapsible defaultOpen>
      <CollapsibleTrigger className='bg-muted/30 border-border/60 flex w-full items-center justify-between border-b px-3 py-2 text-left sm:px-5'>
        <span className='text-muted-foreground flex items-center gap-2 text-xs font-semibold tracking-wider uppercase'>
          <ChevronDown className='size-3.5' />
          {props.group.name}
        </span>
        <span className='text-muted-foreground/60 font-mono text-xs tabular-nums'>
          {props.group.models.length}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        {props.group.models.map((model) => (
          <ModelRow key={model.name ?? model.model} model={model} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  )
}

export function StateMonitorPanel() {
  const { t } = useTranslation()
  const [data, setData] = useState<StateMonitorStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback((isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    void getStateMonitorHistory(24)
      .then((result) => {
        setData(result.data ?? { groups: [] })
        setLoading(false)
        return getStateMonitorStatus()
      })
      .then((result) => setData(result.data ?? { groups: [] }))
      .catch(() => {})
      .finally(() => {
        setLoading(false)
        setRefreshing(false)
      })
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    const intervalMs = data?.intervalMs
    if (!intervalMs || intervalMs < 1000) return
    const timer = window.setInterval(() => {
      load(true)
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [data?.intervalMs, load])

  const groups = data?.groups ?? []
  return (
    <PanelWrapper
      title={
        <span className='flex items-center gap-2'>
          <IconBadge tone='success' size='sm'>
            <Activity />
          </IconBadge>
          {t('Model status')}
        </span>
      }
      description={t('Model availability and response latency')}
      loading={loading}
      empty={!groups.length}
      emptyMessage={t('No model monitoring configured')}
      height='h-80'
      contentClassName='p-0'
      headerActions={
        <Button
          variant='ghost'
          size='sm'
          onClick={() => load(true)}
          disabled={refreshing}
          className='size-7 p-0'
        >
          <RotateCw
            className={cn('size-3.5', refreshing && 'animate-spin')}
            aria-label={t('Refresh')}
          />
        </Button>
      }
    >
      <ScrollArea className='h-80'>
        {groups.map((group) => (
          <Group key={group.id ?? group.name} group={group} />
        ))}
      </ScrollArea>
    </PanelWrapper>
  )
}
