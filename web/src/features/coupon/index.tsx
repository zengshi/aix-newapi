/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { Check, Copy, Gift, LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { PublicHeader } from '@/components/layout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useSystemConfig } from '@/hooks/use-system-config'
import { cn } from '@/lib/utils'

import { getCampaignCoupons, type CampaignCoupon } from './api'

const ENABLED = 1
const USED = 3

type CouponPageProps = {
  campaign?: string
  language?: 'zh-CN' | 'en'
}

function couponState(coupon: CampaignCoupon) {
  if (coupon.status === USED) return 'claimed'
  if (coupon.expired_time > 0 && coupon.expired_time < Date.now() / 1000) {
    return 'expired'
  }
  return coupon.status === ENABLED ? 'available' : 'unavailable'
}

export function CouponPage({ campaign, language }: CouponPageProps) {
  const { t, i18n } = useTranslation()
  const { systemName } = useSystemConfig()
  const [coupons, setCoupons] = useState<CampaignCoupon[]>([])
  const [loading, setLoading] = useState(true)
  const [copiedId, setCopiedId] = useState<number | null>(null)

  useEffect(() => {
    if (language) void i18n.changeLanguage(language)
  }, [i18n, language])

  const loadCoupons = useCallback(async () => {
    if (!campaign) {
      setCoupons([])
      setLoading(false)
      return
    }
    try {
      const response = await getCampaignCoupons(campaign)
      setCoupons(response.success ? response.data : [])
    } catch {
      toast.error(t('Failed to load coupons'))
    } finally {
      setLoading(false)
    }
  }, [campaign, t])

  useEffect(() => {
    void loadCoupons()
    const timer = window.setInterval(() => void loadCoupons(), 5000)
    return () => window.clearInterval(timer)
  }, [loadCoupons])

  const availableCount = useMemo(
    () =>
      coupons.filter((coupon) => couponState(coupon) === 'available').length,
    [coupons]
  )

  async function claim(coupon: CampaignCoupon) {
    try {
      await navigator.clipboard.writeText(coupon.key)
      setCopiedId(coupon.id)
      toast.success(t('Coupon copied. Redirecting to Wallet'))
      window.setTimeout(() => {
        window.location.assign(
          `/wallet?coupon=${encodeURIComponent(coupon.key)}`
        )
      }, 800)
    } catch {
      toast.error(t('Failed to copy coupon'))
    }
  }

  return (
    <div className='bg-background min-h-dvh'>
      <PublicHeader />
      <main className='mx-auto w-full max-w-5xl px-4 pt-24 pb-16 sm:px-6 sm:pt-28'>
        <section className='border-border border-b pb-8'>
          <div className='flex items-start gap-4'>
            <div className='bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-lg'>
              <Gift className='size-5' />
            </div>
            <div className='min-w-0'>
              <h1 className='text-2xl font-semibold sm:text-3xl'>
                {t('Claim Free {{siteName}} Credits', { siteName: systemName })}
              </h1>
              <p className='text-muted-foreground mt-2 text-sm sm:text-base'>
                {campaign
                  ? t('{{count}} coupons are currently available', {
                      count: availableCount,
                    })
                  : t('Open a valid campaign link to view coupons')}
              </p>
            </div>
          </div>
        </section>

        {loading ? (
          <div className='text-muted-foreground flex min-h-64 items-center justify-center gap-2'>
            <LoaderCircle className='size-4 animate-spin' />
            {t('Loading coupons...')}
          </div>
        ) : coupons.length === 0 ? (
          <div className='text-muted-foreground flex min-h-64 items-center justify-center text-sm'>
            {t('No coupons are currently available')}
          </div>
        ) : (
          <div className='divide-border mt-6 divide-y border-y'>
            {coupons.map((coupon) => {
              const state = couponState(coupon)
              const available = state === 'available'
              return (
                <div
                  key={coupon.id}
                  className={cn(
                    'flex min-h-20 flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center',
                    !available && 'opacity-50'
                  )}
                >
                  <div className='min-w-0'>
                    <code className='block truncate font-mono text-sm font-medium'>
                      {coupon.key}
                    </code>
                    <div className='mt-2'>
                      <Badge variant={available ? 'default' : 'secondary'}>
                        {state === 'available'
                          ? t('Available')
                          : state === 'claimed'
                            ? t('Claimed')
                            : state === 'expired'
                              ? t('Expired')
                              : t('Unavailable')}
                      </Badge>
                    </div>
                  </div>
                  {available && (
                    <Button
                      className='w-full shrink-0 sm:w-auto'
                      onClick={() => void claim(coupon)}
                    >
                      {copiedId === coupon.id ? (
                        <Check className='size-4' />
                      ) : (
                        <Copy className='size-4' />
                      )}
                      {t('Claim and Use')}
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
