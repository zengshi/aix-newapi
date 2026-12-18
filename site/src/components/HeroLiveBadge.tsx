import { Activity, ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'

import { fetchStateMonitorStatus, type StateMonitorSummary } from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

export function HeroLiveBadge() {
  const [lang] = useSiteLang()
  const [summary, setSummary] = useState<StateMonitorSummary | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void fetchStateMonitorStatus(controller.signal).then((data) => {
      if (data?.summary) {
        setSummary(data.summary)
      }
    })
    return () => controller.abort()
  }, [])

  const isDown = Boolean(summary && summary.down > 0)
  const isDegraded = Boolean(summary && !isDown && summary.degraded > 0)

  const dotClass = isDown
    ? 'bg-rose-500'
    : isDegraded
      ? 'bg-amber-500'
      : 'bg-emerald-500'

  const label = summary
    ? isDown
      ? pickText(
          lang,
          `${summary.healthy}/${summary.total} 模型健康 · 部分波动`,
          `${summary.healthy}/${summary.total} models healthy · Incident`
        )
      : isDegraded
        ? pickText(
            lang,
            `${summary.healthy}/${summary.total} 模型正常 · 轻微波动`,
            `${summary.healthy}/${summary.total} models online · Degraded`
          )
        : pickText(
            lang,
            `全链路稳定运行 · ${summary.healthy}/${summary.total} 监控模型健康`,
            `All systems operational · ${summary.healthy}/${summary.total} healthy`
          )
    : pickText(
        lang,
        '全协议统一网关 · 实时健康监控已就绪',
        'Multi-protocol AI Gateway · Real-time monitoring ready'
      )

  return (
    <a
      href="/model-status"
      className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--fg-muted)] shadow-xs transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
    >
      <span className="relative flex size-2">
        <span
          className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-70 ${dotClass}`}
        />
        <span className={`relative inline-flex size-2 rounded-full ${dotClass}`} />
      </span>
      <Activity className="size-3.5 text-[var(--accent)]" />
      <span>{label}</span>
      <ArrowUpRight className="size-3.5 opacity-60" />
    </a>
  )
}
