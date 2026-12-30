import { afterEach, expect, mock, spyOn, test } from 'bun:test'

import { act, createElement } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'

import { JSDOM } from '../../../../web/node_modules/jsdom/lib/api.js'
import catalogs from '../../i18n/catalogs.json'
import { fetchPricing } from '../../lib/api'
import { getFeaturedPricing } from '../../lib/featured-pricing'
import { getInitialLang } from '../../lib/i18n'
import {
  getOfficialReference,
  getOfficialSavings,
} from '../../lib/official-pricing'
import { getModelPricing, formatDollar } from '../../lib/pricing'
import { fetchViewerPricing } from '../../lib/pricing-api'
import { ModelPricingRows } from '../ModelPricingRows'
import { PricingExplorer } from '../PricingExplorer'
import { PricingIntro } from '../PricingIntro'
import { SiteFooter } from '../SiteFooter'
import { SiteHeader } from '../SiteHeader'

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

test('homepage selection uses current default-group expressions and never stale static prices', () => {
  const names = [
    'deepseek-v4.1-flash-1214',
    'glm-5.4',
    'kimi-k3.1-pro',
    'mimo-v2.6-pro',
    'qwen4-max',
  ]
  const pricing = {
    success: true,
    quota_per_unit: 500000,
    group_ratio: { default: 0.097, premium: 0.5 },
    data: [...names, 'glm-5.3'].reverse().map((model_name) => ({
      ...tokenModel,
      model_name,
      enable_groups: ['default'],
      billing_expr: 'tier("standard", p * 0.35 + c * 1.4)',
    })),
  }
  const result = getFeaturedPricing(pricing)
  expect(result.map((model) => model.name)).toEqual(names)
  expect(result[0].rates).toEqual({
    input: '$0.0340',
    output: '$0.1358',
    'official-input': '$0.1500–$0.3000',
    'official-output': '$0.6000–$1.2000',
  })
  expect(result[0].savings).toEqual({
    label: '77.3%–88.6%',
    source: 'https://api-docs.deepseek.com/quick_start/pricing/',
  })
  expect(getFeaturedPricing(null)).toEqual([])
  expect(getFeaturedPricing({ ...pricing, success: false })).toEqual([])
  expect(getFeaturedPricing({ ...pricing, group_ratio: {} })).toEqual([])
  expect(getFeaturedPricing({ ...pricing, data: [] })).toEqual([])
  expect(
    getFeaturedPricing({
      ...pricing,
      data: [{ ...pricing.data[1], enable_groups: ['premium'] }],
    })
  ).toEqual([])
  expect(
    getFeaturedPricing({ ...pricing, group_ratio: { default: 0 } })[0].rates
      .input
  ).toBe('$0.0000')
  expect(
    getFeaturedPricing({
      ...pricing,
      data: [{ ...pricing.data[1], billing_expr: 'broken(' }],
    })[0].rates
  ).toEqual({})
})

