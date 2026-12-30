import { afterEach, expect, mock, spyOn, test } from 'bun:test'

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'

import { JSDOM } from '../../../../web/node_modules/jsdom/lib/api.js'
import { getOfficialSavings } from '../../lib/official-pricing'
import { getModelPricing, formatDollar } from '../../lib/pricing'
import { fetchViewerPricing } from '../../lib/pricing-api'
import { ModelPricingRows } from '../ModelPricingRows'
import { PricingExplorer } from '../PricingExplorer'

afterEach(() => mock.restore())

const tokenModel = {
  model_name: 'qwen-test',
  quota_type: 0,
  model_ratio: 37.5,
  model_price: 0,
  completion_ratio: 1,
  billing_mode: 'tiered_expr',
  billing_expr: 'tier("standard", p * 0.15 + cr * 0.016 + cc * 0.2 + c * 0.47)',
}

test('expression cache prices use the same group multiplier as input and output', () => {
  const result = getModelPricing(tokenModel, 500000, 0.097)
  expect(result.tiers[0].prices).toMatchObject({
    p: 0.01455,
    c: 0.04559,
    cr: 0.001552,
    cc: 0.0194,
  })
})

test('all ordered context tiers and explicit zero cache prices survive display', () => {
  const result = getModelPricing(
    {
      ...tokenModel,
      billing_expr:
        'len <= 32000 ? tier("short", 1e-2 * p + cr * 0 + c * 0) : tier("long", p * 2 + cr * 0.5 + c * 4)',
    },
    500000,
    1
  )
  expect(result.tiers).toHaveLength(2)
  expect(result.tiers[0].conditions).toEqual([
    { var: 'len', op: '<=', value: 32000 },
  ])
  expect(result.tiers[0].prices).toMatchObject({ p: 0.01, cr: 0, c: 0 })
  expect(result.tiers[1].prices).toMatchObject({ p: 2, cr: 0.5, c: 4 })
})

test('cache reads without a separate coefficient follow input pricing', () => {
  const result = getModelPricing(
    { ...tokenModel, billing_expr: 'tier("standard", p * 2 + c * 4)' },
    500000,
    0.1
  )
  expect(result.tiers[0].prices.cr).toBe(0.2)
})

test('Claude and GPT long-lived writes inherit the gateway TTL multipliers', () => {
  for (const [model, ttl, expected] of [
    ['claude-test', 'cc1h', 0.4],
    ['gpt-test', 'cc12h', 0.5],
  ]) {
    const result = getModelPricing(
      {
        ...tokenModel,
        model_name: model,
        billing_expr: 'tier("standard", p * 2 + cc * 2.5 + c * 4)',
      },
      500000,
      0.1
    )
    expect(result.tiers[0].prices[ttl]).toBe(expected)
  }
})

test('request multipliers are shown as conditions instead of silently dropped', () => {
  const result = getModelPricing(
    {
      ...tokenModel,
      billing_expr:
        '(tier("standard", p * 2 + c * 4)) * (param("service_tier") == "priority" ? 2 : 1)',
    },
    500000,
    0.1
  )
  expect(result.tiers[0].prices.p).toBe(0.2)
  expect(result.requestRules).toMatchObject([
    { condition: 'param("service_tier") == "priority"', multiplier: 2 },
  ])
  const html = renderToStaticMarkup(
    createElement(ModelPricingRows, {
      item: {
        ...tokenModel,
        billing_expr:
          '(tier("standard", p * 2 + c * 4)) * (param("service_tier") == "priority" ? 2 : 1)',
      },
      vendor: 'Alibaba',
      quotaPerUnit: 500000,
      groupRatio: 0.1,
      lang: 'en',
    })
  )
  expect(html).toContain('Additional multipliers')
  expect(html).toContain('service_tier')
  expect(html).toContain('2×')
})

test('nonlinear or invalid expressions never invent a partial unit price', () => {
  for (const billing_expr of [
    'tier("x", max(p * 2, 1) + c * 4)',
    'broken(',
    'tier("x", p * 2) * u("seconds")',
  ]) {
    expect(
      getModelPricing({ ...tokenModel, billing_expr }, 500000, 1)
    ).toBeNull()
  }
})

