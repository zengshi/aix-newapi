import type { TokenTier } from '../../../web/src/features/pricing/lib/billing-expression/display'

type OfficialRates = {
  input: readonly number[]
  output: readonly number[]
  source: string
}

// Official USD / million token references, checked 2026-12-30. These are
// comparison data only; all customer prices continue to come from New API.
const qwen = 'https://www.alibabacloud.com/help/en/model-studio/model-pricing'
const zai = 'https://docs.z.ai/guides/overview/pricing'
const kimi = 'https://platform.kimi.ai/docs/pricing/chat'
const mimo = 'https://mimo.mi.com/docs/en-US/price/pay-as-you-go'
const deepseek = 'https://api-docs.deepseek.com/quick_start/pricing/'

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

export function getOfficialSavings(
  modelName: string,
  tier: TokenTier
): { label: string; source: string } | null {
  const reference = officialRates[modelName.toLowerCase()]
  if (
    !reference ||
    tier.billingUnit === 'request' ||
    tier.conditions.length > 0 ||
    tier.conditionText
  ) {
    return null
  }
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
