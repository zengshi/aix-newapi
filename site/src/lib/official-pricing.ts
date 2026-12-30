import type { TokenTier } from '../../../web/src/features/pricing/lib/billing-expression/display'

type ReferencePrices = {
  input: readonly number[]
  output: readonly number[]
}

type OfficialRates = ReferencePrices & {
  source: string
  contextTiers?: (ReferencePrices & {
    conditions: TokenTier['conditions']
  })[]
  promotion?: ReferencePrices & { endsAt: string }
}

// Official USD / million token references, checked 2026-12-30. These are
// comparison data only; all customer prices continue to come from New API.
const qwen = 'https://www.alibabacloud.com/help/en/model-studio/model-pricing'
const zai = 'https://docs.z.ai/guides/overview/pricing'
const kimi = 'https://platform.kimi.ai/docs/pricing/chat'
const mimo = 'https://mimo.mi.com/docs/en-US/price/pay-as-you-go'
const deepseek = 'https://api-docs.deepseek.com/quick_start/pricing/'
const minimax = 'https://platform.minimax.io/docs/guides/pricing-paygo'
const tencent = 'https://cloud.tencent.com/document/product/1823/130055'

// Tencent publishes CNY prices. Convert this dated comparison snapshot only;
// customer billing and New API's own exchange-rate settings are untouched.
// https://api.frankfurter.dev/v1/2026-12-29?base=USD&symbols=CNY
const cnyPerUsd = 6.6726

const officialRates: Record<string, OfficialRates> = {
  'qwen3.8-max': { input: [2], output: [6], source: qwen },
  'qwen3.8-flash': { input: [0.15], output: [0.47], source: qwen },
  'qwen4-max': { input: [1.5], output: [4.5], source: qwen },
  'glm-5.3': { input: [1.4], output: [4.4], source: zai },
  'glm-5.3-flash': { input: [0.15], output: [0.5], source: zai },
  'glm-5.3-flashx': { input: [0.37], output: [1.25], source: zai },
  'glm-5.4': { input: [1.4], output: [4.4], source: zai },
  'kimi-k3': { input: [3], output: [15], source: kimi },
  'kimi-k3.1-pro': { input: [2], output: [10], source: kimi },
  'kimi-k3.2-flash': { input: [0.3], output: [1.2], source: kimi },
  'mimo-v2.6-flash': { input: [0.14], output: [0.28], source: mimo },
  'mimo-v2.6-pro': { input: [0.435], output: [0.87], source: mimo },
  'minimax-m3': {
    input: [0.3],
    output: [1.2],
    source: minimax,
    // Use the effective, permanently discounted Standard prices, not the
    // struck-through list prices or the more expensive Priority service.
    contextTiers: [
      {
        conditions: [{ var: 'len', op: '<=', value: 512000 }],
        input: [0.3],
        output: [1.2],
      },
      {
        conditions: [{ var: 'len', op: '>', value: 512000 }],
        input: [0.6],
        output: [2.4],
      },
    ],
  },
  'minimax-m3.1-flash': { input: [0.15], output: [0.6], source: minimax },
  'minimax-m4': { input: [0.8], output: [3.1], source: minimax },
  hy4: {
    input: [6 / cnyPerUsd],
    output: [18 / cnyPerUsd],
    source: tencent,
    promotion: {
      input: [3 / cnyPerUsd],
      output: [9 / cnyPerUsd],
      endsAt: '2026-12-31T16:00:00Z',
    },
  },
  'hy4-flash': {
    input: [0.5 / cnyPerUsd],
    output: [2 / cnyPerUsd],
    source: tencent,
  },
  'deepseek-v4-pro': {
    input: [0.66, 1.32],
    output: [1.98, 3.96],
    source: deepseek,
  },
  'deepseek-v4.1-flash': {
    input: [0.15, 0.3],
    output: [0.6, 1.2],
    source: deepseek,
  },
  'deepseek-v4.1-flash-1214': {
    input: [0.15, 0.3],
    output: [0.6, 1.2],
    source: deepseek,
  },
}

export function getOfficialReference(
  modelName: string,
  tier: TokenTier,
  asOf = Date.now(),
  precedingTiers: readonly TokenTier[] = []
): (ReferencePrices & { source: string }) | null {
  const reference = officialRates[modelName.toLowerCase()]
  if (!reference || tier.billingUnit === 'request' || tier.conditionText) {
    return null
  }
  if (reference.contextTiers) {
    let conditions = tier.conditions
    // The shared display reader represents an ordered chain's final "else"
    // with no conditions. Infer its domain only for this verified two-tier
    // schedule, after confirming the preceding context boundary exactly.
    if (!conditions.length && precedingTiers.length === 1) {
      const previous = precedingTiers[0]
      const boundary = previous.conditions[0]
      if (
        !previous.conditionText &&
        previous.conditions.length === 1 &&
        boundary.var === 'len' &&
        boundary.op === '<=' &&
        boundary.value === 512000
      ) {
        conditions = [{ var: 'len', op: '>', value: 512000 }]
      }
    }
    const matched = reference.contextTiers.find(
      (candidate) =>
        candidate.conditions.length === conditions.length &&
        candidate.conditions.every((condition) =>
          conditions.some(
            (actual) =>
              actual.var === condition.var &&
              actual.op === condition.op &&
              actual.value === condition.value
          )
        )
    )
    return matched ? { ...matched, source: reference.source } : null
  }
  if (tier.conditions.length || precedingTiers.length) return null
  const promotion = reference.promotion
  if (promotion && asOf < Date.parse(promotion.endsAt)) {
    return { ...promotion, source: reference.source }
  }
  return reference
}

export function getOfficialSavings(
  modelName: string,
  tier: TokenTier,
  asOf = Date.now(),
  precedingTiers: readonly TokenTier[] = []
): { label: string; source: string } | null {
  const reference = getOfficialReference(modelName, tier, asOf, precedingTiers)
  if (!reference) return null
  const input = tier.prices.p
  const output = tier.prices.c
  if (
    input == null ||
    output == null ||
    !Number.isFinite(input) ||
    !Number.isFinite(output) ||
    input < 0 ||
    output < 0
  ) {
    return null
  }

  const percentages = [
    ...reference.input.map((price) =>
      input === 0 ? 100 : Math.min(99.9, (1 - input / price) * 100)
    ),
    ...reference.output.map((price) =>
      output === 0 ? 100 : Math.min(99.9, (1 - output / price) * 100)
    ),
  ]
  // Round down so a nonzero price can never advertise 100% savings.
  const low = Math.floor(Math.min(...percentages) * 10 + 1e-9) / 10
  const high = Math.floor(Math.max(...percentages) * 10 + 1e-9) / 10
  const label = low === high ? `${low}%` : `${low}%–${high}%`
  return { label, source: reference.source }
}