test('MiniMax comparisons use current Standard prices and the matching 512k context boundary', () => {
  const item = {
    ...tokenModel,
    model_name: 'minimax-m3',
    billing_expr:
      'len <= 512000 ? tier("short", p * 0.31527479 + c * 1.26109917) : tier("long", p * 0.63054959 + c * 2.52219835)',
  }
  const tiers = getModelPricing(item, 500000, 0.097).tiers
  expect(getOfficialReference(item.model_name, tiers[0])).toMatchObject({
    input: [0.3],
    output: [1.2],
  })
  expect(
    getOfficialReference(item.model_name, tiers[1], undefined, [tiers[0]])
  ).toMatchObject({ input: [0.6], output: [2.4] })
  expect(getOfficialSavings(item.model_name, tiers[0]).label).toBe('89.8%')
  expect(
    getOfficialSavings(item.model_name, tiers[1], undefined, [tiers[0]]).label
  ).toBe('89.8%')
  expect(getOfficialSavings(item.model_name, tiers[1])).toBeNull()
  expect(
    getOfficialSavings(item.model_name, {
      ...tiers[0],
      conditions: [{ var: 'len', op: '<=', value: 128000 }],
    })
  ).toBeNull()
  const table = renderToStaticMarkup(
    createElement(ModelPricingRows, {
      item,
      vendor: 'MiniMax',
      quotaPerUnit: 500000,
      groupRatio: 0.097,
      lang: 'en',
    })
  )
  expect(table.match(/89\.8%<\/a>/g)).toHaveLength(2)
  for (const [model, input, output] of [
    ['minimax-m3.1-flash', 0.15, 0.6],
    ['minimax-m4', 0.8, 3.1],
  ]) {
    const tier = {
      label: '',
      conditions: [],
      prices: { p: input * 0.097, c: output * 0.097 },
    }
    expect(getOfficialSavings(model, tier)).toEqual({
      label: '90.3%',
      source: 'https://platform.minimax.io/docs/guides/pricing-paygo',
    })
  }
})

test('HY comparisons convert published CNY prices and expire the official promotion at its UTC boundary', () => {
  const tier = { label: '', conditions: [], prices: { p: 0.582, c: 1.746 } }
  const before = Date.parse('2026-12-31T15:59:59Z')
  const after = Date.parse('2026-12-31T16:00:00Z')
  expect(getOfficialReference('hy4', tier, before).input[0]).toBeCloseTo(
    3 / 6.6726,
    12
  )
  expect(getOfficialSavings('hy4', tier, before).label).toBe('-29.5%')
  expect(getOfficialReference('hy4', tier, after).input[0]).toBeCloseTo(
    6 / 6.6726,
    12
  )
  expect(getOfficialSavings('hy4', tier, after).label).toBe('35.2%')
  const flash = { ...tier, prices: { p: 0.00679, c: 0.02725714194 } }
  expect(getOfficialReference('hy4-flash', flash)).toMatchObject({
    input: [0.5 / 6.6726],
    output: [2 / 6.6726],
    source: 'https://cloud.tencent.com/document/product/1823/130055',
  })
  expect(getOfficialSavings('hy4-flash', flash).label).toBe('90.9%')
  spyOn(Date, 'now').mockReturnValue(before)
  for (const language of Object.keys(catalogs)) {
    const html = renderToStaticMarkup(
      createElement(ModelPricingRows, {
        item: {
          ...tokenModel,
          model_name: 'hy4',
          billing_expr: 'tier("standard", p * 6 + c * 18)',
        },
        vendor: 'Tencent',
        quotaPerUnit: 500000,
        groupRatio: 0.097,
        lang: language,
      })
    )
    expect(html).toContain('-29.5%')
    expect(html).toContain(
      catalogs[language].translation['Higher than official']
    )
  }
})

