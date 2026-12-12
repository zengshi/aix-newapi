/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { CouponPage } from '@/features/coupon'

const couponSearchSchema = z.object({
  campaign: z.string().trim().min(1).max(20).optional().catch(undefined),
  lang: z.enum(['zh-CN', 'en']).optional().catch(undefined),
})

export const Route = createFileRoute('/coupon/')({
  validateSearch: couponSearchSchema,
  component: RouteComponent,
})

function RouteComponent() {
  const { campaign, lang } = Route.useSearch()
  return <CouponPage campaign={campaign} language={lang} />
}
