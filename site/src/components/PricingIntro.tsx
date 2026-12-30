import { useSiteTranslation } from '@/lib/i18n'

export function PricingIntro() {
  const { t } = useSiteTranslation()
  return (
    <div className='mb-8 max-w-2xl'>
      <p className='text-xs font-semibold tracking-wider text-[var(--accent)] uppercase'>
        {t('Live Pricing Directory')}
      </p>
      <h1 className='mt-2 text-3xl font-bold tracking-tight sm:text-4xl'>
        {t('Models & Real-Time Pricing')}
      </h1>
      <p className='mt-2.5 text-sm text-[var(--fg-muted)]'>
        {t(
          'All models and current rates sync live from the billing engine. Filter by vendor, billing mode, or keyword.'
        )}
      </p>
    </div>
  )
}