test('legacy rates use quota_per_unit and preserve zero completion and cache ratios', () => {
  const result = getModelPricing(
    {
      ...tokenModel,
      billing_mode: '',
      model_ratio: 2,
      completion_ratio: 0,
      cache_ratio: 0,
      create_cache_ratio: 1.25,
    },
    1000000,
    0.1
  )
  expect(result.tiers[0].prices).toMatchObject({
    p: 0.2,
    c: 0,
    cr: 0,
    cc: 0.25,
  })
  expect(getModelPricing({ ...tokenModel, billing_mode: '' }, 0, 1)).toBeNull()
})

test('per-request prices and zero group multipliers retain their units', () => {
  expect(
    getModelPricing(
      { ...tokenModel, billing_mode: '', quota_type: 1, model_price: 0.03 },
      500000,
      0
    ).tiers[0]
  ).toMatchObject({ billingUnit: 'request', fixedPrice: 0 })
  expect(
    getModelPricing(
      {
        ...tokenModel,
        billing_expr: 'tier("image", fixed(0.03)) * image_count',
      },
      500000,
      0.1
    ).tiers[0]
  ).toMatchObject({
    imageCount: true,
    billingUnit: 'request',
    fixedPrice: 0.003,
  })
})

test('prices use four decimal places without presenting small positive rates as free', () => {
  expect(formatDollar(0.01455)).toBe('$0.0146')
  expect(formatDollar(2)).toBe('$2.0000')
  expect(formatDollar(0.000001552)).toBe('<$0.0001')
  expect(formatDollar(0)).toBe('$0.0000')
  expect(formatDollar(Number.NaN)).toBe('—')
})

test('the price table keeps every tier rate but hides the tier column in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const item = {
      ...tokenModel,
      billing_expr:
        'len <= 32000 ? tier("short", p * 0.15 + cr * 0 + cc * 0.2 + c * 0.47) : tier("long", p * 2 + cr * 0.5 + cc * 3 + c * 4)',
    }
    const html = renderToStaticMarkup(
      createElement(ModelPricingRows, {
        item,
        vendor: 'Alibaba',
        quotaPerUnit: 500000,
        groupRatio: 0.097,
        lang,
      })
    )
    expect(html).toContain('$0.0146')
    expect(html).toContain('$0.0194')
    expect(html).toContain('$0.1940')
    expect(html).toContain('$0.0000')
    expect(html).not.toContain('32000')
    expect(html).not.toContain('Otherwise')
    expect(html).toContain('src="/stc/model-logos/qwen.svg"')
  }
})

test('official savings use published reference rates and the actual group price', () => {
  const tier = getModelPricing(
    { ...tokenModel, model_name: 'qwen3.8-flash' },
    500000,
    0.097
  ).tiers[0]
  expect(getOfficialSavings('qwen3.8-flash', tier)).toEqual({
    label: '90.3%',
    source: 'https://www.alibabacloud.com/help/en/model-studio/model-pricing',
  })
  expect(getOfficialSavings('unverified-model', tier)).toBeNull()
  expect(
    getOfficialSavings('qwen3.8-flash', { ...tier, billingUnit: 'request' })
  ).toBeNull()
  expect(
    getOfficialSavings('qwen3.8-flash', {
      ...tier,
      prices: { p: Number.NaN, c: 1 },
    })
  ).toBeNull()
  expect(
    getOfficialSavings('qwen3.8-flash', {
      ...tier,
      conditions: [{ var: 'len', op: '<=', value: 32000 }],
    })
  ).toBeNull()
  expect(
    getOfficialSavings('qwen3.8-flash', {
      ...tier,
      conditionText: 'hour("UTC") < 8',
    })
  ).toBeNull()
})

