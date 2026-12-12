/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { api } from '@/lib/api'

export type CampaignCoupon = {
  id: number
  key: string
  quota: number
  status: number
  expired_time: number
}

export async function getCampaignCoupons(campaign: string) {
  const response = await api.get<{
    success: boolean
    message: string
    data: CampaignCoupon[]
  }>('/api/coupon', { params: { campaign } })
  return response.data
}