test('language changes translate the full pricing page and retain filters, actual rates and shared preferences', async () => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: 'https://aixrelay.com/model-pricing',
  })
  dom.window.localStorage.setItem('site-lang', 'en')
  dom.window.document.documentElement.dataset.titleEn = 'Models & Pricing'
  dom.window.document.head.innerHTML =
    '<meta name="description"><meta property="og:title"><meta property="og:description">'
  dom.window.document.documentElement.dataset.descriptionEn =
    'Current input, output and cache rates from New API billing, with applicable groups and complete pricing tiers.'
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
      data: [
        {
          ...tokenModel,
          description:
            'Qwen vision-language model for visual reasoning, documents, and agent tasks',
        },
      ],
      quota_per_unit: 500000,
      group_ratio: { default: 0.097, premium: 0.2 },
      usable_group: { default: 'Standard', premium: 'Premium' },
    })
  })
  const container = dom.window.document.querySelector('#root')
  const fullPage = createElement(
    'div',
    null,
    createElement(SiteHeader),
    createElement(PricingIntro),
    createElement(PricingExplorer),
    createElement(SiteFooter)
  )
  container.innerHTML = renderToString(fullPage)
  const secondIsland = dom.window.document.createElement('aside')
  secondIsland.innerHTML = renderToString(createElement(PricingIntro))
  dom.window.document.body.append(secondIsland)
  const hydrationErrors = []
  let root
  let secondRoot
  try {
    await act(async () => {
      root = hydrateRoot(container, fullPage, {
        onRecoverableError: (error) => hydrationErrors.push(error.message),
      })
    })
    await act(async () => {
      secondRoot = hydrateRoot(secondIsland, createElement(PricingIntro), {
        onRecoverableError: (error) => hydrationErrors.push(error.message),
      })
    })
    expect(hydrationErrors).toEqual([])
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
    const search = container.querySelector('input[type="search"]')
    const languageSelector = container.querySelector('header select')
    expect(
      Array.from(languageSelector.options, (option) => option.value)
    ).toEqual(['zhCN', 'en', 'fr', 'ru', 'ja', 'vi', 'zhTW'])
    for (const [language, htmlLanguage] of Object.entries({
      zhCN: 'zh-CN',
      zhTW: 'zh-TW',
      en: 'en',
      fr: 'fr',
      ja: 'ja',
      ru: 'ru',
      vi: 'vi',
    })) {
      await act(async () => {
        languageSelector.value = language
        languageSelector.dispatchEvent(
          new dom.window.Event('change', { bubbles: true })
        )
      })
      const dictionary = catalogs[language].translation
      expect(container.textContent).toContain(
        dictionary['Public prices. No sign-in required.']
      )
      expect(container.querySelector('a[href="/pricing"]')).toBeNull()
      expect(container.querySelector('h1').textContent).toBe(
        dictionary['Models & Real-Time Pricing']
      )
      expect(container.querySelector('footer').textContent).toContain(
        dictionary['Unified API Gateway for Open-Weight Models']
      )
      expect(container.textContent).toContain(
        dictionary[
          'Qwen vision-language model for visual reasoning, documents, and agent tasks'
        ]
      )
      expect(search.getAttribute('placeholder')).toBe(
        dictionary['Search models, vendors, or tags...']
      )
      expect(
        Array.from(
          container.querySelectorAll('th[scope="col"]'),
          (header) => header.textContent
        )
      ).toContain(dictionary['Cache read'])
      expect(dom.window.document.title).toBe(
        `${dictionary['Models & Pricing']} · AixRelay`
      )
      expect(dom.window.document.documentElement.lang).toBe(htmlLanguage)
      expect(dom.window.localStorage.getItem('i18nextLng')).toBe(language)
      expect(getInitialLang()).toBe(language)
      expect(groups.value).toBe('premium')
      expect(container.textContent).toContain('$0.0300')
    }
    await act(async () => {
      dom.window.localStorage.setItem('i18nextLng', 'fr')
      dom.window.dispatchEvent(
        new dom.window.StorageEvent('storage', {
          key: 'i18nextLng',
          newValue: 'fr',
        })
      )
    })
    expect(languageSelector.value).toBe('fr')
    expect(container.querySelector('h1').textContent).toBe(
      'Modèles et tarifs en temps réel'
    )
  } finally {
    await act(async () => {
      root?.unmount()
      secondRoot?.unmount()
    })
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
      group_ratio: { default: options.headers.Authorization ? 0.05 : 0.097 },
      quota_per_unit: 500000,
    })
  })
  const result = await fetchViewerPricing()
  expect(result.viewer.group).toBe('vip')
  expect(result.pricing.group_ratio.default).toBe(0.05)
  expect(
    requests.find((request) => request.path === '/api/user/auth/refresh')
      .options
  ).toMatchObject({
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
  })
  expect(
    requests.find((request) => request.options.headers.Authorization)?.options
      .headers.Authorization
  ).toBe('Bearer fixture-only')
  expect(
    requests.find((request) => request.options.credentials === 'omit')?.options
      .headers.Authorization
  ).toBeUndefined()
})

