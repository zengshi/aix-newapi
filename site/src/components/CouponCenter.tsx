import { ArrowRight, Check, Copy, Gift, Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import { fetchCampaignCoupons, type CampaignCoupon } from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

export function CouponCenter() {
  const [lang] = useSiteLang()
  const [campaign, setCampaign] = useState('')
  const [loading, setLoading] = useState(true)
  const [coupons, setCoupons] = useState<CampaignCoupon[]>([])
  const [message, setMessage] = useState('')
  const [copiedKey, setCopiedKey] = useState('')

  const load = useCallback(async (camp: string) => {
    setLoading(true)
    setMessage('')
    const res = await fetchCampaignCoupons(camp)
    if (!res) {
      setCoupons([])
      setMessage('unreachable')
      setLoading(false)
      return
    }
    setCoupons(Array.isArray(res.data) ? res.data : [])
    if (!res.success && res.message) {
      setMessage(res.message)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('campaign')?.trim() ?? ''
    setCampaign(initial)
    void load(initial)
  }, [load])

  const handleSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    void load(campaign.trim())
  }

  const copyCode = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey(''), 1800)
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="card-surface flex flex-col gap-3 p-5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--fg-subtle)]" />
          <input
            type="text"
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
            placeholder={pickText(
              lang,
              '输入活动口令（留空查询当前公开活动兑换码）',
              'Enter campaign code (leave empty for active public campaigns)'
            )}
            className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--fg)] px-5 text-sm font-medium text-[var(--bg)] hover:opacity-90"
        >
          {pickText(lang, '查询活动码', 'Check Coupons')}
        </button>
      </form>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="card-surface h-32 animate-pulse bg-[var(--bg-subtle)]" />
          <div className="card-surface h-32 animate-pulse bg-[var(--bg-subtle)]" />
        </div>
      ) : coupons.length === 0 ? (
        <div className="card-surface p-10 text-center">
          <Gift className="mx-auto size-8 text-[var(--accent)]" />
          <p className="mt-3 text-sm font-medium">
            {message === 'unreachable'
              ? pickText(lang, '暂无法连接到领券接口 (/api/coupon)', 'Unable to reach /api/coupon')
              : pickText(lang, '当前暂无可领取的公开兑换码', 'No active coupons available right now')}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            {pickText(
              lang,
              '如有专属兑换码，可直接前往控制台钱包页兑换充值。',
              'If you already have a redemption code, redeem it directly in Console → Wallet.'
            )}
          </p>
          <a
            href={siteConfig.consoleRoutes.wallet}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--fg)] px-4 text-xs font-medium text-[var(--bg)]"
          >
            {pickText(lang, '前往钱包兑换', 'Go to Wallet')}
            <ArrowRight className="size-3.5" />
          </a>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {coupons.map((coupon) => {
            const usdValue = (coupon.quota / 500_000).toFixed(2)
            const expiredText =
              coupon.expired_time > 0
                ? new Date(coupon.expired_time * 1000).toLocaleDateString()
                : pickText(lang, '长期有效', 'No expiry')
            return (
              <div
                key={coupon.id}
                className="card-surface card-surface-hover flex flex-col justify-between p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                      ${usdValue} {pickText(lang, '额度券', 'Credit')}
                    </span>
                    <p className="code-block mt-3 text-base font-semibold tracking-wide">
                      {coupon.key}
                    </p>
                  </div>
                  <Gift className="size-5 text-[var(--accent)] opacity-80" />
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs">
                  <span className="text-[var(--fg-subtle)]">
                    {pickText(lang, '有效期：', 'Valid until: ')}
                    {expiredText}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyCode(coupon.key)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 font-medium hover:border-[var(--border-strong)]"
                    >
                      {copiedKey === coupon.key ? (
                        <>
                          <Check className="size-3.5 text-emerald-500" />
                          {pickText(lang, '已复制', 'Copied')}
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          {pickText(lang, '复制', 'Copy')}
                        </>
                      )}
                    </button>
                    <a
                      href={siteConfig.consoleRoutes.wallet}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--fg)] px-2.5 py-1 font-medium text-[var(--bg)]"
                    >
                      {pickText(lang, '去兑换', 'Redeem')}
                    </a>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
