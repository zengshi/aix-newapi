/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { createFileRoute, notFound } from '@tanstack/react-router'
import { z } from 'zod'

import { CouponPage } from '@/features/coupon'

const couponPathSearchSchema = z.object({
  lang: z.enum(['zh-CN', 'en']).optional().catch(undefined),
})

export const Route = createFileRoute('/coupon/$campaign/')({
  validateSearch: couponPathSearchSchema,
  beforeLoad: ({ params }) => {
    const campaign = params.campaign.trim()
    if (!campaign || Array.from(campaign).length > 20) throw notFound()
  },
  component: RouteComponent,
})

function RouteComponent() {
  const { campaign } = Route.useParams()
  const { lang } = Route.useSearch()
  return <CouponPage campaign={campaign.trim()} language={lang} />
}