test('failed or expired session refreshes retain explicitly public pricing', async () => {
  for (const status of [401, 403, 503]) {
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
    expect(result?.viewer).toBeNull()
    expect(result?.pricing.group_ratio.default).toBe(0.097)
    const publicRequest = requests.find(
      (request) => request.path === '/api/pricing'
    )
    expect(publicRequest?.options.headers.Authorization).toBeUndefined()
    expect(publicRequest?.options.credentials).toBe('omit')
    mock.restore()
  }
})

test('guests read public prices directly without refreshing or waiting on authentication locks', async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(
    globalThis,
    'document'
  )
  const previousNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    'navigator'
  )
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { cookie: '' },
  })
  const requestLock = mock(() => {
    throw new Error('Public prices must not wait on authentication locks')
  })
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { locks: { request: requestLock } },
  })
  const requests = []
  spyOn(globalThis, 'fetch').mockImplementation(async (path, options) => {
    requests.push({ path, options })
    if (path !== '/api/pricing') {
      throw new Error('Public prices must not depend on authentication')
    }
    return Response.json({
      success: true,
      data: [tokenModel],
      group_ratio: { default: 0.097 },
    })
  })
  try {
    const result = await fetchViewerPricing()
    expect(result?.viewer).toBeNull()
    expect(result?.pricing.data).toHaveLength(1)
    expect(requests).toHaveLength(1)
    expect(requestLock).not.toHaveBeenCalled()
    expect(requests[0].options).toMatchObject({
      credentials: 'omit',
      cache: 'no-store',
    })
  } finally {
    if (previousDocument) {
      Object.defineProperty(globalThis, 'document', previousDocument)
    } else delete globalThis.document
    if (previousNavigator) {
      Object.defineProperty(globalThis, 'navigator', previousNavigator)
    } else delete globalThis.navigator
  }
})

test('invalid account responses and unavailable browser locks never expose private rates or administrator links', async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(
    globalThis,
    'document'
  )
  const previousNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    'navigator'
  )
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { cookie: 'new_api_has_session=1' },
  })
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {},
  })
  try {
    for (const scenario of [
      'invalid-refresh',
      'invalid-pricing',
      'lock-rejection',
    ]) {
      spyOn(globalThis, 'fetch').mockImplementation(async (path, options) => {
        if (path === '/api/user/auth/refresh') {
          return Response.json({
            success: true,
            data: {
              access_token:
                scenario === 'invalid-refresh' ? '' : 'fixture-only',
              user: { id: 1, role: 100, group: 'private' },
            },
          })
        }
        if (options.headers.Authorization) {
          return Response.json({
            success: true,
            group_ratio: { private: 0.01 },
          })
        }
        return Response.json({
          success: true,
          data: [tokenModel],
          group_ratio: { default: 0.097 },
        })
      })
      if (scenario === 'lock-rejection') {
        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: {
            locks: {
              request: async () => {
                throw new Error('Unavailable lock')
              },
            },
          },
        })
      }
      const result = await fetchViewerPricing()
      expect(result?.viewer).toBeNull()
      expect(result?.pricing.group_ratio).toEqual({ default: 0.097 })
      mock.restore()
    }
  } finally {
    if (previousDocument) {
      Object.defineProperty(globalThis, 'document', previousDocument)
    } else delete globalThis.document
    if (previousNavigator) {
      Object.defineProperty(globalThis, 'navigator', previousNavigator)
    } else delete globalThis.navigator
  }
})

test('public pricing failures never reuse a previous result or imply a free or authorized rate', async () => {
  for (const response of [
    new Response('{}', { status: 403 }),
    Response.json({ success: false }),
    new Response('invalid json'),
  ]) {
    spyOn(globalThis, 'fetch').mockResolvedValue(response)
    expect(await fetchPricing()).toBeNull()
    mock.restore()
  }
})
