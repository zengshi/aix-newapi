import { useEffect, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import { fetchPricing, fetchStateMonitorStatus } from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

export function LiveStatsStrip() {
  const [lang] = useSiteLang()
  const [modelCount, setModelCount] = useState<string>(siteConfig.fallbackStats.modelCount)
  const [healthyText, setHealthyText] = useState<string>(siteConfig.fallbackStats.availability)
  const [latencyText, setLatencyText] = useState<string>(siteConfig.fallbackStats.avgLatency)

  useEffect(() => {
    const controller = new AbortController()
    void fetchPricing(controller.signal).then((pricing) => {
      if (pricing?.data && pricing.data.length > 0) {
        setModelCount(`${pricing.data.length}`)
      }
    })
    void fetchStateMonitorStatus(controller.signal).then((monitor) => {
      if (!monitor) return
      if (monitor.summary && monitor.summary.total > 0) {
        const pct = ((monitor.summary.healthy / monitor.summary.total) * 100).toFixed(1)
        setHealthyText(`${pct}%`)
      }
      const latencies: number[] = []
      for (const group of monitor.groups ?? []) {
        for (const m of group.models ?? []) {
          if (typeof m.latencyMs === 'number' && m.latencyMs > 0) {
            latencies.push(m.latencyMs)
          }
        }
      }
      if (latencies.length > 0) {
        const avg = Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        setLatencyText(`${avg} ms`)
      }
    })
    return () => controller.abort()
  }, [])

  const items = [
    {
      value: modelCount,
      label: pickText(lang, '在线可调用模型', 'Active Models'),
    },
    {
      value: pickText(lang, '4 大原生协议', '4 Native APIs'),
      label: pickText(lang, 'OpenAI · Claude · Gemini · WS', 'OpenAI · Claude · Gemini · WS'),
    },
    {
      value: healthyText,
      label: pickText(lang, '实时监控健康率', 'Live Health Ratio'),
    },
    {
      value: latencyText,
      label: pickText(lang, '平均响应延迟', 'Avg Probe Latency'),
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="card-surface px-5 py-4">
          <p className="text-xl font-semibold tracking-tight sm:text-2xl">
            {item.value}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">{item.label}</p>
        </div>
      ))}
    </div>
  )
}
