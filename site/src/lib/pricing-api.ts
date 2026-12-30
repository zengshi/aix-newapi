import { hasSessionHint } from '../../../web/src/lib/session-hint'
import { fetchPricing, type PricingResponse, type UserSelfData } from './api'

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
    if (!refresh.ok) return null
    const body = await refresh.json()
    if (
      !body.success ||
      typeof body.data?.access_token !== 'string' ||
      !body.data.access_token ||
      !body.data.user?.id
    ) {
      return null
    }
    const response = await fetch('/api/pricing', {
      credentials: 'include',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${body.data.access_token}`,
      },
    })
    if (!response.ok) return null
    const pricing = (await response.json()) as PricingResponse
    return pricing.success && Array.isArray(pricing.data)
      ? { pricing, viewer: body.data.user }
      : null
  } catch {
    return null
  }
}

let pendingPricing: Promise<ViewerPricing | null> | null = null

export function fetchViewerPricing(): Promise<ViewerPricing | null> {
  if (pendingPricing) return pendingPricing
  // Public browsing is independent of cookie refresh and authentication locks.
  const publicPricing = fetchPricing()
  const request = (async () => {
    let restoreSession = true
    try {
      restoreSession = hasSessionHint()
    } catch {
      // Some embedded browsers block cookie access; try the existing session.
    }
    if (restoreSession) {
      try {
        // Keep cookie rotation coordinated with console tabs when restoring
        // an existing account. The hint never grants access or establishes role.
        let account: ViewerPricing | null
        if (typeof navigator !== 'undefined' && navigator.locks) {
          account = await navigator.locks.request(
            'new-api:auth-refresh',
            { mode: 'exclusive' },
            loadViewerPricing
          )
        } else {
          account = await loadViewerPricing()
        }
        if (account) return account
      } catch {
        // A failed refresh or unavailable browser lock cannot block public rates.
      }
    }
    const pricing = await publicPricing
    return pricing ? { pricing, viewer: null } : null
  })()
  pendingPricing = request.finally(() => {
    pendingPricing = null
  })
  return pendingPricing
}
