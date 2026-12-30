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
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { ModelFallbackPage } from '..'

let client: QueryClient
let options: Record<string, string>
let failChannels: boolean
const primary = { id: 54, name: 'cn-primary', group: 'default', status: 1 }
const backup = { id: 56, name: 'cn-backup', group: 'default', status: 2 }
const extra = { id: 57, name: 'cn-extra', group: 'Special Offer', status: 1 }

function renderPage() {
  return render(
    <QueryClientProvider client={client}>
      <ModelFallbackPage />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  failChannels = false
  options = {
    'model_fallback_setting.enabled': 'true',
    'model_fallback_setting.rules': JSON.stringify([
      {
        name: 'existing-chain',
        enabled: true,
        priority: 10,
        match_models: ['gpt-4o'],
        match_groups: ['default'],
        trigger: {
          timeout: true,
          no_channel: true,
          status_codes: '400-599',
          context_length_exceeded: true,
        },
        targets: [
          {
            model: 'gpt-4o',
            channel_ids: [54],
            retry_budget: 0,
            ttft_timeout_ms: 5000,
          },
          { model: 'gpt-4o', channel_ids: [56], retry_budget: 0 },
        ],
      },
    ]),
  }
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/api/option/request_policy') {
      return { data: { success: true, data: { options } } }
    }
    if (url === '/api/channel') {
      if (failChannels) throw new Error('Channel list unavailable')
      const page = (config?.params as { p: number } | undefined)?.p
      return {
        data: {
          success: true,
          data: { items: page === 1 ? [primary, backup] : [extra], total: 3 },
        },
      }
    }
    throw new Error(`Unexpected API path: ${url}`)
  })
  vi.spyOn(api, 'patch').mockImplementation(async (_url, body) => {
    options = (body as { options: Record<string, string> }).options
    return { data: { success: true, data: { options } } }
  })
})

afterEach(() => {
  cleanup()
  client.clear()
})

