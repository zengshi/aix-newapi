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
  it('starts with a rule list and opens details and topology only for the selected rule', async () => {
    const rules = JSON.parse(options['model_fallback_setting.rules'])
    rules.push({
      ...rules[0],
      name: 'other-chain',
      match_models: ['other-model'],
    })
    options['model_fallback_setting.rules'] = JSON.stringify(rules)
    const user = userEvent.setup()
    renderPage()
    const trigger = await screen.findByRole('button', {
      name: 'existing-chain',
    })
    expect(screen.queryByRole('textbox', { name: 'Rule name' })).toBeNull()
    expect(
      screen.queryByRole('region', { name: 'Routing topology' })
    ).toBeNull()
    expect(screen.getByRole('button', { name: 'other-chain' })).toBeVisible()
    trigger.focus()
    await user.keyboard('{Enter}')
    const drawer = await screen.findByRole('dialog', { name: 'existing-chain' })
    expect(
      within(drawer).getByRole('textbox', { name: 'Rule name' })
    ).toHaveValue('existing-chain')
    await user.click(
      within(drawer).getByRole('tab', { name: 'Routing topology' })
    )
    const graph = await within(drawer).findByRole('region', {
      name: 'Routing topology',
    })
    expect(within(graph).queryByText('other-model')).toBeNull()
    expect(
      within(drawer).queryByRole('combobox', { name: 'Rule name' })
    ).toBeNull()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(trigger).toHaveFocus()
    expect(
      screen.queryByRole('region', { name: 'Routing topology' })
    ).toBeNull()
    await user.click(screen.getByRole('button', { name: 'other-chain' }))
    expect(
      await screen.findByRole('dialog', { name: 'other-chain' })
    ).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Rule name' })).toHaveValue(
      'other-chain'
    )
    await user.click(screen.getByRole('tab', { name: 'Routing topology' }))
    expect(
      await screen.findByRole('textbox', { name: 'Requested model' })
    ).toHaveValue('other-model')
  })

  it('shows channel names, searches names across pages, and saves numeric IDs', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'existing-chain' })
    )
    const inputs = await screen.findAllByRole('combobox', {
      name: 'Search channels by name',
    })
    await waitFor(() => expect(inputs[0]).toBeEnabled())
    expect(screen.getByText('cn-primary')).toBeInTheDocument()
    expect(screen.getByText('cn-backup')).toBeInTheDocument()
    expect(screen.queryByText('Channel IDs')).toBeNull()
    expect(
      screen.getAllByRole('textbox', { name: 'Target group' })
    ).toHaveLength(2)
    expect(screen.getAllByRole('spinbutton', { name: 'Retries' })).toHaveLength(
      2
    )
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

  it('keeps edited drafts when closing, searches them and resets without saving', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'existing-chain' })
    )
    const name = screen.getByRole('textbox', { name: 'Rule name' })
    await user.type(name, '-draft')
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(
      screen.getByRole('button', { name: 'existing-chain-draft' })
    ).toBeVisible()
    const search = screen.getByRole('textbox', { name: 'Search rules...' })
    await user.type(search, 'missing-rule')
    expect(
      screen.queryByRole('button', { name: 'existing-chain-draft' })
    ).toBeNull()
    expect(screen.getByText('No matching items')).toBeVisible()
    await user.clear(search)
    await user.click(
      screen.getByRole('button', { name: 'existing-chain-draft' })
    )
    expect(screen.getByRole('textbox', { name: 'Rule name' })).toHaveValue(
      'existing-chain-draft'
    )
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByRole('button', { name: 'existing-chain' })).toBeVisible()
    expect(api.patch).not.toHaveBeenCalled()
  })

  it('adds a rule in its drawer and saves the new rule without changing existing targets', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Add fallback rule' })
    )
    const drawer = screen.getByRole('dialog', { name: 'fallback-rule-2' })
    await user.type(
      within(drawer).getByRole('textbox', {
        name: 'Match models (comma separated)',
      }),
      'new-model'
    )
    await user.type(
      within(drawer).getByRole('textbox', { name: 'Target model #1' }),
      'backup-model'
    )
    await user.click(
      within(drawer).getByRole('button', { name: 'Save Changes' })
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(
      screen.getByRole('button', { name: 'fallback-rule-2' })
    ).toBeVisible()
    const rules = JSON.parse(options['model_fallback_setting.rules'])
    expect(rules).toHaveLength(2)
    expect(rules[0].targets[0]).toMatchObject({
      channel_ids: [54],
      ttft_timeout_ms: 5000,
      retry_budget: 0,
    })
    expect(rules[1]).toMatchObject({
      name: 'fallback-rule-2',
      match_models: ['new-model'],
      targets: [{ model: 'backup-model', retry_budget: 1 }],
    })
  })

  it('round-trips drawer drafts through JSON and opens the correct rule after JSON reordering', async () => {
    const rules = JSON.parse(options['model_fallback_setting.rules'])
    rules.push({
      ...rules[0],
      name: 'other-chain',
      match_models: ['other-model'],
    })
    options['model_fallback_setting.rules'] = JSON.stringify(rules)
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'existing-chain' })
    )
    await user.type(
      screen.getByRole('textbox', { name: 'Rule name' }),
      '-draft'
    )
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await user.click(screen.getByRole('button', { name: 'JSON editor' }))
    const json = screen.getByRole('textbox', { name: 'JSON editor' })
    const draft = JSON.parse((json as HTMLTextAreaElement).value)
    expect(draft[0].name).toBe('existing-chain-draft')
    expect(draft[0].targets[0]).toMatchObject({
      channel_ids: [54],
      ttft_timeout_ms: 5000,
    })
    await user.clear(json)
    await user.paste(JSON.stringify(draft.reverse()))
    await user.click(screen.getByRole('button', { name: 'Visual editor' }))
    await user.click(
      screen.getByRole('button', { name: 'existing-chain-draft' })
    )
    expect(
      screen.getByRole('textbox', { name: 'Match models (comma separated)' })
    ).toHaveValue('gpt-4o')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(
      JSON.parse(options['model_fallback_setting.rules']).map(
        (rule: { name: string }) => rule.name
      )
    ).toEqual(['other-chain', 'existing-chain-draft'])
  })

  it('removes only the selected rule and preserves unsaved drafts after a save failure', async () => {
    const rules = JSON.parse(options['model_fallback_setting.rules'])
    rules.unshift({ ...rules[0], name: 'keep-chain', enabled: false })
    options['model_fallback_setting.rules'] = JSON.stringify(rules)
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'existing-chain' })
    )
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.queryByRole('button', { name: 'existing-chain' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'keep-chain' }))
    const name = screen.getByRole('textbox', { name: 'Rule name' })
    await user.type(name, '-draft')
    vi.mocked(api.patch).mockRejectedValueOnce(new Error('Save unavailable'))
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledOnce())
    expect(
      screen.getByRole('dialog', { name: 'keep-chain-draft' })
    ).toBeVisible()
    expect(name).toHaveValue('keep-chain-draft')
    expect(JSON.parse(options['model_fallback_setting.rules'])).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(JSON.parse(options['model_fallback_setting.rules'])).toMatchObject([
      { name: 'keep-chain-draft', enabled: false },
    ])
  })

  it('previews the ordered route and updates channel names and startup deadlines while editing', async () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'existing-chain' })
    )
    await user.click(screen.getByRole('tab', { name: 'Routing topology' }))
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
    await user.click(screen.getByRole('tab', { name: 'Details' }))
    const timeout = screen.getAllByRole('spinbutton', {
      name: 'First-token timeout (ms)',
    })[0]
    await user.clear(timeout)
    await user.type(timeout, '8000')
    await user.click(screen.getByRole('tab', { name: 'Routing topology' }))
    const updatedGraph = await screen.findByRole('region', {
      name: 'Routing topology',
    })
    expect(
      within(updatedGraph).getByText('First-token timeout (ms): 8000')
    ).toBeInTheDocument()
    const model = screen.getByRole('textbox', { name: 'Requested model' })
    await user.clear(model)
    await user.type(model, 'gpt-other')
    expect(
      within(updatedGraph).getByText('Primary Model: gpt-other')
    ).toBeInTheDocument()
    expect(
      within(updatedGraph).getByText('Target model #2: gpt-4o')
    ).toBeInTheDocument()
    expect(api.patch).not.toHaveBeenCalled()
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
    await user.click(screen.getByRole('button', { name: 'Close' }))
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
    await user.click(
      await screen.findByRole('button', { name: 'existing-chain' })
    )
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
    await user.click(
      await screen.findByRole('button', { name: 'existing-chain' })
    )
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
    await user.click(
      await screen.findByRole('button', { name: 'existing-chain' })
    )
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
    await user.click(
      await screen.findByRole('button', { name: 'existing-chain' })
    )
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
