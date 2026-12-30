import type { PricingResponse, UserSelfData } from './api'

export type ViewerPricing = {
  pricing: PricingResponse
  viewer: UserSelfData | null
}

async function loadViewerPricing(): Promise<ViewerPricing | null> {
  try {
    // Use the existing refresh cookie and origin guard. The access token stays
    // local to this request; neither credentials nor prices go into storage.
    const refresh = await fetch('/api/user/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    let viewer: UserSelfData | null = null
    let accessToken: string | undefined
    if (refresh.ok) {
      const body = await refresh.json()
      if (
        !body.success ||
        typeof body.data?.access_token !== 'string' ||
        !body.data.access_token ||
        !body.data.user?.id
      ) {
        return null
      }
      accessToken = body.data.access_token
      viewer = body.data.user
    } else if (refresh.status !== 401) {
      // Do not mistake a temporary session failure for public group pricing.
      return null
    }
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`
    const response = await fetch('/api/pricing', {
      credentials: 'include',
      cache: 'no-store',
      headers,
    })
    if (!response.ok) return null
    const pricing = (await response.json()) as PricingResponse
    return pricing.success ? { pricing, viewer } : null
  } catch {
    return null
  }
}

let pendingPricing: Promise<ViewerPricing | null> | null = null

export function fetchViewerPricing(): Promise<ViewerPricing | null> {
  if (pendingPricing) return pendingPricing
  // Coordinate cookie rotation with console tabs using their existing lock.
  const request = (async () => {
    if (typeof navigator !== 'undefined' && navigator.locks) {
      return await navigator.locks.request(
        'new-api:auth-refresh',
        { mode: 'exclusive' },
        loadViewerPricing
      )
    }
    return loadViewerPricing()
  })()
  pendingPricing = request.finally(() => {
    pendingPricing = null
  })
  return pendingPricing
}