describe('fallback channel selection', () => {
  it('shows channel names, searches names across pages, and saves numeric IDs', async () => {
    const user = userEvent.setup()
    renderPage()
    const inputs = await screen.findAllByRole('combobox', {
      name: 'Search channels by name',
    })
    await waitFor(() => expect(inputs[0]).toBeEnabled())
    expect(screen.getByText('cn-primary')).toBeInTheDocument()
    expect(screen.getByText('cn-backup')).toBeInTheDocument()
    expect(screen.queryByText('Channel IDs')).toBeNull()
    expect(
      screen.getAllByRole('combobox', { name: 'Condition' })[0]
    ).toHaveTextContent('Any error')

    await user.type(inputs[0], 'extra')
    expect(screen.queryByRole('option', { name: /cn-primary/ })).toBeNull()
    await user.click(screen.getByRole('option', { name: /cn-extra/ }))
    await user.tab()
    await user.click(screen.getAllByRole('combobox', { name: 'Condition' })[0])
    await user.click(screen.getByRole('option', { name: /^Timeout$/ }))
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledOnce())
    const rules = JSON.parse(options['model_fallback_setting.rules'])
    expect(rules[0].targets[0]).toMatchObject({
      channel_ids: [54, 57],
      condition: 'timeout',
      ttft_timeout_ms: 5000,
      retry_budget: 0,
    })
    expect(rules[0].targets[1].channel_ids).toEqual([56])
    expect(options['model_fallback_setting.rules']).not.toContain('draftKey')
  })

  it('previews the ordered route and updates channel names and startup deadlines while editing', async () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    const user = userEvent.setup()
    renderPage()
    const graph = await screen.findByRole('region', {
      name: 'Routing topology',
    })
    await waitFor(() =>
      expect(
        within(graph).getByText('Channels: cn-primary')
      ).toBeInTheDocument()
    )
    expect(within(graph).getByText('Primary Model: gpt-4o')).toBeInTheDocument()
    expect(
      within(graph).getByText('Target model #1: gpt-4o')
    ).toBeInTheDocument()
    expect(
      within(graph).getByText('First-token timeout (ms): 5000')
    ).toBeInTheDocument()
    expect(
      within(graph).getByText('Channels: cn-backup (Disabled)')
    ).toBeInTheDocument()
    const timeout = screen.getAllByRole('spinbutton', {
      name: 'First-token timeout (ms)',
    })[0]
    await user.clear(timeout)
    await user.type(timeout, '8000')
    expect(
      within(graph).getByText('First-token timeout (ms): 8000')
    ).toBeInTheDocument()
    const model = screen.getByRole('textbox', { name: 'Requested model' })
    await user.clear(model)
    await user.type(model, 'gpt-other')
    expect(
      within(graph).getByText('Primary Model: gpt-other')
    ).toBeInTheDocument()
    expect(
      within(graph).getByText('Target model #2: gpt-4o')
    ).toBeInTheDocument()
    expect(api.patch).not.toHaveBeenCalled()
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
    await user.click(screen.getByRole('button', { name: 'JSON editor' }))
    expect(
      screen.queryByRole('region', { name: 'Routing topology' })
    ).toBeNull()
  })

  it('preserves unavailable channel selections when changing another field', async () => {
    const rules = JSON.parse(options['model_fallback_setting.rules'])
    rules[0].targets[0].channel_ids = [999, 54]
    options['model_fallback_setting.rules'] = JSON.stringify(rules)
    const user = userEvent.setup()
    renderPage()
    expect(
      await screen.findByText('Unavailable channel (999)')
    ).toBeInTheDocument()
    const name = screen.getByRole('textbox', { name: 'Rule name' })
    await user.type(name, '-edited')
    expect(name).toHaveFocus()
    expect(name).toHaveValue('existing-chain-edited')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledOnce())
    expect(
      JSON.parse(options['model_fallback_setting.rules'])[0].targets[0]
        .channel_ids
    ).toEqual([999, 54])
  })

  it('clears a selection to restore unrestricted channel routing', async () => {
    const user = userEvent.setup()
    renderPage()
    const inputs = await screen.findAllByRole('combobox', {
      name: 'Search channels by name',
    })
    await waitFor(() => expect(inputs[0]).toBeEnabled())
    await user.type(inputs[0], 'primary')
    const option = screen.getByRole('option', { name: /cn-primary/ })
    expect(option).toHaveAttribute('aria-selected', 'true')
    await user.click(option)
    await user.tab()
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledOnce())
    expect(
      JSON.parse(options['model_fallback_setting.rules'])[0].targets[0]
        .channel_ids
    ).toBeUndefined()
  })

  it('disables channel inputs on load failure and retries without clearing stored IDs', async () => {
    failChannels = true
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Failed to fetch channels. Please try again later')
    const inputs = screen.getAllByRole('combobox', {
      name: 'Search channels by name',
    })
    expect(inputs[0]).toBeDisabled()
    expect(inputs[1]).toBeDisabled()
    expect(api.patch).not.toHaveBeenCalled()
    failChannels = false
    await user.click(screen.getByRole('button', { name: /retry/i }))
    await waitFor(() => expect(inputs[0]).toBeEnabled())
    expect(screen.getByText('cn-primary')).toBeInTheDocument()
    expect(screen.getByText('cn-backup')).toBeInTheDocument()
  })

  it('keeps empty search results and disabled channels selectable by keyboard', async () => {
    const user = userEvent.setup()
    renderPage()
    const input = (
      await screen.findAllByRole('combobox', {
        name: 'Search channels by name',
      })
    )[0]
    await waitFor(() => expect(input).toBeEnabled())
    await user.type(input, 'missing-name')
    expect(screen.getByText('No matching items')).toBeVisible()
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    await user.clear(input)
    await user.type(input, 'backup')
    expect(
      within(screen.getByRole('listbox')).getByText(/Disabled/)
    ).toBeInTheDocument()
    await user.keyboard('{ArrowDown}{Enter}{Tab}')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledOnce())
    expect(
      JSON.parse(options['model_fallback_setting.rules'])[0].targets[0]
        .channel_ids
    ).toEqual([54, 56])
  })
})
