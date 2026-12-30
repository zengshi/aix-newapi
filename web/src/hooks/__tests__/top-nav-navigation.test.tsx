/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Route as ModelDetailsRoute } from '@/routes/pricing/$modelId/index'
import { Route as PricingRoute } from '@/routes/pricing/index'
import { useAuthStore } from '@/stores/auth-store'

import { useTopNavLinks } from '../use-top-nav-links'

vi.mock('@/features/pricing', () => ({ Pricing: () => null }))
vi.mock('@/features/pricing/components/model-details', () => ({
  ModelDetails: () => null,
}))

afterEach(() => {
  cleanup()
  useAuthStore.getState().auth.reset()
})

describe('pricing document navigation', () => {
  it.each([0, 1, 10, 100])(
    'shows the public directory and limits the native link for role=%s',
    (role) => {
      const client = new QueryClient({
        defaultOptions: { queries: { staleTime: Infinity, retry: false } },
      })
      client.setQueryData(['status'], {
        HeaderNavModules: JSON.stringify({
          pricing: { enabled: true, requireAuth: true },
        }),
      })
      if (role) {
        useAuthStore.getState().auth.setUser({
          id: 1,
          username: 'pricing-user',
          role,
        })
      }
      function Wrapper({ children }: { children: ReactNode }) {
        return (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        )
      }
      const { result, unmount } = renderHook(() => useTopNavLinks(), {
        wrapper: Wrapper,
      })
      expect(
        result.current.find((link) => link.href === '/model-pricing')
      ).toMatchObject({
        external: true,
        newTab: false,
        requiresAuth: !role,
      })
      const nativeLink = result.current.find((link) => link.href === '/pricing')
      expect(!!nativeLink).toBe(role >= 10)
      if (nativeLink) expect(nativeLink.external).not.toBe(true)
      unmount()
      client.clear()
    }
  )

  it.each([0, 1, 10, 100])(
    'guards direct native directory and model URLs for role=%s',
    async (role) => {
      const now = Math.floor(Date.now() / 1000)
      if (role) {
        useAuthStore.getState().auth.setBundle({
          access_token: 'fixture-only',
          token_type: 'Bearer',
          access_expires_at: now + 3600,
          user: { id: 2, username: 'pricing-user', role },
          session: {
            sid: 'pricing-fixture',
            current: true,
            login_method: 'password',
            ip: '127.0.0.1',
            user_agent: 'fixture',
            created_at: now,
            last_active_at: now,
            expires_at: now + 3600,
          },
        })
      } else {
        useAuthStore.getState().auth.setBootstrapState('complete')
      }
      for (const [route, href] of [
        [PricingRoute, '/model-pricing?vendor=Alibaba'],
        [ModelDetailsRoute, '/model-pricing?vendor=Alibaba&search=qwen-test'],
      ] as const) {
        let redirect: unknown
        try {
          await route.options.beforeLoad?.({
            location: { searchStr: '?vendor=Alibaba' },
            params: { modelId: 'qwen-test' },
          } as never)
        } catch (error) {
          redirect = error
        }
        if (role >= 10) expect(redirect).toBeUndefined()
        else {
          expect(redirect).toMatchObject({
            options: { href, replace: true, reloadDocument: true },
          })
        }
      }
    }
  )
})
