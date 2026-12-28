import { afterEach, expect, mock, spyOn, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { ModelHistory, StatusMonitor } from '../StatusMonitor'
import { fetchStateMonitorHistory } from '../../lib/api'

afterEach(() => {
  mock.restore()
})

test('the initial page selects 24 hours and explains the 20-minute cells', () => {
  const html = renderToStaticMarkup(createElement(StatusMonitor))
  expect(html).toMatch(/aria-pressed="true"[^>]*>24h<\/button>/)
  expect(html).toContain('每格 20 分钟')
  expect(html).not.toContain('所有监控模型运行正常')
})

test('a model without history still has 72 unknown cells and one keyboard entry', () => {
  const html = renderToStaticMarkup(
    createElement(ModelHistory, {
      buckets: [],
      lang: 'en',
      rangeLabel: 'Last 24 hours',
    })
  )
  expect(html.match(/<button\b/g)).toHaveLength(72)
  expect(html.match(/aria-label="No data"/g)).toHaveLength(72)
  expect(html.match(/tabindex="0"/g)).toHaveLength(1)
  expect(html).toContain('Last 24 hours')
  expect(html).toContain('Now')
})

test('interval descriptions include both dates and recorded counts in either site language', () => {
  const buckets = Array.from({ length: 72 }, () => ({
    start: '2026-12-31T23:00:00Z',
    end: '2027-01-01T00:00:00Z',
    status: 'degraded',
    checks: 10,
    failed: 2,
    slow: 1,
  }))
  for (const [lang, counts] of [
    ['zh', '10 次探测 · 2 次失败 · 1 次慢响应'],
    ['en', '10 checks · 2 failed · 1 slow'],
  ]) {
    const html = renderToStaticMarkup(createElement(ModelHistory, { buckets, lang, rangeLabel: '72h' }))
    expect(html.match(/<button\b/g)).toHaveLength(72)
    expect(html).toMatch(/aria-label="[^"]*2026[^"]*2027/)
    expect(html).toContain(counts)
  }
})

test('history requests opt into the fixed grid for each supported range', async () => {
  const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(async (path) => {
    const hours = Number(new URL(path, 'https://example.test').searchParams.get('hours'))
    return new Response(
      JSON.stringify({
        success: true,
        data: { enabled: true, bucketCount: 72, bucketMinutes: (hours * 60) / 72 },
      })
    )
  })
  for (const hours of [6, 24, 72, 720]) {
    expect(await fetchStateMonitorHistory(hours)).toMatchObject({
      enabled: true,
      bucketCount: 72,
    })
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/api/state-monitor/history?hours=${hours}&buckets=72`,
      expect.objectContaining({ credentials: 'include' })
    )
  }
})

test('hourly data cannot be presented as a finer fixed grid', async () => {
  const fetchMock = spyOn(globalThis, 'fetch')
  for (const data of [
    { enabled: true, bucketMinutes: 60 },
    { enabled: true, bucketMinutes: 60, bucketCount: 72 },
  ]) {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, data })))
    expect(await fetchStateMonitorHistory(6)).toBeNull()
  }
})

test('a disabled monitor keeps the configured empty state', async () => {
  spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ success: true, data: { enabled: false, groups: [] } }))
  )
  expect(await fetchStateMonitorHistory(24)).toEqual({
    enabled: false,
    groups: [],
  })
})
