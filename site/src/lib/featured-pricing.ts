import { siteConfig } from '../config/site.config'
import type { PricingResponse } from './api'
import { getOfficialReference, getOfficialSavings } from './official-pricing'
import { formatDollar, getModelPricing } from './pricing'

/** Use the directory's default-group rates, without static price fallbacks. */
export function getFeaturedPricing(pricing: PricingResponse | null): {
  name: string
  rates: Record<string, string>
  savings: ReturnType<typeof getOfficialSavings>
}[] {
  if (!pricing?.success) return []
  const ratio = pricing.group_ratio?.default
  if (ratio == null) return []
  return siteConfig.featuredModelHints.flatMap((name) => {
    const item = pricing.data.find((item) => item.model_name === name)
    if (
      !item ||
      (item.enable_groups?.length &&
        !item.enable_groups.includes('default') &&
        !item.enable_groups.includes('all'))
    ) {
      return []
    }
    const display = getModelPricing(item, pricing.quota_per_unit ?? 0, ratio)
    const rates: Record<string, string> = {}
    let savings: ReturnType<typeof getOfficialSavings> = null
    if (display?.tiers.length === 1) {
      const tier = display.tiers[0]
      if (
        tier.billingUnit !== 'request' &&
        !tier.conditions.length &&
        !tier.conditionText &&
        !display.requestRules.length
      ) {
        rates.input = formatDollar(tier.prices.p ?? 0)
        rates.output = formatDollar(tier.prices.c ?? 0)
        const official = getOfficialReference(name, tier)
        savings = getOfficialSavings(name, tier)
        if (official) {
          for (const field of ['input', 'output'] as const) {
            const prices = official[field]
            const low = Math.min(...prices)
            const high = Math.max(...prices)
            rates[`official-${field}`] =
              low === high
                ? formatDollar(low)
                : `${formatDollar(low)}–${formatDollar(high)}`
          }
        }
      }
    }
    return [{ name, rates, savings }]
  })
}
