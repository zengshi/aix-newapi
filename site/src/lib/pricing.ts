import {
  CLAUDE_CACHE_CREATION_1H_MULTIPLIER,
  OPENAI_CACHE_CREATION_12H_MULTIPLIER,
  splitBillingExprAndRequestRules,
} from '../../../web/src/features/pricing/lib/billing-expr'
import {
  readTokenTierChain,
  readTimeTokenPricing,
  type TokenTier,
} from '../../../web/src/features/pricing/lib/billing-expression/display'
import { compileBillingExpression } from '../../../web/src/features/pricing/lib/billing-expression/parser'
import type { TokenVariable } from '../../../web/src/features/pricing/lib/billing-expression/types'
import { getCachePricingMode } from '../../../web/src/features/pricing/lib/cache-pricing'
import type { PricingItem } from './api'

export type DisplayPricing = {
  tiers: TokenTier[]
  requestRules: { id: string; condition: string; multiplier: number }[]
  cacheMode: ReturnType<typeof getCachePricingMode>
}

export function formatDollar(value: number): string {
  if (!Number.isFinite(value)) return '—'
  if (value === 0) return '$0'
  return `$${Number(value.toPrecision(10)).toString()}`
}

/** Display only: reuse the console's AST readers and gateway price units. */
export function getModelPricing(
  item: PricingItem,
  quotaPerUnit: number,
  groupRatio: number
): DisplayPricing | null {
  if (!Number.isFinite(groupRatio) || groupRatio < 0) return null
  let tiers: TokenTier[]
  let requestRules: DisplayPricing['requestRules'] = []
  let cacheMode = getCachePricingMode([], item.model_name)

  if (item.billing_mode === 'tiered_expr') {
    const source = item.billing_expr ?? ''
    const compiled = compileBillingExpression(source)
    if (compiled.status !== 'ready') return null
    const { billingExpr } = splitBillingExprAndRequestRules(source)
    const base = compileBillingExpression(billingExpr)
    if (base.status !== 'ready') return null
    const parsed =
      readTokenTierChain(base.ast) ?? readTimeTokenPricing(billingExpr)?.tiers
    if (!parsed) return null
    tiers = parsed
    cacheMode = getCachePricingMode(compiled.variables, item.model_name)
    requestRules = compiled.requestRules.map((rule) => ({
      id: `${rule.node.start}:${rule.node.end}`,
      condition: rule.cond,
      multiplier: rule.multiplier,
    }))
  } else if (item.quota_type === 1) {
    // Image/task request multipliers require the full expression; do not label
    // a legacy image price as an unconditional per-request total.
    const imageCount =
      item.supported_endpoint_types?.includes('image-generation')
    if (
      imageCount ||
      item.billing_usage_schema ||
      item.billing_plugin_variants?.length
    ) {
      return null
    }
    tiers = [
      {
        label: '',
        conditions: [],
        prices: {},
        billingUnit: 'request',
        fixedPrice: item.model_price,
      },
    ]
  } else {
    if (!Number.isFinite(quotaPerUnit) || quotaPerUnit <= 0) return null
    const input = (item.model_ratio * 1_000_000) / quotaPerUnit
    const prices: TokenTier['prices'] = {
      p: input,
      c: input * (item.completion_ratio ?? 1),
      cr: input * (item.cache_ratio ?? 1),
    }
    if (item.create_cache_ratio != null || cacheMode === 'claude') {
      prices.cc = input * (item.create_cache_ratio ?? 1.25)
    }
    if (item.image_ratio != null) prices.img = input * item.image_ratio
    // Audio protocols can use absolute prices or a separate text branch.
    if (item.audio_ratio != null || item.audio_completion_ratio != null) {
      return null
    }
    tiers = [{ label: '', conditions: [], prices }]
  }

  // Plugin-only models are priced by their usage schema, not token ratios.
  if (item.billing_plugin_variants?.length && !item.ordinary_pricing) {
    return null
  }

  const scaled: TokenTier[] = []
  for (const tier of tiers) {
    if (tier.billingUnit === 'request') {
      const fixedPrice = (tier.fixedPrice ?? 0) * groupRatio
      if (!Number.isFinite(fixedPrice) || fixedPrice < 0) return null
      scaled.push({ ...tier, fixedPrice })
      continue
    }
    const prices = { ...tier.prices }
    prices.p ??= 0
    prices.c ??= 0
    prices.cr ??= prices.p
    if (prices.cc != null || prices.cc1h != null || prices.cc12h != null) {
      prices.cc ??= prices.p
      if (cacheMode === 'claude') {
        prices.cc1h ??= prices.cc * CLAUDE_CACHE_CREATION_1H_MULTIPLIER
      }
      if (cacheMode === 'gpt') {
        prices.cc12h ??= prices.cc * OPENAI_CACHE_CREATION_12H_MULTIPLIER
      }
    }
    for (const [key, price] of Object.entries(prices)) {
      const value = price * groupRatio
      if (!Number.isFinite(value) || value < 0) return null
      prices[key as TokenVariable] = value
    }
    scaled.push({ ...tier, prices })
  }
  return { tiers: scaled, requestRules, cacheMode }
}
