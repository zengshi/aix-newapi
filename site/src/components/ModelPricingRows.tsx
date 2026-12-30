import type { ReactNode } from 'react'

import type { PricingItem } from '@/lib/api'
import { useSiteTranslation, type SiteLang } from '@/lib/i18n'
import { getOfficialSavings } from '@/lib/official-pricing'
import { formatDollar, getModelPricing } from '@/lib/pricing'

import { VendorBadge } from './VendorBadge'

type Props = {
  item: PricingItem
  vendor: string
  quotaPerUnit: number
  groupRatio: number
  lang: SiteLang
  copyButton?: ReactNode
}

export function ModelPricingRows(props: Props) {
  const { t } = useSiteTranslation(props.lang)
  const pricing = getModelPricing(
    props.item,
    props.quotaPerUnit,
    props.groupRatio
  )
  if (!pricing) {
    return (
      <tbody className='border-t border-[var(--border)]'>
        <tr>
          <th
            scope='row'
            className='code-block px-4 py-4 text-left font-medium'
          >
            {props.item.model_name}
            {props.copyButton}
          </th>
          <td className='px-4 py-4 text-xs text-[var(--fg-muted)]'>
            <VendorBadge name={props.vendor} />
          </td>
          <td colSpan={5} className='px-4 py-4 text-xs text-[var(--fg-muted)]'>
            {t('Custom billing. Contact support to confirm applicable rates.')}
          </td>
        </tr>
      </tbody>
    )
  }

  return (
    <tbody className='border-t border-[var(--border)]'>
      {pricing.tiers.map((tier, index) => (
        <tr
          key={JSON.stringify(tier)}
          className='align-top hover:bg-[var(--bg-subtle)]/70'
        >
          {index === 0 && (
            <>
              <th
                scope='rowgroup'
                rowSpan={pricing.tiers.length}
                className='max-w-64 px-4 py-4 text-left'
              >
                <span className='code-block font-medium break-all'>
                  {props.item.model_name}
                </span>
                {props.copyButton}
                {props.item.description && (
                  <p className='mt-1 line-clamp-2 text-xs font-normal text-[var(--fg-subtle)]'>
                    {t(props.item.description, {
                      defaultValue: props.item.description,
                    })}
                  </p>
                )}
              </th>
              <td
                rowSpan={pricing.tiers.length}
                className='px-4 py-4 text-xs text-[var(--fg-muted)]'
              >
                <VendorBadge name={props.vendor} />
              </td>
            </>
          )}
          {tier.billingUnit === 'request' ? (
            <td
              colSpan={4}
              className='code-block px-4 py-4 text-sm font-medium'
            >
              {formatDollar(tier.fixedPrice ?? 0)} /{' '}
              {tier.imageCount ? t('image') : t('request')}
            </td>
          ) : (
            <>
              <td className='code-block px-4 py-4 text-xs font-medium whitespace-nowrap'>
                {formatDollar(tier.prices.p ?? 0)}
              </td>
              <td className='code-block px-4 py-4 text-xs font-medium whitespace-nowrap'>
                {formatDollar(tier.prices.c ?? 0)}
              </td>
              <td className='code-block px-4 py-4 text-xs font-medium whitespace-nowrap'>
                {formatDollar(tier.prices.cr ?? 0)}
              </td>
              <td className='space-y-1 px-4 py-4 text-xs whitespace-nowrap'>
                {tier.prices.cc == null &&
                  tier.prices.cc1h == null &&
                  tier.prices.cc12h == null && (
                    <span className='text-[var(--fg-subtle)]'>—</span>
                  )}
                {tier.prices.cc != null && (
                  <div>
                    <span className='code-block font-medium'>
                      {formatDollar(tier.prices.cc)}
                    </span>
                    {pricing.cacheMode === 'claude' &&
                      ` / ${t('{{count}} min', { count: 5 })}`}
                    {pricing.cacheMode === 'gpt' &&
                      ` / ${t('{{count}} min', { count: 30 })}`}
                  </div>
                )}
                {tier.prices.cc1h != null && (
                  <div>
                    <span className='code-block font-medium'>
                      {formatDollar(tier.prices.cc1h)}
                    </span>{' '}
                    / {t('{{count}} h', { count: 1 })}
                  </div>
                )}
                {tier.prices.cc12h != null && (
                  <div>
                    <span className='code-block font-medium'>
                      {formatDollar(tier.prices.cc12h)}
                    </span>{' '}
                    / {t('{{count}} h', { count: 12 })}
                  </div>
                )}
              </td>
            </>
          )}
          <td className='px-4 py-4 text-xs font-medium whitespace-nowrap'>
            <SavingsCell
              modelName={props.item.model_name}
              tier={tier}
              precedingTiers={pricing.tiers.slice(0, index)}
              lang={props.lang}
            />
          </td>
        </tr>
      ))}
      {pricing.requestRules.length > 0 && (
        <tr>
          <td colSpan={7} className='px-4 pb-4 text-xs text-[var(--fg-muted)]'>
            {t('Additional multipliers (when matched): ')}
            {pricing.requestRules.map((rule) => (
              <span key={rule.id} className='mr-4 inline-block break-all'>
                {rule.condition} → {rule.multiplier}×
              </span>
            ))}
          </td>
        </tr>
      )}
      {pricing.tiers.some((tier) =>
        ['img', 'img_o', 'img_cr', 'ai', 'ao'].some((key) => key in tier.prices)
      ) && (
        <tr>
          <td colSpan={7} className='px-4 pb-4 text-xs text-[var(--fg-muted)]'>
            {pricing.tiers.map((tier) => (
              <div
                key={JSON.stringify(tier)}
                className='flex flex-wrap gap-x-4 gap-y-1'
              >
                <span>{tier.label}</span>
                {tier.prices.img != null && (
                  <span>
                    {t('Image input')}: {formatDollar(tier.prices.img)}
                  </span>
                )}
                {tier.prices.img_o != null && (
                  <span>
                    {t('Image output')}: {formatDollar(tier.prices.img_o)}
                  </span>
                )}
                {tier.prices.img_cr != null && (
                  <span>
                    {t('Image cache read')}: {formatDollar(tier.prices.img_cr)}
                  </span>
                )}
                {tier.prices.ai != null && (
                  <span>
                    {t('Audio input')}: {formatDollar(tier.prices.ai)}
                  </span>
                )}
                {tier.prices.ao != null && (
                  <span>
                    {t('Audio output')}: {formatDollar(tier.prices.ao)}
                  </span>
                )}
              </div>
            ))}
          </td>
        </tr>
      )}
    </tbody>
  )
}

function SavingsCell(props: {
  modelName: string
  tier: Parameters<typeof getOfficialSavings>[1]
  precedingTiers: Parameters<typeof getOfficialSavings>[3]
  lang: SiteLang
}) {
  const { t } = useSiteTranslation(props.lang)
  const savings = getOfficialSavings(
    props.modelName,
    props.tier,
    undefined,
    props.precedingTiers
  )
  if (!savings) return <span className='text-[var(--fg-subtle)]'>—</span>
  const aboveOfficial = savings.label.startsWith('-')
  return (
    <a
      href={savings.source}
      target='_blank'
      rel='noreferrer'
      aria-label={`${t('Savings vs official')}: ${savings.label} (${props.modelName})`}
      className={`underline decoration-dotted underline-offset-4 ${aboveOfficial ? 'text-amber-700' : 'text-[var(--accent)]'}`}
    >
      {savings.label}
      {aboveOfficial && (
        <span className='block text-[11px]'>{t('Higher than official')}</span>
      )}
    </a>
  )
}
