import type { ReactNode } from 'react'

import type { PricingItem } from '@/lib/api'
import { pickText, type SiteLang } from '@/lib/i18n'
import { formatDollar, getModelPricing } from '@/lib/pricing'

type Props = {
  item: PricingItem
  vendor: string
  quotaPerUnit: number
  groupRatio: number
  lang: SiteLang
  copyButton?: ReactNode
}

export function ModelPricingRows(props: Props) {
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
            {props.vendor}
          </td>
          <td colSpan={5} className='px-4 py-4 text-xs text-[var(--fg-muted)]'>
            {pickText(
              props.lang,
              '自定义计费，适用价格请联系支持确认。',
              'Custom billing. Contact support to confirm applicable rates.'
            )}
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
                    {props.item.description}
                  </p>
                )}
              </th>
              <td
                rowSpan={pricing.tiers.length}
                className='px-4 py-4 text-xs text-[var(--fg-muted)]'
              >
                {props.vendor}
              </td>
            </>
          )}
          <td className='max-w-64 px-4 py-4 text-xs'>
            <div className='font-medium'>
              {tier.label || pickText(props.lang, '标准', 'Standard')}
            </div>
            <div className='mt-1 space-y-1 text-[var(--fg-muted)]'>
              {tier.conditions.length > 0 && index > 0 && (
                <div>
                  {pickText(props.lang, '否则，满足：', 'Otherwise, when:')}
                </div>
              )}
              {tier.conditions.map((condition) => (
                <div
                  key={`${condition.var}:${condition.op}:${condition.value}`}
                  className='whitespace-nowrap'
                >
                  {condition.var === 'len' &&
                    pickText(props.lang, '输入总 Token', 'Total input tokens')}
                  {condition.var === 'p' &&
                    pickText(
                      props.lang,
                      '普通输入 Token',
                      'Uncached input tokens'
                    )}
                  {condition.var === 'c' &&
                    pickText(props.lang, '输出 Token', 'Output tokens')}{' '}
                  {condition.op} {condition.value}
                </div>
              ))}
              {tier.conditionText && <div>{tier.conditionText}</div>}
              {!tier.conditionText &&
                !tier.conditions.length &&
                pricing.tiers.length > 1 && (
                  <div>{pickText(props.lang, '其余情况', 'Otherwise')}</div>
                )}
              {tier.billingUnit === 'request' && (
                <div>
                  {tier.imageCount
                    ? pickText(props.lang, 'USD / 张', 'USD / image')
                    : pickText(props.lang, 'USD / 次', 'USD / request')}
                </div>
              )}
            </div>
          </td>
          {tier.billingUnit === 'request' ? (
            <td
              colSpan={4}
              className='code-block px-4 py-4 text-sm font-medium'
            >
              {formatDollar(tier.fixedPrice ?? 0)} /{' '}
              {tier.imageCount
                ? pickText(props.lang, '张', 'image')
                : pickText(props.lang, '次', 'request')}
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
                    {pricing.cacheMode === 'claude' && ' / 5m'}
                    {pricing.cacheMode === 'gpt' && ' / 30m'}
                  </div>
                )}
                {tier.prices.cc1h != null && (
                  <div>
                    <span className='code-block font-medium'>
                      {formatDollar(tier.prices.cc1h)}
                    </span>{' '}
                    / 1h
                  </div>
                )}
                {tier.prices.cc12h != null && (
                  <div>
                    <span className='code-block font-medium'>
                      {formatDollar(tier.prices.cc12h)}
                    </span>{' '}
                    / 12h
                  </div>
                )}
              </td>
            </>
          )}
        </tr>
      ))}
      {pricing.requestRules.length > 0 && (
        <tr>
          <td colSpan={7} className='px-4 pb-4 text-xs text-[var(--fg-muted)]'>
            {pickText(
              props.lang,
              '附加倍率（满足条件时）：',
              'Additional multipliers (when matched): '
            )}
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
                    {pickText(props.lang, '图像输入', 'Image input')}:{' '}
                    {formatDollar(tier.prices.img)}
                  </span>
                )}
                {tier.prices.img_o != null && (
                  <span>
                    {pickText(props.lang, '图像输出', 'Image output')}:{' '}
                    {formatDollar(tier.prices.img_o)}
                  </span>
                )}
                {tier.prices.img_cr != null && (
                  <span>
                    {pickText(props.lang, '图像缓存读取', 'Image cache read')}:{' '}
                    {formatDollar(tier.prices.img_cr)}
                  </span>
                )}
                {tier.prices.ai != null && (
                  <span>
                    {pickText(props.lang, '音频输入', 'Audio input')}:{' '}
                    {formatDollar(tier.prices.ai)}
                  </span>
                )}
                {tier.prices.ao != null && (
                  <span>
                    {pickText(props.lang, '音频输出', 'Audio output')}:{' '}
                    {formatDollar(tier.prices.ao)}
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