test('different input/output savings show a range and only zero prices show 100%', () => {
  const tier = { label: '', conditions: [], prices: { p: 0.03, c: 0.047 } }
  expect(getOfficialSavings('qwen3.8-flash', tier).label).toBe('80%–90%')
  expect(
    getOfficialSavings('qwen3.8-flash', { ...tier, prices: { p: 0, c: 0 } })
      .label
  ).toBe('100%')
  expect(
    getOfficialSavings('qwen3.8-flash', {
      ...tier,
      prices: { p: 1e-30, c: 1e-30 },
    }).label
  ).toBe('99.9%')
  const html = renderToStaticMarkup(
    createElement(ModelPricingRows, {
      item: { ...tokenModel, model_name: 'qwen3.8-flash' },
      vendor: 'Alibaba',
      quotaPerUnit: 500000,
      groupRatio: 0.097,
      lang: 'zh',
    })
  )
  expect(html).toContain('90.3%')
  expect(html).toContain('rel="noreferrer"')
})

test('group choices show names without multipliers and selecting a group still updates rates', async () => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: 'https://aixrelay.com/model-pricing',
  })
  dom.window.localStorage.setItem('site-lang', 'en')
  const globals = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    IS_REACT_ACT_ENVIRONMENT: true,
  }
  const previous = new Map(
    Object.keys(globals).map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ])
  )
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    })
  }
  spyOn(globalThis, 'fetch').mockImplementation(async (path) => {
    if (path === '/api/user/auth/refresh') {
      return new Response('{}', { status: 401 })
    }
    return Response.json({
      success: true,
      data: [tokenModel],
      quota_per_unit: 500000,
      group_ratio: { default: 0.097, premium: 0.2 },
      usable_group: { default: 'Standard', premium: 'Premium' },
    })
  })
  const container = dom.window.document.querySelector('#root')
  const root = createRoot(container)
  try {
    await act(async () => root.render(createElement(PricingExplorer)))
    const groups = container.querySelector('select[aria-label="Billing group"]')
    expect(Array.from(groups.options, (option) => option.textContent)).toEqual([
      'Standard',
      'Premium',
    ])
    expect(container.textContent).not.toContain('0.097×')
    expect(container.textContent).not.toContain('0.2×')
    expect(container.textContent).not.toContain('Tier / conditions')
    expect(container.textContent).toContain('$0.0146')
    await act(async () => {
      groups.value = 'premium'
      groups.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
    })
    expect(container.textContent).toContain('$0.0300')
    expect(container.textContent).toContain('· Premium')
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  }
})

test('viewer-specific pricing forwards only the refreshed access token and preserves group rates', async () => {
  const requests = []
  spyOn(globalThis, 'fetch').mockImplementation(async (path, options) => {
    requests.push({ path, options })
    if (path === '/api/user/auth/refresh') {
      return Response.json({
        success: true,
        data: {
          access_token: 'fixture-only',
          user: { id: 2, role: 1, group: 'vip' },
        },
      })
    }
    return Response.json({
      success: true,
      data: [tokenModel],
      group_ratio: { default: 0.05 },
      quota_per_unit: 500000,
    })
  })
  const result = await fetchViewerPricing()
  expect(result.viewer.group).toBe('vip')
  expect(result.pricing.group_ratio.default).toBe(0.05)
  expect(requests[0].options).toMatchObject({
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
  })
  expect(requests[1].options.headers.Authorization).toBe('Bearer fixture-only')
})

test('missing sessions use public prices but temporary authentication failures do not masquerade as public rates', async () => {
  for (const status of [401, 503]) {
    const requests = []
    spyOn(globalThis, 'fetch').mockImplementation(async (path, options) => {
      requests.push({ path, options })
      if (path === '/api/user/auth/refresh') {
        return new Response('{}', { status })
      }
      return Response.json({
        success: true,
        data: [tokenModel],
        group_ratio: { default: 0.097 },
      })
    })
    const result = await fetchViewerPricing()
    if (status === 401) {
      expect(result.viewer).toBeNull()
      expect(requests[1].options.headers.Authorization).toBeUndefined()
    } else {
      expect(result).toBeNull()
      expect(requests).toHaveLength(1)
    }
    mock.restore()
  }
})
